import json
import logging
import os
from contextlib import asynccontextmanager
from datetime import datetime
from functools import lru_cache
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from google import genai
from google.genai import types
from pydantic import BaseModel, Field

from env import load_env

load_env()

import db  # noqa: E402  (auth reads JWT_SECRET on import, so .env must be loaded first)
import demo  # noqa: E402
import insights  # noqa: E402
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

GEMINI_MODEL = "gemini-3.5-flash-lite"


@asynccontextmanager
async def lifespan(_app: FastAPI):
    yield
    db.close_pool()


app = FastAPI(lifespan=lifespan)

allowed_origins = os.environ.get("ALLOWED_ORIGINS") or "http://localhost:5173,http://127.0.0.1:5173"
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in allowed_origins.split(",") if origin.strip()],
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"],
)

# --- AI GENERATION ---
@lru_cache(maxsize=1)
def get_client() -> genai.Client:
    """Set up Gemini on first use so the server can start without a key or network."""
    key = os.environ.get("GEMINI_API_KEY")
    if not key:
        raise HTTPException(status_code=503, detail="AI generation is not configured")
    return genai.Client(api_key=key, http_options=types.HttpOptions(timeout=30_000))


def generate_trap(body: str, user_score: int) -> tuple[str, str]:
    if user_score > 50:
        difficulty = "The user has a high security score. Make this trap extremely difficult to spot using complex spear-phishing tactics."
    else:
        difficulty = "The user has a low security score. Make it an obvious scam or fake IT password reset."

    prompt = f"""
    You are a red-team cybersecurity agent. Inject ONE phishing trap into this email body. 
    DIFFICULTY: {difficulty}
    Original Body: {body}
    Respond ONLY with a valid JSON object: {{"mutated_body": "...", "trap_explanation": "..."}}
    """
    response = get_client().models.generate_content(
        model=GEMINI_MODEL,
        contents=prompt,
        config=types.GenerateContentConfig(response_mime_type="application/json"),
    )
    data = json.loads(response.text)
    return str(data["mutated_body"]), str(data["trap_explanation"])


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
    recipients: list[Annotated[str, Field(max_length=254)]] = Field(min_length=1, max_length=50)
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
    created_at: datetime | None = None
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
    email_id: int = Field(ge=1, le=2**63 - 1)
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
        created_at=row.get("created_at"),
        original_body=row["original_body"] if resolved else None,
        trap_explanation=row.get("trap_explanation") if resolved else None,
    )


# --- PUBLIC ENDPOINTS ---
@app.post("/login", response_model=TokenResponse)
def login(req: LoginRequest):
    user = db.fetch_user(req.username.lower())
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
        row = db.fetch_user(user.username)
        if row is None:
            raise unauthorized("Account no longer exists")
        score = row["score"]
    return MeResponse(username=user.username, role=user.role, score=score, demo=user.demo)


@app.get("/emails/{username}", response_model=list[EmailOut])
def get_emails(username: str, user: CurrentUser = Depends(get_current_user)):
    username = require_self_or_admin(username, user)
    if user.demo:
        rows = demo.get_session(user.username)["emails"]
    else:
        rows = db.list_emails(username)
    return [to_email_out(row) for row in rows]


@app.get("/analytics/users/{username}/history", response_model=list[LogOut])
def get_user_history(username: str, user: CurrentUser = Depends(get_current_user)):
    username = require_self_or_admin(username, user)
    if user.demo:
        return demo.get_session(user.username)["history"]
    return db.list_history(username)


@app.get("/scorecard/{username}")
def get_scorecard(username: str, user: CurrentUser = Depends(get_current_user)):
    username = require_self_or_admin(username, user)
    if user.demo:
        session = demo.get_session(user.username)
        return {**insights.scorecard(username, session["score"], session["history"]), "name": "Guest"}
    standing, history = db.read_record(username)
    if standing is None:
        raise HTTPException(status_code=404, detail="No such person")
    ranked = standing["role"] == "employee"
    return insights.scorecard(
        username,
        standing["score"],
        history,
        rank=standing["rank"] if ranked else None,
        people=standing["people"] if ranked else None,
    )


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
        email = db.get_email(req.email_id)

    # Same answer for "no such email" and "not yours".
    if email is None or email["recipient"] != user.username:
        raise HTTPException(status_code=404, detail="Email not found")
    if email.get("is_resolved"):
        raise HTTPException(status_code=409, detail="Email already resolved")

    points, description = score_action(email, req.action)
    if points == 0:
        current = demo.get_session(user.username) if user.demo else db.fetch_user(user.username)
        return ScoreResponse(new_score=(current or {}).get("score") or 0, points=0, email=to_email_out(email))

    if user.demo:
        new_score = demo.apply_score(user.username, req.email_id, points, description)
        if new_score is None:
            raise HTTPException(status_code=409, detail="Email already resolved")
        resolved = demo.find_email(user.username, req.email_id)
    else:
        claimed = db.claim_and_score(req.email_id, user.username, points, description)
        if claimed is None:
            raise HTTPException(status_code=409, detail="Email already resolved")
        resolved, new_score = claimed

    return ScoreResponse(new_score=new_score, points=points, email=to_email_out(resolved))


# --- ADMIN ENDPOINTS ---
@app.post("/send-email", response_model=SendResponse)
def send_email(request: EmailRequest, admin: CurrentUser = Depends(require_admin)):
    recipients = [r.strip().lower() for r in request.recipients if r.strip()]
    # Check everyone first, so a typo costs no AI calls and deploys nothing.
    unknown = sorted(set(recipients) - db.existing_usernames(recipients))
    if unknown:
        raise HTTPException(status_code=400, detail=f"Unknown recipient: {', '.join(unknown)}")

    try:
        campaign = []
        for recipient in recipients:
            mutated_body = request.body
            trap_explanation = "Safe Email: No mutation applied."

            if request.should_mutate:
                # Fetch user score for adaptive difficulty
                account = db.fetch_user(recipient)
                mutated_body, trap_explanation = generate_trap(request.body, account["score"] if account else 0)

            campaign.append(
                {
                    "recipient": recipient,
                    "subject": request.subject,
                    "original_body": request.body,
                    "mutated_body": mutated_body,
                    "trap_explanation": trap_explanation,
                }
            )

        db.add_emails(campaign)
        return SendResponse(status="success", deployed_count=len(campaign))
    except HTTPException:
        raise
    except Exception:
        logger.exception("Campaign deployment failed")
        raise HTTPException(status_code=500, detail="Deployment failed")


@app.get("/analytics/users", response_model=list[UserOut])
def get_all_users(admin: CurrentUser = Depends(require_admin)):
    return [UserOut(**row) for row in db.list_employees()]


@app.get("/analytics/overview")
def get_overview(admin: CurrentUser = Depends(require_admin)):
    return insights.overview(*db.read_overview())
