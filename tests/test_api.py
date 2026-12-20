import json

import httpx
import pytest
from fastapi.testclient import TestClient

from app import main, model

client = TestClient(main.app)
payload = {
    "mode": "ask",
    "passages": ["Кислород образуется при фотосинтезе."],
    "question": "Что образуется?",
}


@pytest.fixture(autouse=True)
def reset(monkeypatch):
    monkeypatch.setattr(main, "quota", main.Quota())
    monkeypatch.setenv("GEMINI_API_KEY", "test")


def test_quota():
    q = main.Quota()
    q.daily = 7
    assert all(q.accept("a") for _ in range(6))
    assert not q.accept("a")
    assert q.accept("b")
    assert not q.accept("c")


@pytest.mark.parametrize(
    "data",
    [
        {"passages": []},
        {"question": ""},
        {"mode": "other"},
        {"answer": "x" * 3000},
        {"passages": ["a" * 1601]},
    ],
)
def test_bad_input(data):
    assert client.post("/api/study", json=payload | data).status_code == 422


def test_origin_and_length():
    assert (
        client.post(
            "/api/study", headers={"Origin": "https://external.test"}, json=payload
        ).status_code
        == 403
    )
    assert client.post("/api/study", json={"a": "x" * 81000}).status_code == 413


@pytest.mark.parametrize(
    "code,expected", [(429, 429), (500, 502), (403, 502), (0, 504)]
)
def test_upstream_error(monkeypatch, code, expected):
    async def fail(*args, **kwargs):
        if not code:
            raise httpx.ReadTimeout("private")
        return httpx.Response(
            code, request=httpx.Request("POST", "https://example.test"), text="private"
        )

    monkeypatch.setattr(httpx.AsyncClient, "post", fail)
    r = client.post("/api/study", json=payload)
    assert r.status_code == expected and "private" not in r.text


def test_evidence():
    query = model.Query(**payload)
    item = {
        "title": "",
        "text": "Кислород",
        "quote": "Кислород образуется",
        "source": 1,
    }
    raw = json.dumps(
        {"items": [item, item | {"source": 2}, item | {"quote": "Вымышленная цитата"}]}
    )
    assert model.verified(raw, query)["items"] == [item]
    assert not model.verified('{"items":[]}', query)["items"]
    with pytest.raises(model.HTTPException):
        model.verified(
            raw, model.Query(**(payload | {"passages": ["Другой документ"]}))
        )
