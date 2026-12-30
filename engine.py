"""Finn's chess engine.

Start with choose_move() at the bottom. It calls search() to try moves and
replies. At the depth limit, evaluate() scores the resulting position.
Finn uses the same scoring rules every game and does not train on past moves.
"""

from math import inf
from time import perf_counter

import chess

# One ply is one player's move. Two plies let Finn consider your reply.
DEPTH = {"easy": 1, "medium": 2, "hard": 4}

# Piece values are in hundredths of a pawn. The king has no trade value
# because checkmate ends the game and outweighs any material advantage.
VALUE = {"p": 100, "n": 320, "b": 330, "r": 500, "q": 900, "k": 0}
MATE = 100_000


def evaluate(board: chess.Board) -> int:
    """Estimate who is ahead. A positive score favors the side to move."""
    score = 0
    for square, piece in board.piece_map().items():
        # Lowercase gives both colors the same key in VALUE.
        kind = piece.symbol().lower()

        # Files are columns (a to h), ranks are rows (1 to 8). Mirror Black's
        # ranks so that advancing a pawn earns the same bonus for either side.
        file = chess.square_file(square) + 1
        rank = chess.square_rank(square) + 1
        if piece.color == chess.BLACK:
            rank = 9 - rank

        # Each step away from the four central squares lowers this bonus
        # from 6 down to 0 in a corner. Knights get more weight than bishops.
        center = 7 - int(abs(file - 4.5) + abs(rank - 4.5))
        points = VALUE[kind]
        if kind == "p":
            # Reward progress toward promotion and occupying central squares.
            points += 4 * rank + center**2
        elif kind == "n":
            points += 7 * center
        elif kind == "b":
            points += 4 * center
        elif kind == "r" and rank == 7:
            # A rook here can attack several pawns along the opponent's rank.
            points += 20
        elif kind == "k" and rank == 1 and file in (3, 7):
            # The king is on a typical castling destination, the c or g file.
            points += 35

        # Negamax expects every position to be scored from the current side.
        score += points if piece.color == board.turn else -points
    return score


def draw_reason(board):
    """Return the draw shown in the UI, or None if no draw applies."""
    if board.is_stalemate():
        return "stalemate"
    if board.is_insufficient_material():
        return "insufficient material"
    # Gambit ends the game automatically once either threshold is reached.
    if board.is_fifty_moves():
        return "50-move rule"
    if board.is_repetition(3):
        return "threefold repetition"
    return None


def search(board, depth, alpha, beta, deadline, preferred=None):
    """Try legal moves recursively and return a score and a candidate move.

    depth counts the plies left to explore. Alpha is the lower bound on the
    score we need to improve. At beta the opponent can avoid this line by
    choosing another move, so searching it further won't change their choice.
    """
    # Unwind the entire unfinished search when its time budget runs out.
    if perf_counter() >= deadline:
        raise TimeoutError

    # Check the outcome even on the last ply. The side to move loses in mate.
    # More depth left means an earlier mate, so Finn prefers the fastest win.
    if board.is_checkmate():
        return -MATE - depth, None
    if draw_reason(board):
        return 0, None
    if depth == 0:
        return evaluate(board), None

    def priority(move):
        # Try the last pass's best move first, then promotions, captures and
        # checks. Finding strong replies early lets us skip more work below.
        return move == preferred, bool(move.promotion), board.is_capture(move), board.gives_check(move)

    # Even a losing move can be the best legal choice.
    best_score, best_move = -inf, None
    for move in sorted(board.legal_moves, key=priority, reverse=True):
        board.push(move)
        try:
            # push() switches turns. A gain of 100 for them is a loss of 100
            # for us, so negate their score and reverse the search bounds.
            reply, _ = search(board, depth - 1, -beta, -alpha, deadline)
            score = -reply
        finally:
            # Always undo the trial move, even when a deeper call times out.
            board.pop()

        if score > best_score:
            best_score, best_move = score, move
        # Alpha-beta pruning skips the remaining moves once we reach beta.
        alpha = max(alpha, best_score)
        if alpha >= beta:
            break
    return best_score, best_move


def choose_move(board: chess.Board, level: str = "medium") -> chess.Move | None:
    """Use iterative deepening to pick a move, or return None for a finished game."""
    # Start the 1.3-second clock now, but only enforce it from depth two.
    # Finishing depth one gives Finn a legal fallback in a playable position.
    deadline = perf_counter() + 1.3
    best = None
    for depth in range(1, DEPTH[level] + 1):
        try:
            # Start with open bounds and try the previous winner first.
            score, best = search(board, depth, -inf, inf, inf if depth == 1 else deadline, best)
        except TimeoutError:
            # The assignment above never finished, so best still holds the
            # move from the last depth where all candidates were considered.
            break
        # Stop if the game is over or Finn has found a forced win.
        if best is None or score >= MATE:
            break
    return best
