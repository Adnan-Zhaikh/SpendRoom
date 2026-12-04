# SpendRoom

Shared family expense tracker. Next.js 14 + Tailwind + Postgres.

## Run (PowerShell)

```powershell
npm install
copy .env.example .env.local
# open .env.local and paste your DATABASE_URL
npm run dev
```

Open http://localhost:3000. Tables are created automatically on the first request
(or run `schema.sql` yourself).

## Deploy
Push to GitHub, import in Vercel, add `DATABASE_URL` as an environment variable.

## How rooms work
- "Create a new room" generates a random 10-character room ID.
- Anyone who has the ID can view, add and delete expenses in that room. There are no accounts, so treat the ID like a password and share it only with family.
- Stored per expense: amount, tag, note, date, name, optional receipt photo (resized to a JPEG under 700 KB, kept in Postgres).

## Install as an app (PWA)
After deploying to Vercel (HTTPS), open the site in Chrome on Android, then either tap the
**Install app** button in the app’s top bar or use Chrome menu → **Install app / Add to Home screen**.
It then opens full-screen and reopens your last room. On iPhone, use Safari → Share → Add to Home Screen.
