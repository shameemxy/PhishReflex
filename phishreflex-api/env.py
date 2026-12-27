"""Load local env files. Real process env always wins, then .env, then the repo-root .env.local."""
from pathlib import Path

from dotenv import load_dotenv

API_DIR = Path(__file__).resolve().parent


def load_env() -> None:
    load_dotenv(API_DIR / ".env")
    load_dotenv(API_DIR.parent / ".env.local")  # written by `neon env pull`
