import { createSupabaseServerClient } from "@/lib/supabaseServer";

export const dynamic = "force-dynamic";

export const GET = async () => {
  try {
    const supabase = createSupabaseServerClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error) {
      return Response.json({ ok: false, error: error.message }, { status: 401 });
    }

    return Response.json({ ok: true, user });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch auth state";
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
};
