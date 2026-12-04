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
- "Create a new room" generates a random 10-character room ID (optionally with a name and a 4–8 digit PIN).
- Anyone with the ID can view and add expenses. If the room has a PIN, each device enters it once.
- 5 wrong PIN guesses lock PIN entry for 15 minutes (devices that are already unlocked are unaffected).
- Only the device that created the room (or someone with the PIN) can delete the room. Only that device can add a PIN to a room created without one.
- Deleted expenses can be undone for 8 seconds in the app and are purged from the database after a day.
- Stored per expense: amount, tag, note, date, name, optional receipt photo (JPEG under 700 KB, kept in Postgres).

## Offline
Expenses added without a connection are stored on the device (IndexedDB) and sent automatically when you’re back online.
Retries are safe because each expense has a unique ID. Editing and deleting need a connection. The app opens offline
only after it has been opened online once on that device.

## Evening reminders (optional)
1. `npx web-push generate-vapid-keys`
2. Set `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` and `CRON_SECRET` in Vercel, then redeploy.
3. `vercel.json` runs `/api/cron/reminders` daily at 15:30 UTC (9:00 PM IST). Edit the cron expression to change the time.
   Vercel’s free plan allows one run per day. For other times, use a Pro plan or an external scheduler that calls the URL with
   the header `Authorization: Bearer <CRON_SECRET>`.
4. In the app: Settings → Evening reminder → Turn on. A reminder is only sent if nothing was logged in that room that day.
Reminders only work on the deployed (HTTPS) app, not on `npm run dev`.

## Home-screen shortcuts
After installing on Android, long-press the app icon for “Add expense” and “This month”.
