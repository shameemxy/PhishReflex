import base64
import json
import os
import subprocess
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import jwt
import pytest
import requests

import main
from conftest import PASSWORD

SECRET = os.environ["JWT_SECRET"]
PROTECTED = [
    ("get", "/me"),
    ("get", "/emails/alice@x.test"),
    ("get", "/analytics/users/alice@x.test/history"),
    ("get", "/analytics/users"),
    ("post", "/update-score"),
    ("post", "/send-email"),
]
CAMPAIGN = {"recipients": ["alice@x.test"], "subject": "s", "body": "b", "should_mutate": False}


def bearer(token):
    return {"Authorization": f"Bearer {token}"}


def forged(secret=SECRET, minutes=5, **extra):
    claims = {"sub": "boss", "role": "admin", "exp": datetime.now(timezone.utc) + timedelta(minutes=minutes)}
    return jwt.encode({**claims, **extra}, secret, algorithm="HS256")


def alg_none_token():
    def part(data):
        return base64.urlsafe_b64encode(json.dumps(data).encode()).rstrip(b"=").decode()

    return f"{part({'alg': 'none', 'typ': 'JWT'})}.{part({'sub': 'boss', 'role': 'admin', 'exp': 9999999999})}."


def test_login_success(client, db):
    res = client.post("/login", json={"username": "Alice@X.test", "password": PASSWORD})
    assert res.status_code == 200
    assert res.json()["username"] == "alice@x.test"
    assert res.json()["role"] == "employee"


@pytest.mark.parametrize(
    "username,password",
    [
        ("alice@x.test", "wrong"),
        ("nobody@x.test", PASSWORD),
        ("legacy@x.test", PASSWORD),  # plaintext row fails closed
        ("alice@x.test&role=eq.admin", PASSWORD),  # filter injection
    ],
)
def test_login_failure_is_generic(client, db, username, password):
    res = client.post("/login", json={"username": username, "password": password})
    assert res.status_code == 401
    assert res.json() == {"detail": "Invalid credentials"}


@pytest.mark.parametrize(
    "token",
    [None, "garbage", forged(minutes=-1), forged(secret="x" * 40), alg_none_token()],
    ids=["missing", "garbage", "expired", "tampered", "alg-none"],
)
@pytest.mark.parametrize("method,path", PROTECTED)
def test_bad_tokens_get_401(client, db, token, method, path):
    res = client.request(method, path, headers=bearer(token) if token else {})
    assert res.status_code == 401


def test_edited_payload_is_rejected(client, login):
    head, _, signature = login("alice@x.test")["Authorization"].split()[1].split(".")
    payload = forged().split(".")[1]
    assert client.get("/me", headers=bearer(f"{head}.{payload}.{signature}")).status_code == 401


def test_employee_is_blocked_from_admin_and_others(client, db, login):
    alice = login("alice@x.test")
    assert client.get("/analytics/users", headers=alice).status_code == 403
    assert client.post("/send-email", json=CAMPAIGN, headers=alice).status_code == 403
    assert client.get("/emails/bob@x.test", headers=alice).status_code == 403
    assert client.get("/analytics/users/bob@x.test/history", headers=alice).status_code == 403
    res = client.post("/update-score", json={"email_id": 2, "action": "report"}, headers=alice)
    assert res.status_code == 404
    assert db.tables["users"][1]["score"] == 0
    assert db.tables["emails"][1]["is_resolved"] is False


def test_admin_access_and_no_password_in_any_response(client, login):
    boss, alice = login("boss"), login("alice@x.test")
    responses = [
        client.post("/login", json={"username": "boss", "password": PASSWORD}),
        client.get("/me", headers=alice),
        client.post("/send-email", json=CAMPAIGN, headers=boss),
        client.get("/analytics/users", headers=boss),
        client.get("/emails/alice@x.test", headers=boss),
        client.post("/update-score", json={"email_id": 1, "action": "report"}, headers=alice),
        client.get("/analytics/users/alice@x.test/history", headers=boss),
    ]
    for res in responses:
        assert res.status_code == 200, res.text
        assert '"password"' not in res.text
        assert "$argon2" not in res.text
        assert PASSWORD not in res.text


def test_server_decides_points_and_email_cannot_be_claimed_twice(client, db, login):
    alice = login("alice@x.test")
    unanswered = client.get("/emails/alice@x.test", headers=alice).json()[0]
    assert unanswered["original_body"] is None and unanswered["trap_explanation"] is None

    body = {"email_id": 1, "action": "report", "points": 9999, "username": "bob@x.test"}
    first = client.post("/update-score", json=body, headers=alice)
    assert (first.json()["points"], first.json()["new_score"]) == (20, 30)
    assert first.json()["email"]["original_body"] == "safe"
    assert client.post("/update-score", json=body, headers=alice).status_code == 409
    assert db.tables["users"][0]["score"] == 30
    assert db.tables["users"][1]["score"] == 0


def test_upstream_errors_are_not_leaked(client, monkeypatch):
    def boom(*args, **kwargs):
        raise requests.ConnectionError("secret-internal-host")

    monkeypatch.setattr(requests, "request", boom)
    res = client.post("/login", json={"username": "a", "password": "b"})
    assert res.status_code == 502
    assert "secret-internal-host" not in res.text


def test_full_demo_flow_without_supabase_or_gemini(client, monkeypatch):
    def forbidden(*args, **kwargs):
        raise AssertionError("the demo must not call external services")

    monkeypatch.setattr(main, "supabase", forbidden)
    monkeypatch.setattr(main, "get_model", forbidden)
    monkeypatch.setattr(requests, "request", forbidden)
    monkeypatch.setattr(main.genai, "list_models", forbidden)

    session = client.post("/demo/session").json()
    guest, headers = session["username"], bearer(session["access_token"])
    assert client.get("/me", headers=headers).json() == {
        "username": guest, "role": "employee", "score": 0, "demo": True
    }

    emails = client.get(f"/emails/{guest}", headers=headers).json()
    results = []
    for email in emails:
        res = client.post("/update-score", json={"email_id": email["id"], "action": "report"}, headers=headers)
        assert res.status_code == 200, res.text
        results.append(res.json()["points"])
    assert set(results) == {20, -5}  # a mix of phishing and safe emails

    assert client.get("/me", headers=headers).json()["score"] == sum(results)
    assert len(client.get(f"/analytics/users/{guest}/history", headers=headers).json()) == len(emails)
    again = client.post("/update-score", json={"email_id": 1, "action": "report"}, headers=headers)
    assert again.status_code == 409

    assert client.get("/emails/alice@x.test", headers=headers).status_code == 403
    assert client.get("/analytics/users", headers=headers).status_code == 403
    assert client.post("/send-email", json=CAMPAIGN, headers=headers).status_code == 403


def test_demo_claim_cannot_become_admin(client, db):
    assert client.get("/analytics/users", headers=bearer(forged(demo=True))).status_code == 403


@pytest.mark.parametrize("secret", ["", "too-short"])
def test_startup_fails_without_a_strong_secret(secret):
    result = subprocess.run(
        [sys.executable, "-c", "import main"],
        cwd=Path(__file__).resolve().parents[1],
        env={**os.environ, "JWT_SECRET": secret},
        capture_output=True,
        text=True,
    )
    assert result.returncode != 0
    assert "JWT_SECRET is missing or shorter than 32 characters" in result.stderr
