"""Small positions that show how Finn's move choice changes with depth."""

import unittest
from unittest.mock import patch

import chess

from engine import choose_move, evaluate


class EngineTests(unittest.TestCase):
    def test_fools_mate_then_stop(self):
        # White exposes the king on e1. Black can end the game in one move.
        board = chess.Board()
        for san in ["f3", "e5", "g4"]:
            board.push_san(san)
        move = choose_move(board, "hard")
        self.assertEqual(board.san(move), "Qh4#")
        # Once mate is on the board, there is no next move to suggest.
        board.push(move)
        self.assertIsNone(choose_move(board))

    def test_defended_pawn(self):
        # FEN describes a position in one line. Here the rook on d8 guards
        # the pawn on d5. Easy grabs it, but Medium sees the queen would fall.
        board = chess.Board("3rk3/8/8/3p4/8/8/8/3QK3 w - - 0 1")
        self.assertEqual(board.san(choose_move(board, "easy")), "Qxd5")
        self.assertNotEqual(board.san(choose_move(board, "medium")), "Qxd5")

    def test_promotion(self):
        # The final q in the move selects a queen when the pawn reaches a8.
        board = chess.Board("6k1/P7/8/8/8/8/8/6K1 w - - 0 1")
        self.assertEqual(choose_move(board).uci(), "a7a8q")

    def test_search_leaves_position_unchanged_when_it_runs_out_of_time(self):
        # The starting armies are balanced. Keep the depth-one answer for
        # comparison with a deeper search interrupted partway through.
        board = chess.Board()
        self.assertEqual(evaluate(board), 0)
        first = choose_move(board, "easy")
        # Use the number of trial moves as a fake clock. At two plies it
        # exceeds the budget, regardless of how fast the computer is.
        with patch("engine.perf_counter", side_effect=lambda: len(board.move_stack)):
            self.assertEqual(choose_move(board, "hard"), first)
        # Every trial move must be undone, including its history entry.
        self.assertEqual(board.fen(), chess.STARTING_FEN)
        self.assertFalse(board.move_stack)
