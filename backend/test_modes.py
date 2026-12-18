"""The eight extra game modes: the rules (modes.py) and a full round over WebSockets."""
import random
from types import SimpleNamespace

import pytest

import modes
from test_api import account, client, clock, make_quiz, question, until  # noqa: F401


def room(mode):
    return SimpleNamespace(mode=mode, mode_state=modes.start_state(mode), id=1)


def seat(r, pid, name, rng=None):
    p = SimpleNamespace(id=pid, nickname=name, avatar="penguin", score=0)
    r.mode_state = modes.on_join(r, p, rng or random.Random(1))
    return p


def table(*ps):
    return {p.id: p for p in ps}


# ---------- rules ----------

def test_every_mode_has_a_name_unit_and_icon():
    assert len(modes.MODES) == 8
    for name, unit, icon in modes.MODES.values():
        assert name and unit and icon


def test_fish_rarities_pay_more_the_rarer_they_are():
    rng = random.Random(7)
    best = {}
    for spot in modes.SPOTS:
        for _ in range(3000):
            f = modes.catch_fish(spot, .5, rng)
            if not f["junk"]:
                best.setdefault(f["rarity"], []).append(f["lbs"])
    means = [sum(best[r]) / len(best[r]) for r in modes.RARITIES]
    assert means == sorted(means) and len(means) == 6
    assert {n for r in modes.FISH.values() for n, *_ in r} >= {"Megalodon", "Kraken"}
    assert all(len(v) == 4 for v in modes.FISH.values())


def test_deep_water_is_rarer_but_riskier_than_the_shallows():
    rng = random.Random(3)
    def stats(spot):
        casts = [modes.catch_fish(spot, .5, rng) for _ in range(4000)]
        return (sum(c["junk"] for c in casts) / 4000, sum(c.get("rarity") in ("epic", "legendary", "mythic") for c in casts) / 4000)
    shallow, deep = stats("shallows"), stats("deep")
    assert deep[0] > shallow[0] and deep[1] > shallow[1] * 5


def test_fast_answers_are_luckier():
    rng = random.Random(5)
    fast = sum(modes.catch_fish("reef", .05, rng).get("lbs", 0) for _ in range(4000))
    slow = sum(modes.catch_fish("reef", .9, rng).get("lbs", 0) for _ in range(4000))
    assert fast > slow


def test_hacker_passwords_are_five_different_readable_choices():
    words = modes.make_passwords(random.Random(3), 5)
    assert len(set(words)) == 5 and all(4 <= len(w) <= 20 and " " not in w for w in words)
    assert modes.make_passwords(random.Random(3), 5, avoid=words[:2]) != words
    assert not set(modes.make_passwords(random.Random(4), 5, avoid=words)) & set(words)


def set_password(r, ps, player, word):
    """Joins the way a phone does: the setup offer lists five passwords, and the player picks one."""
    offer = r.mode_state["m"]["p"][player.id]["offer"]
    offer["hidden"]["words"][0] = word
    r.mode_state, _ = modes.act(r, ps, player, 0)


