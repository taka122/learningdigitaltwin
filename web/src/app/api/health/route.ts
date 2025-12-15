import { fetchRecentActivity } from "@/api/activityLogs";
import { createSupabaseServerClient } from "@/lib/supabaseServer";

export const dynamic = "force-dynamic";

// Simple health endpoint that also exercises the Supabase client.
export const GET = async () => {
  try {
    const supabase = createSupabaseServerClient();
    const sample = await fetchRecentActivity(supabase, 1);

    return Response.json({
      ok: true,
      sampleCount: sample.length,
      note: "Supabase connection succeeded; create 'activity_logs' to see real data.",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown Supabase error";

    return Response.json(
      {
        ok: false,
        error: message,
        hint: "Check Supabase URL/API key and that the 'activity_logs' table exists.",
      },
      { status: 500 },
    );
  }
};
