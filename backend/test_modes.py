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
            f = modes.catch_fish(spot, rng)
            if not f["junk"]:
                best.setdefault(f["rarity"], []).append(f["lbs"])
    means = [sum(best[r]) / len(best[r]) for r in modes.RARITIES]
    assert means == sorted(means) and len(means) == 6
    assert {n for r in modes.FISH.values() for n, *_ in r} >= {"Megalodon", "Kraken"}
    assert all(len(v) == 4 for v in modes.FISH.values())


def test_deep_water_is_rarer_but_riskier_than_the_shallows():
    rng = random.Random(3)
    def stats(spot):
        casts = [modes.catch_fish(spot, rng) for _ in range(4000)]
        return (sum(c["junk"] for c in casts) / 4000, sum(c.get("rarity") in ("epic", "legendary", "mythic") for c in casts) / 4000)
    shallow, deep = stats("shallows"), stats("deep")
    assert deep[0] > shallow[0] and deep[1] > shallow[1] * 5


def play(r, ps, player, choice, rng=None):
    r.mode_state, out = modes.act(r, ps, player, choice, rng or random.Random(1))
    return out


def test_fishing_casts_first_and_only_a_right_answer_lands_the_fish():
    r = room("fishy_blob")
    ann = seat(r, "a", "Ann")
    ps, st = table(ann), lambda: r.mode_state["m"]["p"]["a"]
    r.mode_state = modes.before_question(r, "a")
    assert st()["offer"]["game"] == "cast"
    out = play(r, ps, ann, {"power": 99}, random.Random(4))
    assert out.me[0]["type"] == "hooked" and set(out.me[0]) == {"type", "size"}       # the species stays secret
    assert modes.before_question(r, "a") == r.mode_state                              # one fish at a time
    lbs = st()["hook"]["lbs"]
    r.mode_state = modes.on_answer(r, ann, ps, False, .1, 0)
    assert ann.score == 0
    r.mode_state = modes.on_answer(r, ann, ps, True, .1, 900)                         # quick answers land heavier fish
    assert st()["v"] >= lbs and st()["catches"] == 1
    r.mode_state, _, _ = modes.settle(r, ps, 1)
    assert st()["hook"] is None
    assert [modes.spot_for(p) for p in (0, 50, 100)] == ["shallows", "reef", "deep"]


def test_play_reports_are_capped_and_junk_is_ignored():
    for mode, best, most in (("boss_brawl", {"hits": 10 ** 9}, 20 + modes.BOSS_HITS),
                             ("last_blob", {"stars": 10 ** 9, "power": True}, 25 * modes.BLOB_STARS),
                             ("team_battle", {"tags": 10 ** 9, "oops": -5}, 20 * modes.TEAM_TAGS),
                             ("cafe_rush", {"served": 10 ** 9, "fast": 10 ** 9}, 7 * 10 + 7 * 2)):
        for choice, want in ((best, most), ({}, 0), ({"hits": "9", "stars": None, "tags": True, "served": 1.5, "buy": []}, 0)):
            r = room(mode)
            ann = seat(r, "a", "Ann")
            ps = table(ann)
            r.mode_state = modes.on_start(r, [ann], 10)
            r.mode_state = modes.on_answer(r, ann, ps, True, 0, 0)
            base = 20 if mode == "boss_brawl" else 0
            for wrong_type in (0, "1", None, [1]):
                assert not play(r, ps, ann, wrong_type).me
            assert play(r, ps, ann, choice).me
            assert ann.score == (want if choice is best else base), mode
            assert not play(r, ps, ann, best).me                                      # only once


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
    assert out.me[0]["title"] == "BLOCKED" and r.mode_state["m"]["p"]["b"]["shield"] == 0 and ben.score == 200
    out = guess("pizza7")
    assert (ann.score, ben.score) == (60, 140) and "HACKED" in out.me[0]["title"]


