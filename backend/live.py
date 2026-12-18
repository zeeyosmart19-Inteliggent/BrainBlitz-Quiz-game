"""The live game. The server holds the only clock.

Connections and question timers live in this process's memory, so run ONE worker.

A client connects to /rooms/{pin}/ws and sends one message first:
    {"type": "auth", "player_id": "..."}   or   {"type": "auth", "token": "<host JWT>"}
(not in the address, where server logs would record the token).
"""
import asyncio
import time
from collections import defaultdict

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from sqlalchemy import func, select

from auth import host_from_token
import modes
from blitz_racer import apply_mode_effect, race_over_event, use_nitro
from db import SessionLocal
from models import AnswerLog, GameRoom, Player, Question, utcnow
from scoring import score_answer

router = APIRouter()
SHAPES = [("triangle", "red"), ("diamond", "blue"), ("circle", "yellow"), ("square", "green")]

clock = time.monotonic                  # replaceable in tests
sleep = asyncio.sleep

connections = defaultdict(dict)         # room_id -> {websocket: player_id, or None for the host}
locks = defaultdict(asyncio.Lock)       # one thing at a time per room
open_questions = {}                     # room_id -> {"id", "index", "started", "limit", "timer"}
seen = defaultdict(set)                 # room_id -> players who have connected before


def forget(room_id):
    """Drop a finished room's question and timer."""
    state = open_questions.pop(room_id, None)
    if state and state["timer"] is not asyncio.current_task():
        state["timer"].cancel()
    import paced
    paced.forget(room_id)


async def send(websocket, event):
    try:
        await asyncio.wait_for(websocket.send_json(event), 5)
    except Exception:                   # a dead socket is cleaned up by its own handler
        pass


async def send_to(room_id, player_id, event):
    await asyncio.gather(*(send(ws, event) for ws, who in list(connections[room_id].items())
                           if who == player_id))


async def broadcast(room_id, event, skip=None, host_only=False):
    await asyncio.gather(*(send(ws, event) for ws, who in list(connections[room_id].items())
                           if ws is not skip and (who is None or not host_only)))


def questions_of(db, room):
    return list(db.scalars(select(Question).where(Question.quiz_id == room.quiz_id)
                           .order_by(Question.position)))


def players_of(db, room):
    return list(db.scalars(select(Player).where(Player.room_id == room.id)))


def leaderboard_event(room, players):
    positions = room.mode_state.get("positions", {})
    rows = [{"nickname": p.nickname, "avatar": p.avatar, "score": p.score, "streak": p.streak,
             "car": p.car, "position": positions.get(p.id, 0), "finished": p.finished_at is not None,
             "extra": modes.extra(room, p.id)}
            for p in sorted(players, key=lambda p: p.score, reverse=True)]
    event = {"type": "leaderboard", "players": rows}
    if modes.is_mode(room.mode):
        event["unit"] = modes.UNITS[room.mode]
        event["info"] = modes.board_info(room, players)
    return event


def question_event(question, index, total, seconds_left):
    """Everything a screen needs to show a question. Never includes the correct answer."""
    return {"type": "question_shown", "index": index, "total": total,
            "question": {"text": question.text, "type": question.type,
                         "answers": [{"index": i, "text": text, "shape": SHAPES[i][0],
                                      "colour": SHAPES[i][1]}
                                     for i, text in enumerate(question.answers) if text]},
            "time_limit_seconds": question.time_limit_seconds,
            "seconds_left": seconds_left}


async def begin_question(room_id):
    """Show the room's current question. The caller holds the room lock."""
    forget(room_id)
    with SessionLocal() as db:
        room = db.get(GameRoom, room_id)
        questions = questions_of(db, room)
        question = questions[room.current_question_index]
    limit = question.time_limit_seconds
    open_questions[room_id] = {
        "id": question.id, "index": room.current_question_index, "started": clock(),
        "limit": limit, "timer": asyncio.create_task(expire(room_id, question.id, limit))}
    await broadcast(room_id, question_event(question, room.current_question_index,
                                            len(questions), limit))


async def expire(room_id, question_id, seconds):
    await sleep(seconds)
    async with locks[room_id]:
        state = open_questions.get(room_id)
        if state and state["id"] == question_id:
            await reveal(room_id)


