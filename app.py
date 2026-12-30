"""Serve Gambit and its local chess API with Python's standard library."""

import json
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from game import handle


class Handler(SimpleHTTPRequestHandler):
    """Serve the browser files with GET and process chess requests with POST."""

    def __init__(self, *args, **kwargs):
        # Serve only public/ so the Python source and virtual environment
        # stay outside the web root, regardless of where we start the server.
        super().__init__(*args, directory=Path(__file__).parent / "public", **kwargs)

    def do_POST(self):
        """Read one JSON request from the browser and send back the result."""
        # Reject unknown routes and unsupported data formats before reading.
        if self.path not in ("/api/game", "/api/search", "/api/pgn"):
            return self.send_error(404)
        if self.headers.get_content_type() != "application/json":
            return self.send_error(415)
        try:
            # Content-Length counts bytes. Limit how much we read per request.
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 256_000:
                return self.send_error(413)
            data = json.loads(self.rfile.read(size))
            # For example, /api/search becomes the "search" action in game.py.
            response = handle(self.path.removeprefix("/api/"), data)
        except (ValueError, RecursionError):
            # Malformed JSON, excessive nesting or an illegal move.
            return self.send_error(400, "Invalid game or move")

        # Encode first so the response length matches the bytes we send.
        body = json.dumps(response, separators=(",", ":")).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        try:
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass  # Undo or a new game cancelled an in-flight request.


if __name__ == "__main__":
    # Listen only on this computer. Separate request threads let the browser
    # start a new game or undo a move while Finn is still thinking.
    with ThreadingHTTPServer(("127.0.0.1", 5173), Handler) as server:
        print("Gambit is running at http://127.0.0.1:5173/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass  # Ctrl+C exits the with block and closes the server.