def guess_offer(words, tries):
    return {"step": "hack_guess", "title": "", "sub": "", "options": [{"label": w} for w in words],
            "hidden": {"target": "b", "words": words, "tries": tries}}


def test_a_hack_gives_two_tries_and_three_misses_get_you_traced():
    r = room("crypto_crunch")
    ann, ben = seat(r, "a", "Ann"), seat(r, "b", "Ben")
    ps = table(ann, ben)
    set_password(r, ps, ann, "x_a")
    set_password(r, ps, ben, "pizza7")
    me, target = r.mode_state["m"]["p"]["a"], r.mode_state["m"]["p"]["b"]
    target["v"] = 100
    me["v"] = 80
    me["offer"] = guess_offer(["wrong1", "wrong2", "pizza7"], 2)
    r.mode_state, out = modes.act(r, ps, ann, 0)                       # first miss: crossed out, one try left
    me = r.mode_state["m"]["p"]["a"]
    assert me["trace"] == 1 and me["offer"]["hidden"]["tries"] == 1
    assert [o["label"] for o in out.me[-1]["options"]] == ["wrong2", "pizza7"]
    r.mode_state, out = modes.act(r, ps, ann, 0)                       # second miss: over, TRACE 2
    me = r.mode_state["m"]["p"]["a"]
    assert me["trace"] == 2 and me["offer"] is None and out.me[0]["title"] == "ACCESS DENIED"
    me["offer"] = guess_offer(["wrong1", "pizza7"], 1)                 # the third miss in a row: traced and fined
    r.mode_state, out = modes.act(r, ps, ann, 0)
    me = r.mode_state["m"]["p"]["a"]
    assert me["trace"] == 0 and me["v"] == 60 and out.me[0]["title"].startswith("TRACED")
    me["offer"] = guess_offer(["wrong1", "pizza7"], 2)                 # a success clears the heat
    me["trace"] = 2
    r.mode_state, _ = modes.act(r, ps, ann, 1)
    assert r.mode_state["m"]["p"]["a"]["trace"] == 0 and r.mode_state["m"]["p"]["a"]["v"] == 60 + 30


def test_multiplier_and_fixed_chests():
    for mode in ("crypto_crunch", "gold_rush"):
        r = room(mode)
        ann = seat(r, "a", "Ann")
        ps = table(ann)
        results = {}
        for kind, amount, wallet in (("fixed", 50, 10), ("x2", 0, 100), ("x3", 0, 100), ("x3", 0, 0), ("x3", 0, 900)):
            st = r.mode_state["m"]["p"]["a"]
            st["v"], st["offer"] = wallet, {"step": "chest", "title": "", "sub": "", "options": [{}] * 3,
                                            "hidden": {"rolls": [{"kind": kind, "amount": amount, "pct": 20}] * 3}}
            r.mode_state, out = modes.act(r, ps, ann, 0)
            results[(kind, wallet)] = (r.mode_state["m"]["p"]["a"]["v"], out.me[0]["title"])
        assert results[("fixed", 10)][0] == 60
        assert results[("x2", 100)][0] == 200 and results[("x2", 100)][1].startswith("DOUBLE")
        assert results[("x3", 100)][0] == 300 and results[("x3", 100)][1].startswith("TRIPLE")
        assert results[("x3", 0)][0] == 80                                  # an empty wallet still gets a prize
        assert results[("x3", 900)][0] == 900 + 1000                        # capped at +1000


def test_every_chest_roll_is_a_known_kind():
    for mode in ("crypto_crunch", "gold_rush"):
        kinds = {modes._roll(mode, random.Random(i))["kind"] for i in range(600)}
        assert {"fixed", "x2", "x3"} <= kinds and "coin" in kinds


