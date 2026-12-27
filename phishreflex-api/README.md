# PhishReflex API

Run these from `phishreflex-api`.

```bash
pip install -r requirements-dev.txt
python scripts/migrate.py                                   # create or update the tables
python scripts/create_user.py boss@company.example --role admin
python scripts/create_user.py sam@company.example --generate
uvicorn main:app --reload
```

`JWT_SECRET` is required (see `.env.example`). Without `DATABASE_URL` or `GEMINI_API_KEY`
the server still starts and Try Live Demo works.

## Tests

`pytest` runs the unit tests, which need no database. The integration tests write and then
remove their own `e2e-*@example.com` rows:

```bash
TEST_DATABASE_URL="<pooled connection string>" pytest -m integration
```
