# Learning Digital Twin MVP Scaffold

Web (Next.js), Safari Web Extension, and Python ML starter kit for detecting early risk signals from learning behaviour logs.

## Layout
- `web/`: Next.js + TypeScript + Tailwind v4. Uses Supabase client in `src/lib/supabaseClient.ts` and a sample API route at `/api/health`.
- `ml/`: Python venv with pandas/numpy/scikit-learn and a logistic regression demo over dummy behaviour logs.
- `safari-extension/`: Manifest v3 Safari Web Extension that listens only on YouTube and emits playback states.

## Web app
1) `cd web` → `cp .env.local.example .env.local` → paste Supabase URL/anon key.
2) `npm install` → `npm run dev` (localhost:3000).
3) Health check: `curl http://localhost:3000/api/health` (expects `activity_logs` table; returns a hint otherwise).
4) Lint/format: `npm run lint` / `npm run format`.

## Supabase notes
- Env vars: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (client safe).
- Sample table expected by API: `activity_logs (id uuid primary key default uuid_generate_v4(), label text, created_at timestamptz default now())`.

## Python ML
- `python3 -m venv ml/.venv && source ml/.venv/bin/activate`.
- `pip install -r ml/requirements.txt`.
- `python ml/main.py` loads `ml/data/dummy_events.csv`, trains a scaled logistic regression, and prints risk probabilities for two fictitious sessions.

## Safari Web Extension
- Manifest v3 scaffold that runs only on `https://www.youtube.com/*`.
- `content.js` watches the HTML5 video element and sends play/pause/end states to `background.js` (console logging only).
- In Xcode: create a Safari Web Extension project → pick “Existing Extension” → point to `safari-extension/` → enable the extension in Safari preferences to test.
