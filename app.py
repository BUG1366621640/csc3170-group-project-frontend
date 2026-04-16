from __future__ import annotations

import os
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urljoin, urlsplit, urlunsplit
from urllib.request import Request, urlopen

from flask import Flask, Response, jsonify, render_template, request


BASE_DIR = Path(__file__).resolve().parent
BACKEND_URL = os.environ.get("BACKEND_URL", "http://127.0.0.1:5000").rstrip("/")

app = Flask(__name__, template_folder="templates", static_folder="static")


@app.get("/")
def index() -> str:
    return render_template("index.html", backend_url=BACKEND_URL)


@app.route("/api/<path:path>", methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"])
def proxy_api(path: str):
    target = urljoin(f"{BACKEND_URL}/", f"api/{path}")
    parsed_target = urlsplit(target)
    query = request.query_string.decode("utf-8")
    if query:
        target = urlunsplit((parsed_target.scheme, parsed_target.netloc, parsed_target.path, query, parsed_target.fragment))

    headers = {key: value for key, value in request.headers.items() if key.lower() not in {"host", "content-length"}}
    body = request.get_data() if request.method not in {"GET", "HEAD", "OPTIONS"} else None
    proxy_request = Request(target, data=body, headers=headers, method=request.method)

    try:
        with urlopen(proxy_request, timeout=30) as upstream:
            response_body = upstream.read()
            response_headers = dict(upstream.headers.items())
            status_code = upstream.status
    except HTTPError as error:
        response_body = error.read()
        response_headers = dict(error.headers.items())
        status_code = error.code
    except URLError as error:
        return jsonify({"error": f"Unable to reach backend at {BACKEND_URL}", "detail": str(error.reason)}), 502

    excluded_headers = {"transfer-encoding", "connection", "content-encoding", "content-length"}
    response = Response(response_body, status=status_code)
    for key, value in response_headers.items():
        if key.lower() not in excluded_headers:
            response.headers[key] = value
    return response


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=8000, debug=True)