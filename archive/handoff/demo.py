"""Local render of the handoff templates without a model or an API."""
import argparse
import json
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from jinja2 import Environment, FileSystemLoader, StrictUndefined, select_autoescape


ROOT = Path(__file__).resolve().parent
EXAMPLE = json.loads((ROOT / "data" / "example.json").read_text(encoding="utf-8"))
ROUTES = {
    "/": "pages/input.html",
    "/pages/input.html": "pages/input.html",
    "/pages/result.html": "pages/result.html",
    "/pages/source.html": "pages/source.html",
    "/states.html": "states.html",
}
ENV = Environment(
    loader=FileSystemLoader(ROOT),
    autoescape=select_autoescape(),
    undefined=StrictUndefined,
    trim_blocks=True,
    lstrip_blocks=True,
)


def render(template, *, preview=False, origin=""):
    back_urls = {
        "states": "/states.html#answer-title",
        "preview": "/pages/result.html?preview=success#verify-source",
    }
    return ENV.get_template(template).render(
        demo=True,
        example=EXAMPLE,
        preview=preview,
        request_data=EXAMPLE if preview else None,
        back_url=back_urls.get(origin, "/pages/result.html#verify-source"),
        **({"source_href": "/pages/source.html?from=preview"} if preview else {}),
    )


class DemoHandler(SimpleHTTPRequestHandler):
    def do_GET(self):
        url = urlsplit(self.path)
        page = ROUTES.get(url.path)
        if page:
            query = parse_qs(url.query)
            preview = page == "pages/result.html" and query.get("preview") == ["success"]
            content = render(page, preview=preview, origin=query.get("from", [""])[0]).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(content)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(content)
        elif url.path.startswith("/static/"):
            path = Path(self.translate_path(url.path))
            if path.is_file() and path.resolve().is_relative_to(ROOT / "static"):
                super().do_GET()
            else:
                self.send_error(404)
        else:
            self.send_error(404)


def main():
    parser = argparse.ArgumentParser(description="Local Opora handoff demo")
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--check", action="store_true", help="Render and validate all templates")
    args = parser.parse_args()

    if args.check:
        names = ENV.list_templates(extensions=["html"])
        for name in names:
            ENV.get_template(name)
        for page in set(ROUTES.values()):
            assert render(page).startswith("<!doctype html>")
        assert 'data-result-state="success"' in render("pages/result.html", preview=True)
        production = {
            "demo": False,
            "request_data": EXAMPLE,
            "request_id": "answer-001",
            "answer": {key: value for key, value in EXAMPLE["answer"].items() if key != "summary"},
            "source": {key: value for key, value in EXAMPLE["source"].items() if key not in ("note", "quote_note")},
            "poll_url": "/answers/answer-001/status",
        }
        for fragment in ("empty", "loading", "error", "result"):
            page = ENV.get_template("pages/result.html").render(
                active_state_template=f"partials/state-{fragment}.html", **production,
            )
            state = "success" if fragment == "result" else fragment
            assert f'data-result-state="{state}"' in page
            if fragment in ("loading", "error"):
                assert 'hx-target="#result-slot"' in page
        assert 'name="material"' in ENV.get_template("pages/input.html").render(demo=False)
        assert 'id="open-pdf"' in ENV.get_template("pages/source.html").render(**production)
        print(f"OK: {len(names)} templates; 4 demo pages and production contexts.")
        return

    handler = partial(DemoHandler, directory=str(ROOT))
    with ThreadingHTTPServer(("127.0.0.1", args.port), handler) as server:
        print(f"Opora demo: http://127.0.0.1:{args.port}/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
