"""Rules for the eight extra game modes. No database or web framework in here.

Every mode works the same way:
  * a question is answered as usual (the quiz still checks the answer and the clock);
  * after the reveal, a player who answered CORRECTLY is offered a choice (a chest, a fishing spot,
    a tower...). Their pick is resolved here, on the server, so a phone can't award itself anything;
  * player.score always holds the mode's own number (crypto, pounds of fish, gold...), so the
    leaderboard, podium, results and coins all keep working without knowing about modes.

State lives in room.mode_state (JSON). Every function takes a state, works on a copy and hands back a
new one, because SQLAlchemy doesn't notice a JSON column that was edited in place.
"""
import random
from copy import deepcopy

# id: (name, unit shown next to scores, icon)
MODES = {
    "crypto_crunch": ("Crypto Crunch", "crypto", "₿"),
    "fishy_blob": ("Fishy Blob", "lbs", "🎣"),
    "gold_rush": ("Gold Rush", "gold", "🏴‍☠️"),
    "tower_defense": ("Tower Defense", "defense", "🏰"),
    "cafe_rush": ("Cafe Rush", "$", "☕"),
    "boss_brawl": ("Boss Brawl", "damage", "🐲"),
    "last_blob": ("Last Blob Standing", "pts", "🫧"),
    "team_battle": ("Team Battle", "pts", "⚔️"),
}
UNITS = {mode: info[1] for mode, info in MODES.items()}


def is_mode(mode):
    return mode in MODES


# ---------------------------------------------------------------- fish

RARITIES = ("common", "uncommon", "rare", "epic", "legendary", "mythic")
POUNDS = {"common": (1, 5), "uncommon": (5, 15), "rare": (15, 40), "epic": (40, 100),
          "legendary": (100, 300), "mythic": (300, 900)}
# name, art kind, colour. The phone draws each one from these three things.
FISH = {
    "common": [("Minnow", "fish", "#93C5FD"), ("Sardine", "fish", "#CBD5E1"),
               ("Goldfish", "fish", "#FB923C"), ("Guppy", "fish", "#F472B6")],
    "uncommon": [("Clownfish", "fish", "#F97316"), ("Pufferfish", "puffer", "#FDE047"),
                 ("Bass", "fish", "#4ADE80"), ("Jellyfish", "jelly", "#F9A8D4")],
    "rare": [("Swordfish", "fish", "#60A5FA"), ("Electric Eel", "eel", "#FACC15"),
             ("Manta Ray", "ray", "#38BDF8"), ("Anglerfish", "angler", "#7C3AED")],
    "epic": [("Hammerhead", "shark", "#94A3B8"), ("Octopus", "octo", "#F43F5E"),
             ("Narwhal", "whale", "#A5B4FC"), ("Lionfish", "fish", "#EF4444")],
    "legendary": [("Great White", "shark", "#E2E8F0"), ("Golden Koi", "fish", "#FBBF24"),
                  ("Orca", "whale", "#334155"), ("Sea Dragon", "eel", "#10B981")],
    "mythic": [("Megalodon", "shark", "#475569"), ("Kraken", "octo", "#7C3AED"),
               ("Leviathan", "eel", "#0EA5E9"), ("Cosmic Whale", "whale", "#A855F7")],
}
# Odds (out of 100) of each rarity at each fishing spot, and the chance of hooking junk
SPOTS = {
    "shallows": ("Shallows", "🏖️", "Safe and steady", [70, 24, 5, .9, .1, 0], 0),
    "reef": ("Coral Reef", "🪸", "Good odds", [45, 28, 16, 8, 2.5, .5], .08),
    "deep": ("Deep Sea", "🌊", "Risky, huge prizes", [20, 22, 22, 20, 12, 4], .25),
}
JUNK = [("Old Boot", "👢"), ("Soggy Sock", "🧦"), ("Rusty Can", "🥫"), ("Seaweed", "🌿")]


def catch_fish(spot, frac, rng):
    """One cast. frac is how much of the time the answer took (0 = instant): quick answers get lucky."""
    name, _, _, odds, junk = SPOTS[spot]
    if rng.random() < junk:
        item = rng.choice(JUNK)
        return {"junk": True, "name": item[0], "icon": item[1], "lbs": 0}
    luck = 1.6 if frac < .3 else 1.25 if frac < .6 else 1
    weights = [w * (luck if i >= 2 else 1) for i, w in enumerate(odds)]
    rarity = rng.choices(RARITIES, weights)[0]
    fish_name, kind, colour = rng.choice(FISH[rarity])
    low, high = POUNDS[rarity]
    lbs = round(rng.uniform(low, high) * (1.1 if frac < .3 else 1), 1)
    return {"junk": False, "name": fish_name, "kind": kind, "colour": colour, "rarity": rarity, "lbs": lbs}


