"""Translate between the browser's move list and a Python chess board.

Each request starts in handle(). The chess library checks the rules, while
engine.py chooses moves for Finn and supplies the draw rules used in play.
"""

import chess
import chess.pgn

from engine import DEPTH, choose_move, draw_reason


def color(side):
    """Convert the library's color flag to the browser's one-letter code."""
    return "w" if side == chess.WHITE else "b"


def position(board):
    """Snapshot the turn, check status and occupied squares for the board UI."""
    return {
        "turn": color(board.turn),
        "check": board.is_check(),
        # Key pieces by square name so the browser can draw them in either
        # orientation. For example, a white knight on g1 has type "n".
        "pieces": {
            chess.square_name(sq): {"color": color(p.color), "type": p.symbol().lower()}
            for sq, p in board.piece_map().items()
        },
    }


def result(board, human):
    """Return the message for a finished position, or None during play."""
    # In checkmate the player whose turn it is has no legal escape.
    if board.is_checkmate():
        return "Finn wins by checkmate" if color(board.turn) == human else "You win by checkmate"
    reason = draw_reason(board)
    return f"Draw · {reason}" if reason else None


def describe(board, move):
    """Collect animation data before the captured piece disappears."""
    # En passant is the exception to capturing on the destination square.
    # The pawn lands on an empty square and removes the pawn beside it.
    ep = board.is_en_passant(move)
    victim = board.piece_at(move.to_square)
    return {
        "from": chess.square_name(move.from_square),
        "to": chess.square_name(move.to_square),
        "piece": chess.piece_symbol(board.piece_type_at(move.from_square)),
        "promotion": chess.piece_symbol(move.promotion) if move.promotion else None,
        "color": color(board.turn),
        "captured": "p" if ep else victim.symbol().lower() if victim else None,
        "enPassant": ep,
        "castle": board.is_castling(move),
    }


def play(board, move):
    """Apply a move and save its notation and resulting position for replay."""
    info = describe(board, move)
    # Standard Algebraic Notation (SAN), such as Nf3 or Qh4#, depends on the
    # position before the move. The history view needs the position after it.
    info["san"] = board.san(move)
    board.push(move)
    info["after"] = position(board)
    return info


def parse_move(board, data):
    """Validate the squares, promotion choice and legality of a browser move."""
    if not isinstance(data, dict):
        raise ValueError("Expected move")
    start, end, promotion = data.get("from"), data.get("to"), data.get("promotion")
    if (start not in chess.SQUARE_NAMES or end not in chess.SQUARE_NAMES
            or promotion not in (None, "q", "r", "b", "n")):
        raise ValueError("Invalid move")
    # UCI combines the squares and optional promotion into e2e4 or a7a8q.
    # parse_uci checks the actual rules, including whether the king is safe.
    move = board.parse_uci(start + end + (promotion or ""))
    # The library also understands a null move, which would skip a turn.
    if not move:
        raise ValueError("Cannot pass a turn")
    return move


def game_state(board, moves, data, human):
    """Apply an optional move and at most one premove, then refresh the UI."""
    if "move" in data:
        if result(board, human):
            raise ValueError("Game over")
        moves.append(play(board, parse_move(board, data["move"])))

        # A premove is a plan made during Finn's turn. Only the position
        # after Finn's actual reply tells us whether that plan still works.
        queued = data.get("premove")
        if queued and not result(board, human) and color(board.turn) == human:
            try:
                move = parse_move(board, queued)
            except ValueError:
                pass  # A legal reply can make a planned move impossible.
            else:
                # Don't accidentally move a different kind of piece that
                # now occupies the starting square of a queued move.
                if chess.piece_symbol(board.piece_type_at(move.from_square)) == queued.get("piece"):
                    moves.append(play(board, move))

    state = position(board)
    # The browser highlights legal moves for the current turn. Castling
    # rights let it preview a future castle during Finn's turn.
    state["legal"] = [describe(board, move) for move in board.legal_moves]
    side = human == "w"
    state["rights"] = {"k": board.has_kingside_castling_rights(side),
                       "q": board.has_queenside_castling_rights(side)}
    return {"game": state, "moves": moves, "initial": position(chess.Board()),
            "result": result(board, human)}


def handle(action, data):
    """Rebuild one game and return a board update, a suggested move or PGN."""
    # All actions use the move list. Only game updates and PGN exports need
    # to know which color the human is playing.
    if not isinstance(data, dict):
        raise ValueError("Expected game data")
    sans = data.get("sans", [])
    human = data.get("human", "w")
    if not isinstance(sans, list) or human not in ("w", "b"):
        raise ValueError("Invalid game data")

    # Replay from the starting position so the library knows about previous
    # positions for threefold repetition, even after reloading the page.
    board = chess.Board()
    moves = []
    for san in sans:
        if not isinstance(san, str) or len(san) > 16:
            raise ValueError("Invalid notation")
        move = board.parse_san(san)
        if not move:
            raise ValueError("Cannot pass a turn")
        # Only the game view needs a snapshot after every historical move.
        if action == "game":
            moves.append(play(board, move))
        else:
            board.push(move)

    if action == "game":
        return game_state(board, moves, data, human)

    if action == "search":
        # Hints and Finn's turns use the same search. The browser decides
        # whether to highlight the suggestion or submit it as a game move.
        level = data.get("level")
        if not isinstance(level, str) or level not in DEPTH:
            raise ValueError("Unknown difficulty")
        move = choose_move(board, level)
        return describe(board, move) if move else None

    if action == "pgn":
        # Portable Game Notation (PGN) stores the moves and game details in
        # text that can be copied into other chess programs.
        game = chess.pgn.Game.from_board(board)
        game.headers["White"], game.headers["Black"] = ("You", "Finn") if human == "w" else ("Finn", "You")
        # The board alone can't show resignation or whether a draw was claimed.
        # PGN lists White's result first, so 0-1 means Black won.
        if data.get("resigned"):
            game.headers["Result"] = "0-1" if human == "w" else "1-0"
        elif result(board, human) and not board.is_checkmate():
            game.headers["Result"] = "1/2-1/2"
        return str(game)
    raise ValueError("Unknown action")
