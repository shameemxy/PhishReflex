"""One-off: replace plaintext values in users.password with Argon2 hashes.

Dry run by default (reads only). Pass --apply to write. Never prints passwords.
Run from phishreflex-api:  python scripts/hash_existing_passwords.py [--apply]
"""
import argparse
import os
import sys

import requests
from dotenv import load_dotenv
from pwdlib import PasswordHash

PAGE = 500


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true", help="write the hashes to the database")
    args = parser.parse_args()

    load_dotenv()
    base, key = os.environ.get("SUPABASE_URL"), os.environ.get("SUPABASE_KEY")
    if not base or not key:
        print("SUPABASE_URL and SUPABASE_KEY must be set.")
        return 1
    url = f"{base}/rest/v1/users"
    headers = {"apikey": key, "Authorization": f"Bearer {key}", "Prefer": "return=representation"}

    users, offset = [], 0
    while True:
        res = requests.get(
            url,
            headers=headers,
            params={"select": "username,password", "order": "username.asc", "limit": PAGE, "offset": offset},
            timeout=10,
        )
        if not res.ok:
            print(f"Could not read users (HTTP {res.status_code}).")
            return 1
        rows = res.json()
        users += rows
        if len(rows) < PAGE:
            break
        offset += PAGE

    pending = [u for u in users if u["password"] and not u["password"].startswith("$argon2")]
    print(f"{len(users)} users, {len(pending)} with a plaintext password.")

    hasher, failed = PasswordHash.recommended(), 0
    for user in pending:
        name = user["username"]
        if not args.apply:
            print(f"would hash: {name}")
            continue
        res = requests.patch(
            url,
            headers=headers,
            params={"username": f"eq.{name}"},
            json={"password": hasher.hash(user["password"])},
            timeout=10,
        )
        # An empty result means nothing was written (for example, blocked by row level security).
        if res.ok and res.json():
            print(f"hashed: {name}")
        else:
            failed += 1
            print(f"FAILED: {name} (HTTP {res.status_code})")

    if not args.apply:
        print("Dry run only. Nothing was written. Re-run with --apply to write.")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