def test_firewalls_stack_and_mining_rigs_pay_every_round():
    r = room("crypto_crunch")
    ann = seat(r, "a", "Ann")
    ps = table(ann)
    st = r.mode_state["m"]["p"]["a"]
    for kind in ("shield", "shield", "shield", "rig", "rig"):
        st["offer"] = {"step": "chest", "title": "", "sub": "", "options": [{}] * 3,
                       "hidden": {"rolls": [{"kind": kind, "amount": 0, "pct": 20}] * 3}}
        r.mode_state, _ = modes.act(r, ps, ann, 0)
        st = r.mode_state["m"]["p"]["a"]
    assert st["shield"] == 2 and st["rigs"] == 2                       # firewalls stop at 2
    r.mode_state, to_players, _ = modes.settle(r, ps, 1)
    assert r.mode_state["m"]["p"]["a"]["v"] == 20 and to_players[0][1]["title"] == "RIGS +20"
    assert "▣x2" in modes.hud(r, ann)["line"] and "⚙x2" in modes.hud(r, ann)["line"]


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
    r = room("gold_rush")
    ann = seat(r, "a", "Ann")
    ps = table(ann)
    r.mode_state["m"]["p"]["a"]["offer"] = {"step": "chest", "title": "", "sub": "", "options": [{}] * 3,
                                            "hidden": {"rolls": [{"kind": "coin", "amount": 9, "pct": 0}] * 3}}
    before = r.mode_state
    for bad in (9, -1, "1", None, True):
        r.mode_state, out = modes.act(r, ps, ann, bad)
        assert r.mode_state is before and not out.me
    r.mode_state, out = modes.act(r, ps, ann, 0, random.Random(4))
    assert out.me and r.mode_state["m"]["p"]["a"]["offer"] is None
    again, out = modes.act(r, ps, ann, 0, random.Random(4))
    assert not out.me


def test_towers_cost_coins_and_leaks_cost_hearts():
    r = room("tower_defense")
    ann, ben = seat(r, "a", "Ann"), seat(r, "b", "Ben")
    ps, st = table(ann, ben), r.mode_state["m"]["p"]
    r.mode_state = modes.on_answer(r, ann, ps, True, 0, 900)                          # 80 to start + 80
    play(r, ps, ann, {"builds": [[0, "archer"], [0, "archer"], [0, "mage"], [1, "mage"], [99, "archer"], "x", [2, "nope"]],
                      "leaked": 0})
    st = r.mode_state["m"]["p"]
    assert st["a"]["grid"] == {"0": ["archer", 2]} and st["a"]["coins"] == 80         # no mixing, no going into debt
    assert ann.score == 10 * 6 + 50 and st["a"]["hearts"] == 3 and st["a"]["waves"] == 1
    for _ in range(3):                                                                # Ben has no towers, whatever his phone says
        r.mode_state = modes.on_miss(r, [ann, ben], ["b"])
        play(r, ps, ben, {"leaked": 0})
    st = r.mode_state["m"]["p"]
    assert st["b"]["out"] and st["b"]["hearts"] == 0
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
    r.mode_state["m"]["boss"]["hp"] = 20
    r.mode_state = modes.on_answer(r, ann, table(ann), True, 0, 1000)
    assert r.mode_state["m"]["boss"]["hp"] == 0 and r.mode_state["over"] and ann.score == 20


def test_teams_are_balanced_and_tag_shows_who_is_who():
    r = room("team_battle")
    ps = [seat(r, str(i), f"P{i}", random.Random(i)) for i in range(6)]
    team = {p.nickname: r.mode_state["m"]["p"][p.id]["team"] for p in ps}
    assert list(team.values()).count("red") == 3
    r.mode_state = modes.on_answer(r, ps[0], table(*ps), True, .5, 700)
    data = r.mode_state["m"]["p"]["0"]["offer"]["data"]
    assert {team[x["name"]] for x in data["rivals"]} == {"red", "blue"} - {team["P0"]}
    assert {team[x["name"]] for x in data["mates"]} == {team["P0"]} and len(data["mates"]) == 2
    play(r, table(*ps), ps[0], {"tags": 5, "oops": 2})
    assert ps[0].score == 700 + 60