async def reveal(room_id):
    """Close the open question and tell everyone the result. The caller holds the room lock."""
    state = open_questions.get(room_id)
    if state is None:
        return
    forget(room_id)
    with SessionLocal() as db:
        room = db.scalar(select(GameRoom).where(GameRoom.id == room_id).with_for_update())
        if room.status != "question":
            return
        room.status = "reveal"
        question = db.get(Question, state["id"])
        players = players_of(db, room)
        answers = list(db.scalars(select(AnswerLog).where(AnswerLog.room_id == room_id,
                                                          AnswerLog.question_id == question.id)))
        if question.type != "poll":     # skipping a question breaks a streak
            answered = {a.player_id for a in answers}
            for player in players:
                if player.id not in answered:
                    player.streak = 0
            if modes.is_mode(room.mode):
                room.mode_state = modes.on_miss(room, players, [p.id for p in players if p.id not in answered])
                modes._sync(room.mode_state, {p.id: p for p in players})
        counts = [sum(a.chosen_index == i for a in answers) for i in range(len(question.answers))]
        is_last = state["index"] >= len(questions_of(db, room)) - 1
        race_over = race_over_event(room, players, questions_exhausted=is_last)
        db.commit()
        board = leaderboard_event(room, players)
        picks = mode_messages(room, players, with_offers=True)
        boss_down = modes.is_mode(room.mode) and bool(room.mode_state.get("over"))
    await broadcast(room_id, {"type": "reveal", "index": state["index"],
                              "correct_index": question.correct_index, "counts": counts})
    await broadcast(room_id, board)
    for pid, event in picks:
        await send_to(room_id, pid, event)
    if boss_down:
        await broadcast(room_id, {"type": "mode_feed", "icon": "🏆", "tone": "epic",
                                  "text": "The boss is defeated! Everyone wins!"}, host_only=True)
    if race_over:
        await broadcast(room_id, without_ids(race_over, players))


def mode_messages(room, players, with_offers=False):
    """[(player_id, event)]: each phone's own numbers, and the pick waiting for them after a reveal."""
    if not modes.is_mode(room.mode):
        return []
    out = []
    for p in players:
        hud = modes.hud(room, p)
        if hud:
            out.append((p.id, {"type": "mode_hud", **hud}))
        offer = room.mode_state["m"]["p"].get(p.id, {}).get("offer")
        if with_offers and offer and offer["step"] != "setup":
            out.append((p.id, {"type": "mode_offer", **modes.public_offer(offer)}))
    return out


async def settle_round(room_id):
    """Between questions, called as the host moves on. The caller holds the room lock."""
    with SessionLocal() as db:
        room = db.scalar(select(GameRoom).where(GameRoom.id == room_id).with_for_update())
        if room is None or room.status != "reveal" or not modes.is_mode(room.mode):
            return
        players = {p.id: p for p in players_of(db, room)}
        room.mode_state, to_players, to_host = modes.settle(room, players, room.current_question_index + 1)
        db.commit()
        board = leaderboard_event(room, list(players.values()))
        huds = mode_messages(room, list(players.values()))
    for pid, event in to_players + huds:
        await send_to(room_id, pid, event)
    for event in to_host:
        await broadcast(room_id, event, host_only=True)
    await broadcast(room_id, board, host_only=True)


async def mode_action(websocket, room_id, player_id, choice):
    """A player's pick (or password). Resolved here so a phone can't award itself anything."""
    async with locks[room_id]:
        with SessionLocal() as db:
            room = db.scalar(select(GameRoom).where(GameRoom.id == room_id).with_for_update())
            player = db.get(Player, player_id)
            if room is None or player is None or not modes.is_mode(room.mode) or room.status == "ended":
                return
            offer = room.mode_state["m"]["p"].get(player_id, {}).get("offer")
            # An offer exists from the moment a correct answer lands, so don't let a phone open it before the reveal
            # Self-paced rooms open the pick right after a right answer; Classic-style rooms only after the reveal
            if not offer or (room.status == "lobby" and offer["step"] != "setup"):
                return
            players = {p.id: p for p in players_of(db, room)}
            state, out = modes.act(room, players, player, choice)
            room.mode_state = state
            db.commit()
            board = leaderboard_event(room, list(players.values()))
            huds = mode_messages(room, list(players.values()))
            nick = player.nickname
            playing = room.status == "question"
    for event in out.me:
        await send(websocket, event)
    for pid, events in out.others.items():
        for event in events:
            await send_to(room_id, pid, event)
    for pid, event in huds:
        await send_to(room_id, pid, event)
    for event in out.host:
        await broadcast(room_id, event, host_only=True)
    await broadcast(room_id, board, host_only=True)
    if playing:
        import paced
        await paced.after_pick(room_id, player_id)      # a pick done: their next question comes straight away


