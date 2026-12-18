"""Self-paced play, like Blooket and Gimkit, for the eight game modes with chests and mini-games.

Classic stays host-paced (everyone sees the same question). In these modes every player has their own
question: a right answer opens the pick, the pick is made, and the next question arrives straight away
without waiting for the class or the host. The game ends when everyone has finished (or the boss falls,
or the host ends it).

Per-player timers live in this process's memory, like the live game's, so run ONE worker. If the server
restarts, a player's progress is safe (it is in the room's mode_state) and their question restarts when
they reconnect.
"""
import asyncio
from collections import defaultdict

from sqlalchemy import select

import live
import modes
from db import SessionLocal
from models import AnswerLog, GameRoom, Player
from results import archive
from scoring import score_answer

PAUSE_RIGHT = 2.5          # seconds to enjoy the result card before the next question
PAUSE_WRONG = 2.0
PICK_SECONDS = 20          # a pick nobody makes is made for them
PLAY_SECONDS = 90          # the same for a mini-game: long enough to build towers and play the wave
LAND_SECONDS = 4           # reeling the fish in and showing it off
BITE_SECONDS = 3.2         # the line flies, the float bobs, a fish bites, and then the question comes

tracks = defaultdict(dict)  # room_id -> {player_id: {"phase", "qid", "index", "started", "limit", "timer"}}


def is_paced(room):
    return modes.is_mode(room.mode)


def forget(room_id):
    for track in tracks.pop(room_id, {}).values():
        _cancel(track)


def _cancel(track):
    timer = track.get("timer")
    if timer and timer is not asyncio.current_task():
        timer.cancel()


def _track(room_id, player_id, **fields):
    track = tracks[room_id].setdefault(player_id, {})
    _cancel(track)
    track.update(timer=None, **fields)
    return track


def _progress(room, player_id):
    return room.mode_state["m"]["p"].get(player_id, {})


# ---------------------------------------------------------------- opening questions

async def start(room_id):
    """The host pressed Start. The caller holds the room lock."""
    with SessionLocal() as db:
        room = db.get(GameRoom, room_id)
        ids = [p.id for p in live.players_of(db, room)]
        total = len(live.questions_of(db, room))
    await live.broadcast(room_id, {"type": "paced_start", "total": total}, host_only=True)
    for pid in ids:
        await open_next(room_id, pid)


async def open_next(room_id, player_id, notify=True):
    """Give one player their next question, or finish them. The caller holds the room lock."""
    with SessionLocal() as db:
        room = db.scalar(select(GameRoom).where(GameRoom.id == room_id).with_for_update())
        if room is None or room.status != "question":
            return
        questions = live.questions_of(db, room)
        st = _progress(room, player_id)
        index = st.get("qi", 0)
        if index >= len(questions):
            if not st.get("done"):
                ms = _copy(room)
                ms["m"]["p"][player_id]["done"] = True
                room.mode_state = ms
                db.commit()
            player = db.get(Player, player_id)
            event = {"type": "player_finished", "score": player.score}
            board = live.leaderboard_event(room, live.players_of(db, room))
            all_done = all(s.get("done") for s in room.mode_state["m"]["p"].values())
            _track(room_id, player_id, phase="done")
        elif (ms := modes.before_question(room, player_id))["m"]["p"][player_id]["offer"]:
            # Something comes before the question: casting a line, or a late player's password
            room.mode_state = ms
            db.commit()
            offer = ms["m"]["p"][player_id]["offer"]
            event = None
            shown = {"type": "mode_offer", **modes.public_offer(offer)}
            _await_pick(room_id, player_id, offer, opening=offer["step"] == "setup" or offer.get("game") == "cast")
        else:
            question, event, board, all_done = questions[index], None, None, False
            limit = question.time_limit_seconds
            track = _track(room_id, player_id, phase="question", qid=question.id, index=index,
                           started=live.clock(), limit=limit, opening=False)
            track["timer"] = asyncio.create_task(expire(room_id, player_id, question.id, limit))
            shown = live.question_event(question, index, len(questions), limit)
    if event:
        await live.send_to(room_id, player_id, event)
        await live.broadcast(room_id, board, host_only=True)
        if all_done:
            await end_game(room_id)
    elif notify:
        await live.send_to(room_id, player_id, shown)


