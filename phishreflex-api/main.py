import json
import logging
import os
import threading
from functools import lru_cache
from typing import Literal

import google.generativeai as genai
import requests
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

load_dotenv()

import demo  # noqa: E402  (auth reads JWT_SECRET on import, so .env must be loaded first)
from auth import (  # noqa: E402
    CurrentUser,
    create_token,
    get_current_user,
    require_admin,
    require_self_or_admin,
    unauthorized,
    verify_password,
)

logger = logging.getLogger("phishreflex")

app = FastAPI()

allowed_origins = os.environ.get("ALLOWED_ORIGINS") or "http://localhost:5173,http://127.0.0.1:5173"
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in allowed_origins.split(",") if origin.strip()],
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"],
)

# Serialises read-then-write score updates (holds for a single server process).
score_lock = threading.Lock()


# --- EXTERNAL SERVICES ---
def supabase(method: str, table: str, *, params: dict | None = None, body: dict | None = None) -> list:
    """Call PostgREST. Filter values go through params= so user input cannot add filters."""
    key = os.environ.get("SUPABASE_KEY", "")
    try:
        res = requests.request(
            method,
            f"{os.environ.get('SUPABASE_URL', '')}/rest/v1/{table}",
            params=params,
            json=body,
            headers={"apikey": key, "Authorization": f"Bearer {key}", "Prefer": "return=representation"},
            timeout=10,
        )
        res.raise_for_status()
        return res.json()
    except (requests.RequestException, ValueError):
        logger.exception("Supabase %s on %s failed", method, table)
        raise HTTPException(status_code=502, detail="Data service unavailable")


@lru_cache(maxsize=1)
def get_model():
    """Set up Gemini on first use so the server can start without a key or network."""
    genai.configure(api_key=os.environ.get("GEMINI_API_KEY"))
    for m in genai.list_models():
        if "generateContent" in m.supported_generation_methods:
            return genai.GenerativeModel(m.name)
    raise RuntimeError("No valid Gemini models found.")


# --- REQUEST AND RESPONSE MODELS ---
class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=254)
    password: str = Field(min_length=1, max_length=128)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    username: str
    role: str


class MeResponse(BaseModel):
    username: str
    role: str
    score: int
    demo: bool


class EmailRequest(BaseModel):
    recipients: list[str] = Field(min_length=1, max_length=50)
    subject: str = Field(min_length=1, max_length=200)
    body: str = Field(min_length=1, max_length=5000)
    should_mutate: bool


class SendResponse(BaseModel):
    status: str
    deployed_count: int


class EmailOut(BaseModel):
    id: int
    recipient: str
    subject: str
    mutated_body: str
    is_resolved: bool
    # The answers: only filled in once the email is resolved.
    original_body: str | None = None
    trap_explanation: str | None = None


class UserOut(BaseModel):
    username: str
    role: str
    score: int


class LogOut(BaseModel):
    action: str
    points_change: int
    created_at: str | None = None


class ScoreRequest(BaseModel):
    email_id: int = Field(ge=1)
    action: Literal["report", "click"]


class ScoreResponse(BaseModel):
    new_score: int
    points: int
    email: EmailOut


def to_email_out(row: dict) -> EmailOut:
    resolved = bool(row.get("is_resolved"))
    return EmailOut(
        id=row["id"],
        recipient=row["recipient"],
        subject=row["subject"],
        mutated_body=row["mutated_body"],
        is_resolved=resolved,
        original_body=row["original_body"] if resolved else None,
        trap_explanation=row.get("trap_explanation") if resolved else None,
    )


def fetch_user(username: str) -> dict | None:
    rows = supabase("GET", "users", params={"username": f"eq.{username}", "select": "*"})
    return rows[0] if rows else None


# --- PUBLIC ENDPOINTS ---
@app.post("/login", response_model=TokenResponse)
def login(req: LoginRequest):
    user = fetch_user(req.username.lower())
    if not verify_password(req.password, user.get("password") if user else None):
        raise unauthorized("Invalid credentials")
    token = create_token(user["username"], user["role"])
    return TokenResponse(access_token=token, username=user["username"], role=user["role"])


@app.post("/demo/session", response_model=TokenResponse)
def demo_session():
    username = demo.create_session()
    token = create_token(username, "employee", demo=True)
    return TokenResponse(access_token=token, username=username, role="employee")


# --- SIGNED-IN ENDPOINTS ---
@app.get("/me", response_model=MeResponse)
def me(user: CurrentUser = Depends(get_current_user)):
    if user.demo:
        score = demo.get_session(user.username)["score"]
    else:
        row = fetch_user(user.username)
        if row is None:
            raise unauthorized("Account no longer exists")
        score = row.get("score") or 0
    return MeResponse(username=user.username, role=user.role, score=score, demo=user.demo)


@app.get("/emails/{username}", response_model=list[EmailOut])
def get_emails(username: str, user: CurrentUser = Depends(get_current_user)):
    username = require_self_or_admin(username, user)
    if user.demo:
        rows = demo.get_session(user.username)["emails"]
    else:
        rows = supabase("GET", "emails", params={"recipient": f"eq.{username}", "order": "id.desc"})
    return [to_email_out(row) for row in rows]


