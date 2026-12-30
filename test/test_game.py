"""Exercise the same game, search and export actions the browser sends."""

import unittest

from game import handle


class GameTests(unittest.TestCase):
    def test_play_and_premove(self):
        # Finn plays e5 and White's planned Nf3 follows immediately. The
        # snapshot after e5 must still show the knight on its original square.
        state = handle("game", {
            "sans": ["e4"], "move": {"from": "e7", "to": "e5"},
            "premove": {"from": "g1", "to": "f3", "piece": "n"},
        })
        self.assertEqual([m["san"] for m in state["moves"]], ["e4", "e5", "Nf3"])
        self.assertEqual(state["game"]["turn"], "b")
        self.assertIn("g1", state["moves"][1]["after"]["pieces"])

    def test_check_cancels_premove(self):
        # The planned knight move cannot answer the queen's check on e4.
        state = handle("game", {
            "sans": ["e4", "d5", "exd5", "Qxd5", "d4"],
            "move": {"from": "d5", "to": "e4"},
            "premove": {"from": "g1", "to": "f3", "piece": "n"},
        })
        self.assertEqual(state["moves"][-1]["san"], "Qe4+")
        self.assertTrue(state["game"]["check"])

    def test_captured_source_cancels_premove(self):
        # Black captures the very pawn White planned to advance.
        state = handle("game", {
            "sans": ["e4", "d5", "Nf3"], "move": {"from": "d5", "to": "e4"},
            "premove": {"from": "e4", "to": "e5", "piece": "p"},
        })
        self.assertEqual(state["moves"][-1]["san"], "dxe4")

    def test_en_passant(self):
        # White lands on f6 while the captured black pawn disappears from f5.
        state = handle("game", {"sans": ["e4", "a6", "e5", "f5", "exf6"]})
        self.assertTrue(state["moves"][-1]["enPassant"])
        self.assertNotIn("f5", state["game"]["pieces"])

    def test_castling(self):
        # O-O moves the king and rook together and uses up castling rights.
        state = handle("game", {"sans": ["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "O-O"]})
        self.assertTrue(state["moves"][-1]["castle"])
        self.assertEqual(state["game"]["pieces"]["f1"]["type"], "r")
        self.assertFalse(state["game"]["rights"]["k"])

    def test_queued_promotion(self):
        # White's pawn captures the rook on a8 and promotes in one premove.
        state = handle("game", {
            "sans": ["a4", "h5", "a5", "h4", "a6", "h3", "axb7"],
            "move": {"from": "h3", "to": "g2"},
            "premove": {"from": "b7", "to": "a8", "piece": "p", "promotion": "q"},
        })
        self.assertEqual(state["game"]["pieces"]["a8"]["type"], "q")

    def test_repetition_survives_reload_and_stops_search(self):
        # The initial position counts once. Returning both knights home
        # twice gives three occurrences for the UI, engine and PGN export.
        request = {"sans": ["Nf3", "Nf6", "Ng1", "Ng8"] * 2, "level": "hard"}
        self.assertEqual(handle("game", request)["result"], "Draw · threefold repetition")
        self.assertIsNone(handle("search", request))
        self.assertIn('[Result "1/2-1/2"]', handle("pgn", request))

    def test_reject_bad_input(self):
        # Check illegal notation, a skipped turn, a pawn moving three ranks
        # and an unknown search level as separate cases.
        for action, data in [
            ("game", {"sans": ["e5"]}),
            ("game", {"sans": ["--"]}),
            ("game", {"move": {"from": "e2", "to": "e5"}}),
            ("search", {"level": "invalid"}),
        ]:
            with self.subTest(data=data), self.assertRaises(ValueError):
                handle(action, data)