# ---------------------------------------------------------------- choices

HACK_WORDS = ["root", "ghost", "cipher", "matrix", "neon", "viper", "glitch", "quantum", "shadow", "rogue", "packet",
              "daemon", "kernel", "proxy", "byte", "trojan", "zero", "phantom", "cobra", "laser", "pixel", "nova",
              "spectre", "binary", "null", "void", "firewall", "botnet", "pwn", "sudo", "stack", "cache", "ninja"]
HEX_WORDS = ["DEADBEEF", "C0FFEE", "BADC0DE", "FACADE", "B16B00B5", "D15EA5E", "CAFEBABE", "FEEDFACE", "1337C0DE",
             "DEADC0DE", "BAADF00D", "0DDBA11"]
LEET = str.maketrans("aeiost", "431057")


def _leet(word, rng):
    """'viper' -> 'v1p3r', but only some letters so it stays readable."""
    return "".join(c.translate(LEET) if rng.random() < .6 else c for c in word)


def make_passwords(rng, count, avoid=()):
    """Hacker-style passwords like v1p3r_byt3, 0xDEADC0DE, r00t.exe or sudo_gh0st@1337. All different."""
    made = []
    for _ in range(count * 40):
        if len(made) == count:
            break
        a, b = rng.sample(HACK_WORDS, 2)
        style = rng.randrange(6)
        if style == 0:
            word = f"{_leet(a, rng)}_{_leet(b, rng)}"
        elif style == 1:
            word = "0x" + rng.choice(HEX_WORDS)
        elif style == 2:
            word = f"{_leet(a, rng)}.{rng.choice(['exe', 'sh', 'bin', 'py', 'dll'])}"
        elif style == 3:
            word = f"sudo_{_leet(a, rng)}"
        elif style == 4:
            word = f"{_leet(a, rng)}@{rng.choice([1337, 404, 1984, 31337, 9000, 2077])}"
        else:
            word = f"{rng.choice(['x', 'z', 'n', 'k'])}_{_leet(a, rng)}{rng.randrange(10, 100)}"
        if word not in made and word not in avoid:
            made.append(word)
    return made
TOWERS = [("Archer", "🏹", 8), ("Cannon", "💣", 14), ("Mage", "🔮", 11), ("Frost Tower", "❄️", 9),
          ("Spike Trap", "🪤", 7), ("Dragon Nest", "🐉", 20), ("Barracks", "🛡️", 10)]
UPGRADES = [("Espresso Machine", "☕", 10), ("Pastry Case", "🥐", 14), ("Tip Jar", "🫙", 8),
            ("Neon Sign", "🪧", 7), ("Hire a Barista", "🧑‍🍳", 18), ("Delivery Bike", "🛵", 22)]
BOSS_MOVES = [("quick", "⚔️", "Quick Slash", "+12 damage, always hits"),
              ("fire", "🔥", "Fireball", "Half the time +34 damage"),
              ("rally", "📣", "Team Rally", "+6 damage to you and everyone else")]
BLOB_POWERS = [("heal", "💖", "Heal", "Get a heart back"), ("shield", "🛡️", "Shield", "Block your next mistake"),
               ("double", "✨", "Double", "Next correct answer counts twice")]
TEAM_POWERS = [("double", "✨", "Double", "Your next correct answer counts twice"),
               ("bank", "💰", "Bonus", "+50 points right now"),
               ("rally", "🤝", "Rally", "+20 points to every teammate")]
TEAMS = {"red": "🔴 Red", "blue": "🔵 Blue"}


# ---------------------------------------------------------------- state

def start_state(mode):
    return {"m": {"p": {}}} if is_mode(mode) else {}


def _pstate(mode, ms, rng):
    p = {"v": 0, "offer": None, "out": False, "qi": 0, "done": False}   # qi: questions finished (self-paced play)
    if mode == "crypto_crunch":
        p.update(password=None, shield=0, trace=0, rigs=0)
    elif mode == "fishy_blob":
        p.update(catches=0, best=None)
    elif mode == "gold_rush":
        p.update(double=0)
    elif mode == "tower_defense":
        p.update(power=0, waves=0, hearts=3, towers=0)
    elif mode == "cafe_rush":
        p.update(base=15, served=0)
    elif mode == "boss_brawl":
        p.update(hits=0)
    elif mode == "last_blob":
        p.update(hearts=3, shield=0, double=0)
    elif mode == "team_battle":
        counts = {t: sum(1 for q in ms["m"]["p"].values() if q.get("team") == t) for t in TEAMS}
        p.update(team=min(TEAMS, key=lambda t: (counts[t], rng.random())), double=0)
    return p


