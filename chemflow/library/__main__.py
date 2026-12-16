"""Start the standalone browser library on a loopback-only ephemeral port."""
import webbrowser
from http.server import ThreadingHTTPServer
from .http import Handler

with ThreadingHTTPServer(("127.0.0.1",0),Handler) as server:
    server.authority=f"127.0.0.1:{server.server_port}"
    webbrowser.open("http://"+server.authority+"/library/")
    server.serve_forever()
