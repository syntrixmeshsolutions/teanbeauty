"use client";

import { useSearchParams } from "next/navigation";
import { BookingFlow } from "./BookingFlow";
import type { BookingCatalogData } from "@/lib/booking/types";

interface BookClientEntryProps {
  catalog: BookingCatalogData;
}

export function BookClientEntry({ catalog }: BookClientEntryProps) {
  const searchParams = useSearchParams();
  const initialServiceSlug =
    searchParams.get("service") ??
    searchParams.get("services")?.split(",")[0]?.trim() ??
    undefined;

  return (
    <BookingFlow
      catalog={catalog}
      initialServiceSlug={initialServiceSlug || undefined}
    />
  );
}
