import { google, type calendar_v3 } from "googleapis";

type CalendarConfig = {
  clientEmail: string;
  privateKey: string;
  calendarId: string;
};

type SessionForCalendar = {
  id: string;
  start_time: string;
  end_time: string | null;
  duration_min: number | null;
  focus: number | null;
};

const SCOPES = ["https://www.googleapis.com/auth/calendar"];

const getConfig = (): CalendarConfig | null => {
  const clientEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const privateKey = process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY;
  const calendarId = process.env.GOOGLE_CALENDAR_ID;

  if (!clientEmail || !privateKey || !calendarId) return null;

  return {
    clientEmail,
    privateKey: privateKey.replace(/\\n/g, "\n"),
    calendarId,
  };
};

const calculateDurationMin = (startIso: string, endIso: string): number | null => {
  const start = Date.parse(startIso);
  const end = Date.parse(endIso);
  if (Number.isNaN(start) || Number.isNaN(end)) return null;
  return Math.max(0, Math.round((end - start) / 60000));
};

export const syncStudySessionToCalendar = async (
  session: SessionForCalendar,
): Promise<calendar_v3.Schema$Event | null> => {
  const config = getConfig();
  if (!config) {
    console.info("[calendar] Skipped sync because Google Calendar env vars are missing.");
    return null;
  }

  if (!session.end_time) {
    console.warn("[calendar] Skipped sync because session has no end_time.");
    return null;
  }

  const auth = new google.auth.JWT(config.clientEmail, undefined, config.privateKey, SCOPES);
  const calendar = google.calendar({ version: "v3", auth });

  const durationMin =
    session.duration_min ?? calculateDurationMin(session.start_time, session.end_time) ?? undefined;

  const summary = durationMin ? `Study Session (${durationMin}min)` : "Study Session";
  const descriptionLines = [
    `Session ID: ${session.id}`,
    `Start: ${session.start_time}`,
    `End: ${session.end_time}`,
    typeof session.focus === "number" ? `Focus: ${session.focus}` : undefined,
  ].filter(Boolean);

  const payload: calendar_v3.Schema$Event = {
    id: `study-${session.id}`,
    summary,
    description: descriptionLines.join("\n"),
    start: { dateTime: session.start_time, timeZone: "UTC" },
    end: { dateTime: session.end_time, timeZone: "UTC" },
    extendedProperties: { private: { studySessionId: session.id } },
  };

  try {
    const { data } = await calendar.events.insert({
      calendarId: config.calendarId,
      requestBody: payload,
      sendUpdates: "none",
    });
    return data;
  } catch (error) {
    const err = error as { code?: number; response?: { status?: number } };
    const status = err.code ?? err.response?.status;
    if (status === 409 && payload.id) {
      // Event already exists; update it so we stay idempotent.
      try {
        const { data } = await calendar.events.update({
          calendarId: config.calendarId,
          eventId: payload.id,
          requestBody: payload,
          sendUpdates: "none",
        });
        return data;
      } catch (updateError) {
        console.error("[calendar] Failed to update existing event:", updateError);
        return null;
      }
    }

    console.error("[calendar] Failed to sync study session:", err);
    return null;
  }
};
