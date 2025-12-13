import { getTodaySummary } from "@/api/studySessions";

export const dynamic = "force-dynamic";

export const GET = async () => {
  try {
    const summary = await getTodaySummary();
    return Response.json({ ok: true, summary });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch today summary";
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
};
