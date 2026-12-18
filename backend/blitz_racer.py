"""Blitz Racer rules that don't need a database or web framework."""
import random
from collections import Counter
from datetime import datetime, timezone

CARS = ("Viper", "Bolt", "Tank", "Drifter", "Comet")
MAX_BOOST = 100  # distance for an instant correct answer
FINISH_LINE_DISTANCE = 500  # 5 instant correct answers, or 10 at the deadline


def initial_mode_state(mode):
    """mode_state for a new room."""
    return {"positions": {}} if mode == "blitz_racer" else {}


def assign_car(mode, cars_in_room, rng=random):
    """Car for a joining player, or None outside blitz_racer.

    cars_in_room holds the car of every player already in the room.
    Picks at random among the least-used cars, so nothing repeats until all
    five are taken, and later repeats stay evenly spread.
    """
    if mode != "blitz_racer":
        return None
    used = Counter(cars_in_room)
    fewest = min(used[car] for car in CARS)
    return rng.choice([car for car in CARS if used[car] == fewest])


def boost_distance(server_elapsed_ms, time_limit_seconds):
    """Distance for a CORRECT answer. A wrong answer travels 0: don't call this.

    Same curve as the quiz score: full value when instant, falling in a straight
    line to half at the deadline. server_elapsed_ms must be the server's timing.
    """
    used = min(max(server_elapsed_ms / (time_limit_seconds * 1000), 0), 1)
    return round(MAX_BOOST * (1 - used / 2))


def apply_mode_effect(room, player, correct, server_elapsed_ms, time_limit_seconds):
    """What a scored answer does beyond points. Call right after score_answer.

    Call it for every scored answer, in every mode; the mode check lives here.
    The caller must hold a lock on the room row, or simultaneous answers can
    overwrite each other's distance.
    """
    if room.mode != "blitz_racer" or player.finished_at is not None:
        return
    gain = boost_distance(server_elapsed_ms, time_limit_seconds) if correct else 0
    positions = room.mode_state["positions"]
    key = str(player.id)  # JSON object keys are always strings
    # Assign a new dict: SQLAlchemy doesn't notice a JSON column edited in place
    room.mode_state = {**room.mode_state,
                       "positions": {**positions, key: min(positions.get(key, 0) + gain,
                                                          FINISH_LINE_DISTANCE)}}
    if room.mode_state["positions"][key] == FINISH_LINE_DISTANCE:
        # UTC without a zone, to match the plain "timestamp" column
        player.finished_at = datetime.now(timezone.utc).replace(tzinfo=None)


NITRO_CANS, NITRO_PUSH = 8, 4  # the most cans one drive can collect, and the distance each is worth


def use_nitro(room, player, cans, index):
    """Cans collected on the drive after a right answer. True if the car moved. Once per question.

    `cans` is what the phone says, so it is capped: a perfect drive is worth a third of an instant answer.
    """
    used = room.mode_state.get("nitro", {})
    if (room.mode != "blitz_racer" or player.finished_at is not None or room.mode_state.get("over")
            or type(cans) is not int or cans < 1 or used.get(player.id) == index):
        return False
    positions = room.mode_state["positions"]
    at = min(positions.get(player.id, 0) + min(cans, NITRO_CANS) * NITRO_PUSH, FINISH_LINE_DISTANCE)
    room.mode_state = {**room.mode_state, "positions": {**positions, player.id: at},
                       "nitro": {**used, player.id: index}}
    if at == FINISH_LINE_DISTANCE:
        player.finished_at = datetime.now(timezone.utc).replace(tzinfo=None)
    return True


def race_over_event(room, players, questions_exhausted):
    """The race_over message to broadcast, or None if there's nothing to send.

    questions_exhausted means the LAST question has closed (all answers in, or
    time up), not merely been shown. Returns the event only once per race and
    marks mode_state, so commit before broadcasting.
    """
    if room.mode != "blitz_racer" or room.mode_state.get("over"):
        return None
    # all() is True for an empty list, so an empty room needs its own check
    if players and all(p.finished_at is not None for p in players):
        reason = "all_finished"
    elif questions_exhausted:
        reason = "out_of_questions"
    else:
        return None
    room.mode_state = {**room.mode_state, "over": True}
    return {"type": "race_over", "reason": reason,
            "positions": room.mode_state["positions"]}


def rank_players(room, players):
    """Players in podium order for GET /rooms/{pin}/results. Ties keep their order."""
    if room.mode != "blitz_racer":
        return sorted(players, key=lambda p: p.score, reverse=True)
    positions = room.mode_state.get("positions", {})

    def race_order(p):
        if p.finished_at is not None:
            return (0, p.finished_at)  # finishers first, earliest first
        return (1, -positions.get(str(p.id), 0))  # then furthest travelled

    return sorted(players, key=race_order)
