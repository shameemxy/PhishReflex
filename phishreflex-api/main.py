import os
import json
import requests
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List
import google.generativeai as genai
from dotenv import load_dotenv

load_dotenv()

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], 
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

genai.configure(api_key=os.environ.get("GEMINI_API_KEY"))

valid_model_name = None
for m in genai.list_models():
    if 'generateContent' in m.supported_generation_methods:
        valid_model_name = m.name
        break

if not valid_model_name:
    raise Exception("No valid Gemini models found.")

model = genai.GenerativeModel(valid_model_name)

SUPABASE_URL = os.environ.get("SUPABASE_URL")
SUPABASE_KEY = os.environ.get("SUPABASE_KEY")

headers = {
    "apikey": SUPABASE_KEY,
    "Authorization": f"Bearer {SUPABASE_KEY}",
    "Content-Type": "application/json",
    "Prefer": "return=representation"
}

# --- AUTH & ROUTING MODELS ---
class LoginRequest(BaseModel):
    username: str
    password: str

class EmailRequest(BaseModel):
    recipients: List[str]
    subject: str
    body: str
    should_mutate: bool 

class ScoreRequest(BaseModel):
    username: str
    points: int
    action_details: str
    email_id: int = None

# --- AUTH ENDPOINT ---
@app.post("/login")
def login(req: LoginRequest):
    res = requests.get(f"{SUPABASE_URL}/rest/v1/users?username=eq.{req.username.lower()}&password=eq.{req.password}", headers=headers)
    if not res.json():
        raise HTTPException(status_code=401, detail="Invalid credentials")
    user = res.json()[0]
    return {"status": "success", "username": user["username"], "role": user["role"]}

# --- EMAIL ENGINE ---
@app.post("/send-email")
async def send_email(request: EmailRequest):
    try:
        results = []
        for recipient in request.recipients:
            recipient = recipient.strip().lower()
            if not recipient: continue
            
            # Fetch user score for adaptive difficulty
            user_res = requests.get(f"{SUPABASE_URL}/rest/v1/users?username=eq.{recipient}", headers=headers)
            user_score = user_res.json()[0]['score'] if user_res.json() else 0
            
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
                response = model.generate_content(prompt)
                ai_data = json.loads(response.text.strip('```json').strip('```').strip())
                mutated_body = ai_data["mutated_body"]
                trap_explanation = ai_data["trap_explanation"]
            
            payload = {
                "recipient": recipient,
                "subject": request.subject,
                "original_body": request.body,
                "mutated_body": mutated_body,
                "trap_explanation": trap_explanation
            }
            res = requests.post(f"{SUPABASE_URL}/rest/v1/emails", json=payload, headers=headers)
            res.raise_for_status()
            results.append(res.json()[0])

        return {"status": "success", "deployed_count": len(results)}

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# --- TELEMETRY & DATA ENDPOINTS ---
@app.get("/emails/{username}")
def get_emails(username: str):
    res = requests.get(f"{SUPABASE_URL}/rest/v1/emails?recipient=eq.{username.lower()}&order=id.desc", headers=headers)
    return res.json()

@app.get("/analytics/users")
def get_all_users():
    res = requests.get(f"{SUPABASE_URL}/rest/v1/users?role=eq.employee&order=score.desc", headers=headers)
    return res.json()

@app.get("/analytics/users/{username}/history")
def get_user_history(username: str):
    res = requests.get(f"{SUPABASE_URL}/rest/v1/activity_logs?username=eq.{username.lower()}&order=created_at.asc", headers=headers)
    return res.json()

@app.post("/update-score")
def update_score(req: ScoreRequest):
    try:
        user_res = requests.get(f"{SUPABASE_URL}/rest/v1/users?username=eq.{req.username.lower()}", headers=headers)
        current_score = user_res.json()[0]['score'] if user_res.json() else 0
        new_score = current_score + req.points
        
        # 1. Update score in users table
        requests.patch(f"{SUPABASE_URL}/rest/v1/users?username=eq.{req.username.lower()}", json={"score": new_score}, headers=headers)
        
        # 2. Log activity for the fluctuation graphs
        log_data = {"username": req.username.lower(), "action": req.action_details, "points_change": req.points}
        requests.post(f"{SUPABASE_URL}/rest/v1/activity_logs", json=log_data, headers=headers)
        
        # 3. Lock the email so it cannot be farmed for points
        if req.email_id:
            requests.patch(f"{SUPABASE_URL}/rest/v1/emails?id=eq.{req.email_id}", json={"is_resolved": True}, headers=headers)
            
        return {"new_score": new_score}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))