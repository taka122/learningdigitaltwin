import { getTodaySummary } from "@/api/studySessions";
import { createSupabaseServerClient } from "@/lib/supabaseServer";

export const dynamic = "force-dynamic";

export const GET = async () => {
  try {
    const supabase = createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return Response.json({ ok: false, error: "ログインが必要です" }, { status: 401 });
    }

    const summary = await getTodaySummary(supabase, user.id);
    return Response.json({ ok: true, summary });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch today summary";
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
};
