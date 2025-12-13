import { endSession } from "@/api/studySessions";

export const dynamic = "force-dynamic";

export const POST = async (request: Request) => {
  try {
    const body = await request.json().catch(() => ({}));
    const focusValue = typeof body?.focus === "number" ? body.focus : undefined;
    const session = await endSession(focusValue);
    return Response.json({ ok: true, session });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to end session";
    return Response.json({ ok: false, error: message }, { status: 400 });
  }
};
