"""Create a manager (admin) or an employee. Only the Argon2id hash is stored.

Run from phishreflex-api:
    python scripts/create_user.py boss@company.example --role admin
    python scripts/create_user.py sam@company.example --generate
"""
import argparse
import getpass
import os
import secrets
import sys
from pathlib import Path

import psycopg
from pwdlib import PasswordHash

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from env import load_env  # noqa: E402


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("username", help="email address or login name")
    parser.add_argument("--role", choices=["employee", "admin"], default="employee")
    parser.add_argument("--generate", action="store_true", help="generate a password and print it once")
    args = parser.parse_args()

    load_env()
    url = os.environ.get("DATABASE_URL")
    if not url:
        print("DATABASE_URL must be set.")
        return 1

    username = args.username.strip().lower()
    if not 1 <= len(username) <= 254:
        print("The username must be 1 to 254 characters.")
        return 1

    if args.generate:
        password = secrets.token_urlsafe(18)
    else:
        password = getpass.getpass("Password: ")
        if password != getpass.getpass("Repeat password: "):
            print("The passwords do not match.")
            return 1
    if not 12 <= len(password) <= 128:  # 128 is the most the login route accepts
        print("The password must be 12 to 128 characters.")
        return 1

    with psycopg.connect(url, connect_timeout=30, prepare_threshold=None) as conn:
        # An existing account is never overwritten.
        created = conn.execute(
            "INSERT INTO users (username, password, role) VALUES (%s, %s, %s) "
            "ON CONFLICT (username) DO NOTHING RETURNING username",
            (username, PasswordHash.recommended().hash(password), args.role),
        ).fetchone()
    if created is None:
        print(f"{username} already exists. Nothing was changed.")
        return 1

    print(f"Created {args.role}: {username}")
    if args.generate:
        print(f"Password (shown once): {password}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
