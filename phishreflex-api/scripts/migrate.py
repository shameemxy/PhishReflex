"""Apply the numbered SQL files in migrations/ that have not been applied yet.

Run from phishreflex-api:  python scripts/migrate.py
"""
import os
import sys
from pathlib import Path

import psycopg

API_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(API_DIR))

from env import load_env  # noqa: E402


def main() -> int:
    load_env()
    # Migrations need the direct connection, not the transaction-mode pooler.
    url = os.environ.get("DATABASE_URL_UNPOOLED") or os.environ.get("DATABASE_URL")
    if not url:
        print("DATABASE_URL_UNPOOLED or DATABASE_URL must be set.")
        return 1

    applied = 0
    with psycopg.connect(url, autocommit=True, connect_timeout=30) as conn:
        conn.execute(
            "CREATE TABLE IF NOT EXISTS schema_migrations "
            "(version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())"
        )
        for path in sorted((API_DIR / "migrations").glob("*.sql")):
            with conn.transaction():
                conn.execute("SELECT pg_advisory_xact_lock(hashtext('schema_migrations'))")
                if conn.execute("SELECT 1 FROM schema_migrations WHERE version = %s", (path.name,)).fetchone():
                    continue
                conn.execute(path.read_text(encoding="utf-8"))
                conn.execute("INSERT INTO schema_migrations (version) VALUES (%s)", (path.name,))
            applied += 1
            print(f"applied: {path.name}")
    print(f"Done. {applied} migration(s) applied.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