def test_cafe_upgrades_cost_cash_and_raise_income():
    r = room("cafe_rush")
    ann = seat(r, "a", "Ann")
    ps = table(ann)
    r.mode_state["m"]["total"] = 9
    r.mode_state = modes.on_answer(r, ann, ps, True, .9, 1000)
    play(r, ps, ann, {"buy": "menu", "served": 5})                                    # can't afford it yet
    assert ann.score == 50
    r.mode_state = modes.on_answer(r, ann, ps, True, .9, 1000)
    play(r, ps, ann, {"buy": "menu", "served": 5, "fast": 1})
    assert ann.score == 50 - 30 + 5 * 14 + 2 and r.mode_state["m"]["p"]["a"]["up"]["menu"] == 1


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


@pytest.fixture(autouse=True)
def quick_pauses(monkeypatch):
    import paced
    monkeypatch.setattr(paced, "PAUSE_RIGHT", .05)
    monkeypatch.setattr(paced, "PAUSE_WRONG", .05)
    monkeypatch.setattr(paced, "LAND_SECONDS", .05)
    monkeypatch.setattr(paced, "BITE_SECONDS", .05)


def pick(sock, offer):
    sock.send_json({"type": "mode_action", "choice": {"power": 90} if offer["step"] == "play" else 0})


def resolve(sock):
    """Reads events until the next question arrives, making any pick that is offered along the way."""
    for _ in range(30):
        event = sock.receive_json()
        if event["type"] == "mode_offer":
            pick(sock, event)
        if event["type"] == "question_shown":
            return event
    raise AssertionError("no next question")


@pytest.mark.parametrize("mode", [m for m in modes.MODES])
def test_self_paced_game_in_every_mode(client, clock, mode):
    """Right answer, pick, and the next question comes by itself: nobody waits for the class or the host."""
    headers, pin, host, phones = play_round(client, clock, mode)
    (ann, ann_state), (ben, ben_state) = phones["Ann"], phones["Ben"]
    if mode == "crypto_crunch":
        assert ann_state["offer"]["step"] == "setup"
        assert len(ann_state["offer"]["options"]) == 5 and "hidden" not in ann_state["offer"]
        ann.send_json({"type": "mode_action", "choice": "dragon"})     # typed passwords are not accepted
        ann.send_json({"type": "mode_action", "choice": 2})
        until(ann, "mode_result")
        ben.send_json({"type": "mode_action", "choice": 0})
        until(ben, "mode_result")
    else:
        assert "offer" not in ann_state
    assert client.post(f"/rooms/{pin}/start", headers=headers).status_code == 200
    assert until(host, "paced_start")["total"] == 2
    assert resolve(ann)["index"] == 0 and resolve(ben)["index"] == 0      # (in Fishy Blob, after a cast)
    clock.now += 1
    ann.send_json({"type": "mode_action", "choice": 0})                   # nothing to pick before answering
    ann.send_json({"type": "answer_submitted", "chosen_index": 1})
    result = until(ann, "paced_result")                                   # told at once, no reveal to wait for
    assert result["correct"] is True and result["correct_index"] == 1 and result["points"] > 0
    if mode == "fishy_blob":
        assert result["fish"]["lbs"] > 0
    else:
        offer = until(ann, "mode_offer")
        assert "hidden" not in offer and (offer.get("game") if offer["step"] == "play" else len(offer["options"]) == 3)
        pick(ann, offer)
    assert resolve(ann)["index"] == 1                                     # Ann moves on while Ben hasn't answered
    ben.send_json({"type": "answer_submitted", "chosen_index": 0})
    assert until(ben, "paced_result")["correct"] is False
    assert resolve(ben)["index"] == 1                                     # a wrong answer moves on too, no offer
    board = until(host, "leaderboard")
    assert board["unit"] == modes.UNITS[mode]
    assert client.post(f"/rooms/{pin}/next", headers=headers).status_code == 409   # the host doesn't drive these
    clock.now += 1
    ann.send_json({"type": "answer_submitted", "chosen_index": 1})
    ben.send_json({"type": "answer_submitted", "chosen_index": 1})
    for sock in (ann, ben):
        for _ in range(30):                                               # picks, then the finish line
            event = sock.receive_json()
            if event["type"] == "mode_offer":
                pick(sock, event)
            if event["type"] in ("player_finished", "game_over"):      # the boss can fall before the last question
                break
        else:
            raise AssertionError("never finished")
    over = until(host, "game_over")                                       # everyone done: the game ends by itself
    results = client.get(f"/rooms/{pin}/results", headers=headers)
    assert results.status_code == 200 and results.json()["game_result_id"] == over["game_result_id"]
    assert len(results.json()["leaderboard"]) == 2
    if mode != "boss_brawl":                                              # (the boss can fall before the last question)
        assert all(row["scored"] == 2 for row in results.json()["leaderboard"])


