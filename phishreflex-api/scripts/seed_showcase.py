"""Fill the demo company with ten employees, four phishing campaigns and everyday mail.

Run from phishreflex-api:
    python scripts/seed_showcase.py

Safe to run again: it adds what is missing, moves the demo mail's dates up to today, and deletes nothing.
It only touches the demo accounts listed in people.json. Passwords are generated once and kept in
../seed-credentials.local.json, which git ignores. The database stores Argon2id hashes only.
All addresses in the emails end in .example or .local, so no link leads anywhere real.
"""
import json
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import psycopg

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from env import load_env  # noqa: E402
from insights import CLICKED, FALSE_ALARM, PEOPLE_FILE, REPORTED  # noqa: E402
from scripts.seed_roles import ensure_accounts  # noqa: E402

HOME = "phishreflex.local"
SAFE = "Safe Email: No mutation applied."
ADMIN = f"admin@{HOME}"

PRIYA, FARHAN = f"employee1@{HOME}", f"employee2@{HOME}"
ARJUN, LEENA, MEERA, RAHUL, NISHA, OMAR, VIKRAM, ANANYA = (
    f"{name}@{HOME}"
    for name in (
        "arjun.mehta", "leena.thomas", "meera.joshi", "rahul.shetty",
        "nisha.kapoor", "omar.haddad", "vikram.rao", "ananya.das",
    )
)  # fmt: skip
EVERYONE = [PRIYA, ARJUN, FARHAN, LEENA, MEERA, RAHUL, NISHA, OMAR, VIKRAM, ANANYA]


def mail(sender: str, *paragraphs: str) -> str:
    return "\n\n".join([f"From: {sender}", *paragraphs])


