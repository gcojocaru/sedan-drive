# Online saves (Supabase)

The real-map page keeps each player's progress in one row of a Supabase table when `SUPABASE` in `online-store.js` is
set. Players sign in anonymously (no account, no personal data); the game runs its own rules in the browser and writes
the row back only if nobody changed it meanwhile.

## Setup

1. Create a project at supabase.com (the free plan pauses after a week without any requests).
2. **Authentication → Sign In / Providers**: turn on **Allow anonymous sign-ins**.
3. **SQL Editor**: run the files in `migrations/` in order (or `supabase db push` with the CLI). The second makes new
   tables start with no access from the browser, so each table is opened on purpose with a grant and a policy.
4. **CAPTCHA**: in Cloudflare, add a Turnstile widget (mode **Non-interactive**; Invisible would need a privacy policy citing Cloudflare's addendum; hostnames `gcojocaru.github.io` and
   `localhost`). Its site key goes in `SUPABASE.turnstile`; its secret key goes only into Supabase,
   **Authentication → Attack Protection → Enable CAPTCHA protection** (provider Turnstile). Never commit the secret.
5. **Project Settings → API**: copy the project URL and the publishable (anon) key into `SUPABASE` in
   `online-store.js`. That key is public by design; row level security keeps each player to their own row.
6. **Authentication → URL Configuration**: set the Site URL to the game's address, and add the redirect URLs
   `https://gcojocaru.github.io/sedan-drive/**` and `http://localhost:5173/**` (Google sign-in comes back to the page).
7. **Google sign-in** (a profile on several devices): in Google Cloud, an OAuth client of type Web application whose
   authorized redirect URI is `https://<project>.supabase.co/auth/v1/callback`; its client ID and secret go into
   **Authentication → Sign In / Providers → Google** (the secret only there). On the same page turn on **Allow manual
   linking**, which lets an anonymous profile be linked to Google and keep its row.

The browser keeps the session in `sedan-profile-session-v1` and a copy of the save in IndexedDB.
A player can still edit their own row (the pay is worked out in the browser), so nothing shared, such as a
leaderboard, should trust it without checks on the server.
