"""Postgres access. The pool opens on first use, so the app and the demo run with no database."""
import logging
import os
import threading
from contextlib import contextmanager

import psycopg
from fastapi import HTTPException
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from auth import unauthorized

logger = logging.getLogger("phishreflex")

_pool: ConnectionPool | None = None
_pool_lock = threading.Lock()


def get_pool() -> ConnectionPool:
    global _pool
    url = os.environ.get("DATABASE_URL")
    if not url:
        raise HTTPException(status_code=503, detail="Database is not configured")
    with _pool_lock:
        if _pool is None:
            _pool = ConnectionPool(
                url,
                min_size=0,  # hold nothing open, so the database can scale to zero
                max_size=5,
                timeout=15,
                max_idle=240,  # close before the 5 minute suspend does it for us
                check=ConnectionPool.check_connection,  # replace connections dropped by a suspend
                # The pooled URL is PgBouncer in transaction mode: no server-side prepared statements.
                kwargs={"row_factory": dict_row, "prepare_threshold": None, "connect_timeout": 10},
                open=True,
            )
        return _pool


def close_pool() -> None:
    global _pool
    with _pool_lock:
        if _pool is not None:
            _pool.close()
            _pool = None


@contextmanager
def connection():
    """One transaction: committed when the block ends, rolled back if it raises."""
    try:
        with get_pool().connection() as conn:
            yield conn
    except psycopg.DataError:
        raise HTTPException(status_code=422, detail="Invalid input")
    except psycopg.Error:
        logger.exception("Database request failed")
        raise HTTPException(status_code=503, detail="Data service unavailable")


def fetch_user(username: str) -> dict | None:
    with connection() as conn:
        return conn.execute(
            "SELECT username, password, role, score FROM users WHERE username = %s", (username,)
        ).fetchone()


def existing_usernames(usernames: list[str]) -> set[str]:
    with connection() as conn:
        rows = conn.execute("SELECT username FROM users WHERE username = ANY(%s)", (usernames,)).fetchall()
    return {row["username"] for row in rows}


def list_employees() -> list[dict]:
    with connection() as conn:
        return conn.execute(
            "SELECT username, role, score FROM users WHERE role = 'employee' ORDER BY score DESC, username"
        ).fetchall()


def get_email(email_id: int) -> dict | None:
    with connection() as conn:
        return conn.execute("SELECT * FROM emails WHERE id = %s", (email_id,)).fetchone()


def list_emails(recipient: str) -> list[dict]:
    with connection() as conn:
        return conn.execute("SELECT * FROM emails WHERE recipient = %s ORDER BY id DESC", (recipient,)).fetchall()


def add_emails(emails: list[dict]) -> None:
    """Store a whole campaign, or none of it."""
    with connection() as conn:
        for email in emails:
            conn.execute(
                "INSERT INTO emails (recipient, subject, original_body, mutated_body, trap_explanation) "
                "VALUES (%(recipient)s, %(subject)s, %(original_body)s, %(mutated_body)s, %(trap_explanation)s)",
                email,
            )


def list_history(username: str) -> list[dict]:
    with connection() as conn:
        rows = conn.execute(
            "SELECT action, points_change, created_at FROM activity_logs "
            "WHERE username = %s ORDER BY created_at, id",
            (username,),
        ).fetchall()
    return [{**row, "created_at": row["created_at"].isoformat()} for row in rows]


def read_overview() -> tuple[list[dict], list[dict], list[dict]]:
    """Employees, plus the last year of emails and answers, for the admin dashboards."""
    # A pipeline sends the queries together, so a far-away database costs one round trip, not three.
    with connection() as conn, conn.pipeline():
        users = conn.execute("SELECT username, score FROM users WHERE role = 'employee' ORDER BY score DESC, username")
        emails = conn.execute("SELECT * FROM emails WHERE created_at > now() - interval '1 year' ORDER BY id")
        logs = conn.execute(
            "SELECT username, action, created_at FROM activity_logs "
            "WHERE created_at > now() - interval '1 year' ORDER BY created_at, id"
        )
        return users.fetchall(), emails.fetchall(), logs.fetchall()


def read_record(username: str) -> tuple[dict | None, list[dict]]:
    """A person's score and place among the employees, with every answer they gave."""
    with connection() as conn, conn.pipeline():
        standing = conn.execute(
            "SELECT u.score, u.role, "
            "(SELECT count(*) + 1 FROM users o WHERE o.role = 'employee' AND o.score > u.score) AS rank, "
            "(SELECT count(*) FROM users o WHERE o.role = 'employee') AS people "
            "FROM users u WHERE u.username = %s",
            (username,),
        )
        logs = conn.execute(
            "SELECT action, points_change, created_at FROM activity_logs WHERE username = %s ORDER BY created_at, id",
            (username,),
        )
        return standing.fetchone(), logs.fetchall()


def claim_and_score(email_id: int, username: str, points: int, action: str) -> tuple[dict, int] | None:
    """Claim the email, add the points and log it in one transaction. None means already resolved."""
    with connection() as conn:
        # The row lock makes a second request wait, then match nothing.
        email = conn.execute(
            "UPDATE emails SET is_resolved = TRUE "
            "WHERE id = %s AND recipient = %s AND NOT is_resolved RETURNING *",
            (email_id, username),
        ).fetchone()
        if email is None:
            return None
        account = conn.execute(
            "UPDATE users SET score = score + %s WHERE username = %s RETURNING score", (points, username)
        ).fetchone()
        if account is None:
            raise unauthorized("Account no longer exists")
        conn.execute(
            "INSERT INTO activity_logs (username, action, points_change) VALUES (%s, %s, %s)",
            (username, action, points),
        )
    return email, account["score"]
