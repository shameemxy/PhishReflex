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

`python scripts/seed_showcase.py` fills a demo company: ten employees, four phishing campaigns and
everyday mail. It is safe to run again and deletes nothing. Names and departments come from `people.json`.

## Tests

`pytest` runs the unit tests, which need no database. The integration tests write and then
remove their own `e2e-*@example.com` rows:

```bash
TEST_DATABASE_URL="<pooled connection string>" pytest -m integration
```