def _await_pick(room_id, player_id, offer, opening=False):
    """Wait for the player's pick. `opening` means a question follows it rather than the round ending."""
    track = _track(room_id, player_id, phase="offer", opening=opening)
    track["timer"] = asyncio.create_task(pick_expire(room_id, player_id, PLAY_SECONDS if offer["step"] == "play" else PICK_SECONDS))


def _copy(room):
    from copy import deepcopy
    return deepcopy(room.mode_state)


async def resume(room_id, player_id):
    """A player (re)connected mid-game with no open question in memory, e.g. after a restart."""
    with SessionLocal() as db:
        room = db.get(GameRoom, room_id)
        if room is None or room.status != "question" or not is_paced(room):
            return
        st = _progress(room, player_id)
    if st and not st.get("done") and player_id not in tracks[room_id]:
        await open_next(room_id, player_id, notify=False)


# ---------------------------------------------------------------- answering

async def expire(room_id, player_id, question_id, seconds):
    await live.sleep(seconds)
    async with live.locks[room_id]:
        track = tracks[room_id].get(player_id)
        if track and track["phase"] == "question" and track["qid"] == question_id:
            await missed(room_id, player_id)


async def missed(room_id, player_id):
    """Time ran out with no answer. The caller holds the room lock."""
    with SessionLocal() as db:
        room = db.scalar(select(GameRoom).where(GameRoom.id == room_id).with_for_update())
        track = tracks[room_id][player_id]
        question = live.questions_of(db, room)[track["index"]]
        player = db.get(Player, player_id)
        if question.type != "poll":
            player.streak = 0
            players = live.players_of(db, room)
            room.mode_state = modes.on_miss(room, players, [player_id])
            modes._sync(room.mode_state, {p.id: p for p in players})
        db.commit()
        correct_index = question.correct_index
        offer = _progress(room, player_id).get("offer")
        picks = live.mode_messages(room, [player], with_offers=True)
    await live.send_to(room_id, player_id, {"type": "paced_result", "correct": None, "timeout": True,
                                            "correct_index": correct_index, "points": 0})
    for _, event in picks:
        await live.send_to(room_id, player_id, event)
    if offer:
        _await_pick(room_id, player_id, offer)
    else:
        await finish_step(room_id, player_id, PAUSE_WRONG)


async def submit(websocket, room_id, player_id, chosen):
    received = live.clock()
    async with live.locks[room_id]:
        track = tracks[room_id].get(player_id)
        if not track or track["phase"] != "question":
            return
        elapsed_ms = int((received - track["started"]) * 1000)
        if elapsed_ms > track["limit"] * 1000:
            return
        with SessionLocal() as db:
            room = db.scalar(select(GameRoom).where(GameRoom.id == room_id).with_for_update())
            question = live.questions_of(db, room)[track["index"]]
            player = db.get(Player, player_id)
            if (room.status != "question" or player is None or type(chosen) is not int
                    or not 0 <= chosen < len(question.answers) or not question.answers[chosen]):
                return
            points, player.streak = score_answer(question, chosen, elapsed_ms, player.streak)
            correct = question.type == "poll" or chosen == question.correct_index     # a poll has no wrong answer
            players = live.players_of(db, room)
            room.mode_state = modes.on_answer(room, player, {p.id: p for p in players}, correct,
                                              min(elapsed_ms / (question.time_limit_seconds * 1000), 1), points)
            db.add(AnswerLog(room_id=room_id, player_id=player_id, question_id=question.id,
                             chosen_index=chosen, server_elapsed_ms=elapsed_ms, points_awarded=points,
                             answered_at=live.utcnow()))
            db.commit()
            offer, hook = _progress(room, player_id).get("offer"), _progress(room, player_id).get("hook")
            nickname = player.nickname
            correct_index, streak = question.correct_index, player.streak
            board = live.leaderboard_event(room, players)
            picks = live.mode_messages(room, [player], with_offers=True)
        track["phase"] = "offer" if offer else "between"
        _cancel(track)
        await live.send(websocket, {"type": "answer_submitted", "accepted": True})
        await live.send(websocket, {"type": "paced_result", "correct": correct, "correct_index": correct_index,
                                    "points": points, "streak": streak,
                                    **({"fish": hook} if hook and correct else {})})
        for _, event in picks:
            await live.send(websocket, event)
        await live.broadcast(room_id, board, host_only=True)
        if hook and correct and hook.get("rarity") in ("epic", "legendary", "mythic"):
            await live.broadcast(room_id, {"type": "mode_feed", "icon": "🐟", "fish": hook,
                                           "tone": "good" if hook["rarity"] == "epic" else "epic",
                                           "text": f"{nickname} caught a {hook['rarity']} {hook['name']} ({hook['lbs']} lbs)!"},
                                 host_only=True)
        if offer:
            _await_pick(room_id, player_id, offer)
        else:
            await finish_step(room_id, player_id, LAND_SECONDS if hook and correct else PAUSE_WRONG)


