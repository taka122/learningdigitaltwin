import { endSession } from "@/api/studySessions";
import { createSupabaseServerClient } from "@/lib/supabaseServer";

export const dynamic = "force-dynamic";

export const POST = async (request: Request) => {
  try {
    const supabase = createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return Response.json({ ok: false, error: "ログインが必要です" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const focusValue = typeof body?.focus === "number" ? body.focus : undefined;
    const session = await endSession(supabase, user.id, focusValue);
    return Response.json({ ok: true, session });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to end session";
    return Response.json({ ok: false, error: message }, { status: 400 });
  }
};
