# Learning Digital Twin MVP Scaffold

Web (Next.js), Safari Web Extension, and Python ML starter kit for detecting early risk signals from learning behaviour logs.

## Layout
- `web/`: Next.js + TypeScript + Tailwind v4. Uses Supabase client in `src/lib/supabaseClient.ts` and a sample API route at `/api/health`.
- `ml/`: Python venv with pandas/numpy/scikit-learn and a logistic regression demo over dummy behaviour logs.
- `safari-extension/`: Manifest v3 Safari Web Extension that listens only on YouTube and emits playback states.
- `db/`: Local Postgres init SQL (for docker-compose) with an `activity_logs` table scaffold.

## Web app
1) `cd web` → `cp .env.local.example .env.local` → paste Supabase URL/anon key.
2) `npm install` → `npm run dev` (localhost:3000).
3) Health check: `curl http://localhost:3000/api/health` (expects `activity_logs` table; returns a hint otherwise).
4) Lint/format: `npm run lint` / `npm run format`.

## Supabase notes
- Env vars: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (client safe).
- Sample table expected by API: `activity_logs (id uuid primary key default uuid_generate_v4(), label text, created_at timestamptz default now())`.

## Dockerで立ち上げる（Web + ローカルDB）
- 前提: `web/.env.local` に Supabase の URL/anon key を入れておく（Dockerでも使用）。
- コマンド: `docker compose up --build`（web:3000, db:5432）。ポートが埋まっている場合は `WEB_PORT=3001 docker compose up --build` のようにホスト側ポートを変えてください。
- ホットリロード: `web` をボリュームマウントしているのでローカル編集が即時反映されます。
- Postgres接続例: `psql postgresql://app:app@localhost:5432/learningdigitaltwin -c "select * from activity_logs;"`  
  `db/init.sql` で `activity_logs` を自動作成＋サンプル1行を挿入します。
- 注意: アプリは Supabase API を前提にしています。ローカルDBはスキーマ確認やログ管理の補助用途です（本番は Supabase プロジェクトを利用してください）。

## Python ML
- `python3 -m venv ml/.venv && source ml/.venv/bin/activate`.
- `pip install -r ml/requirements.txt`.
- `python ml/main.py` loads `ml/data/dummy_events.csv`, trains a scaled logistic regression, and prints risk probabilities for two fictitious sessions.

## Safari Web Extension
- Manifest v3 scaffold that runs only on `https://www.youtube.com/*`.
- `content.js` watches the HTML5 video element and sends play/pause/end states to `background.js` (console logging only).
- In Xcode: create a Safari Web Extension project → pick “Existing Extension” → point to `safari-extension/` → enable the extension in Safari preferences to test.
