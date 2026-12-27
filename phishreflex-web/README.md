# PhishReflex web

The screens for PhishReflex, a phishing practice tool for teams. Employees get realistic emails, report or click them, and then see every red flag. Admins send tests and see which teams need help.

Built with React 19, Vite, Tailwind CSS and React Router. The API lives in [`../phishreflex-api`](../phishreflex-api).

## Run it

```bash
npm install
npm run dev
```

Set `VITE_API_URL` to the address of the API (see `.env.example`). Without it, the app looks for `http://127.0.0.1:8000`.

| Command | What it does |
|---|---|
| `npm run dev` | Starts the app and reloads on every change |
| `npm run build` | Makes the production files in `dist` |
| `npm run preview` | Serves the production files |
| `npm run lint` | Checks the code |

"Try the live demo" on the first page needs no account and no database.

## Where things are

| Path | What it holds |
|---|---|
| `src/pages/Login.jsx` | Employee sign-in at `/`, admin sign-in at `/admin` |
| `src/pages/Employee.jsx` | Inbox, answering an email, own score |
| `src/pages/Admin.jsx` | Security posture, campaigns, leaderboard |
| `src/components/MailText.jsx` | The email itself, and the red-flag view after an answer |
| `src/components/Compose.jsx` | Writing and sending a campaign |
| `src/lib/mail.js` | Reads the sender and finds the red flags |
| `src/lib/stats.js` | Every admin figure, counted from one list of results |

The server decides what an answer is worth and keeps the answers hidden until an email has been reported or clicked. The browser never learns which open emails are traps.

The typeface is [Kumbh Sans](https://github.com/xconsau/KumbhSans), under the SIL Open Font License (`src/assets/fonts/OFL.txt`).
