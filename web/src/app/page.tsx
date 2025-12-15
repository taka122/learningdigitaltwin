"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { getSupabaseBrowserClient } from "@/lib/supabaseBrowser";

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
type AuthUser = { id: string; email?: string | null };
type CalendarEvent = {
  id: string;
  summary: string;
  start: string;
  end: string;
  isAllDay: boolean;
  location?: string;
};

const formatTime = (iso?: string | null) => {
  if (!iso) return "-";
  const date = new Date(iso);
  return date.toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" });
};

const formatElapsed = (ms: number) => {
  if (ms < 0) ms = 0;
  const totalSeconds = Math.floor(ms / 1000);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
};

export default function Home() {
  const [summary, setSummary] = useState<TodaySummary["summary"] | null>(null);
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<"start" | "end" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [focus, setFocus] = useState<number | "">("");
  const [now, setNow] = useState(() => Date.now());
  const [restStartMs, setRestStartMs] = useState<number | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authEmail, setAuthEmail] = useState("");
  const [magicLinkSent, setMagicLinkSent] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>([]);
  const [calendarLoading, setCalendarLoading] = useState(true);
  const [calendarError, setCalendarError] = useState<string | null>(null);

  const statusLabel = !user
    ? "未ログイン"
    : summary?.status === "studying"
      ? "勉強中"
      : "休憩中";
  const statusClasses =
    summary?.status === "studying" && user
      ? "bg-emerald-500/15 text-emerald-200 border-emerald-400/40"
      : "bg-zinc-800 text-zinc-200 border-zinc-700";

  const fetchSummary = useCallback(async () => {
    if (!user) {
      setSummary(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/study/today", { cache: "no-store" });
      if (res.status === 401) {
        setUser(null);
        setSummary(null);
        setError("ログインしてください");
        return;
      }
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
  }, [user]);

  const fetchAuthUser = async () => {
    setAuthLoading(true);
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      const json: { ok: boolean; user?: AuthUser; error?: string } = await res.json();
      if (!json.ok || !json.user) {
        setUser(null);
        setAuthError(json.error ?? null);
        setLoading(false);
        return;
      }
      setUser(json.user);
      setAuthError(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : "認証状態の取得に失敗しました";
      setAuthError(message);
      setUser(null);
      setLoading(false);
    } finally {
      setAuthLoading(false);
    }
  };

  useEffect(() => {
    fetchAuthUser();
  }, []);

  useEffect(() => {
    if (!user) return;
    fetchSummary();
    const interval = setInterval(fetchSummary, 30_000);
    return () => clearInterval(interval);
  }, [user, fetchSummary]);

  useEffect(() => {
    // 1秒ごとに現在時刻を更新し、経過タイマーに動きをつける
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);

  useEffect(() => {
    fetchCalendarEvents();
  }, []);

  useEffect(() => {
    if (user) {
      setMagicLinkSent(false);
    }
  }, [user]);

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

  const formatDateRange = (startIso: string, endIso: string, isAllDay: boolean) => {
    const start = new Date(startIso);
    const end = new Date(endIso);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return "-";

    if (isAllDay) {
      const startLabel = start.toLocaleDateString("ja-JP", {
        month: "short",
        day: "numeric",
        weekday: "short",
      });
      const endLabel = end.toLocaleDateString("ja-JP", {
        month: "short",
        day: "numeric",
        weekday: "short",
      });
      if (startLabel === endLabel) return `${startLabel} (終日)`;
      return `${startLabel} - ${endLabel} (終日)`;
    }

    const dateLabel = start.toLocaleDateString("ja-JP", {
      month: "short",
      day: "numeric",
      weekday: "short",
    });
    const startTime = start.toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" });
    const endTime = end.toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" });
    return `${dateLabel} ${startTime} - ${endTime}`;
  };

  const fetchCalendarEvents = async () => {
    setCalendarLoading(true);
    try {
      const res = await fetch("/api/calendar/events", { cache: "no-store" });
      const json: { ok: boolean; events?: CalendarEvent[]; error?: string } = await res.json();
      if (!json.ok || !json.events) {
        throw new Error(json.error ?? "カレンダー取得に失敗しました");
      }
      setCalendarEvents(json.events);
      setCalendarError(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : "カレンダー取得に失敗しました";
      setCalendarError(message);
      setCalendarEvents([]);
    } finally {
      setCalendarLoading(false);
    }
  };

  const handleSendMagicLink = async () => {
    setAuthError(null);
    setMagicLinkSent(false);
    const email = authEmail.trim();
    if (!email) {
      setAuthError("メールアドレスを入力してください");
      return;
    }
    try {
      const supabase = getSupabaseBrowserClient();
      const emailRedirectTo =
        typeof window !== "undefined" ? `${window.location.origin}/auth/callback` : undefined;
      const { error: signInError } = await supabase.auth.signInWithOtp({
        email,
        options: { emailRedirectTo },
      });
      if (signInError) throw signInError;
      setMagicLinkSent(true);
    } catch (err) {
      const message = err instanceof Error ? err.message : "ログインリンクの送信に失敗しました";
      setAuthError(message);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    setAuthError(null);
    try {
      const res = await fetch("/api/auth/signout", { method: "POST" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) {
        throw new Error(json.error ?? "サインアウトに失敗しました");
      }
      setUser(null);
      setSummary(null);
      setLoading(false);
    } catch (err) {
      const message = err instanceof Error ? err.message : "サインアウトに失敗しました";
      setAuthError(message);
    } finally {
      setSigningOut(false);
    }
  };

  const handleStart = async () => {
    if (!user) {
      setError("ログインしてください");
      return;
    }
    setAction("start");
    setError(null);
    try {
      const res = await fetch("/api/study/start", { method: "POST" });
      if (res.status === 401) {
        setUser(null);
        throw new Error("ログインしてください");
      }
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
    if (!user) {
      setError("ログインしてください");
      return;
    }
    setAction("end");
    setError(null);
    try {
      const res = await fetch("/api/study/end", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ focus: focus === "" ? null : focus }),
      });
      if (res.status === 401) {
        setUser(null);
        throw new Error("ログインしてください");
      }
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

        <section className="rounded-2xl border border-blue-500/30 bg-zinc-900 p-6 shadow-sm shadow-blue-900/40">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold text-white">サインイン</h2>
              <p className="mt-1 text-sm text-zinc-200">
                メールアドレスにログインリンクを送ります。クリック後、この画面に戻ると認証されます。
              </p>
            </div>
            {user ? (
              <button
                onClick={handleSignOut}
                disabled={signingOut}
                className="rounded-full border border-blue-400/60 px-4 py-2 text-xs font-semibold text-blue-50 transition hover:border-blue-200 hover:text-white disabled:cursor-not-allowed disabled:border-zinc-700 disabled:text-zinc-400"
              >
                {signingOut ? "Signing out..." : "Sign out"}
              </button>
            ) : (
              <span className="rounded-full border border-zinc-800 px-3 py-1 text-xs font-semibold text-zinc-200">
                {authLoading ? "Checking..." : "未ログイン"}
              </span>
            )}
          </div>

          {user ? (
            <div className="mt-4 rounded-xl border border-blue-500/20 bg-black/30 p-4">
              <p className="text-sm text-zinc-200">ログイン中: {user.email ?? "メール未設定"}</p>
              <p className="mt-1 text-xs text-zinc-400">サインアウトするまではこのブラウザで認証状態を保持します。</p>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              <div className="grid gap-3 md:grid-cols-[2fr,auto] md:items-center">
                <input
                  type="email"
                  placeholder="you@example.com"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  className="rounded-lg border border-zinc-700 bg-black/40 px-3 py-2 text-sm text-white focus:border-blue-400 focus:outline-none"
                />
                <button
                  onClick={handleSendMagicLink}
                  className="rounded-lg bg-blue-500 px-4 py-2 text-sm font-semibold text-white shadow transition hover:bg-blue-400 disabled:cursor-not-allowed disabled:bg-zinc-700 disabled:text-zinc-400"
                  disabled={authLoading}
                >
                  ログインリンクを送る
                </button>
              </div>
              <p className="text-xs text-zinc-400">
                メールに届くリンクを押すと /auth/callback に遷移し、認証が完了します。
              </p>
              {magicLinkSent ? (
                <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-100">
                  ログインリンクを送信しました。メールを確認してください。
                </div>
              ) : null}
            </div>
          )}

          {authError ? (
            <div className="mt-3 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-100">
              {authError}
            </div>
          ) : null}
        </section>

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
              disabled={!user || loading || summary?.status === "studying" || action !== null}
              className="rounded-full bg-emerald-500 px-5 py-2 text-sm font-semibold text-black shadow transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-emerald-800 disabled:text-emerald-200"
            >
              {action === "start" ? "Starting..." : "Start"}
            </button>
            <button
              onClick={handleEnd}
              disabled={!user || loading || summary?.status !== "studying" || action !== null}
              className="rounded-full border border-zinc-700 px-5 py-2 text-sm font-semibold text-zinc-100 shadow transition hover:border-emerald-400 hover:text-emerald-200 disabled:cursor-not-allowed disabled:border-zinc-800 disabled:text-zinc-500"
            >
              {action === "end" ? "Ending..." : "End"}
            </button>
            <button
              onClick={fetchSummary}
              disabled={!user}
              className="rounded-full border border-zinc-800 px-4 py-2 text-xs font-semibold text-zinc-300 transition hover:border-emerald-400 hover:text-emerald-200 disabled:cursor-not-allowed disabled:border-zinc-800 disabled:text-zinc-600"
            >
              再読み込み
            </button>
          </div>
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

        <section className="rounded-2xl border border-sky-500/30 bg-zinc-900 p-6 shadow-sm shadow-sky-900/40">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold text-white">Google カレンダー (今後7日間)</h2>
              <p className="mt-1 text-sm text-zinc-200">サービスアカウントで共有したカレンダーを表示します。</p>
            </div>
            <button
              onClick={fetchCalendarEvents}
              className="rounded-full border border-sky-500/60 px-4 py-2 text-xs font-semibold text-sky-100 transition hover:border-sky-300 hover:text-sky-50"
            >
              カレンダー再読み込み
            </button>
          </div>

          {calendarError && (
            <div className="mt-4 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">
              {calendarError}
            </div>
          )}

          {calendarLoading ? (
            <p className="mt-4 text-sm text-zinc-300">読み込み中...</p>
          ) : calendarEvents.length === 0 ? (
            <p className="mt-4 text-sm text-zinc-300">今後7日間の予定はありません。</p>
          ) : (
            <div className="mt-4 space-y-3">
              {calendarEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-xl border border-zinc-800 bg-black/40 p-4 transition hover:border-sky-400/60"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-base font-semibold text-white">{ev.summary}</p>
                      <p className="mt-1 text-sm text-zinc-300">
                        {formatDateRange(ev.start, ev.end, ev.isAllDay)}
                      </p>
                      {ev.location ? (
                        <p className="mt-1 text-xs text-zinc-400">📍 {ev.location}</p>
                      ) : null}
                    </div>
                    {ev.isAllDay ? (
                      <span className="rounded-full bg-sky-500/10 px-3 py-1 text-xs font-semibold text-sky-200">
                        終日
                      </span>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