def on_join(room, player, rng=random):
    """New state for a player who just joined (lobby only)."""
    ms = deepcopy(room.mode_state)
    ms["m"]["p"][player.id] = _pstate(room.mode, ms, rng)
    if room.mode == "crypto_crunch":
        taken = [q["password"] for q in ms["m"]["p"].values() if q.get("password")]
        ms["m"]["p"][player.id]["offer"] = _setup_offer(rng, taken)
    return ms


def _setup_offer(rng, taken=()):
    words = make_passwords(rng, 5, taken)
    return {"step": "setup", "title": "> SET PASSWORD", "sub": "Hackers will try to crack you. Pick the passphrase "
            "you'll defend. Keep it secret!",
            "options": [{"icon": "🔑", "label": w, "sub": f"strength {rng.choice(['▮▮▮▮▯', '▮▮▮▮▮', '▮▮▮▯▯'])}"} for w in words],
            "hidden": {"words": words}}


def on_start(room, players, question_count, rng=random):
    """Called once when the host presses Start."""
    ms = deepcopy(room.mode_state)
    for p in players:
        st = ms["m"]["p"].setdefault(p.id, _pstate(room.mode, ms, rng))
        if room.mode == "crypto_crunch" and not st["password"]:
            st["password"], st["offer"] = make_passwords(rng, 1)[0], None
    ms["m"]["total"] = question_count
    if room.mode == "boss_brawl":
        top = max(120, round(24 * len(players) * question_count))
        ms["m"]["boss"] = {"hp": top, "max": top}
    return ms


def _sync(ms, players):
    for pid, st in ms["m"]["p"].items():
        if pid in players:
            players[pid].score = max(0, int(st["v"]))


def _hearts(n):
    return "❤️" * n + "🖤" * (3 - n) if n <= 3 else "❤️" * n


def hud(room, player):
    """What a phone shows about itself."""
    st = room.mode_state["m"]["p"].get(player.id)
    if st is None:
        return None
    name, unit, icon = MODES[room.mode]
    bits = [f"{icon} {int(st['v']):,} {unit}"]
    mode = room.mode
    if mode == "crypto_crunch":
        if st["shield"]:
            bits.append(f"▣x{st['shield']}")
        if st["rigs"]:
            bits.append(f"⚙x{st['rigs']}")
        if st["trace"]:
            bits.append("TRACE " + "▮" * st["trace"] + "▯" * (3 - st["trace"]))
    if mode == "tower_defense":
        bits = [f"🏰 {st['power']} power", _hearts(st["hearts"])]
    if mode == "last_blob":
        bits.append(_hearts(st["hearts"]) + (" 🛡️" if st["shield"] else "") + (" ✨" if st["double"] else ""))
    if mode == "team_battle":
        bits.append(TEAMS[st["team"]] + (" ✨" if st["double"] else ""))
    if mode == "gold_rush" and st["double"]:
        bits.append("✨ x2")
    if st["out"]:
        bits.append("👻 Out (keep answering for fun!)")
    return {"line": "  ·  ".join(bits), "out": st["out"], "name": name, "mode": room.mode}


def extra(room, player_id):
    """A short tag shown beside a player's name on the host screen."""
    st = room.mode_state.get("m", {}).get("p", {}).get(player_id)
    if st is None:
        return ""
    bits = []
    if room.mode in ("tower_defense", "last_blob"):
        bits.append("👻" if st["out"] else _hearts(st["hearts"]))
    if room.mode == "team_battle":
        bits.append(TEAMS[st["team"]])
    total = room.mode_state["m"].get("total")
    if total:                                      # self-paced: how far along each player is
        bits.append("🏁" if st.get("done") else f"{min(st.get('qi', 0) + 1, total)}/{total}")
    return " ".join(bits)


def board_info(room, players):
    """Extra facts for the host's leaderboard: the boss, the team totals, who is still standing."""
    ms = room.mode_state.get("m")
    if not ms:
        return None
    if room.mode == "boss_brawl" and "boss" in ms:
        return {"kind": "boss", **ms["boss"]}
    if room.mode == "team_battle":
        totals = {t: 0 for t in TEAMS}
        for p in players:
            st = ms["p"].get(p.id)
            if st:
                totals[st["team"]] += p.score
        return {"kind": "teams", "teams": [{"id": t, "name": TEAMS[t], "score": s} for t, s in totals.items()]}
    if room.mode in ("last_blob", "tower_defense"):
        alive = sum(1 for p in players if not ms["p"].get(p.id, {}).get("out"))
        return {"kind": "alive", "alive": alive, "total": len(players)}
    return None


def public_offer(offer):
    return {k: offer[k] for k in ("step", "title", "sub", "options", "input") if k in offer}


# ---------------------------------------------------------------- answers

def _chests(rng, labels=("Chest 1", "Chest 2", "Chest 3")):
    return [{"icon": "🎁", "label": label, "sub": "Pick me!"} for label in labels]