# Two versions of each trap: an easy one for low scores and a careful one for high scores.
CAMPAIGNS = [
    {
        "subject": "Payslip ready for this month",
        "days_ago": 63,
        "original": mail(
            f"Payroll Team <payroll@{HOME}>",
            "Hello,",
            "This month's payslips are ready. You can read yours in the staff portal, under Pay.",
            "There is nothing else you need to do.",
            "Payroll Team",
        ),
        "easy": (
            mail(
                "Payroll Team <payroll@phishreflex-payroll.example>",
                "Hello,",
                "We could not pay your salary this month because your bank details are missing.",
                "Send your account number and your password within 2 hours at "
                "http://phishreflex-payroll.example/confirm or your salary will be withheld.",
                "Payroll Team",
            ),
            "A threat about your salary, a two-hour limit, and a request for a password on an outside address. "
            "Payroll never asks for a password.",
        ),
        "hard": (
            mail(
                "Payroll Team <payroll@phishref1ex.example>",
                "Hello,",
                "This month's payslips are ready. We moved to a new pay provider, so please sign in once "
                "with your work password to keep your payment date: https://pay.phishref1ex.example/start",
                "If you do this before 5 pm today, nothing changes for you.",
                "Payroll Team",
            ),
            "The sender's address spells the company name with the number 1 instead of the letter l, and the "
            "link asks for your work password on that same address.",
        ),
        "answers": {
            PRIYA: (REPORTED, 11), ARJUN: (REPORTED, 24), FARHAN: (CLICKED, 6), LEENA: (CLICKED, 9), MEERA: (REPORTED, 38),
            NISHA: (CLICKED, 3), OMAR: (CLICKED, 14), VIKRAM: (REPORTED, 72),
        },
    },
    {
        "subject": "Budget file shared with you",
        "days_ago": 38,
        "original": mail(
            f"Leena Thomas <leena.thomas@{HOME}>",
            "Hi,",
            "I have put the new budget file in our shared drive, in the Planning folder.",
            "Please add your numbers before the review on Thursday.",
            "Leena",
        ),
        "easy": (
            mail(
                "File Share <no-reply@docs-share-secure.example>",
                "Hello,",
                "A private budget file was shared with you. It will be deleted in 1 hour.",
                "Sign in with your email password to open it: http://docs-share-secure.example/budget",
                "File Share",
            ),
            "Nobody is named as the sender, the file disappears in an hour, and the link wants your email password.",
        ),
        "hard": (
            mail(
                "Leena Thomas <leena.thomas@phishreflex-files.example>",
                "Hi,",
                "I have put the new budget file in a new place because the old drive is full. Please sign in "
                "here and add your numbers: https://phishreflex-files.example/planning/budget",
                "The review is today, so I need this in the next 30 minutes. I am in meetings, so please do not call.",
                "Leena",
            ),
            "A colleague's name on an outside address, sudden time pressure, and a request not to call. "
            "Not being allowed to check is itself a warning sign.",
        ),
        "answers": {
            PRIYA: (REPORTED, 7), ARJUN: (REPORTED, 19), FARHAN: (REPORTED, 41), LEENA: (CLICKED, 12), MEERA: (REPORTED, 16),
            RAHUL: (REPORTED, 55), NISHA: (CLICKED, 5), OMAR: (CLICKED, 21),
        },
    },
    {
        "subject": "Parcel waiting for you",
        "days_ago": 20,
        "original": mail(
            f"Front Desk <reception@{HOME}>",
            "Hello,",
            "A parcel with your name is at reception. Collect it with your ID card before 6 pm.",
            "Front Desk",
        ),
        "easy": (
            mail(
                "Parcel Service <help@parcel-release.example>",
                "Hello,",
                "Your parcel is on hold. Pay a release fee with your card within 24 hours at "
                "http://parcel-release.example/pay or it goes back to the sender.",
                "Parcel Service",
            ),
            "An unexpected fee, a card payment on an unknown address, and a deadline to stop you from thinking.",
        ),
        "hard": (
            mail(
                "Front Desk <reception@phishreflex-desk.example>",
                "Hello,",
                "A parcel with your name is at reception, but the courier is waiting for a small customs payment.",
                "Please pay by card before 6 pm today, then collect it with your ID card: "
                "https://phishreflex-desk.example/parcel",
                "Front Desk",
            ),
            "It reads like the usual reception note, but reception never takes payments and the address is not ours.",
        ),
        "answers": {
            PRIYA: (REPORTED, 4), ARJUN: (REPORTED, 9), FARHAN: (REPORTED, 26), LEENA: (REPORTED, 33), MEERA: (REPORTED, 13),
            RAHUL: (REPORTED, 47), NISHA: (CLICKED, 8), OMAR: (REPORTED, 62), VIKRAM: (CLICKED, 17),
        },
    },
    {
        "subject": "Your mailbox is almost full",
        "days_ago": 2,
        "original": mail(
            f"IT Support <it@{HOME}>",
            "Hello,",
            "Your mailbox is 91% full. Please empty your deleted items when you have a moment.",
            "You do not need to sign in anywhere for this.",
            "IT Support",
        ),
        "easy": (
            mail(
                "IT Support <support@mailbox-upgrade.example>",
                "Dear user,",
                "FINAL NOTICE: your mailbox is full and will be deactivated in 3 hours.",
                "Verify your password now to keep your emails: http://mailbox-upgrade.example/verify",
                "IT Support",
            ),
            "A final notice, a threat to close your mailbox, and a link that asks for your password. "
            "It also does not know your name.",
        ),
        "hard": (
            mail(
                "IT Support <it@phishreflex-it.example>",
                "Hello,",
                "Your mailbox is 91% full, so we are adding more space for your team this evening.",
                "To be included, please confirm your account with the 6-digit sign-in code we just sent to your "
                "phone: https://phishreflex-it.example/storage",
                "IT Support",
            ),
            "Nobody needs your sign-in code to add storage. Whoever has that code can sign in as you.",
        ),
        "answers": {
            ARJUN: (REPORTED, 15), LEENA: (REPORTED, 44), MEERA: (REPORTED, 21), OMAR: (CLICKED, 6), ANANYA: (REPORTED, 90),
        },
    },
]

# Everyday mail with no trap in it.
EVERYDAY = [
    ("Welcome to our two new colleagues", 26, f"Meera Joshi <meera.joshi@{HOME}>", {}, [
        "Hi all,", "Two people join us on Monday: one in Sales and one in Operations.",
        "Come and say hello at 10 am in the kitchen. There will be cake.", "Meera"]),
    ("New visitor badges at reception", 12, f"Front Desk <reception@{HOME}>", {RAHUL: 35}, [
        "Hello,", "From this week, visitors wear a yellow badge. Please bring your guests to reception first.",
        "Old badges can go in the box by the door.", "Front Desk"]),
    ("Planned work on the staff portal", 6, f"IT Support <it@{HOME}>", {}, [
        "Hello,", "The staff portal will be closed on Saturday from 8 am to 11 am while we update it.",
        "Your work is saved and you do not need to do anything.", "IT Support"]),
    ("Fire drill on Wednesday", 1, f"Vikram Rao <vikram.rao@{HOME}>", {ANANYA: 28}, [
        "Hi all,", "We have a fire drill on Wednesday at 11 am. Leave by the nearest stairs and meet in the car park.",
        "It takes about fifteen minutes.", "Vikram"]),
]  # fmt: skip

