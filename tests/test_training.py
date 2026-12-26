import json

import pytest

from app import model

text = "Ксилема проводит воду."
base = {"title": "Ксилема", "text": text, "source": 1, "quote": text}


@pytest.mark.parametrize(
    "mode,extra",
    [("map", {"group": "Проводящие ткани"}), ("defense", {}), ("exam", {})],
)
def test_questions(mode, extra):
    query = model.Query(mode=mode, passages=[text], question="", count=1)
    result = model.verified(json.dumps({"items": [base | extra, base | extra]}), query)
    assert len(result["items"]) == 1
    if mode != "map":
        assert result["items"][0]["title"].endswith("?")


def test_map_requires_parent():
    q = model.Query(mode="map", passages=[text], question="")
    with pytest.raises(model.HTTPException):
        model.verified(json.dumps({"items": [base]}), q)


def test_followup_evidence():
    q = model.Query(
        mode="grade", passages=[text], question="Что проводит ксилема?", answer="Воду"
    )
    item = base | {
        "verdict": "верно",
        "strengths": text,
        "advice": text,
        "gaps": "Нет",
        "followup": "Что переносит воду?",
    }
    for proof in [text, "Неподтвержденная фраза"]:
        result = model.verified(
            json.dumps({"items": [item | {"followup_quote": proof}]}), q
        )
        assert ("followup" in result["items"][0]) == (proof == text)