def on_answer(room, player, players, correct, frac, points, rng=random):
    """A scored answer. Returns the new state, an optional offer was stored inside it."""
    ms = deepcopy(room.mode_state)
    st = ms["m"]["p"].get(player.id)
    if st is None:
        return ms
    mode = room.mode
    if st["out"]:
        return ms
    if mode in ("last_blob", "team_battle"):
        if correct:
            gain = points * (2 if st["double"] else 1)
            st["double"] = 0
            st["v"] += gain
            st["offer"] = _power_offer(mode, rng)
        elif mode == "last_blob":
            _lose_heart(st)
    elif mode == "cafe_rush" and correct:
        income = round(st["base"] * (1.5 - frac / 2))
        st["v"] += income
        st["served"] += 1
        picks = rng.sample(UPGRADES, 3)
        st["offer"] = {"step": "upgrade", "title": "Upgrade your cafe!",
                       "sub": f"You earned ${income}. Pick an upgrade to earn more per customer.",
                       "options": [{"icon": i, "label": n, "sub": f"+${v} per customer"} for n, i, v in picks],
                       "hidden": {"picks": [[n, v] for n, i, v in picks]}}
    elif mode == "boss_brawl" and correct and ms["m"]["boss"]["hp"] > 0:
        dmg = 20 + round(15 * (1 - frac))
        _hit(ms, players, player, st, dmg)
        st["hits"] += 1
        st["offer"] = {"step": "move", "title": f"You hit the boss for {dmg}!", "sub": "Choose your finishing move.",
                       "options": [{"icon": i, "label": n, "sub": s} for _, i, n, s in BOSS_MOVES],
                       "hidden": {"moves": [m for m, *_ in BOSS_MOVES]}}
    elif mode == "tower_defense" and correct:
        picks = rng.sample(TOWERS, 3)
        st["offer"] = {"step": "tower", "title": "Build a tower!", "sub": "A wave is coming. Stronger towers hold longer.",
                       "options": [{"icon": i, "label": n, "sub": f"+{v} power"} for n, i, v in picks],
                       "hidden": {"picks": [[n, v] for n, i, v in picks]}}
    elif mode in ("crypto_crunch", "gold_rush") and correct:
        st["offer"] = {"step": "chest", "title": "Choose a chest!", "sub": "Fortune favours the fast.",
                       "options": _chests(rng), "hidden": {"rolls": [_roll(mode, rng) for _ in range(3)]}}
    elif mode == "fishy_blob" and correct:
        st["offer"] = {"step": "spot", "title": "Where will you fish?", "sub": "Deeper water, rarer fish. Fast answers bring luck!",
                       "options": [{"icon": s[1], "label": s[0], "sub": s[2]} for s in SPOTS.values()],
                       "hidden": {"spots": list(SPOTS), "frac": round(frac, 2)}}
    _sync(ms, players)
    return ms


def _power_offer(mode, rng):
    powers = BLOB_POWERS if mode == "last_blob" else TEAM_POWERS
    return {"step": "power", "title": "Pick a power-up!", "sub": "You answered right. Choose your reward.",
            "options": [{"icon": i, "label": n, "sub": s} for _, i, n, s in powers],
            "hidden": {"powers": [p for p, *_ in powers]}}


def _lose_heart(st):
    if st["shield"]:
        st["shield"] = 0
        return "shield"
    st["hearts"] -= 1
    if st["hearts"] <= 0:
        st["out"] = True
        return "out"
    return "heart"


def on_miss(room, players, missed_ids):
    """Players who didn't answer at all in a closed question."""
    if room.mode != "last_blob" or not missed_ids:
        return room.mode_state
    ms = deepcopy(room.mode_state)
    for pid in missed_ids:
        st = ms["m"]["p"].get(pid)
        if st and not st["out"]:
            _lose_heart(st)
    return ms


def _roll(mode, rng):
    """What is hiding in a chest. Rolled when the offer is made, shown only when it is opened."""
    if mode == "crypto_crunch":
        table = [("coin", 20), ("fixed", 14), ("x2", 8), ("x3", 3), ("jackpot", 6), ("hack", 16), ("glitch", 7),
                 ("shield", 8), ("rig", 10), ("empty", 4)]
    else:
        table = [("coin", 22), ("fixed", 12), ("x2", 6), ("x3", 2), ("jackpot", 8), ("steal", 16), ("bandit", 9),
                 ("swap", 8), ("double", 8)]
    kind = rng.choices([k for k, _ in table], [w for _, w in table])[0]
    amount = {"coin": rng.randint(15, 40), "jackpot": rng.randint(60, 100), "fixed": rng.choice([30, 50, 75])}.get(kind, 0)
    return {"kind": kind, "amount": amount, "pct": rng.randint(20, 30)}