EASY_FOR = {FARHAN, NISHA, OMAR, VIKRAM, ANANYA}  # lower scores at the time, so they got the easier version


def build() -> list[dict]:
    """Every demo email, with its answer if there is one."""
    today = datetime.now(timezone.utc).replace(hour=4, minute=0, second=0, microsecond=0)
    rows = []
    for number, campaign in enumerate(CAMPAIGNS):
        sent = today - timedelta(days=campaign["days_ago"]) + timedelta(minutes=37 * number)
        for person in EVERYONE:
            body, why = campaign["easy" if person in EASY_FOR else "hard"]
            action, minutes = campaign["answers"].get(person, (None, 0))
            rows.append(
                {
                    "recipient": person, "subject": campaign["subject"], "original": campaign["original"], "mutated": body,
                    "why": why, "sent": sent, "action": action, "answered": sent + timedelta(minutes=minutes),
                }
            )  # fmt: skip
    for number, (subject, days_ago, sender, alarms, paragraphs) in enumerate(EVERYDAY):
        sent = today - timedelta(days=days_ago) + timedelta(minutes=23 * number + 90)
        body = mail(sender, *paragraphs)
        for person in EVERYONE:
            rows.append(
                {
                    "recipient": person, "subject": subject, "original": body, "mutated": body, "why": SAFE, "sent": sent,
                    "action": FALSE_ALARM if person in alarms else None,
                    "answered": sent + timedelta(minutes=alarms.get(person, 0)),
                }
            )  # fmt: skip
    return sorted(rows, key=lambda row: row["sent"])


POINTS = {REPORTED: 20, CLICKED: -10, FALSE_ALARM: -5}  # the same values as score_action in main.py


def seed_mail(conn: psycopg.Connection) -> tuple[int, int]:
    """One transaction. New rows are added; rows from an earlier run only get newer dates."""
    known = {
        (row[0], row[1])
        for row in conn.execute("SELECT recipient, subject FROM emails WHERE recipient = ANY(%s)", (EVERYONE,))
    }
    rows = build()
    new = [row for row in rows if (row["recipient"], row["subject"]) not in known]
    old = [row for row in rows if (row["recipient"], row["subject"]) in known]
    with conn.cursor() as cursor:
        if new:
            cursor.executemany(
                "INSERT INTO emails (recipient, subject, original_body, mutated_body, trap_explanation, is_resolved, created_at) "
                "VALUES (%(recipient)s, %(subject)s, %(original)s, %(mutated)s, %(why)s, %(done)s, %(sent)s)",
                [{**row, "done": row["action"] is not None} for row in new],
            )
        answered = [
            {**row, "line": row["action"] + row["subject"], "points": POINTS[row["action"]]} for row in new if row["action"]
        ]
        if answered:
            answered.sort(key=lambda row: row["answered"])
            cursor.executemany(
                "INSERT INTO activity_logs (username, action, points_change, created_at) "
                "VALUES (%(recipient)s, %(line)s, %(points)s, %(answered)s)",
                answered,
            )
            cursor.executemany(
                "UPDATE users SET score = score + %(points)s WHERE username = %(recipient)s", answered
            )
        if old:
            cursor.executemany(
                "UPDATE emails SET created_at = %(sent)s WHERE recipient = %(recipient)s AND subject = %(subject)s", old
            )
            # An answer given by hand since the last run keeps its place, half an hour after the email.
            cursor.executemany(
                "UPDATE activity_logs SET created_at = %(at)s WHERE username = %(recipient)s AND action = ANY(%(lines)s)",
                [
                    {
                        "recipient": row["recipient"],
                        "lines": [prefix + row["subject"] for prefix in POINTS],
                        "at": row["answered"] if row["action"] else row["sent"] + timedelta(minutes=30),
                    }
                    for row in old
                ],
            )
    return len(new), len(old)


def main() -> int:
    load_env()
    url = os.environ.get("DATABASE_URL_UNPOOLED") or os.environ.get("DATABASE_URL")
    if not url:
        print("DATABASE_URL must be set.")
        return 1
    listed = set(json.loads(PEOPLE_FILE.read_text("utf-8")))
    if listed != {ADMIN, *EVERYONE}:
        print("people.json and this script name different people.")
        return 1
    with psycopg.connect(url, connect_timeout=30, prepare_threshold=None) as conn:
        problems = ensure_accounts(conn, [(ADMIN, "admin"), *((person, "employee") for person in EVERYONE)])
        added, refreshed = seed_mail(conn)
    print(f"Showcase ready. {added} email(s) added, {refreshed} brought up to date, nothing deleted.")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
