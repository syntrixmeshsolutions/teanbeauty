"use client";

import { buildBookingIcs } from "@/lib/melbourne-time";

interface AddToCalendarButtonProps {
  reference: string;
  startAtIso: string;
  endAtIso: string;
  summary: string;
  description: string;
  location: string;
  timezone: string;
}

export function AddToCalendarButton({
  reference,
  startAtIso,
  endAtIso,
  summary,
  description,
  location,
  timezone,
}: AddToCalendarButtonProps) {
  const handleDownload = () => {
    const icsContent = buildBookingIcs({
      reference,
      startAtIso,
      endAtIso,
      summary,
      description,
      location,
      timezone,
    });
    const blob = new Blob([icsContent], {
      type: "text/calendar;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `tea-n-beauty-${reference.toLowerCase()}.ics`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <button type="button" className="btn btn-primary" onClick={handleDownload}>
      Add to calendar
    </button>
  );
}