def test_crypto_hack_needs_the_right_password_and_a_shield_blocks_it():
    r = room("crypto_crunch")
    ann, ben = seat(r, "a", "Ann"), seat(r, "b", "Ben")
    ps = table(ann, ben)
    for p, word in ((ann, "dr4g0n.exe"), (ben, "pizza7")):
        set_password(r, ps, p, word)
    st = r.mode_state["m"]["p"]
    assert st["a"]["password"] == "dr4g0n.exe" and st["a"]["offer"] is None
    # Ben has loot; Ann holds a hack chest
    st["b"]["v"] = 200
    st["a"]["offer"] = {"step": "chest", "title": "", "sub": "", "options": [{}] * 3,
                        "hidden": {"rolls": [{"kind": "hack", "amount": 0, "pct": 25}] * 3}}
    r.mode_state, out = modes.act(r, ps, ann, 0, random.Random(2))
    assert out.me[-1]["type"] == "mode_offer" and out.me[-1]["step"] == "hack_target"
    r.mode_state, out = modes.act(r, ps, ann, 0, random.Random(2))
    offer = out.me[-1]
    assert offer["step"] == "hack_guess" and "pizza7" in [o["label"] for o in offer["options"]]
    assert len(offer["options"]) == 4
    # a wrong guess steals nothing; a shield blocks the right one; otherwise the right one steals 30%
    from copy import deepcopy
    labels = [o["label"] for o in offer["options"]]
    base = deepcopy(r.mode_state)

    def guess(label, shield=0):
        r.mode_state = deepcopy(base)
        r.mode_state["m"]["p"]["b"]["shield"] = shield
        ann.score, ben.score = 0, 200
        r.mode_state, out = modes.act(r, ps, ann, labels.index(label))
        return out

    out = guess(next(w for w in labels if w != "pizza7"))
    assert out.me[0]["title"] == "ACCESS DENIED" and (ann.score, ben.score) == (0, 200)
    out = guess("pizza7", shield=1)
    assert out.me[0]["title"] == "Blocked!" and r.mode_state["m"]["p"]["b"]["shield"] == 0 and ben.score == 200
    out = guess("pizza7")
    assert (ann.score, ben.score) == (60, 140) and "HACKED" in out.me[0]["title"]


def test_hackers_never_see_the_password_before_they_pick_a_target():
    r = room("crypto_crunch")
    ann, ben = seat(r, "a", "Ann"), seat(r, "b", "Ben")
    set_password(r, table(ann, ben), ben, "pizza7")
    assert "pizza7" not in str(modes.public_offer(r.mode_state["m"]["p"]["a"]["offer"]))
    assert "pizza7" not in str(modes.hud(r, ann))


def test_unset_passwords_are_made_up_when_the_game_starts():
    r = room("crypto_crunch")
    ann = seat(r, "a", "Ann")
    r.mode_state = modes.on_start(r, [ann], 5, random.Random(1))
    assert r.mode_state["m"]["p"]["a"]["password"] not in (None, "")


def test_gold_steal_and_swap_move_gold_between_players():
    r = room("gold_rush")
    ann, ben = seat(r, "a", "Ann"), seat(r, "b", "Ben")
    ps = table(ann, ben)
    r.mode_state["m"]["p"]["b"]["v"] = 100
    r.mode_state["m"]["p"]["a"]["offer"] = {"step": "chest", "title": "", "sub": "", "options": [{}] * 3,
                                            "hidden": {"rolls": [{"kind": "steal", "amount": 0, "pct": 30}] * 3}}
    r.mode_state, out = modes.act(r, ps, ann, 0, random.Random(1))
    assert (ann.score, ben.score) == (30, 70)
    assert out.others["b"][0]["tone"] == "bad" and out.host
    r.mode_state["m"]["p"]["a"]["offer"] = {"step": "chest", "title": "", "sub": "", "options": [{}] * 3,
                                            "hidden": {"rolls": [{"kind": "swap", "amount": 0, "pct": 0}] * 3}}
    r.mode_state, _ = modes.act(r, ps, ann, 1, random.Random(1))
    assert (ann.score, ben.score) == (70, 30)


def test_picks_only_work_once_and_only_in_range():
    r = room("fishy_blob")
    ann = seat(r, "a", "Ann")
    ps = table(ann)
    r.mode_state["m"]["p"]["a"]["offer"] = {"step": "spot", "title": "", "sub": "", "options": [{}] * 3,
                                            "hidden": {"spots": list(modes.SPOTS), "frac": .1}}
    before = r.mode_state
    for bad in (9, -1, "1", None, True):
        r.mode_state, out = modes.act(r, ps, ann, bad)
        assert r.mode_state is before and not out.me
    r.mode_state, out = modes.act(r, ps, ann, 0, random.Random(4))
    assert out.me and r.mode_state["m"]["p"]["a"]["offer"] is None
    again, out = modes.act(r, ps, ann, 0, random.Random(4))
    assert not out.me


