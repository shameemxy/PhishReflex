import os
import sys
from datetime import datetime, timezone
from pathlib import Path

# Dummy settings, set before the app is imported. Local env files are never read.
os.environ.update(
    {
        "PYTHON_DOTENV_DISABLED": "1",
        "JWT_SECRET": "test-only-secret-not-used-anywhere-else-0123456789",
        "DATABASE_URL": "",  # unit tests never reach a real database
        "GEMINI_API_KEY": "test-key",
    }
)
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

import db as database  # noqa: E402
import demo  # noqa: E402
import main  # noqa: E402
from auth import password_hash  # noqa: E402

PASSWORD = "correct-horse-battery"


class FakeDb:
    """Stands in for the query functions in db.py."""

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
            "created_at": datetime(2026, 1, number, tzinfo=timezone.utc),
        }

    def _user(self, username):
        return next((u for u in self.tables["users"] if u["username"] == username), None)

    def fetch_user(self, username):
        user = self._user(username)
        return dict(user) if user else None

    def existing_usernames(self, usernames):
        return {name for name in usernames if self._user(name)}

    def list_employees(self):
        rows = [u for u in self.tables["users"] if u["role"] == "employee"]
        return [
            {k: u[k] for k in ("username", "role", "score")} for u in sorted(rows, key=lambda u: -u["score"])
        ]

    def get_email(self, email_id):
        return next((dict(e) for e in self.tables["emails"] if e["id"] == email_id), None)

    def list_emails(self, recipient):
        return [dict(e) for e in reversed(self.tables["emails"]) if e["recipient"] == recipient]

    def add_emails(self, emails):
        for email in emails:
            number = len(self.tables["emails"]) + 1
            self.tables["emails"].append(
                {"id": number, "is_resolved": False, "created_at": datetime(2026, 2, 1, tzinfo=timezone.utc), **email}
            )

    def list_history(self, username):
        return [dict(r) for r in self.tables["activity_logs"] if r["username"] == username]

    def read_overview(self):
        logs = [{**r, "created_at": datetime.fromisoformat(r["created_at"])} for r in self.tables["activity_logs"]]
        return self.list_employees(), [dict(e) for e in self.tables["emails"]], logs

    def read_record(self, username):
        user, employees = self._user(username), self.list_employees()
        higher = sum(e["score"] > user["score"] for e in employees) if user else 0
        standing = user and {
            "score": user["score"], "role": user["role"], "rank": higher + 1, "people": len(employees),
        }  # fmt: skip
        return standing, self.list_history(username)

    def claim_and_score(self, email_id, username, points, action):
        email = next(e for e in self.tables["emails"] if e["id"] == email_id and e["recipient"] == username)
        if email["is_resolved"]:
            return None
        email["is_resolved"] = True
        user = self._user(username)
        user["score"] += points
        self.tables["activity_logs"].append(
            {"username": username, "action": action, "points_change": points, "created_at": "2026-01-03T09:00:00+00:00"}
        )
        return dict(email), user["score"]


@pytest.fixture
def db(monkeypatch):
    fake = FakeDb()
    for name in (
        "fetch_user",
        "existing_usernames",
        "list_employees",
        "get_email",
        "list_emails",
        "add_emails",
        "list_history",
        "read_overview",
        "read_record",
        "claim_and_score",
    ):
        monkeypatch.setattr(database, name, getattr(fake, name))
    return fake


@pytest.fixture
def client():
    demo._sessions.clear()
    main.get_client.cache_clear()
    return TestClient(main.app)


@pytest.fixture
def login(client, db):
    def _login(username):
        res = client.post("/login", json={"username": username, "password": PASSWORD})
        assert res.status_code == 200, res.text
        return {"Authorization": f"Bearer {res.json()['access_token']}"}

    return _login
