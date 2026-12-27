from datetime import datetime, timedelta, timezone

import insights

NOW = datetime(2026, 6, 30, 12, tzinfo=timezone.utc)


def email(number, recipient, days_ago, trap=True, resolved=False, subject="Payroll"):
    return {
        "id": number,
        "recipient": recipient,
        "subject": subject,
        "original_body": "safe",
        "mutated_body": "trap" if trap else "safe",
        "trap_explanation": "why",
        "is_resolved": resolved,
        "created_at": NOW - timedelta(days=days_ago),
    }


def log(username, action, minutes_after, days_ago):
    return {"username": username, "action": action, "created_at": NOW - timedelta(days=days_ago, minutes=-minutes_after)}


def test_emails_sent_together_are_one_campaign_with_an_outcome_each():
    users = [{"username": name, "score": 0} for name in ("a@x.test", "b@x.test", "c@x.test")]
    emails = [email(1, "a@x.test", 30, resolved=True), email(2, "b@x.test", 30, resolved=True), email(3, "c@x.test", 30)]
    logs = [log("a@x.test", "Successfully reported: Payroll", 5, 30), log("b@x.test", "Fell for trap: Payroll", 9, 30)]
    data = insights.overview(users, emails, logs, NOW)

    assert [(c["id"], c["is_trap"], c["active"]) for c in data["campaigns"]] == [(1, True, False)]
    assert [r["outcome"] for r in data["results"]] == ["reported", "clicked", "no_answer"]
    assert data["people"][0]["streak"] == 1 and data["people"][1]["streak"] == 0


def test_the_same_subject_sent_twice_stays_two_campaigns():
    users = [{"username": "a@x.test", "score": 0}]
    emails = [email(1, "a@x.test", 40, resolved=True), email(2, "a@x.test", 2, resolved=True)]
    logs = [log("a@x.test", "Fell for trap: Payroll", 5, 40), log("a@x.test", "Successfully reported: Payroll", 5, 2)]
    data = insights.overview(users, emails, logs, NOW)
    assert [(r["campaign"], r["outcome"]) for r in data["results"]] == [(1, "clicked"), (2, "reported")]


def test_a_recent_campaign_is_active_until_everybody_has_answered():
    users = [{"username": "a@x.test", "score": 0}]
    waiting = insights.overview(users, [email(1, "a@x.test", 2)], [], NOW)
    assert waiting["campaigns"][0]["active"] and waiting["results"][0]["outcome"] == "waiting"
    done = insights.overview(
        users, [email(1, "a@x.test", 2, resolved=True)], [log("a@x.test", "Fell for trap: Payroll", 5, 2)], NOW
    )
    assert not done["campaigns"][0]["active"]
    safe = insights.overview(users, [email(1, "a@x.test", 2, trap=False)], [], NOW)
    assert safe["results"][0]["outcome"] == "safe" and not safe["campaigns"][0]["is_trap"]


def test_streak_survives_a_false_alarm_and_ends_with_a_click():
    actions = ["Successfully reported: A", "Fell for trap: B", "Successfully reported: C", "False alarm on safe email: D"]
    assert insights.streak([{"action": action} for action in actions]) == 1


def test_unknown_people_get_a_readable_name():
    assert insights.person("sam.lee@company.example")["name"] == "Sam Lee"
    assert insights.person("sam.lee@company.example")["department"] == "Other"


def test_overview_is_for_admins_and_a_scorecard_for_its_owner(client, login):
    boss, alice = login("boss"), login("alice@x.test")
    assert client.get("/analytics/overview").status_code == 401
    assert client.get("/analytics/overview", headers=alice).status_code == 403
    assert client.get("/scorecard/bob@x.test", headers=alice).status_code == 403

    client.post("/update-score", json={"email_id": 1, "action": "report"}, headers=alice)
    own = client.get("/scorecard/alice@x.test", headers=alice).json()
    assert (own["score"], own["rank"], own["people"], own["reported"], own["streak"]) == (30, 1, 3, 1, 1)
    # A trap that is still waiting must not show up anywhere in a scorecard.
    assert "waiting" not in own and "received" not in own

    res = client.get("/analytics/overview", headers=boss)
    assert res.status_code == 200 and "$argon2" not in res.text and '"password"' not in res.text
    assert {r["outcome"] for r in res.json()["results"]} == {"reported", "no_answer"}
    assert client.get("/scorecard/nobody@x.test", headers=boss).status_code == 404


def test_guest_scorecard_needs_no_database(client):
    session = client.post("/demo/session").json()
    headers = {"Authorization": f"Bearer {session['access_token']}"}
    client.post("/update-score", json={"email_id": 2, "action": "report"}, headers=headers)
    card = client.get(f"/scorecard/{session['username']}", headers=headers).json()
    assert (card["name"], card["score"], card["rank"], card["reported"]) == ("Guest", 20, None, 1)
    assert client.get("/analytics/overview", headers=headers).status_code == 403