def _hit(ms, players, player, st, dmg):
    boss = ms["m"]["boss"]
    dmg = min(dmg, boss["hp"])
    boss["hp"] -= dmg
    st["v"] += dmg
    if boss["hp"] <= 0:
        ms["over"] = True


# ---------------------------------------------------------------- picking

class Out:
    """What a pick produced: events for the picker, for the host, and for other players."""
    def __init__(self):
        self.me, self.host, self.others = [], [], {}

    def tell(self, pid, event):
        self.others.setdefault(pid, []).append(event)


def _result(out, title, text, icon, tone="good", **extra):
    out.me.append({"type": "mode_result", "title": title, "text": text, "icon": icon, "tone": tone, **extra})


def _feed(out, text, icon, tone="good", **extra):
    out.host.append({"type": "mode_feed", "text": text, "icon": icon, "tone": tone, **extra})


def act(room, players, player, choice, rng=random):
    """The player's pick for their open offer. choice is an option number, or text for the password box.

    Returns (new state, Out). A multi-step offer (hacking) stays open with its next step.
    """
    ms = deepcopy(room.mode_state)
    out = Out()
    st = ms["m"]["p"].get(player.id)
    offer = st and st["offer"]
    if not offer:
        return room.mode_state, out
    step, hidden, mode = offer["step"], offer["hidden"], room.mode
    me = player.nickname
    if type(choice) is not int or not 0 <= choice < len(offer["options"]):
        return room.mode_state, out
    if step == "setup":
        st["password"], st["offer"] = hidden["words"][choice], None
        _result(out, "ACCESS KEY SET", "Password locked. Hackers will try to crack it!", "🔐", "good", quiet=True)
        return ms, out
    st["offer"] = None
    others = {pid: s for pid, s in ms["m"]["p"].items() if pid != player.id and pid in players}

    if step == "chest":
        roll = hidden["rolls"][choice]
        _open_chest(mode, ms, players, player, st, roll, others, out, rng)
    elif step == "hack_target":
        target_id = hidden["targets"][choice]
        target = players[target_id]
        decoys = [s["password"] for pid, s in others.items() if pid != target_id and s["password"]
                  and s["password"] != others[target_id]["password"]]
        pool = make_passwords(rng, 6, [others[target_id]["password"]])
        words = list(dict.fromkeys(rng.sample(decoys, min(len(decoys), 3)) + pool))[:3]
        words.append(others[target_id]["password"])
        rng.shuffle(words)
        st["offer"] = {"step": "hack_guess", "title": f"> CRACKING {target.nickname}…",
                       "sub": f"Which one is {target.nickname}'s password? 2 tries. A miss raises your TRACE.",
                       "options": [{"icon": "⌨", "label": w, "sub": "Try this one"} for w in words],
                       "hidden": {"target": target_id, "words": words, "tries": 2}}
    elif step == "hack_guess":
        target_id = hidden["target"]
        target, tst = players[target_id], ms["m"]["p"][target_id]
        if hidden["words"][choice] != tst["password"]:
            st["trace"] += 1
            if st["trace"] >= 3:                       # three misses and the target's network traces you
                st["trace"] = 0
                fine = min(int(st["v"]), max(15, round(st["v"] * .25)))
                st["v"] -= fine
                _result(out, f"TRACED! -{fine}" if fine else "TRACED!", f"{target.nickname}'s network found you. Fined {fine} crypto." if fine
                        else f"{target.nickname}'s network found you, but you had nothing to fine.", "◉", "bad")
                _feed(out, f"{me} was TRACED while hacking {target.nickname}!", "◉", "bad")
            elif hidden["tries"] > 1:                  # one more go, with that wrong password crossed out
                words = [w for i, w in enumerate(hidden["words"]) if i != choice]
                st["offer"] = {"step": "hack_guess", "title": f"> RETRY {target.nickname}",
                               "sub": f"ACCESS DENIED. 1 try left. TRACE {st['trace']}/3.",
                               "options": [{"icon": "⌨", "label": w, "sub": "Try this one"} for w in words],
                               "hidden": {"target": target_id, "words": words, "tries": hidden["tries"] - 1}}
                _result(out, "ACCESS DENIED", f"TRACE {st['trace']}/3. One try left.", "✖", "bad", quiet=True)
            else:
                _result(out, "ACCESS DENIED", f"Wrong password. TRACE {st['trace']}/3.", "✖", "bad")
                _feed(out, f"{me} failed to hack {target.nickname}", "✖", "bad")
        elif tst["shield"]:
            tst["shield"] -= 1
            st["trace"] = 0
            _result(out, "BLOCKED", f"{target.nickname}'s firewall held ({tst['shield']} left).", "▣", "bad")
            out.tell(target_id, {"type": "mode_result", "title": "INTRUSION BLOCKED", "icon": "▣", "tone": "good",
                                 "text": f"Your firewall stopped {me}. {tst['shield']} left.", "quiet": True})
            _feed(out, f"{target.nickname}'s firewall blocked {me}", "▣", "bad")
        else:
            st["trace"] = 0
            loot = max(10, round(tst["v"] * .3)) if tst["v"] > 0 else 0
            loot = min(loot, int(tst["v"]))
            tst["v"] -= loot
            st["v"] += loot
            _result(out, f"HACKED! +{loot}", f"You drained {loot} crypto from {target.nickname}.", "⌬", "epic")
            out.tell(target_id, {"type": "mode_result", "title": "INTRUSION DETECTED", "icon": "⚠", "tone": "bad",
                                 "text": f"{me} drained {loot} crypto from your wallet.", "quiet": True})
            _feed(out, f"{me} hacked {target.nickname} for {loot} crypto!", "⌬", "epic")
    elif step == "spot":
        spot = hidden["spots"][choice]
        fish = catch_fish(spot, hidden["frac"], rng)
        if fish["junk"]:
            _result(out, "Just junk…", f"You reeled in a {fish['name']}.", fish["icon"], "bad")
        else:
            st["v"] += fish["lbs"]
            st["catches"] += 1
            if st["best"] is None or fish["lbs"] > float(st["best"].split("(")[1].rstrip(" lbs)")):
                st["best"] = f"{fish['name']} ({fish['lbs']} lbs)"
            tone = "epic" if fish["rarity"] in ("legendary", "mythic") else "good"
            _result(out, f"{fish['name']}!", f"{fish['rarity'].title()} · {fish['lbs']} lbs", "🎣", tone, fish=fish)
            if fish["rarity"] in ("epic", "legendary", "mythic"):
                _feed(out, f"{me} caught a {fish['rarity']} {fish['name']} ({fish['lbs']} lbs)!", "🐟", tone, fish=fish)
    elif step == "tower":
        name, power = hidden["picks"][choice]
        st["power"] += power
        st["towers"] += 1
        st["v"] = st["waves"] * 100 + st["power"]
        _result(out, f"{name} built!", f"+{power} power. Total defense: {st['power']}.", "🏰", "good")
    elif step == "upgrade":
        name, value = hidden["picks"][choice]
        st["base"] += value
        _result(out, f"{name}!", f"Customers now pay ${st['base']}.", "☕", "good")
    elif step == "move":
        move = hidden["moves"][choice]
        extra_dmg = {"quick": 12, "fire": 34 if rng.random() < .5 else 0, "rally": 6}[move]
        if move == "fire" and not extra_dmg:
            _result(out, "Fizzle…", "The fireball fizzled out.", "💨", "bad")
        else:
            if move == "rally":
                for pid in others:
                    _hit(ms, players, players[pid], ms["m"]["p"][pid], 6)
            _hit(ms, players, player, st, extra_dmg)
            _result(out, f"+{extra_dmg} damage!", "Boom!" if move != "rally" else "Everyone hit the boss together!",
                    "💥", "good")
        if ms.get("over"):
            _feed(out, f"{me} landed the final blow! The boss is defeated!", "🏆", "epic")
    elif step == "power":
        power = hidden["powers"][choice]
        if power == "heal":
            st["hearts"] = min(st["hearts"] + 1, 4)
            _result(out, "Healed!", "You got a heart back.", "💖", "good")
        elif power == "shield":
            st["shield"] = 1
            _result(out, "Shield up!", "Your next mistake is blocked.", "🛡️", "good")
        elif power == "double":
            st["double"] = 1
            _result(out, "Double ready!", "Your next correct answer counts twice.", "✨", "good")
        elif power == "bank":
            st["v"] += 50
            _result(out, "+50 points!", "Banked for your team.", "💰", "good")
        elif power == "rally":
            mates = [pid for pid, s in others.items() if s["team"] == st["team"]]
            for pid in mates:
                ms["m"]["p"][pid]["v"] += 20
                out.tell(pid, {"type": "mode_result", "title": "+20 from a teammate!", "icon": "🤝", "tone": "good",
                               "text": f"{me} rallied the team.", "quiet": True})
            _result(out, "Team rally!", f"+20 points to {len(mates)} teammate{'s' if len(mates) != 1 else ''}.",
                    "🤝", "good")
    if st["offer"]:                          # a multi-step pick (hacking) goes straight on to its next step
        out.me.append({"type": "mode_offer", **public_offer(st["offer"])})
    _sync(ms, players)
    return ms, out