async def race_nitro(room_id, player_id, choice):
    """Blitz Racer: between questions, whoever answered right drives for nitro cans."""
    async with locks[room_id]:
        with SessionLocal() as db:
            room = db.scalar(select(GameRoom).where(GameRoom.id == room_id).with_for_update())
            player = db.get(Player, player_id)
            if room is None or player is None or room.status != "reveal" or not isinstance(choice, dict):
                return
            question = questions_of(db, room)[room.current_question_index]
            right = db.scalar(select(AnswerLog.id).where(
                AnswerLog.player_id == player_id, AnswerLog.question_id == question.id,
                AnswerLog.chosen_index == question.correct_index))
            if not right or not use_nitro(room, player, choice.get("nitro"), room.current_question_index):
                return
            players = players_of(db, room)
            race_over = race_over_event(room, players, questions_exhausted=False)
            db.commit()
            board = leaderboard_event(room, players)
        await broadcast(room_id, board)
        if race_over:
            await broadcast(room_id, without_ids(race_over, players))


def without_ids(race_over, players):
    """mode_state is keyed by player id, and an id is the key to play as that player."""
    return {**race_over, "positions": [{"nickname": p.nickname,
                                        "position": race_over["positions"].get(p.id, 0)}
                                       for p in players]}


async def submit_answer(websocket, room_id, player_id, chosen):
    received, received_at = clock(), utcnow()      # taken before waiting for anything
    async with locks[room_id]:
        state = open_questions.get(room_id)
        if state is None:
            return                                  # already revealed: ignore
        elapsed_ms = int((received - state["started"]) * 1000)
        if elapsed_ms > state["limit"] * 1000:
            return                                  # too late
        with SessionLocal() as db:
            room = db.scalar(select(GameRoom).where(GameRoom.id == room_id).with_for_update())
            question = db.get(Question, state["id"])
            player = db.get(Player, player_id)
            if (room.status != "question" or player is None or type(chosen) is not int
                    or not 0 <= chosen < len(question.answers) or not question.answers[chosen]):
                return
            if db.scalar(select(AnswerLog.id).where(AnswerLog.player_id == player_id,
                                                    AnswerLog.question_id == question.id)):
                return                              # already answered: ignore
            points, player.streak = score_answer(question, chosen, elapsed_ms, player.streak)
            was_racing = player.finished_at is None
            correct = question.type != "poll" and chosen == question.correct_index
            apply_mode_effect(room, player, correct, elapsed_ms, question.time_limit_seconds)
            if was_racing and player.finished_at is not None:
                # When the answer arrived, so a tie on one question goes to the faster answer
                player.finished_at = received_at
            if modes.is_mode(room.mode):
                room.mode_state = modes.on_answer(room, player, {p.id: p for p in players_of(db, room)}, correct,
                                                  min(elapsed_ms / (question.time_limit_seconds * 1000), 1), points)
            else:
                player.score += points
            db.add(AnswerLog(room_id=room_id, player_id=player_id, question_id=question.id,
                             chosen_index=chosen, server_elapsed_ms=elapsed_ms,
                             points_awarded=points, answered_at=received_at))
            db.flush()
            players = players_of(db, room)
            answered = db.scalar(select(func.count()).select_from(AnswerLog).where(
                AnswerLog.room_id == room_id, AnswerLog.question_id == question.id))
            race_over = race_over_event(room, players, questions_exhausted=False)
            db.commit()
            board = leaderboard_event(room, players)
            nickname, limit = player.nickname, question.time_limit_seconds
            position = room.mode_state.get("positions", {}).get(player.id, 0)
        # No score or right/wrong yet: that would give the answer away to others
        await send(websocket, {"type": "answer_submitted", "accepted": True})
        await broadcast(room_id, {"type": "answer_count", "answered": answered,
                                  "players": len(players)})
        # During the question only the host's screen sees scores; everyone gets them at reveal
        await broadcast(room_id, board, host_only=True)
        await broadcast(room_id, {"type": "player_answered", "nickname": nickname, "correct": correct,
                                  "used": min(elapsed_ms / (limit * 1000), 1),
                                  "position": position}, host_only=True)
        if race_over:
            await broadcast(room_id, without_ids(race_over, players))
        if answered >= len(players):
            await reveal(room_id)