async def pick_expire(room_id, player_id, seconds):
    await live.sleep(seconds)
    async with live.locks[room_id]:
        track = tracks[room_id].get(player_id)
        if not track or track["phase"] != "offer":
            return
        if not track["opening"]:
            return await finish_step(room_id, player_id, 0.2)      # settle() makes the pick for them
        with SessionLocal() as db:
            room = db.scalar(select(GameRoom).where(GameRoom.id == room_id).with_for_update())
            player = db.get(Player, player_id)
            offer = _progress(room, player_id).get("offer")
            room.mode_state, out = modes.act(room, {player_id: player}, player, modes.default_pick(offer))
            db.commit()
        for event in out.me:
            await live.send_to(room_id, player_id, event)
        _question_soon(room_id, player_id)


def _question_soon(room_id, player_id):
    track = _track(room_id, player_id, phase="between")
    track["timer"] = asyncio.create_task(advance(room_id, player_id, BITE_SECONDS))


async def after_pick(room_id, player_id):
    """The player made a pick (live.mode_action already applied it and told them)."""
    async with live.locks[room_id]:
        track = tracks[room_id].get(player_id)
        if not track or track["phase"] != "offer":
            return
        with SessionLocal() as db:
            room = db.get(GameRoom, room_id)
            offer = _progress(room, player_id).get("offer")
        _cancel(track)
        if offer:                                            # a hack has more steps
            _await_pick(room_id, player_id, offer)
        elif track["opening"]:
            _question_soon(room_id, player_id)
        else:
            await finish_step(room_id, player_id, PAUSE_RIGHT)


async def finish_step(room_id, player_id, delay):
    """This question is done for the player: round-end effects, then the next question after a pause."""
    with SessionLocal() as db:
        room = db.scalar(select(GameRoom).where(GameRoom.id == room_id).with_for_update())
        if room is None or room.status != "question":
            return
        players = live.players_of(db, room)
        me = next(p for p in players if p.id == player_id)
        ms = _copy(room)
        ms["m"]["p"][player_id]["qi"] += 1
        room.mode_state = ms
        completed = ms["m"]["p"][player_id]["qi"]
        room.mode_state, to_players, to_host = modes.settle(room, {player_id: me}, completed)
        db.commit()
        board = live.leaderboard_event(room, players)
        huds = live.mode_messages(room, [me])
        over = bool(room.mode_state.get("over"))
    for pid, event in to_players + huds:
        await live.send_to(room_id, pid, event)
    for event in to_host:
        await live.broadcast(room_id, event, host_only=True)
    await live.broadcast(room_id, board, host_only=True)
    if over:
        await live.broadcast(room_id, {"type": "mode_feed", "icon": "🏆", "tone": "epic",
                                       "text": "The boss is defeated! Everyone wins!"}, host_only=True)
        return await end_game(room_id)
    track = _track(room_id, player_id, phase="between")
    track["timer"] = asyncio.create_task(advance(room_id, player_id, delay))


async def advance(room_id, player_id, delay):
    await live.sleep(delay)
    async with live.locks[room_id]:
        track = tracks[room_id].get(player_id)
        if track and track["phase"] == "between":
            await open_next(room_id, player_id)


# ---------------------------------------------------------------- the end

async def end_game(room_id):
    """Everyone is done or the boss fell. The caller holds the room lock. (The host ending it goes through
    rooms.end, which archives the same way.)"""
    with SessionLocal() as db:
        room = db.scalar(select(GameRoom).where(GameRoom.id == room_id).with_for_update())
        if room is None or room.status == "ended":
            return
        result_id = archive(db, room)
        room.status = "ended"
        db.commit()
    live.forget(room_id)
    await live.broadcast(room_id, {"type": "game_over", "game_result_id": result_id})
