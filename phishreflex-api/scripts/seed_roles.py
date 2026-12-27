"""Create the demo accounts: one admin and two employees. Safe to run again: it only adds what is missing.

Run from phishreflex-api:
    python scripts/seed_roles.py

Passwords are generated on the first run and kept in ../seed-credentials.local.json, which git ignores.
The database stores Argon2id hashes only.
"""
import json
import os
import secrets
import sys
from pathlib import Path

import psycopg
from pwdlib import PasswordHash

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from env import load_env  # noqa: E402

CREDENTIALS = Path(__file__).resolve().parents[2] / "seed-credentials.local.json"

ACCOUNTS = [
    ("admin@phishreflex.local", "admin"),
    ("employee1@phishreflex.local", "employee"),
    ("employee2@phishreflex.local", "employee"),
]


def ensure_accounts(conn: psycopg.Connection, accounts: list[tuple[str, str]]) -> int:
    """Create the accounts that are missing and check the rest. Returns how many cannot be used."""
    hasher = PasswordHash.recommended()
    passwords = json.loads(CREDENTIALS.read_text("utf-8")) if CREDENTIALS.exists() else {}
    problems = 0
    for username, role in accounts:
        row = conn.execute("SELECT password, role FROM users WHERE username = %s", (username,)).fetchone()
        if row is None:
            passwords[username] = f"Phish-{secrets.token_urlsafe(9)}"
            CREDENTIALS.write_text(json.dumps(passwords, indent=2), "utf-8")
            row = (hasher.hash(passwords[username]), role)
            conn.execute("INSERT INTO users (username, password, role) VALUES (%s, %s, %s)", (username, *row))
            state = "created"
        else:
            state = "exists "
        # An existing account is never changed, only checked.
        usable = row[1] == role and username in passwords and hasher.verify(passwords[username], row[0])
        problems += not usable
        print(f"{state} {role:8} {username:34} {'password ok' if usable else 'does not match the saved password or role'}")
    return problems


def main() -> int:
    load_env()
    url = os.environ.get("DATABASE_URL")
    if not url:
        print("DATABASE_URL must be set.")
        return 1
    with psycopg.connect(url, connect_timeout=30, prepare_threshold=None) as conn:
        return 1 if ensure_accounts(conn, ACCOUNTS) else 0


if __name__ == "__main__":
    sys.exit(main())
