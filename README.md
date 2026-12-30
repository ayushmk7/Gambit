# Gambit

Play against Finn in four pixel art themes. Switching themes changes both portraits and the scenery while keeping the same game and difficulty.

| Theme | You | Finn |
| --- | --- | --- |
| Forest | Woodland explorer | Fox in a green scarf |
| Space | Astronaut with a gold visor | Robot with glowing blue eyes |
| Deep Sea | Diver in a brass helmet | Octopus wearing a starfish |
| Aviation | Tabby pilot in goggles | Eagle captain |

## Run locally

From `chessui/`, set up Python once.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
```

Start the game with `.venv/bin/python app.py` and open [Gambit](http://127.0.0.1:5173/). Stop the server with Ctrl+C. The browser loads the game directly from Python without a build step.

Run `.venv/bin/python -m unittest discover -s test -v` for the engine and rules. With Node installed, `npm test` also checks the browser's premove preview. The existing `npm run dev` shortcut starts the same Python server.

## Project layout

| Path | What to look for |
| --- | --- |
| [engine.py](engine.py) | Start at `choose_move()` to follow Finn's thinking. |
| [game.py](game.py) | Start at `handle()` to see how a saved game becomes a board. |
| [app.py](app.py) | Follow `do_POST()` from a browser request to its JSON response. |
| [public/index.html](public/index.html) and [public/src/](public/src/) | Page layout, controls, animations and board interactions. |
| [public/themes/](public/themes/) | Each theme's scenery, button art and character portraits. |
| [public/pieces/](public/pieces/), [public/ui/](public/ui/) and [public/fonts/](public/fonts/) | Shared chess pieces, icons and fonts. |
| [test/](test/) | Examples covering the engine, chess rules and premoves. |

## Play

- Click a piece and a destination, drag a piece, or use the arrow keys and Enter or Space. Escape clears a selection.
- Switch themes during a game with the tree, planet, wave, and airplane buttons. The browser saves your preferences, current game, and last 30 completed games locally.
- **New game** lets you choose a side. The clocks show elapsed time starting after the first move. There is no time limit.
- **Hint** highlights a move. **Undo** takes back your last turn and Finn’s reply if it has arrived.
- Select a move to inspect that position. Use the last arrow to resume. The copy button exports the game in PGN format.

## Plan ahead

- **Premove** during Finn’s turn by moving your own pieces. Pink arrows show the queue. You can chain moves from a preview square. Each reply triggers at most one queued move. An illegal move clears the remaining queue. Premove promotions use a queen.
- **Cancel** with the pink button next to your name, a right-click on the board, or Escape. Undo, review, and starting a game also discard the queue.
- **Draw** with a right-drag, or switch on Draw and drag on a touchscreen. Right-click or tap in Draw mode to highlight a square. With the keyboard, enable Draw and press Enter at each endpoint. Repeat a mark to remove it. Escape clears the board markings. Arrows you draw never play a move.
- Hold Shift for green, Alt for blue, or Ctrl or Command for red. The default arrow is orange.
- **Settings** lets you disable premoves or change the bot’s minimum reply time. The default is 1.5 seconds.

## How Finn chooses a move

Finn searches for a good move using fixed rules. No model trains on your games. Try reading [engine.py](engine.py) from `choose_move` upward.

| Level | Maximum search | What Finn considers |
| --- | --- | --- |
| Easy | 1 ply | Finn's move |
| Medium | 2 plies | Finn's move and your best reply |
| Hard and Hint | 4 plies | Two turns each, time permitting |

One ply is one player's move. Finn searches one ply first, then repeats at increasing depths. If it reaches its 1.3-second budget, it uses the last completed depth. The delay in Settings controls how soon the reply appears. Increasing it does not make Finn search deeper.

1. [main.js](public/src/main.js) sends the move list to [app.py](app.py). The browser handles clicks, animation, arrows, clocks and local storage.
2. [game.py](game.py) rebuilds the position with the Python `chess` library. It checks legality, handles special moves and draws, validates premoves, and exports PGN. Replaying the moves lets Finn recognize repeated positions.
3. `search` in [engine.py](engine.py) tries a legal move with `board.push`, searches the replies, then restores the board with `board.pop`. A move that is great for you is bad for Finn, so each turn flips the score's sign. This is **negamax**.
4. At the search limit, `evaluate` adds up pieces and positional bonuses. A pawn is worth 100, a knight 320, a bishop 330, a rook 500, and a queen 900. A knight near the center gets a bonus. Forced checkmate outweighs material.
5. **Alpha-beta pruning** skips branches once a reply shows that a candidate cannot improve the choice.

### Try the defended pawn

Run this in `chessui/` to see why looking ahead matters. The position string is FEN, a compact way to describe a board.

```sh
.venv/bin/python - <<'PY'
import chess
from engine import choose_move

board = chess.Board("3rk3/8/8/3p4/8/8/8/3QK3 w - - 0 1")
print(board)
for level in ("easy", "medium"):
    move = choose_move(board, level)
    print(level, board.san(move))
PY
```

Easy chooses `Qxd5`, winning a pawn. Medium sees `...Rxd5`, which would cost White its queen, and chooses `Qh5+` instead. The same example is in [test_engine.py](test/test_engine.py). Try changing Easy's depth to two in `DEPTH` and predicting which test will change.