def _open_chest(mode, ms, players, player, st, roll, others, out, rng):
    kind, me = roll["kind"], player.nickname
    unit = UNITS[mode]
    if mode == "gold_rush" and st["double"] and kind in ("coin", "fixed", "jackpot"):
        roll = {**roll, "amount": roll["amount"] * 2}
        st["double"] = 0
    amount = roll["amount"]
    hacker = mode == "crypto_crunch"
    if kind == "coin":
        st["v"] += amount
        if hacker:
            _result(out, f"BLOCK MINED +{amount}", "Hash accepted. Funds added to your wallet.", "₿", "good")
        else:
            _result(out, f"+{amount} {unit}", "Shiny!", "🪙", "good")
    elif kind == "fixed":
        st["v"] += amount
        if hacker:
            _result(out, f"+{amount} CRYPTO", "Airdrop received.", "₿", "good")
        else:
            _result(out, f"+{amount} {unit}", f"A tidy {amount} {unit}!", "💰", "good")
    elif kind in ("x2", "x3"):
        times = 2 if kind == "x2" else 3
        gain = min(1000, max(int(st["v"]) * (times - 1), 40 * (times - 1)))     # a small wallet still gets a real prize
        st["v"] += gain
        word = "DOUBLE" if times == 2 else "TRIPLE"
        label = "CRYPTO" if hacker else unit.upper()
        _result(out, f"{word} {label}! +{gain}", f"Your wallet x{times}." if hacker else f"Your pile x{times}!",
                "✕" + str(times) if hacker else ("✨" if times == 2 else "🔥"), "epic")
        _feed(out, f"{me} hit {word} {label}: +{gain}!", "✕" + str(times) if hacker else "🔥", "epic")
    elif kind == "jackpot":
        st["v"] += amount
        if hacker:
            _result(out, f"ZERO-DAY! +{amount}", "You found an exploit. The vault is open!", "◈", "epic")
            _feed(out, f"{me} popped a zero-day: +{amount} {unit}!", "◈", "epic")
        else:
            _result(out, f"JACKPOT! +{amount}", "The chest is overflowing!", "💎", "epic")
            _feed(out, f"{me} hit the jackpot: +{amount} {unit}!", "💎", "epic")
    elif kind == "shield":
        st["shield"] = min(2, st["shield"] + 1)
        if hacker:
            _result(out, f"FIREWALL x{st['shield']}", "The next hack on you is blocked. Stacks up to 2.", "▣", "good")
        else:
            _result(out, "Firewall!", "Your next hack against you will be blocked.", "🛡️", "good")
    elif kind == "rig":
        st["rigs"] = min(5, st["rigs"] + 1)
        _result(out, f"MINING RIG x{st['rigs']}", f"+{10 * st['rigs']} crypto after every question from now on.", "⚙", "good")
        _feed(out, f"{me} runs {st['rigs']} mining rig{'s' if st['rigs'] > 1 else ''}", "⚙", "good")
    elif kind == "empty":
        _result(out, "NULL" if hacker else "Empty…", "Empty block. Nothing here." if hacker else "Just dust. Better luck next time.",
                "∅" if hacker else "🕸️", "bad")
    elif kind == "glitch":
        lost = min(int(st["v"]), max(10, round(st["v"] * .15)))
        st["v"] -= lost
        _result(out, f"MALWARE! -{lost}" if lost else "MALWARE!", "A virus drained your wallet." if lost else
                "A virus showed up, but your wallet was empty.", "☠", "bad")
    elif kind == "double":
        st["double"] = 1
        _result(out, "Double Gold!", "Your next coin or jackpot is doubled.", "✨", "good")
    elif kind == "bandit":
        lost = min(int(st["v"]), max(10, round(st["v"] * .25)))
        st["v"] -= lost
        _result(out, f"Bandits! -{lost}" if lost else "Bandits!", "They ran off with a bag." if lost else
                "They searched your pockets and found nothing.", "🥷", "bad")
        if lost:
            _feed(out, f"Bandits robbed {me} of {lost} gold", "🥷", "bad")
    elif kind == "steal":
        victims = [pid for pid, s in others.items() if s["v"] > 0]
        if not victims:
            st["v"] += 20
            _result(out, "+20 gold", "Nobody to rob, so you found some on the floor.", "🪙", "good")
        else:
            pid = rng.choice(victims)
            take = max(5, round(others[pid]["v"] * roll["pct"] / 100))
            take = min(take, int(others[pid]["v"]))
            ms["m"]["p"][pid]["v"] -= take
            st["v"] += take
            _result(out, f"Stole {take}!", f"You raided {players[pid].nickname}.", "🏴‍☠️", "epic")
            out.tell(pid, {"type": "mode_result", "title": "You were robbed! 😱", "icon": "🏴‍☠️", "tone": "bad",
                           "text": f"{me} stole {take} gold.", "quiet": True})
            _feed(out, f"{me} stole {take} gold from {players[pid].nickname}!", "🏴‍☠️", "epic")
    elif kind == "swap":
        victims = list(others)
        if not victims:
            st["v"] += 20
            _result(out, "+20 gold", "Nobody to swap with.", "🪙", "good")
        else:
            pid = rng.choice(victims)
            mine, theirs = st["v"], ms["m"]["p"][pid]["v"]
            st["v"], ms["m"]["p"][pid]["v"] = theirs, mine
            _result(out, "SWAP!", f"You traded piles with {players[pid].nickname}.", "🔄", "epic")
            out.tell(pid, {"type": "mode_result", "title": "Swapped! 🔄", "icon": "🔄", "tone": "epic",
                           "text": f"{me} swapped piles with you.", "quiet": True})
            _feed(out, f"{me} swapped gold piles with {players[pid].nickname}!", "🔄", "epic")
    elif kind == "hack":
        targets = [pid for pid, s in others.items() if s["password"] and s["v"] > 0]
        if not targets:
            st["v"] += 20
            _result(out, "+20 crypto", "No worthwhile targets online. You mined a little instead.", "₿", "good")
        else:
            picks = rng.sample(targets, min(3, len(targets)))
            st["offer"] = {"step": "hack_target", "title": "> HACK.EXE LOADED", "sub": "Pick a target. Then crack their password!",
                           "options": [{"icon": "◎", "label": players[pid].nickname, "sub": f"{int(others[pid]['v'])} crypto · FW x{others[pid]['shield']}",
                                        "avatar": players[pid].avatar} for pid in picks],
                           "hidden": {"targets": picks}}


