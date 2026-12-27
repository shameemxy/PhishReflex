"""Read-only figures for the dashboards, worked out from the emails and activity logs.

Nothing extra is stored. A campaign is every email with one subject sent in one transaction,
which is how /send-email writes them. Names and departments come from people.json.
"""
import json
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from pathlib import Path

PEOPLE_FILE = Path(__file__).resolve().parent / "people.json"
CAMPAIGN_DAYS = 14  # after this, an unanswered trap counts as "no answer"

REPORTED = "Successfully reported: "
CLICKED = "Fell for trap: "
FALSE_ALARM = "False alarm on safe email: "
OUTCOMES = {REPORTED: "reported", CLICKED: "clicked", FALSE_ALARM: "false_alarm"}


@lru_cache(maxsize=1)
def _people() -> dict:
    return json.loads(PEOPLE_FILE.read_text("utf-8")) if PEOPLE_FILE.exists() else {}


def person(username: str) -> dict:
    """Name, department and title. People missing from the file get a name from their address."""
    known = _people().get(username, {})
    guess = username.split("@")[0].replace(".", " ").replace("_", " ").title()
    return {
        "username": username,
        "name": known.get("name") or guess,
        "department": known.get("department") or "Other",
        "title": known.get("title") or "",
    }


def is_trap(email: dict) -> bool:
    return email["original_body"] != email["mutated_body"]


def read_action(action: str) -> tuple[str, str]:
    """Split a log line into its outcome and the email's subject."""
    for prefix, outcome in OUTCOMES.items():
        if action.startswith(prefix):
            return outcome, action[len(prefix) :]
    return "other", action


def streak(logs: list[dict]) -> int:
    """Traps reported in a row since the last one that worked. False alarms do not break it."""
    count = 0
    for log in reversed(logs):
        outcome, _ = read_action(log["action"])
        if outcome == "clicked":
            break
        count += outcome == "reported"
    return count


def scorecard(username: str, score: int, logs: list[dict], rank: int | None = None, people: int | None = None) -> dict:
    """One person's record. It never says how many traps are still waiting: that would be a hint."""
    history, running = [], 0
    for log in logs:
        outcome, subject = read_action(log["action"])
        running += log["points_change"]
        history.append(
            {
                "subject": subject,
                "outcome": outcome,
                "points": log["points_change"],
                "score": running,
                "at": log.get("created_at"),
            }
        )
    outcomes = [item["outcome"] for item in history]
    return {
        **person(username),
        "score": score,
        "rank": rank,
        "people": people,
        "streak": streak(logs),
        "reported": outcomes.count("reported"),
        "clicked": outcomes.count("clicked"),
        "false_alarms": outcomes.count("false_alarm"),
        "history": history,
    }


def overview(users: list[dict], emails: list[dict], logs: list[dict], now: datetime | None = None) -> dict:
    """People, campaigns and one result per email, for the admin screens."""
    now = now or datetime.now(timezone.utc)
    by_user, answers = defaultdict(list), defaultdict(list)
    for log in logs:
        by_user[log["username"]].append(log)
        outcome, subject = read_action(log["action"])
        answers[log["username"], subject].append((outcome, log["created_at"]))

    campaigns: dict[tuple, dict] = {}
    results = []
    for email in sorted(emails, key=lambda e: e["id"]):
        key = (email["created_at"], email["subject"])
        closed = now - email["created_at"] > timedelta(days=CAMPAIGN_DAYS)
        campaign = campaigns.setdefault(
            key,
            {
                "id": email["id"],
                "subject": email["subject"],
                "sent_at": email["created_at"].isoformat(),
                "is_trap": False,
                "active": not closed,
                "original_body": email["original_body"],
                "versions": [],
            },
        )
        trap = is_trap(email)
        campaign["is_trap"] = campaign["is_trap"] or trap
        version = {"body": email["mutated_body"], "explanation": email["trap_explanation"]}
        if version not in campaign["versions"]:
            campaign["versions"].append(version)

        outcome, answered_at = ("no_answer" if closed else "waiting") if trap else "safe", None
        waiting = answers[email["recipient"], email["subject"]]
        if email["is_resolved"] and waiting:
            outcome, answered_at = waiting.pop(0)
        results.append(
            {
                "campaign": campaign["id"],
                "username": email["recipient"],
                "outcome": outcome,
                "answered_at": answered_at and answered_at.isoformat(),
            }
        )

    # A trap campaign is finished once everybody has answered, even inside the two weeks.
    open_ids = {result["campaign"] for result in results if result["outcome"] == "waiting"}
    for campaign in campaigns.values():
        campaign["active"] = campaign["active"] and campaign["id"] in open_ids

    return {
        "people": [
            {**person(user["username"]), "score": user["score"], "streak": streak(by_user[user["username"]])}
            for user in users
        ],
        "campaigns": sorted(campaigns.values(), key=lambda c: c["sent_at"], reverse=True),
        "results": results,
    }
