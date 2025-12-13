import { getSupabaseClient } from "@/lib/supabaseClient";

export type ActivityLogRow = {
  id: string;
  label?: string | null;
  created_at?: string | null;
};

// Minimal DB call sample: fetch latest rows from the activity_logs table.
// This table is expected to hold learning behaviour logs in the real app.
export const fetchRecentActivity = async (limit = 5): Promise<ActivityLogRow[]> => {
  const supabase = getSupabaseClient();

  const { data, error } = await supabase
    .from("activity_logs")
    .select("id, label, created_at")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    // Surface a readable error for API routes without leaking the raw client error.
    throw new Error(`Failed to fetch activity_logs: ${error.message}`);
  }

  return data ?? [];
};