def test_the_host_can_end_a_self_paced_game_early_and_late_players_can_join(client, clock):
    headers, pin, host, phones = play_round(client, clock, "gold_rush")
    ann, _ = phones["Ann"]
    client.post(f"/rooms/{pin}/start", headers=headers)
    until(ann, "question_shown")
    late = client.post(f"/rooms/{pin}/join", json={"nickname": "Cy", "avatar": "🐸"})
    assert late.status_code == 201                                        # Blooket-style: join any time
    end = client.post(f"/rooms/{pin}/end", headers=headers)
    assert end.status_code == 200 and end.json()["game_result_id"]
    assert until(ann, "game_over")


@pytest.mark.parametrize("mode", ["gold_rush", "cafe_rush", "fishy_blob", "tower_defense"])
def test_a_pick_nobody_makes_is_made_for_them_and_play_goes_on(client, clock, monkeypatch, mode):
    import paced
    monkeypatch.setattr(paced, "PICK_SECONDS", .1)
    monkeypatch.setattr(paced, "PLAY_SECONDS", .1)
    headers, pin, host, phones = play_round(client, clock, mode)
    ann, _ = phones["Ann"]
    client.post(f"/rooms/{pin}/start", headers=headers)
    until(ann, "question_shown")                                          # never cast: the line is thrown for them
    clock.now += 1
    ann.send_json({"type": "answer_submitted", "chosen_index": 1})
    assert until(ann, "question_shown")["index"] == 1                     # never picked: auto-picked, next question


def test_racers_earn_nitro_once_and_only_after_a_right_answer(client, clock):
    headers, pin, host, phones = play_round(client, clock, "blitz_racer")
    (ann, _), (ben, _) = phones["Ann"], phones["Ben"]
    client.post(f"/rooms/{pin}/start", headers=headers)
    until(ann, "question_shown"), until(ben, "question_shown")
    ann.send_json({"type": "mode_action", "choice": {"nitro": 8}})        # before the reveal: ignored
    ann.send_json({"type": "answer_submitted", "chosen_index": 1})
    ben.send_json({"type": "answer_submitted", "chosen_index": 0})
    until(ann, "reveal"), until(ann, "leaderboard")
    ben.send_json({"type": "mode_action", "choice": {"nitro": 8}})        # wrong answer: no nitro
    ann.send_json({"type": "mode_action", "choice": {"nitro": 999}})
    at = {p["nickname"]: p["position"] for p in until(ann, "leaderboard")["players"]}
    assert at == {"Ann": 132, "Ben": 0}
    ann.send_json({"type": "mode_action", "choice": {"nitro": 8}})        # once per question
    client.post(f"/rooms/{pin}/next", headers=headers)
    until(ann, "question_shown")
    ann.send_json({"type": "answer_submitted", "chosen_index": 0})
    ben.send_json({"type": "answer_submitted", "chosen_index": 0})
    until(ann, "reveal")
    assert {p["nickname"]: p["position"] for p in until(ann, "leaderboard")["players"]}["Ann"] == 132
