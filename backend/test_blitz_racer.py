import copy, json, os, random, sys, unittest
from collections import Counter
from datetime import datetime, timezone
from types import SimpleNamespace
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from blitz_racer import (CARS, FINISH_LINE_DISTANCE, MAX_BOOST, apply_mode_effect, assign_car, boost_distance,
                         initial_mode_state, race_over_event, rank_players)


def fill(players, seed):
    rng, cars = random.Random(seed), []
    for _ in range(players):
        cars.append(assign_car("blitz_racer", cars, rng))
    return cars


class BlitzRacerTests(unittest.TestCase):
    def test_first_five_are_all_different(self):
        for seed in range(200):
            self.assertEqual(sorted(fill(5, seed)), sorted(CARS))

    def test_repeats_stay_even(self):
        for seed in range(200):
            counts = Counter(fill(33, seed))
            self.assertLessEqual(max(counts.values()) - min(counts.values()), 1)

    def test_order_is_random(self):
        self.assertEqual({fill(1, seed)[0] for seed in range(200)}, set(CARS))

    def test_only_free_car_is_chosen(self):
        self.assertEqual(assign_car("blitz_racer", ["Viper", "Bolt", "Tank", "Comet"]), "Drifter")

    def test_classic_gets_no_car(self):
        self.assertIsNone(assign_car("classic", []))

    def test_mode_state(self):
        self.assertEqual(initial_mode_state("blitz_racer"), {"positions": {}})
        self.assertEqual(initial_mode_state("classic"), {})

    @staticmethod
    def room(mode):
        return SimpleNamespace(mode=mode, mode_state=initial_mode_state(mode))

    def test_classic_is_a_no_op(self):
        for correct in (True, False):
            room, player = self.room("classic"), SimpleNamespace(id=1, score=500)
            before = copy.deepcopy((room, player))
            apply_mode_effect(room, player, correct, 1200, 10)
            self.assertEqual((room, player), before)

    def test_correct_adds_and_wrong_adds_zero(self):
        room, a, b = self.room("blitz_racer"), SimpleNamespace(id=1, finished_at=None), SimpleNamespace(id=2, finished_at=None)
        apply_mode_effect(room, a, True, 0, 10)
        apply_mode_effect(room, b, False, 0, 10)
        apply_mode_effect(room, a, True, 10_000, 10)
        apply_mode_effect(room, a, False, 0, 10)
        self.assertEqual(room.mode_state, {"positions": {"1": 150, "2": 0}})

    def test_survives_a_json_round_trip(self):
        room, player = self.room("blitz_racer"), SimpleNamespace(id=7, finished_at=None)
        apply_mode_effect(room, player, True, 0, 10)
        room.mode_state = json.loads(json.dumps(room.mode_state))
        apply_mode_effect(room, player, True, 0, 10)
        self.assertEqual(room.mode_state["positions"], {"7": 200})

    def test_mode_state_is_replaced_not_edited(self):
        room = self.room("blitz_racer")
        old = room.mode_state
        apply_mode_effect(room, SimpleNamespace(id=1, finished_at=None), True, 0, 10)
        self.assertEqual(old, {"positions": {}})
        self.assertIsNot(room.mode_state, old)

    def test_boost_curve(self):
        for limit in (5, 10, 20, 30):
            self.assertEqual(boost_distance(0, limit), MAX_BOOST)
            self.assertEqual(boost_distance(limit * 500, limit), 75)
            self.assertEqual(boost_distance(limit * 1000, limit), 50)
            steps = [boost_distance(ms, limit) for ms in range(0, limit * 1000 + 1, 100)]
            self.assertEqual(steps, sorted(steps, reverse=True))

    def test_boost_stays_in_range(self):
        self.assertEqual(boost_distance(-50, 10), MAX_BOOST)
        self.assertEqual(boost_distance(99_000, 10), 50)

    def test_finishing_stamps_time_and_stops_boosts(self):
        room, player = self.room("blitz_racer"), SimpleNamespace(id=1, finished_at=None)
        for _ in range(4):
            apply_mode_effect(room, player, True, 0, 10)
        apply_mode_effect(room, player, True, 5_000, 10)  # 475: just short
        self.assertIsNone(player.finished_at)
        before = datetime.now(timezone.utc).replace(tzinfo=None)
        apply_mode_effect(room, player, True, 0, 10)
        stamped = player.finished_at
        self.assertTrue(before <= stamped <= datetime.now(timezone.utc).replace(tzinfo=None))
        apply_mode_effect(room, player, True, 0, 10)
        self.assertEqual(player.finished_at, stamped)
        self.assertEqual(room.mode_state["positions"]["1"], FINISH_LINE_DISTANCE)

    def test_race_over_when_everyone_finishes(self):
        room = self.room("blitz_racer")
        a, b = SimpleNamespace(finished_at=datetime.now()), SimpleNamespace(finished_at=None)
        self.assertIsNone(race_over_event(room, [a, b], False))
        b.finished_at = datetime.now()
        self.assertEqual(race_over_event(room, [a, b], False)["reason"], "all_finished")

    def test_race_over_when_questions_run_out(self):
        room, slow = self.room("blitz_racer"), SimpleNamespace(finished_at=None)
        event = race_over_event(room, [slow], True)
        self.assertEqual(event, {"type": "race_over", "reason": "out_of_questions", "positions": {}})
        json.dumps(event)

    def test_race_over_is_sent_once(self):
        room, done = self.room("blitz_racer"), SimpleNamespace(finished_at=datetime.now())
        self.assertIsNotNone(race_over_event(room, [done], False))
        self.assertIsNone(race_over_event(room, [done], True))

    def test_no_race_over_for_empty_or_classic_room(self):
        self.assertIsNone(race_over_event(self.room("blitz_racer"), [], False))
        self.assertIsNone(race_over_event(self.room("classic"), [], True))

    @staticmethod
    def racer(pid, score, finished_second=None):
        done = None if finished_second is None else datetime(2026, 1, 1, 9, 0, finished_second)
        return SimpleNamespace(id=pid, score=score, finished_at=done)

    def test_race_ranking(self):
        players = [self.racer(1, 9000), self.racer(2, 100, 30), self.racer(3, 50),
                   self.racer(4, 200, 10), self.racer(5, 0)]
        room = self.room("blitz_racer")
        room.mode_state = {"positions": {"1": 120, "2": 500, "3": 430, "4": 500}}
        self.assertEqual([p.id for p in rank_players(room, players)], [4, 2, 3, 1, 5])

    def test_classic_ranks_by_score_only(self):
        players = [self.racer(1, 100, 5), self.racer(2, 900), self.racer(3, 100)]
        self.assertEqual([p.id for p in rank_players(self.room("classic"), players)], [2, 1, 3])


if __name__ == "__main__":
    unittest.main()