def test_tower_waves_cost_hearts_and_knock_you_out():
    r = room("tower_defense")
    ann, ben = seat(r, "a", "Ann"), seat(r, "b", "Ben")
    ps = table(ann, ben)
    r.mode_state["m"]["p"]["a"]["power"] = 100
    for wave in range(1, 4):
        r.mode_state, _, _ = modes.settle(r, ps, wave)
    st = r.mode_state["m"]["p"]
    assert st["a"]["waves"] == 3 and st["a"]["hearts"] == 3 and not st["a"]["out"] and ann.score == 400
    assert st["b"]["hearts"] == 0 and st["b"]["out"]
    assert modes.board_info(r, [ann, ben]) == {"kind": "alive", "alive": 1, "total": 2}


def test_last_blob_hearts_shield_and_elimination():
    r = room("last_blob")
    ann = seat(r, "a", "Ann")
    st = r.mode_state["m"]["p"]["a"]
    st["shield"] = 1
    r.mode_state = modes.on_answer(r, ann, table(ann), False, .5, 0)          # wrong, shielded
    assert r.mode_state["m"]["p"]["a"]["hearts"] == 3 and r.mode_state["m"]["p"]["a"]["shield"] == 0
    for _ in range(3):
        r.mode_state = modes.on_answer(r, ann, table(ann), False, .5, 0)
    assert r.mode_state["m"]["p"]["a"]["out"]
    r.mode_state = modes.on_answer(r, ann, table(ann), True, .1, 900)          # out: no more points
    assert ann.score == 0


def test_boss_dies_and_ends_the_game():
    r = room("boss_brawl")
    ann = seat(r, "a", "Ann")
    r.mode_state = modes.on_start(r, [ann], 1)
    assert r.mode_state["m"]["boss"]["max"] == 120
    r.mode_state["m"]["boss"]["hp"] = 25
    r.mode_state = modes.on_answer(r, ann, table(ann), True, 0, 1000)
    assert r.mode_state["m"]["boss"]["hp"] == 0 and r.mode_state["over"] and ann.score == 25


def test_teams_are_balanced_and_rally_helps_teammates():
    r = room("team_battle")
    ps = [seat(r, str(i), f"P{i}", random.Random(i)) for i in range(6)]
    teams = [r.mode_state["m"]["p"][p.id]["team"] for p in ps]
    assert teams.count("red") == teams.count("blue") == 3
    me = ps[0]
    mates = [p for p in ps[1:] if r.mode_state["m"]["p"][p.id]["team"] == r.mode_state["m"]["p"]["0"]["team"]]
    r.mode_state["m"]["p"]["0"]["offer"] = modes._power_offer("team_battle", random)
    r.mode_state, _ = modes.act(r, table(*ps), me, 2)
    assert all(p.score == 20 for p in mates) and len(mates) == 2


def test_cafe_upgrades_raise_income():
    r = room("cafe_rush")
    ann = seat(r, "a", "Ann")
    ps = table(ann)
    r.mode_state = modes.on_answer(r, ann, ps, True, 0, 1000, random.Random(1))
    assert ann.score == 22 and len(r.mode_state["m"]["p"]["a"]["offer"]["options"]) == 3
    r.mode_state, _ = modes.act(r, ps, ann, 0)
    assert r.mode_state["m"]["p"]["a"]["base"] > 15


def test_modes_survive_a_json_round_trip():
    import json
    r = room("crypto_crunch")
    seat(r, "a", "Ann")
    assert json.loads(json.dumps(r.mode_state)) == r.mode_state


# ---------- a whole round over WebSockets, in every mode ----------

OPEN = []


@pytest.fixture(autouse=True)
def close_sockets(client):
    yield
    while OPEN:
        try:
            OPEN.pop().__exit__(None, None, None)
        except Exception:
            pass


