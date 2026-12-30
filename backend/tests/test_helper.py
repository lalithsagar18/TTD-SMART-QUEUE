"""The AI helper: what leaves the server, what happens when it fails, and how often it may be asked."""

from __future__ import annotations

from types import SimpleNamespace

import anthropic
import httpx2
import pytest

from tests.conftest import admin, booking_body, pilgrim


class FakeClaude:
    """Stands in for the Anthropic client and remembers what it was sent."""

    def __init__(self, reply: str = "Reach the gate by 9:30.", stop: str = "end_turn", error: Exception | None = None):
        self.calls: list[dict] = []
        self.reply, self.stop, self.error = reply, stop, error
        self.beta = SimpleNamespace(messages=SimpleNamespace(create=self.create))

    def create(self, **kwargs):
        self.calls.append(kwargs)
        if self.error:
            raise self.error
        content = [SimpleNamespace(type="thinking", thinking="")]
        if self.reply:
            content.append(SimpleNamespace(type="text", text=self.reply))
        return SimpleNamespace(content=content, stop_reason=self.stop)


WAITS = {"ssd": 135, "special": 90, "divya": 170, "priority": 45}


@pytest.fixture
def claude(client):
    client.app.state.helper = FakeClaude()
    return client.app.state.helper


def ask(client, headers, text="How early should we come?", **more):
    return client.post("/api/helper", json={"text": text, "waits": WAITS, **more}, headers=headers)


def test_without_a_key_the_screen_is_told_to_answer_itself(client):
    assert client.get("/api/health").json()["helper"] is False
    assert ask(client, pilgrim(client)).json() == {"answer": None, "reason": "off"}


def test_only_the_signed_in_may_ask(client, claude):
    assert ask(client, {}).status_code == 401
    assert claude.calls == []


def test_the_answer_comes_back_and_nobody_is_named_in_what_was_sent(client, claude):
    headers = pilgrim(client, "9876500001", "Vaidehi")
    booking = client.post("/api/bookings", json=booking_body(), headers=headers).json()
    history = [{"who": "bot", "text": "Govinda!"}, {"who": "me", "text": "hello"}, {"who": "bot", "text": "Hello."}]
    reply = ask(client, headers, lang="te", history=history)
    assert reply.json() == {"answer": "Reach the gate by 9:30.", "reason": "ok"}

    sent = claude.calls[0]
    assert sent["model"] == "claude-opus-5-6" and sent["output_config"] == {"effort": "low"}
    assert sent["fallbacks"] == "default" and sent["betas"] == ["server-side-fallback-2026-07-01"]
    assert "Reply in Telugu" in sent["system"]
    assert "09:30" in sent["system"] and "Slotted Sarva Darshan (free): about 2 h 15 min" in sent["system"]
    whole = sent["system"] + str(sent["messages"])
    for private in ("Vaidehi", "9876500001", "Sita", str(booking.get("code", "TTD-"))):
        assert private not in whole
    # a conversation must start with the person, so a greeting from the helper is dropped
    assert [m["role"] for m in sent["messages"]] == ["user", "assistant", "user"]
    assert sent["messages"][-1]["content"] == "How early should we come?"


@pytest.mark.parametrize(
    ("fake", "reason"),
    [
        (FakeClaude(stop="refusal"), "refused"),
        (FakeClaude(reply=""), "failed"),
        (FakeClaude(stop="max_tokens"), "failed"),
        (FakeClaude(error=anthropic.APIConnectionError(request=httpx2.Request("POST", "https://api.anthropic.com"))), "failed"),
    ],
)
def test_a_reply_that_cannot_be_used_leaves_the_screen_to_answer(client, fake, reason):
    client.app.state.helper = fake
    assert ask(client, pilgrim(client)).json() == {"answer": None, "reason": reason}


def test_one_person_cannot_ask_without_end(client, claude):
    headers = pilgrim(client)
    codes = [ask(client, headers).status_code for _ in range(16)]
    assert codes == [200] * 15 + [429]
    assert len(claude.calls) == 15


def test_another_visitors_words_do_not_reach_the_model(client, claude):
    theirs = admin(client, device="browser-a")
    client.post("/api/admin/announcements", json={"text": "call me on 98765"}, headers=theirs)
    client.post("/api/admin/announcements", json={"preset": "water"}, headers=theirs)
    ask(client, pilgrim(client, device="browser-b"))
    assert "98765" not in claude.calls[0]["system"]
    assert "Free water and buttermilk" in claude.calls[0]["system"]


@pytest.mark.parametrize("body", [{"text": "x" * 301}, {"text": ""}, {"text": "hi", "lang": "fr"}, {"text": "a\u0000b"}])
def test_bad_questions_are_refused(client, claude, body):
    assert client.post("/api/helper", json=body, headers=pilgrim(client)).status_code == 422
    assert claude.calls == []