@app.get("/analytics/users/{username}/history", response_model=list[LogOut])
def get_user_history(username: str, user: CurrentUser = Depends(get_current_user)):
    username = require_self_or_admin(username, user)
    if user.demo:
        return demo.get_session(user.username)["history"]
    return supabase("GET", "activity_logs", params={"username": f"eq.{username}", "order": "created_at.asc"})


def score_action(email: dict, action: str) -> tuple[int, str]:
    """The server alone decides what an action is worth."""
    is_trap = email["original_body"] != email["mutated_body"]
    if action == "report":
        if is_trap:
            return 20, f"Successfully reported: {email['subject']}"
        return -5, f"False alarm on safe email: {email['subject']}"
    if is_trap:
        return -10, f"Fell for trap: {email['subject']}"
    return 0, ""  # opening a link in a safe email changes nothing


@app.post("/update-score", response_model=ScoreResponse)
def update_score(req: ScoreRequest, user: CurrentUser = Depends(get_current_user)):
    if user.demo:
        email = demo.find_email(user.username, req.email_id)
    else:
        rows = supabase("GET", "emails", params={"id": f"eq.{req.email_id}"})
        email = rows[0] if rows else None

    # Same answer for "no such email" and "not yours".
    if email is None or email["recipient"] != user.username:
        raise HTTPException(status_code=404, detail="Email not found")
    if email.get("is_resolved"):
        raise HTTPException(status_code=409, detail="Email already resolved")

    points, description = score_action(email, req.action)
    if points == 0:
        current = demo.get_session(user.username) if user.demo else fetch_user(user.username)
        return ScoreResponse(new_score=(current or {}).get("score") or 0, points=0, email=to_email_out(email))

    if user.demo:
        new_score = demo.apply_score(user.username, req.email_id, points, description)
        if new_score is None:
            raise HTTPException(status_code=409, detail="Email already resolved")
        resolved = demo.find_email(user.username, req.email_id)
    else:
        with score_lock:
            account = fetch_user(user.username)
            if account is None:
                raise unauthorized("Account no longer exists")
            # Claim first with a conditional update: only one request can flip the flag.
            claimed = supabase(
                "PATCH",
                "emails",
                params={
                    "id": f"eq.{req.email_id}",
                    "recipient": f"eq.{user.username}",
                    "is_resolved": "not.is.true",
                },
                body={"is_resolved": True},
            )
            if not claimed:
                raise HTTPException(status_code=409, detail="Email already resolved")
            resolved = claimed[0]
            new_score = (account.get("score") or 0) + points
            supabase("PATCH", "users", params={"username": f"eq.{user.username}"}, body={"score": new_score})
            supabase(
                "POST",
                "activity_logs",
                body={"username": user.username, "action": description, "points_change": points},
            )

    return ScoreResponse(new_score=new_score, points=points, email=to_email_out(resolved))


# --- ADMIN ENDPOINTS ---
@app.post("/send-email", response_model=SendResponse)
def send_email(request: EmailRequest, admin: CurrentUser = Depends(require_admin)):
    try:
        deployed = 0
        for recipient in request.recipients:
            recipient = recipient.strip().lower()
            if not recipient:
                continue

            # Fetch user score for adaptive difficulty
            account = fetch_user(recipient)
            user_score = (account or {}).get("score") or 0

            mutated_body = request.body
            trap_explanation = "Safe Email: No mutation applied."

            if request.should_mutate:
                if user_score > 50:
                    difficulty = "The user has a high security score. Make this trap extremely difficult to spot using complex spear-phishing tactics."
                else:
                    difficulty = "The user has a low security score. Make it an obvious scam or fake IT password reset."

                prompt = f"""
                You are a red-team cybersecurity agent. Inject ONE phishing trap into this email body. 
                DIFFICULTY: {difficulty}
                Original Body: {request.body}
                Respond ONLY with a valid JSON object: {{"mutated_body": "...", "trap_explanation": "..."}}
                """
                response = get_model().generate_content(prompt)
                ai_data = json.loads(response.text.strip("```json").strip("```").strip())
                mutated_body = ai_data["mutated_body"]
                trap_explanation = ai_data["trap_explanation"]

            supabase(
                "POST",
                "emails",
                body={
                    "recipient": recipient,
                    "subject": request.subject,
                    "original_body": request.body,
                    "mutated_body": mutated_body,
                    "trap_explanation": trap_explanation,
                },
            )
            deployed += 1

        return SendResponse(status="success", deployed_count=deployed)
    except HTTPException:
        raise
    except Exception:
        logger.exception("Campaign deployment failed")
        raise HTTPException(status_code=500, detail="Deployment failed")


@app.get("/analytics/users", response_model=list[UserOut])
def get_all_users(admin: CurrentUser = Depends(require_admin)):
    rows = supabase("GET", "users", params={"role": "eq.employee", "order": "score.desc", "select": "username,role,score"})
    return [UserOut(username=r["username"], role=r["role"], score=r.get("score") or 0) for r in rows]
