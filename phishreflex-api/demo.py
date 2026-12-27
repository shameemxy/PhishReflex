"""In-memory sandbox for guest users. Nothing here touches the database or Gemini."""
import secrets
import threading
import time
from datetime import datetime, timedelta, timezone

from auth import DEMO_TOKEN_MINUTES, unauthorized

MAX_SESSIONS = 500
_sessions: dict[str, dict] = {}
_lock = threading.Lock()

# (subject, original body, mutated body, explanation). Equal bodies mean the email is safe.
# A first line that starts with "From:" is shown as the sender.
_SAMPLES = [
    (
        "Team lunch on Friday",
        "From: Meera Joshi <meera.joshi@company.example>\n\n"
        "Hi all,\n\nWe are having a team lunch this Friday at 1 PM in the cafeteria. No need to RSVP.\n\nMeera",
        None,
        "Safe Email: No mutation applied.",
    ),
    (
        "Password expires today",
        "From: IT Support <it@company.example>\n\n"
        "Hello,\n\nYour password will expire in 14 days. You can change it from the usual account settings page.\n\n"
        "IT Support",
        "From: IT Support <support@it-helpdesk-verify.example>\n\n"
        "Hello,\n\nURGENT: Your password expires in 2 HOURS. Verify your current password at "
        "http://it-helpdesk-verify.example or you will be locked out.\n\nIT Support",
        "False urgency, a threat of lockout, and a link to a domain that is not the company's.",
    ),
    (
        "Updated holiday calendar",
        "From: HR Team <hr@company.example>\n\n"
        "Hello,\n\nThe holiday calendar for next year is now on the HR page of the intranet.\n\nHR Team",
        None,
        "Safe Email: No mutation applied.",
    ),
    (
        "Invoice approval needed",
        "From: Farhan Siddiqui <farhan.siddiqui@company.example>\n\n"
        "Hi,\n\nPlease review the vendor invoice in the finance portal when you have time this week.\n\nFarhan",
        "From: Chief Executive <ceo.office@company-mail.example>\n\n"
        "Hi,\n\nThis is the CEO. I am in a meeting and cannot talk. Approve the attached invoice in the next "
        "20 minutes and keep this between us.",
        "Impersonating an executive, demanding secrecy and speed, and blocking verification.",
    ),
    (
        "Your parcel could not be delivered",
        "From: Front Desk <reception@company.example>\n\n"
        "Hello,\n\nYour parcel is at the front desk. Collect it with your ID card before 6 PM.\n\nFront Desk",
        "From: Parcel Service <help@parcel-release.example>\n\n"
        "Hello,\n\nYour parcel is on hold. Pay a small redelivery fee with your card at "
        "http://parcel-release.example within 24 hours.\n\nParcel Service",
        "Unexpected payment request for card details through an unfamiliar link.",
    ),
]


def _build_emails(username: str) -> list[dict]:
    return [
        {
            "id": number,
            "recipient": username,
            "subject": subject,
            "original_body": original,
            "mutated_body": mutated or original,
            "trap_explanation": explanation,
            "is_resolved": False,
            "created_at": datetime.now(timezone.utc) - timedelta(hours=5 * number - 4),
        }
        for number, (subject, original, mutated, explanation) in enumerate(_SAMPLES, start=1)
    ]


def create_session() -> str:
    username = f"guest-{secrets.token_hex(8)}"
    now = time.monotonic()
    with _lock:
        for name in [n for n, s in _sessions.items() if s["expires"] <= now]:
            del _sessions[name]
        while len(_sessions) >= MAX_SESSIONS:
            del _sessions[next(iter(_sessions))]  # oldest first, so new visitors always get in
        _sessions[username] = {
            "expires": now + DEMO_TOKEN_MINUTES * 60,
            "score": 0,
            "emails": _build_emails(username),
            "history": [],
        }
    return username


def get_session(username: str) -> dict:
    session = _sessions.get(username)
    if session is None or session["expires"] <= time.monotonic():
        raise unauthorized("Demo session expired")
    return session


def find_email(username: str, email_id: int) -> dict | None:
    return next((e for e in get_session(username)["emails"] if e["id"] == email_id), None)


def apply_score(username: str, email_id: int, points: int, action: str) -> int | None:
    """Claim the email and add the points atomically. None means it was already resolved."""
    with _lock:
        session = get_session(username)
        email = find_email(username, email_id)
        if email["is_resolved"]:
            return None
        email["is_resolved"] = True
        session["score"] += points
        session["history"].append(
            {"action": action, "points_change": points, "created_at": datetime.now(timezone.utc).isoformat()}
        )
        return session["score"]
