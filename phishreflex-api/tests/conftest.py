import os
import sys
from pathlib import Path

# Dummy settings, set before the app is imported. The real .env is never read.
os.environ.update(
    {
        "PYTHON_DOTENV_DISABLED": "1",
        "JWT_SECRET": "test-only-secret-not-used-anywhere-else-0123456789",
        "SUPABASE_URL": "http://supabase.invalid",
        "SUPABASE_KEY": "test-key",
        "GEMINI_API_KEY": "test-key",
    }
)
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

import demo  # noqa: E402
import main  # noqa: E402
from auth import password_hash  # noqa: E402

PASSWORD = "correct-horse-battery"


class FakeSupabase:
    """Stands in for main.supabase, understanding the few filters the app uses."""

    def __init__(self):
        hashed = password_hash.hash(PASSWORD)
        self.tables = {
            "users": [
                {"username": "alice@x.test", "password": hashed, "role": "employee", "score": 10},
                {"username": "bob@x.test", "password": hashed, "role": "employee", "score": 0},
                {"username": "boss", "password": hashed, "role": "admin", "score": 0},
                {"username": "legacy@x.test", "password": PASSWORD, "role": "employee", "score": 0},
            ],
            "emails": [
                self._email(1, "alice@x.test", "safe", "trap"),
                self._email(2, "bob@x.test", "safe", "trap"),
            ],
            "activity_logs": [],
        }

    @staticmethod
    def _email(number, recipient, original, mutated):
        return {
            "id": number,
            "recipient": recipient,
            "subject": f"Subject {number}",
            "original_body": original,
            "mutated_body": mutated,
            "trap_explanation": "why",
            "is_resolved": False,
        }

    def __call__(self, method, table, *, params=None, body=None):
        if method == "POST":
            row = dict(body)
            if table == "emails":
                row = {"id": len(self.tables[table]) + 1, "is_resolved": False, **row}
            self.tables[table].append(row)
            return [row]
        rows = self.tables[table]
        for column, condition in (params or {}).items():
            if condition == "not.is.true":
                rows = [r for r in rows if r[column] is not True]
            elif str(condition).startswith("eq."):
                rows = [r for r in rows if str(r[column]) == condition[3:]]
        if method == "PATCH":
            for row in rows:
                row.update(body)
        return [dict(r) for r in rows]


@pytest.fixture
def db(monkeypatch):
    fake = FakeSupabase()
    monkeypatch.setattr(main, "supabase", fake)
    return fake


@pytest.fixture
def client():
    demo._sessions.clear()
    return TestClient(main.app)


@pytest.fixture
def login(client, db):
    def _login(username):
        res = client.post("/login", json={"username": username, "password": PASSWORD})
        assert res.status_code == 200, res.text
        return {"Authorization": f"Bearer {res.json()['access_token']}"}

    return _login
