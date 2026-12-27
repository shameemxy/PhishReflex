"""Runs against a real database. Set TEST_DATABASE_URL to run: pytest -m integration"""
import os
import secrets
import threading

import psycopg
import pytest
from fastapi import HTTPException

import db
from auth import password_hash
from conftest import PASSWORD

URL = os.environ.get("TEST_DATABASE_URL")
pytestmark = [pytest.mark.integration, pytest.mark.skipif(not URL, reason="TEST_DATABASE_URL is not set")]


@pytest.fixture
def account(monkeypatch):
    """A throwaway employee. Deleting it cascades to its emails and logs."""
    monkeypatch.setenv("DATABASE_URL", URL)
    name = f"e2e-{secrets.token_hex(6)}@example.com"
    with psycopg.connect(URL, autocommit=True) as conn:
        conn.execute("INSERT INTO users (username, password) VALUES (%s, %s)", (name, password_hash.hash(PASSWORD)))
        try:
            yield name
        finally:
            db.close_pool()
            conn.execute("DELETE FROM users WHERE username = %s", (name,))


def new_email(recipient):
    db.add_emails(
        [
            {
                "recipient": recipient,
                "subject": "s",
                "original_body": "safe",
                "mutated_body": "trap",
                "trap_explanation": "why",
            }
        ]
    )
    return db.list_emails(recipient)[0]["id"]


def state(name, email_id):
    return db.fetch_user(name)["score"], db.get_email(email_id)["is_resolved"], len(db.list_history(name))


def test_simultaneous_requests_score_once(client, account):
    token = client.post("/login", json={"username": account, "password": PASSWORD}).json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    for attempt in range(1, 4):
        email_id = new_email(account)
        barrier, results = threading.Barrier(2), []

        def report():
            barrier.wait()
            results.append(db.claim_and_score(email_id, account, 20, "reported"))

        threads = [threading.Thread(target=report) for _ in range(2)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join(30)
        assert sorted(result is None for result in results) == [False, True]
        assert state(account, email_id) == (20 * attempt, True, attempt)
        again = client.post("/update-score", json={"email_id": email_id, "action": "report"}, headers=headers)
        assert again.status_code == 409


def test_second_claim_waits_for_the_first_transaction(account):
    email_id = new_email(account)
    results = []
    with psycopg.connect(URL) as first:
        first.execute("UPDATE emails SET is_resolved = TRUE WHERE id = %s", (email_id,))
        second = threading.Thread(target=lambda: results.append(db.claim_and_score(email_id, account, 20, "x")))
        second.start()
        second.join(2)
        assert second.is_alive()  # blocked on the row lock
        first.commit()
    second.join(30)
    assert results == [None]
    assert state(account, email_id) == (0, True, 0)


def test_a_failed_log_write_rolls_back_the_claim_and_the_score(account):
    email_id = new_email(account)
    with pytest.raises(HTTPException):
        db.claim_and_score(email_id, account, 20, None)  # NOT NULL violation on the last statement
    assert state(account, email_id) == (0, False, 0)


@pytest.mark.parametrize(
    "sql",
    [
        "UPDATE users SET password = 'plaintext' WHERE username = %s",
        "UPDATE users SET role = 'root' WHERE username = %s",
        "INSERT INTO users (username, password) SELECT username, password FROM users WHERE username = %s",
    ],
)
def test_schema_rejects_bad_rows(account, sql):
    with psycopg.connect(URL) as conn, pytest.raises(psycopg.IntegrityError):
        conn.execute(sql, (account,))
