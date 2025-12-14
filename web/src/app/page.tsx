"use client";

import { useEffect, useMemo, useState } from "react";

type ApiError = { ok: false; error: string };
type TodaySummary = {
  ok: true;
  summary: {
    status: "studying" | "idle";
    totalMinutes: number;
    sessionCount: number;
    activeSession: { id: string; start_time: string } | null;
    lastEndTime: string | null;
  };
};

type TodayResponse = TodaySummary | ApiError;
type EndSuccess = { ok: true; session: { end_time: string } };

type DangerModel = {
  feature_columns: [
    "total_study_min",
    "study_sessions",
    "break_count",
    "longest_break_min",
  ];
  coef: number[];
  intercept: number;
  mean: number[];
  scale: number[];
};

type DangerInputs = Record<DangerModel["feature_columns"][number], number>;

const formatTime = (iso?: string | null) => {
  if (!iso) return "-";
  const date = new Date(iso);
  return date.toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" });
};

const formatElapsed = (ms: number) => {
  if (ms < 0) ms = 0;
  const totalSeconds = Math.floor(ms / 1000);
  const secs = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const mins = totalMinutes % 60;
  const hours = Math.floor(totalMinutes / 60);
  const days = Math.floor(hours / 24);
  const hoursWithinDay = hours % 24;

  const hhmmss = `${hoursWithinDay.toString().padStart(2, "0")}:${mins
    .toString()
    .padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;

  if (days > 0) {
    return `${days}日 ${hhmmss}`;
  }

  return hhmmss;
};

export default function Home() {
  const [summary, setSummary] = useState<TodaySummary["summary"] | null>(null);
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<"start" | "end" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [focus, setFocus] = useState<number | "">("");
  const [now, setNow] = useState(() => Date.now());
  const [restStartMs, setRestStartMs] = useState<number | null>(null);
  const [dangerModel, setDangerModel] = useState<DangerModel | null>(null);
  const [dangerInputs, setDangerInputs] = useState<DangerInputs>({
    total_study_min: 120,
    study_sessions: 2,
    break_count: 3,
    longest_break_min: 60,
  });

  const statusLabel = summary?.status === "studying" ? "勉強中" : "休憩中";
  const statusClasses =
    summary?.status === "studying"
      ? "bg-emerald-500/15 text-emerald-200 border-emerald-400/40"
      : "bg-zinc-800 text-zinc-200 border-zinc-700";

  const fetchSummary = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/study/today", { cache: "no-store" });
      const json: TodayResponse = await res.json();
      if (!json.ok) throw new Error(json.error);
      setSummary(json.summary);
      setError(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : "情報取得に失敗しました";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSummary();
    const interval = setInterval(fetchSummary, 30_000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    // 1秒ごとに現在時刻を更新し、経過タイマーに動きをつける
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);

  useEffect(() => {
    fetch("/danger_model.json")
      .then((res) => res.json())
      .then((data: DangerModel) => setDangerModel(data))
      .catch((err) => console.error("危険度モデルの取得に失敗:", err));
  }, []);

  useEffect(() => {
    if (!summary) return;
    setDangerInputs((prev) => ({
      ...prev,
      total_study_min: summary.totalMinutes,
      study_sessions: summary.sessionCount,
    }));
  }, [summary]);

  const totalHours = useMemo(() => {
    if (!summary) return "0:00";
    const hrs = Math.floor(summary.totalMinutes / 60);
    const mins = summary.totalMinutes % 60;
    return `${hrs}:${mins.toString().padStart(2, "0")}`;
  }, [summary]);

  const restAnchorMs = useMemo(() => {
    if (restStartMs) return restStartMs;
    if (summary?.activeSession) return null;
    return summary?.lastEndTime ? Date.parse(summary.lastEndTime) : null;
  }, [restStartMs, summary]);

  const dangerPrediction = useMemo(() => {
    if (!dangerModel) return null;
    const { feature_columns, mean, scale, coef, intercept } = dangerModel;
    const values = feature_columns.map((key) => dangerInputs[key] ?? 0);

    const standardized = values.map((v, i) => {
      const s = scale[i] || 1;
      return (v - mean[i]) / s;
    });

    const logit =
      intercept +
      standardized.reduce((acc, v, i) => {
        return acc + v * (coef[i] ?? 0);
      }, 0);
    const prob = 1 / (1 + Math.exp(-logit));

    const contributions = feature_columns.map((name, i) => ({
      name,
      value: values[i],
      logitContrib: standardized[i] * (coef[i] ?? 0),
    }));

    const topContribs = contributions
      .slice()
      .sort((a, b) => Math.abs(b.logitContrib) - Math.abs(a.logitContrib))
      .slice(0, 3);

    return { prob, logit, topContribs };
  }, [dangerInputs, dangerModel]);

  const handleStart = async () => {
    setAction("start");
    setError(null);
    try {
      const res = await fetch("/api/study/start", { method: "POST" });
      const json: ApiError | { ok: true } = await res.json();
      if (!json.ok) throw new Error((json as ApiError).error);
      await fetchSummary();
    } catch (err) {
      const message = err instanceof Error ? err.message : "開始に失敗しました";
      setError(message);
    } finally {
      setAction(null);
    }
  };

  const handleEnd = async () => {
    setAction("end");
    setError(null);
    try {
      const res = await fetch("/api/study/end", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ focus: focus === "" ? null : focus }),
      });
      const json: ApiError | EndSuccess = await res.json();
      if (!json.ok) throw new Error((json as ApiError).error);
      if ("session" in json && json.session?.end_time) {
        setRestStartMs(Date.parse(json.session.end_time));
      }
      await fetchSummary();
    } catch (err) {
      const message = err instanceof Error ? err.message : "終了に失敗しました";
      setError(message);
    } finally {
      setAction(null);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-black via-zinc-950 to-[#0a0f1a] text-zinc-50">
      <main className="mx-auto flex max-w-5xl flex-col gap-10 px-6 py-16">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-emerald-400">
              Learning Digital Twin / Session MVP
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-white">
              勉強セッションを Supabase に記録する最小機能
            </h1>
            <p className="mt-2 max-w-2xl text-base text-zinc-200">
              「Start」で開始、「End」で終了。二重開始は防止し、ページリロード後もDBから状態を復元します。
            </p>
          </div>
          <div className="rounded-full bg-emerald-500/10 px-4 py-2 text-sm font-semibold text-emerald-300 shadow">
            MVP: Logging ready
          </div>
        </header>

        <section className="rounded-2xl border border-emerald-500/30 bg-zinc-900 p-6 shadow-sm shadow-emerald-900/40">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className={`rounded-full border px-4 py-2 text-sm font-semibold ${statusClasses}`}>
              今日の状態: {loading ? "読み込み中..." : statusLabel}
            </div>
            <div className="text-sm text-zinc-300">
              <span className="font-semibold text-emerald-200">{summary?.sessionCount ?? 0}</span>{" "}
              セッション / 合計{" "}
              <span className="font-semibold text-emerald-200">{summary?.totalMinutes ?? 0}</span>{" "}
              分 ({totalHours}h)
            </div>
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-zinc-800 bg-black/40 p-4">
              <p className="text-sm text-zinc-300">現在のセッション</p>
              {summary?.activeSession ? (
                <div className="mt-2 text-lg font-semibold text-emerald-200">
                  勉強中 / 開始: {formatTime(summary.activeSession.start_time)}
                  <span className="ml-3 text-sm text-emerald-100">
                    ⏱ {formatElapsed(now - Date.parse(summary.activeSession.start_time))}
                  </span>
                </div>
              ) : (
                <div className="mt-2 text-lg font-semibold text-zinc-400">
                  進行中なし
                  {restAnchorMs ? (
                    <span className="ml-3 text-sm text-zinc-300">
                      休憩経過: {formatElapsed(now - restAnchorMs)}
                    </span>
                  ) : null}
                </div>
              )}
              <p className="mt-1 text-xs text-zinc-500">
                進行中は二重開始できません。End で確定すると duration_min が保存されます。
              </p>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-black/40 p-4">
              <div className="flex items-center justify-between">
                <label className="text-sm text-zinc-300" htmlFor="focus">
                  Focus (1-5, 任意)
                </label>
                <span className="text-xs text-zinc-500">End 時に一緒に保存</span>
              </div>
              <select
                id="focus"
                value={focus}
                onChange={(e) => {
                  const val = e.target.value;
                  setFocus(val === "" ? "" : Number(val));
                }}
                className="mt-2 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-400 focus:outline-none"
              >
                <option value="">未入力</option>
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {error && (
            <div className="mt-4 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">
              {error}
            </div>
          )}

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              onClick={handleStart}
              disabled={summary?.status === "studying" || action !== null}
              className="rounded-full bg-emerald-500 px-5 py-2 text-sm font-semibold text-black shadow transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-emerald-800 disabled:text-emerald-200"
            >
              {action === "start" ? "Starting..." : "Start"}
            </button>
            <button
              onClick={handleEnd}
              disabled={summary?.status !== "studying" || action !== null}
              className="rounded-full border border-zinc-700 px-5 py-2 text-sm font-semibold text-zinc-100 shadow transition hover:border-emerald-400 hover:text-emerald-200 disabled:cursor-not-allowed disabled:border-zinc-800 disabled:text-zinc-500"
            >
              {action === "end" ? "Ending..." : "End"}
            </button>
            <button
              onClick={fetchSummary}
              className="rounded-full border border-zinc-800 px-4 py-2 text-xs font-semibold text-zinc-300 transition hover:border-emerald-400 hover:text-emerald-200"
            >
              再読み込み
            </button>
          </div>
        </section>

        <section className="rounded-2xl border border-emerald-500/30 bg-zinc-900 p-6 shadow-sm shadow-emerald-900/40">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold text-white">今日の終わり予兆 (β)</h2>
              <p className="text-sm text-zinc-300">
                Python で学習したロジスティック回帰の重みを読み込み、入力値から danger
                probability を即時計算します。
              </p>
            </div>
            <div className="text-sm font-semibold text-emerald-200">
              {dangerPrediction ? `危険度: ${(dangerPrediction.prob * 100).toFixed(1)}%` : "読込中..."}
            </div>
          </div>

          <div className="mt-4 grid gap-3 md:grid-cols-4">
            {(
              [
                { key: "total_study_min", label: "総学習分" },
                { key: "study_sessions", label: "セッション数" },
                { key: "break_count", label: "休憩回数" },
                { key: "longest_break_min", label: "最長休憩(分)" },
              ] as const
            ).map(({ key, label }) => (
              <label key={key} className="flex flex-col gap-1 text-sm text-zinc-300">
                <span>{label}</span>
                <input
                  type="number"
                  inputMode="numeric"
                  value={dangerInputs[key]}
                  onChange={(e) =>
                    setDangerInputs((prev) => ({
                      ...prev,
                      [key]: Number(e.target.value),
                    }))
                  }
                  className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-400 focus:outline-none"
                />
              </label>
            ))}
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-zinc-800 bg-black/40 p-4">
              <p className="text-sm text-zinc-400">算出結果</p>
              {dangerPrediction ? (
                <div className="mt-2 space-y-2">
                  <div className="text-2xl font-semibold text-white">
                    {(dangerPrediction.prob * 100).toFixed(1)}%
                  </div>
                  <p className="text-xs text-zinc-500">
                    ロジット: {dangerPrediction.logit.toFixed(3)} / モデル:
                    danger_model.json
                  </p>
                </div>
              ) : (
                <p className="mt-2 text-sm text-zinc-400">モデル読み込み中...</p>
              )}
            </div>

            <div className="rounded-xl border border-zinc-800 bg-black/40 p-4">
              <p className="text-sm text-zinc-400">寄与が大きい特徴</p>
              {dangerPrediction ? (
                <ul className="mt-2 space-y-1 text-sm text-zinc-200">
                  {dangerPrediction.topContribs.map((c) => (
                    <li key={c.name} className="flex items-center justify-between">
                      <span className="font-semibold">{c.name}</span>
                      <span className="text-zinc-300">
                        {c.value} / logit {c.logitContrib >= 0 ? "+" : ""}
                        {c.logitContrib.toFixed(3)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-zinc-400">モデル読み込み中...</p>
              )}
            </div>
          </div>

          <p className="mt-3 text-xs text-emerald-200">
            休憩回数・最長休憩はまだ手入力です。DBに break_sessions を溜めるなら今日分を集計して自動入力できます。
          </p>
        </section>

        <section className="grid gap-6 md:grid-cols-2">
          <article className="rounded-2xl border border-emerald-500/30 bg-zinc-900 p-6 shadow-sm shadow-emerald-900/40">
            <h2 className="text-xl font-semibold text-white">接続とAPI</h2>
            <p className="mt-2 text-sm text-zinc-200">
              Supabase の URL / anon key を .env.local に設定。/api/study/* が DB に直接書き込みます。
            </p>
            <ul className="mt-3 space-y-2 text-sm text-zinc-300">
              <li>POST /api/study/start: 進行中が無ければ開始</li>
              <li>POST /api/study/end: 進行中を閉じて duration_min と focus を保存</li>
              <li>GET /api/study/today: 今日の合計分・件数・進行中有無を返却</li>
            </ul>
          </article>

          <article className="rounded-2xl border border-emerald-500/30 bg-zinc-900 p-6 shadow-sm shadow-emerald-900/40">
            <h2 className="text-xl font-semibold text-white">テーブル定義</h2>
            <p className="mt-2 text-sm text-zinc-200">
              Supabase には study_sessions を作成。SQL は <code>db/supabase-study-sessions.sql</code>{" "}
              に用意。
            </p>
            <div className="mt-3 rounded-lg bg-black/50 px-3 py-2 font-mono text-xs text-emerald-100">
              id uuid PK, user_id text, start_time timestamptz, end_time timestamptz,
              duration_min int, focus int(1-5), created_at timestamptz
            </div>
          </article>
        </section>
      </main>
    </div>
  );
}