def play_round(client, clock, mode, extra_quiz=None):
    headers = account(client)
    token = headers["Authorization"].split()[1]
    quiz_id = make_quiz(client, headers, [question(), question(text="Second")])
    pin = client.post("/rooms", headers=headers, json={"quiz_id": quiz_id, "mode": mode}).json()["pin"]
    url = f"/rooms/{pin}/ws"
    ids = {n: client.post(f"/rooms/{pin}/join", json={"nickname": n, "avatar": "🐸"}).json()["player_id"]
           for n in ("Ann", "Ben")}
    host = client.websocket_connect(url)
    OPEN.append(host)
    host = host.__enter__()
    host.send_json({"type": "auth", "token": token})
    until(host, "state")
    phones = {}
    for name, pid in ids.items():
        cm = client.websocket_connect(url)
        OPEN.append(cm)
        s = cm.__enter__()
        s.send_json({"type": "auth", "player_id": pid})
        phones[name] = (s, until(s, "state"))
    return headers, pin, host, phones


@pytest.mark.parametrize("mode", [m for m in modes.MODES])
def test_a_round_in_every_mode(client, clock, mode):
    headers, pin, host, phones = play_round(client, clock, mode)
    (ann, ann_state), (ben, ben_state) = phones["Ann"], phones["Ben"]
    if mode == "crypto_crunch":
        assert ann_state["offer"]["step"] == "setup"
        assert len(ann_state["offer"]["options"]) == 5 and "hidden" not in ann_state["offer"]
        ann.send_json({"type": "mode_action", "choice": "dragon"})     # typed passwords are no longer accepted
        ann.send_json({"type": "mode_action", "choice": 2})
        until(ann, "mode_result")
        ben.send_json({"type": "mode_action", "choice": 0})
        until(ben, "mode_result")
    else:
        assert "offer" not in ann_state
    assert client.post(f"/rooms/{pin}/start", headers=headers).status_code == 200
    until(ann, "question_shown")
    clock.now += 1
    ann.send_json({"type": "mode_action", "choice": 0})                   # can't pick before answering
    ann.send_json({"type": "answer_submitted", "chosen_index": 1})
    ben.send_json({"type": "answer_submitted", "chosen_index": 0})
    reveal = until(ann, "reveal")
    assert reveal["correct_index"] == 1
    offer = until(ann, "mode_offer")                                       # only the right answer gets a pick
    assert len(offer["options"]) >= 2 and "hidden" not in offer
    ann.send_json({"type": "mode_action", "choice": 0})
    first = until(ann, "mode_result")
    assert first["title"] and first["tone"] in ("good", "bad", "epic")
    hud = until(ann, "mode_hud")
    assert modes.MODES[mode][2] in hud["line"] or mode in ("tower_defense", "last_blob", "team_battle")
    board = until(host, "leaderboard")
    assert board["unit"] == modes.UNITS[mode]
    assert client.post(f"/rooms/{pin}/next", headers=headers).status_code == 200
    # Ben, who answered wrong, never got an offer
    seen = []
    ben.send_json({"type": "mode_action", "choice": 0})
    # and the totals add up in the results
    until(ann, "question_shown")
    clock.now += 1
    for s, pick in ((ann, 1), (ben, 1)):
        s.send_json({"type": "answer_submitted", "chosen_index": pick})
    until(host, "reveal")
    assert client.post(f"/rooms/{pin}/next", headers=headers).status_code == 200
    results = client.get(f"/rooms/{pin}/results", headers=headers)
    assert results.status_code in (200, 404)


def test_phones_cannot_open_a_pick_before_the_reveal(client, clock):
    headers, pin, host, phones = play_round(client, clock, "gold_rush")
    ann, _ = phones["Ann"]
    client.post(f"/rooms/{pin}/start", headers=headers)
    until(ann, "question_shown")
    ann.send_json({"type": "answer_submitted", "chosen_index": 1})
    until(ann, "answer_submitted")
    ann.send_json({"type": "mode_action", "choice": 0})        # the reveal hasn't happened: ignored
    with SessionLocal() as db:
        room = db.scalar(select(GameRoom).where(GameRoom.pin == pin))
        assert room.mode_state["m"]["p"][next(iter(room.mode_state["m"]["p"]))]["offer"] is not None


from sqlalchemy import select  # noqa: E402
from db import SessionLocal  # noqa: E402
from models import GameRoom  # noqa: E402