def snapshot(db, room, player):
    """What a screen needs on connecting, including after a dropped connection."""
    event = {"type": "state", "status": room.status, "mode": room.mode,
             "players": [{"nickname": p.nickname, "avatar": p.avatar, "car": p.car,
                          "connected": p.connected} for p in players_of(db, room)]}
    if player:
        event["you"] = {"nickname": player.nickname, "score": player.score,
                        "streak": player.streak, "car": player.car}
        if modes.is_mode(room.mode):
            event["hud"] = modes.hud(room, player)
            offer = room.mode_state["m"]["p"].get(player.id, {}).get("offer")
            if offer:
                event["offer"] = modes.public_offer(offer)
            if room.mode_state["m"]["p"].get(player.id, {}).get("done"):
                event["done"] = True
    elif modes.is_mode(room.mode) and room.status == "question":
        event["paced"] = True                                   # the host's screen: show the live board
    state = open_questions.get(room.id)
    import paced
    mine = paced.tracks[room.id].get(player.id) if player else None
    if mine and mine["phase"] == "question":
        questions = questions_of(db, room)
        left = max(mine["limit"] - (clock() - mine["started"]), 0)
        event["question"] = question_event(questions[mine["index"]], mine["index"], len(questions), round(left, 1))
    if state:
        questions = questions_of(db, room)
        left = max(state["limit"] - (clock() - state["started"]), 0)
        event["question"] = question_event(questions[state["index"]], state["index"],
                                           len(questions), round(left, 1))
        if player:
            event["answered"] = db.scalar(select(AnswerLog.id).where(
                AnswerLog.player_id == player.id,
                AnswerLog.question_id == state["id"])) is not None
    return event


def set_connected(player_id, connected):
    with SessionLocal() as db:
        player = db.get(Player, player_id)
        if player:
            player.connected = connected
            db.commit()
        return player


@router.websocket("/rooms/{pin}/ws")
async def room_socket(websocket: WebSocket, pin: str):
    await websocket.accept()
    try:
        hello = await asyncio.wait_for(websocket.receive_json(), 10)
        assert hello.get("type") == "auth"
    except Exception:
        return await websocket.close(code=4401)

    player_id = None
    with SessionLocal() as db:
        room = db.scalar(select(GameRoom).where(GameRoom.pin == pin, GameRoom.status != "ended"))
        if room is None:
            return await websocket.close(code=4404)
        if "player_id" in hello:
            player = db.get(Player, str(hello["player_id"]))
            if player is None or player.room_id != room.id:
                return await websocket.close(code=4401)
            player_id = player.id
        else:
            host = host_from_token(db, str(hello.get("token", "")))
            if host is None or host.id != room.host_id:
                return await websocket.close(code=4401)
    room_id = room.id
    self_paced = modes.is_mode(room.mode)

    async with locks[room_id]:
        # A second connection for the same player replaces the first
        replaced = [ws for ws, who in connections[room_id].items() if player_id and who == player_id]
        for old in replaced:
            del connections[room_id][old]
        connections[room_id][websocket] = player_id
        if player_id:
            returning = player_id in seen[room_id]
            seen[room_id].add(player_id)
            player = set_connected(player_id, True)
            if self_paced:
                import paced
                await paced.resume(room_id, player_id)
        with SessionLocal() as db:
            current = db.get(GameRoom, room_id)
            await send(websocket, snapshot(db, current, db.get(Player, player_id) if player_id else None))
        if player_id:
            await broadcast(room_id, {"type": "player_reconnected" if returning else "player_joined",
                                      "nickname": player.nickname, "avatar": player.avatar,
                                      "car": player.car},
                            skip=websocket)
    for old in replaced:
        try:
            await old.close(code=4409)
        except RuntimeError:
            pass

    try:
        while True:
            try:
                message = await websocket.receive_json()
            except (ValueError, KeyError):
                continue                            # not JSON text: ignore it
            if (player_id and isinstance(message, dict)
                    and message.get("type") == "answer_submitted"
                    and connections[room_id].get(websocket) == player_id):
                if self_paced:
                    import paced
                    await paced.submit(websocket, room_id, player_id, message.get("chosen_index"))
                else:
                    await submit_answer(websocket, room_id, player_id, message.get("chosen_index"))
            elif (player_id and isinstance(message, dict) and message.get("type") == "mode_action"
                    and connections[room_id].get(websocket) == player_id):
                if self_paced:
                    await mode_action(websocket, room_id, player_id, message.get("choice"))
                else:
                    await race_nitro(room_id, player_id, message.get("choice"))
    except (WebSocketDisconnect, RuntimeError):
        pass
    finally:
        was_current = connections[room_id].pop(websocket, False)
        if player_id and was_current == player_id:
            player = set_connected(player_id, False)
            if player:
                await broadcast(room_id, {"type": "player_reconnecting",
                                          "nickname": player.nickname})
