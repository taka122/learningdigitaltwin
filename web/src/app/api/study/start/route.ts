import { startSession } from "@/api/studySessions";

export const dynamic = "force-dynamic";

export const POST = async () => {
  try {
    const session = await startSession();
    return Response.json({ ok: true, session });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to start session";
    return Response.json({ ok: false, error: message }, { status: 400 });
  }
};