# ---------------------------------------------------------------- round end

def default_pick(offer, rng=random):
    return rng.randrange(len(offer["options"]))


def settle(room, players, completed, rng=random):
    """Between questions: open offers are picked for whoever didn't, then each mode's round-end effect.

    Returns (new state, list of (player_id, event), list of host events).
    """
    to_players, to_host = [], []
    for _ in range(3):                       # a hack takes up to three picks
        todo = [(pid, st) for pid, st in room.mode_state["m"]["p"].items() if st["offer"] and pid in players]
        if not todo:
            break
        for pid, st in todo:
            if st["offer"]:
                state, out = act(room, players, players[pid], default_pick(st["offer"], rng), rng)
                room.mode_state = state
                for event in out.me:
                    if event.get("type") == "mode_result":
                        to_players.append((pid, event))
                to_host += out.host
                for other, events in out.others.items():
                    to_players += [(other, e) for e in events]
    ms = deepcopy(room.mode_state)
    if room.mode == "tower_defense":
        strength = 2 + 6 * completed
        for pid, st in ms["m"]["p"].items():
            if pid not in players or st["out"]:
                continue
            if st["power"] >= strength:
                st["waves"] += 1
                st["v"] = st["waves"] * 100 + st["power"]
                note = {"type": "mode_result", "title": f"Wave {completed} defeated!", "icon": "🛡️",
                        "tone": "good", "text": f"Your towers (power {st['power']}) held the line.", "quiet": True}
            else:
                st["hearts"] -= 1
                if st["hearts"] <= 0:
                    st["out"] = True
                    note = {"type": "mode_result", "title": "Your castle fell! 🏚️", "icon": "💥", "tone": "bad",
                            "text": "You're out, but your score stays.", "quiet": True}
                    to_host.append({"type": "mode_feed", "icon": "💥", "tone": "bad",
                                    "text": f"{players[pid].nickname}'s castle fell on wave {completed}"})
                else:
                    note = {"type": "mode_result", "title": f"Wave {completed} broke through!", "icon": "💥",
                            "tone": "bad", "text": f"You lost a heart (power {st['power']} vs {strength}).", "quiet": True}
            to_players.append((pid, note))
    elif room.mode == "crypto_crunch":
        for pid, st in ms["m"]["p"].items():          # mining rigs pay out after every question
            if pid in players and st["rigs"]:
                income = 10 * st["rigs"]
                st["v"] += income
                to_players.append((pid, {"type": "mode_result", "title": f"RIGS +{income}", "icon": "⚙", "tone": "good",
                                         "text": f"{st['rigs']} mining rig{'s' if st['rigs'] > 1 else ''} paid out.", "quiet": True}))
    elif room.mode == "last_blob":
        for pid, st in ms["m"]["p"].items():
            if st["out"] and pid in players and not st.get("told"):
                st["told"] = 1
                to_players.append((pid, {"type": "mode_result", "title": "Popped! 💥", "icon": "🫧", "tone": "bad",
                                         "text": "You're out of hearts. Keep answering for fun!", "quiet": True}))
                to_host.append({"type": "mode_feed", "icon": "💥", "tone": "bad",
                                "text": f"{players[pid].nickname} popped!"})
    _sync(ms, players)
    return ms, to_players, to_host
