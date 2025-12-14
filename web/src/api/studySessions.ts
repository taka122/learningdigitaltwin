import { getSupabaseClient } from "@/lib/supabaseClient";

const TABLE = "study_sessions";
const USER_ID = process.env.STUDY_APP_USER_ID ?? "demo-user";
const BREAK_TABLE = "break_sessions";

export type StudySessionRow = {
  id: string;
  user_id: string;
  start_time: string;
  end_time: string | null;
  duration_min: number | null;
  focus: number | null;
  created_at: string;
};

type BreakRow = {
  id: string;
  user_id: string;
  start_time: string;
  end_time: string | null;
  duration_min: number | null;
  created_at: string;
};

const toMinutes = (startIso: string, endIso: string | null): number | null => {
  if (!endIso) return null;
  const startMs = Date.parse(startIso);
  const endMs = Date.parse(endIso);
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) return null;
  return Math.max(0, Math.round((endMs - startMs) / 60000));
};

const getActiveBreak = async (): Promise<BreakRow | null> => {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from(BREAK_TABLE)
    .select("*")
    .eq("user_id", USER_ID)
    .is("end_time", null)
    .order("start_time", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(`休憩中の確認に失敗しました: ${error.message}`);
  }
  return data ?? null;
};

const endBreakIfAny = async (): Promise<BreakRow | null> => {
  const activeBreak = await getActiveBreak();
  if (!activeBreak) return null;

  const endTime = new Date().toISOString();
  const duration =
    activeBreak.duration_min ??
    toMinutes(activeBreak.start_time, endTime) ??
    Math.max(0, Math.round((Date.now() - Date.parse(activeBreak.start_time)) / 60000));

  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from(BREAK_TABLE)
    .update({ end_time: endTime, duration_min: duration })
    .eq("id", activeBreak.id)
    .select()
    .maybeSingle();

  if (error || !data) {
    throw new Error(`休憩の終了に失敗しました: ${error?.message ?? "unknown"}`);
  }
  return data;
};

const startBreak = async (startIso: string): Promise<BreakRow> => {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from(BREAK_TABLE)
    .insert({ user_id: USER_ID, start_time: startIso })
    .select()
    .maybeSingle();

  if (error || !data) {
    throw new Error(`休憩の開始に失敗しました: ${error?.message ?? "unknown"}`);
  }
  return data;
};

export const getActiveSession = async (): Promise<StudySessionRow | null> => {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from(TABLE)
    .select("*")
    .eq("user_id", USER_ID)
    .is("end_time", null)
    .order("start_time", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to check active session: ${error.message}`);
  }
  return data ?? null;
};

export const startSession = async (): Promise<StudySessionRow> => {
  // 勉強開始時に、進行中の休憩があればクローズする
  await endBreakIfAny().catch((err) => {
    // 休憩終了に失敗しても学習開始自体は続行
    console.warn(err);
  });

  const existing = await getActiveSession();
  if (existing) {
    throw new Error("既に進行中のセッションがあります");
  }

  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from(TABLE)
    .insert({ user_id: USER_ID, start_time: new Date().toISOString() })
    .select()
    .maybeSingle();

  if (error || !data) {
    throw new Error(`セッション開始に失敗しました: ${error?.message ?? "unknown"}`);
  }
  return data;
};

export const endSession = async (focus?: number | null): Promise<StudySessionRow> => {
  const active = await getActiveSession();
  if (!active) {
    throw new Error("進行中のセッションがありません");
  }

  const endTime = new Date().toISOString();
  const durationMin =
    active.duration_min ??
    toMinutes(active.start_time, endTime) ??
    Math.max(0, Math.round((Date.now() - Date.parse(active.start_time)) / 60000));

  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from(TABLE)
    .update({
      end_time: endTime,
      duration_min: durationMin,
      focus: focus ?? null,
    })
    .eq("id", active.id)
    .select()
    .maybeSingle();

  if (error || !data) {
    throw new Error(`セッション終了に失敗しました: ${error?.message ?? "unknown"}`);
  }

  // 勉強終了時に休憩を開始（次のStartでクローズ）
  await startBreak(endTime).catch((err) => {
    console.warn(err);
  });

  return data;
};

export type TodaySummary = {
  status: "studying" | "idle";
  totalMinutes: number;
  sessionCount: number;
  activeSession: { id: string; start_time: string } | null;
  lastEndTime: string | null;
};

export const getTodaySummary = async (): Promise<TodaySummary> => {
  const supabase = getSupabaseClient();

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const startOfTomorrow = new Date(startOfToday);
  startOfTomorrow.setDate(startOfTomorrow.getDate() + 1);

  // Keep the active session even if it started before today so the UI timer keeps ticking overnight
  const activeSession = await getActiveSession();

  const { data, error } = await supabase
    .from(TABLE)
    .select("id, start_time, end_time, duration_min")
    .eq("user_id", USER_ID)
    .gte("start_time", startOfToday.toISOString())
    .lt("start_time", startOfTomorrow.toISOString())
    .order("start_time", { ascending: true });

  if (error) {
    throw new Error(`今日のセッション取得に失敗しました: ${error.message}`);
  }

  const rows = data ?? [];
  const activeFromToday = rows.find((row) => row.end_time === null) ?? null;
  const active = activeFromToday ?? activeSession ?? null;
  const rowsForTotals =
    active && !rows.some((row) => row.id === active.id) ? [...rows, active] : rows;

  const startOfTodayMs = startOfToday.getTime();
  const totalMinutes = rowsForTotals.reduce((acc, row) => {
    const startMs = Math.max(startOfTodayMs, Date.parse(row.start_time));
    if (row.end_time) {
      if (row.duration_min !== null && startMs === Date.parse(row.start_time)) {
        return acc + row.duration_min;
      }
      const endMs = Math.max(startMs, Date.parse(row.end_time));
      return acc + Math.max(0, Math.round((endMs - startMs) / 60000));
    }
    const elapsedMs = Date.now() - startMs;
    return acc + Math.max(0, Math.round(elapsedMs / 60000));
  }, 0);

  const lastEnded =
    rows
      .filter((row) => row.end_time !== null)
      .sort((a, b) => Date.parse(a.end_time!) - Date.parse(b.end_time!))
      .at(-1) ?? null;

  return {
    status: active ? "studying" : "idle",
    totalMinutes,
    sessionCount: rowsForTotals.length,
    activeSession: active ? { id: active.id, start_time: active.start_time } : null,
    lastEndTime: lastEnded ? lastEnded.end_time : null,
  };
};
