import { syncStudySessionToCalendar } from "@/lib/googleCalendar";
import type { SupabaseClient } from "@supabase/supabase-js";

const TABLE = "study_sessions";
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

const getActiveBreak = async (
  supabase: SupabaseClient,
  userId: string,
): Promise<BreakRow | null> => {
  const { data, error } = await supabase
    .from(BREAK_TABLE)
    .select("*")
    .eq("user_id", userId)
    .is("end_time", null)
    .order("start_time", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(`休憩中の確認に失敗しました: ${error.message}`);
  }
  return data ?? null;
};

const endBreakIfAny = async (
  supabase: SupabaseClient,
  userId: string,
): Promise<BreakRow | null> => {
  const activeBreak = await getActiveBreak(supabase, userId);
  if (!activeBreak) return null;

  const endTime = new Date().toISOString();
  const duration =
    activeBreak.duration_min ??
    toMinutes(activeBreak.start_time, endTime) ??
    Math.max(0, Math.round((Date.now() - Date.parse(activeBreak.start_time)) / 60000));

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

const startBreak = async (
  supabase: SupabaseClient,
  userId: string,
  startIso: string,
): Promise<BreakRow> => {
  const { data, error } = await supabase
    .from(BREAK_TABLE)
    .insert({ user_id: userId, start_time: startIso })
    .select()
    .maybeSingle();

  if (error || !data) {
    throw new Error(`休憩の開始に失敗しました: ${error?.message ?? "unknown"}`);
  }
  return data;
};

export const getActiveSession = async (
  supabase: SupabaseClient,
  userId: string,
): Promise<StudySessionRow | null> => {
  const { data, error } = await supabase
    .from(TABLE)
    .select("*")
    .eq("user_id", userId)
    .is("end_time", null)
    .order("start_time", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to check active session: ${error.message}`);
  }
  return data ?? null;
};

export const startSession = async (
  supabase: SupabaseClient,
  userId: string,
): Promise<StudySessionRow> => {
  // 勉強開始時に、進行中の休憩があればクローズする
  await endBreakIfAny(supabase, userId).catch((err) => {
    // 休憩終了に失敗しても学習開始自体は続行
    console.warn(err);
  });

  const existing = await getActiveSession(supabase, userId);
  if (existing) {
    throw new Error("既に進行中のセッションがあります");
  }

  const { data, error } = await supabase
    .from(TABLE)
    .insert({ user_id: userId, start_time: new Date().toISOString() })
    .select()
    .maybeSingle();

  if (error || !data) {
    throw new Error(`セッション開始に失敗しました: ${error?.message ?? "unknown"}`);
  }
  return data;
};

export const endSession = async (
  supabase: SupabaseClient,
  userId: string,
  focus?: number | null,
): Promise<StudySessionRow> => {
  const active = await getActiveSession(supabase, userId);
  if (!active) {
    throw new Error("進行中のセッションがありません");
  }

  const endTime = new Date().toISOString();
  const durationMin =
    active.duration_min ??
    toMinutes(active.start_time, endTime) ??
    Math.max(0, Math.round((Date.now() - Date.parse(active.start_time)) / 60000));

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

  await syncStudySessionToCalendar(data).catch((err) => {
    console.error("[calendar] Google Calendar sync failed", err);
  });

  // 勉強終了時に休憩を開始（次のStartでクローズ）
  await startBreak(supabase, userId, endTime).catch((err) => {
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

export const getTodaySummary = async (
  supabase: SupabaseClient,
  userId: string,
): Promise<TodaySummary> => {
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const startOfTomorrow = new Date(startOfToday);
  startOfTomorrow.setDate(startOfTomorrow.getDate() + 1);

  const { data, error } = await supabase
    .from(TABLE)
    .select("id, start_time, end_time, duration_min")
    .eq("user_id", userId)
    .gte("start_time", startOfToday.toISOString())
    .lt("start_time", startOfTomorrow.toISOString())
    .order("start_time", { ascending: true });

  if (error) {
    throw new Error(`今日のセッション取得に失敗しました: ${error.message}`);
  }

  const active = data?.find((row) => row.end_time === null) ?? null;
  const lastEnded =
    data
      ?.filter((row) => row.end_time !== null)
      .sort((a, b) => Date.parse(a.end_time!) - Date.parse(b.end_time!))
      .at(-1) ?? null;
  const totalMinutes =
    data?.reduce((acc, row) => {
      if (row.end_time && row.duration_min !== null && row.duration_min !== undefined) {
        return acc + row.duration_min;
      }
      if (row.end_time === null) {
        const elapsed = Math.max(
          0,
          Math.round((Date.now() - Date.parse(row.start_time)) / 60000),
        );
        return acc + elapsed;
      }
      // fallback if duration missing
      const diff = toMinutes(row.start_time, row.end_time);
      return acc + (diff ?? 0);
    }, 0) ?? 0;

  return {
    status: active ? "studying" : "idle",
    totalMinutes,
    sessionCount: data?.length ?? 0,
    activeSession: active ? { id: active.id, start_time: active.start_time } : null,
    lastEndTime: lastEnded ? lastEnded.end_time : null,
  };
};
