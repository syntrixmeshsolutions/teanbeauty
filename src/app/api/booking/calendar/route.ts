import { NextResponse } from "next/server";
import { buildBookingIcs, DEFAULT_TIMEZONE } from "@/lib/melbourne-time";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);

  const ref = (searchParams.get("ref") ?? "BOOKING")
    .replace(/[^A-Za-z0-9_-]/g, "")
    .slice(0, 32) || "BOOKING";
  const start = searchParams.get("start") ?? "";
  const end = searchParams.get("end") ?? "";
  const summary = (searchParams.get("summary") ?? "Tea N Beauty Appointment").slice(0, 200);
  const description = (searchParams.get("desc") ?? "").slice(0, 1000);
  const location = (searchParams.get("loc") ?? "Melbourne VIC").slice(0, 300);
  const timezone = (searchParams.get("tz") ?? DEFAULT_TIMEZONE).slice(0, 64);
  const download = searchParams.get("dl") === "1";

  if (!start || !end || Number.isNaN(Date.parse(start)) || Number.isNaN(Date.parse(end))) {
    return NextResponse.json({ error: "Invalid start or end timestamp." }, { status: 400 });
  }

  const icsContent = buildBookingIcs({
    reference: ref,
    startAtIso: new Date(start).toISOString(),
    endAtIso: new Date(end).toISOString(),
    summary,
    description,
    location,
    timezone,
  });

  const filename = `tea-n-beauty-${ref.toLowerCase()}.ics`;
  // Use `inline` by default so iOS Safari opens Apple Calendar directly instead of saving to Files app
  const disposition = download ? `attachment; filename="${filename}"` : `inline; filename="${filename}"`;

  return new NextResponse(icsContent, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": disposition,
      "Cache-Control": "no-store",
    },
  });
}
