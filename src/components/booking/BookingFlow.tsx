"use client";

import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import type {
  BookingCatalogData,
  BookingRpcItem,
  BookingService,
  BookingStaff,
  ConfirmApiResponse,
  DatesApiResponse,
  HoldApiResponse,
  QuoteApiResponse,
  SlotsApiResponse,
  StaffApiResponse,
} from "@/lib/booking/types";
import {
  MOBILE_ERROR_MESSAGE,
  isValidAustralianMobile,
  normalizeAustralianMobile,
} from "@/lib/booking/validation";
import {
  addDaysToDateStr,
  formatAudPrice,
  formatMelbourneDateTime,
  getMonthStrFromDate,
  getTodayDateStr,
} from "@/lib/melbourne-time";
import styles from "./BookingFlow.module.css";
import {
  StepDateTime,
} from "./StepDateTime";
import {
  StepDetails,
  type GuestDetailsErrors,
  type GuestDetailsFormState,
} from "./StepDetails";
import { StepSafety, type PatchTestAnswer } from "./StepSafety";
import { StepServices, type SelectedServiceEntry } from "./StepServices";
import { StepStylist } from "./StepStylist";

type StepId = "services" | "stylist" | "datetime" | "safety" | "details";

interface ActiveHold {
  bookingId: string;
  reference: string;
  manageToken: string;
  holdExpiresAt: string;
  startAt: string;
  endAt: string;
  totalCents: number | null;
  staffId: string;
  staffName: string;
}

interface StoredBookingSession {
  selected: SelectedServiceEntry[];
  selectedStaffId: string | null;
  selectedDate: string | null;
  visibleMonth: string | null;
  hold: ActiveHold | null;
  step: StepId;
  allergyText: string;
  patchTest: PatchTestAnswer;
  safetyConsent: boolean;
}

const SESSION_KEY = "tnb_booking_flow_v1";

const SLUG_ALIASES: Record<string, string> = {
  "lash-extensions-natural-or-classic": "lash-extensions-natural-classic",
  "lash-extensions-hybrid-or-volume": "lash-extensions-hybrid-volume",
  "fruit-hydration-and-glow-facial": "fruit-hydration-glow-facial",
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface BookingFlowProps {
  catalog: BookingCatalogData;
  initialServiceSlug?: string;
}

function formatCountdownMmSs(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function BookingFlow({ catalog, initialServiceSlug }: BookingFlowProps) {
  const router = useRouter();
  const { settings, categories } = catalog;
  const timezone = settings.timezone;

  const serviceById = useMemo(() => {
    const map = new Map<string, BookingService>();
    for (const cat of categories) {
      for (const svc of cat.services) {
        map.set(svc.id, svc);
      }
    }
    return map;
  }, [categories]);

  const serviceBySlug = useMemo(() => {
    const map = new Map<string, BookingService>();
    for (const svc of serviceById.values()) {
      map.set(svc.slug, svc);
    }
    return map;
  }, [serviceById]);

  const initialToday = useMemo(() => getTodayDateStr(timezone), [timezone]);
  const initialMaxDate = useMemo(
    () => addDaysToDateStr(initialToday, settings.max_advance_days),
    [initialToday, settings.max_advance_days]
  );

  const [step, setStep] = useState<StepId>("services");
  const [selected, setSelected] = useState<SelectedServiceEntry[]>([]);
  const [pendingOptionServiceId, setPendingOptionServiceId] = useState<string | null>(
    null
  );
  const [hydrated, setHydrated] = useState(false);

  // Quote state
  const [quote, setQuote] = useState<QuoteApiResponse | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);

  // Stylist state
  const [staffList, setStaffList] = useState<BookingStaff[]>([]);
  const [selectedStaffId, setSelectedStaffId] = useState<string | null>(null);
  const [staffLoading, setStaffLoading] = useState(false);
  const [staffError, setStaffError] = useState<string | null>(null);
  const [stylistResetNotice, setStylistResetNotice] = useState<string | null>(null);

  // Date & time state
  const [today, setToday] = useState(initialToday);
  const [maxDate, setMaxDate] = useState(initialMaxDate);
  const [visibleMonth, setVisibleMonth] = useState(() =>
    getMonthStrFromDate(initialToday)
  );
  const [availableDates, setAvailableDates] = useState<string[]>([]);
  const [loadingDates, setLoadingDates] = useState(false);
  const [datesError, setDatesError] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [slots, setSlots] = useState<string[]>([]);
  const [nextAvailableDate, setNextAvailableDate] = useState<string | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [holdingSlotIso, setHoldingSlotIso] = useState<string | null>(null);

  // Hold & banner state
  const [hold, setHold] = useState<ActiveHold | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [liveCountdownAnnouncement, setLiveCountdownAnnouncement] = useState<string>("");
  const announcedMilestoneRef = useRef<string>("");
  const [globalMessage, setGlobalMessage] = useState<string | null>(null);

  // Safety check state
  const [allergyText, setAllergyText] = useState("");
  const [patchTest, setPatchTest] = useState<PatchTestAnswer>("not_sure");
  const [safetyConsent, setSafetyConsent] = useState(false);
  const [safetyError, setSafetyError] = useState<string | null>(null);

  // Guest details state
  const [details, setDetails] = useState<GuestDetailsFormState>({
    name: "",
    mobile: "",
    email: "",
    notes: "",
    acceptedPolicies: false,
    tnb_hp_note: "",
  });
  const [detailsErrors, setDetailsErrors] = useState<GuestDetailsErrors>({});
  const [errorFocusTick, setErrorFocusTick] = useState(0);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const detailsOpenedAtRef = useRef<number>(0);

  // Mobile sticky drawer
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  // Focus heading on step change
  const stepHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const hasInteractedStepRef = useRef(false);

  const selectedServicesResolved = useMemo(() => {
    return selected
      .map((entry) => {
        const service = serviceById.get(entry.serviceId);
        if (!service) return null;
        const option = entry.optionId
          ? service.options.find((opt) => opt.id === entry.optionId)
          : undefined;
        return { entry, service, option };
      })
      .filter(
        (
          item
        ): item is {
          entry: SelectedServiceEntry;
          service: BookingService;
          option: BookingService["options"][number] | undefined;
        } => item !== null
      );
  }, [selected, serviceById]);

  const requiresSafetyCheck = useMemo(
    () => selectedServicesResolved.some((item) => item.service.requiresSafetyCheck),
    [selectedServicesResolved]
  );

  const singleQualifiedStaff = useMemo(
    () => (staffList.length === 1 ? staffList[0] : null),
    [staffList]
  );

  const effectiveStaffId = useMemo(
    () => (singleQualifiedStaff ? singleQualifiedStaff.id : selectedStaffId),
    [singleQualifiedStaff, selectedStaffId]
  );

  const visibleSteps = useMemo<Array<{ id: StepId; label: string }>>(() => {
    const list: Array<{ id: StepId; label: string }> = [
      { id: "services", label: "Services" },
    ];
    if (staffList.length > 1) {
      list.push({ id: "stylist", label: "Stylist" });
    }
    list.push({ id: "datetime", label: "Date & time" });
    if (requiresSafetyCheck) {
      list.push({ id: "safety", label: "Safety check" });
    }
    list.push({ id: "details", label: "Your details" });
    return list;
  }, [staffList.length, requiresSafetyCheck]);

  const rpcItems = useMemo<BookingRpcItem[]>(
    () =>
      selected.map((entry) =>
        entry.optionId
          ? { service_id: entry.serviceId, option_id: entry.optionId }
          : { service_id: entry.serviceId }
      ),
    [selected]
  );

  const itemsKey = useMemo(() => JSON.stringify(rpcItems), [rpcItems]);

  const releaseHoldOnServer = useCallback(async (targetHold: ActiveHold | null) => {
    if (!targetHold) return;
    try {
      await fetch("/api/booking/release", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: targetHold.bookingId,
          manageToken: targetHold.manageToken,
        }),
      });
    } catch {
      // Best-effort release; holds also expire automatically in Postgres
    }
  }, []);

  const fetchDates = useCallback(
    async (items: BookingRpcItem[], month: string, staffId: string | null) => {
      if (items.length === 0) return;
      setLoadingDates(true);
      setDatesError(null);
      try {
        const res = await fetch("/api/booking/dates", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items, month, staffId }),
        });
        const data = (await res.json()) as DatesApiResponse & { error?: string };
        if (!res.ok) {
          setDatesError(
            data.error ?? "Could not check available dates. Please try again."
          );
          setAvailableDates([]);
          return;
        }
        setAvailableDates(data.availableDates);
        setToday(data.today);
        setMaxDate(data.maxDate);
      } catch {
        setDatesError(
          "We had trouble checking available dates. Please check your connection and try again."
        );
        setAvailableDates([]);
      } finally {
        setLoadingDates(false);
      }
    },
    []
  );

  const fetchSlots = useCallback(
    async (items: BookingRpcItem[], dateStr: string, staffId: string | null) => {
      if (items.length === 0) return;
      setLoadingSlots(true);
      setSlotsError(null);
      try {
        const res = await fetch("/api/booking/slots", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items, date: dateStr, staffId }),
        });
        const data = (await res.json()) as SlotsApiResponse & { error?: string };
        if (!res.ok) {
          setSlotsError(
            data.error ?? "Could not load available times. Please try again."
          );
          setSlots([]);
          setNextAvailableDate(null);
          return;
        }
        setSlots(data.slots);
        setNextAvailableDate(data.nextAvailableDate);
      } catch {
        setSlotsError(
          "We had trouble loading times for this day. Please try again."
        );
        setSlots([]);
        setNextAvailableDate(null);
      } finally {
        setLoadingSlots(false);
      }
    },
    []
  );

  // Restore sessionStorage or apply ?service=slug on initial client mount
  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;

      let restored = false;
      try {
        const raw = window.sessionStorage.getItem(SESSION_KEY);
        if (raw) {
          const saved = JSON.parse(raw) as Partial<StoredBookingSession>;
          const validSelected = (saved.selected ?? []).filter((entry) => {
            const svc = serviceById.get(entry.serviceId);
            if (!svc) return false;
            if (svc.options.length > 0) {
              return Boolean(
                entry.optionId &&
                  svc.options.some((opt) => opt.id === entry.optionId)
              );
            }
            return true;
          });

          if (validSelected.length > 0) {
            restored = true;
            setSelected(validSelected);
            if (saved.visibleMonth) setVisibleMonth(saved.visibleMonth);
            if (saved.selectedDate) setSelectedDate(saved.selectedDate);
            if (typeof saved.allergyText === "string") setAllergyText(saved.allergyText);
            if (saved.patchTest) setPatchTest(saved.patchTest);
            if (typeof saved.safetyConsent === "boolean") {
              setSafetyConsent(saved.safetyConsent);
            }

            if (saved.hold) {
              const msRemaining = Date.parse(saved.hold.holdExpiresAt) - Date.now();
              if (msRemaining > 2000) {
                setHold(saved.hold);
                setSecondsLeft(Math.ceil(msRemaining / 1000));
                if (saved.selectedStaffId !== undefined) {
                  setSelectedStaffId(saved.selectedStaffId);
                }
                if (saved.step) {
                  setStep(saved.step);
                }
              } else {
                setHold(null);
                setSelectedStaffId(null);
                setGlobalMessage(
                  "Your held time has expired. Please choose another available slot."
                );
                setStep("datetime");
              }
            } else {
              if (saved.selectedStaffId !== undefined) {
                setSelectedStaffId(saved.selectedStaffId);
              }
              if (saved.step === "stylist" || saved.step === "datetime") {
                setStep(saved.step);
              }
            }
          }
        }
      } catch {
        // Ignore corrupt sessionStorage
      }

      if (!restored && initialServiceSlug) {
        const canonicalSlug = SLUG_ALIASES[initialServiceSlug] ?? initialServiceSlug;
        const match = serviceBySlug.get(canonicalSlug);
        if (match) {
          if (match.options.length > 0) {
            setPendingOptionServiceId(match.id);
          } else {
            setSelected([{ serviceId: match.id }]);
          }
        }
      }

      setHydrated(true);
    });

    return () => {
      active = false;
    };
  }, [initialServiceSlug, serviceById, serviceBySlug]);

  // Persist to sessionStorage after hydration
  useEffect(() => {
    if (!hydrated) return;
    try {
      const payload: StoredBookingSession = {
        selected,
        selectedStaffId,
        selectedDate,
        visibleMonth,
        hold,
        step,
        allergyText,
        patchTest,
        safetyConsent,
      };
      window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage failures
    }
  }, [
    hydrated,
    selected,
    selectedStaffId,
    selectedDate,
    visibleMonth,
    hold,
    step,
    allergyText,
    patchTest,
    safetyConsent,
  ]);

  // Fetch live quote whenever selected items change
  useEffect(() => {
    if (!hydrated) return;
    if (rpcItems.length === 0) {
      Promise.resolve().then(() => {
        setQuote(null);
        setQuoteError(null);
        setQuoteLoading(false);
      });
      return;
    }

    const controller = new AbortController();
    const run = async () => {
      setQuoteLoading(true);
      setQuoteError(null);
      try {
        const res = await fetch("/api/booking/quote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items: rpcItems }),
          signal: controller.signal,
        });
        const data = (await res.json()) as QuoteApiResponse & { error?: string };
        if (controller.signal.aborted) return;
        if (!res.ok) {
          setQuoteError(data.error ?? "Could not calculate your appointment total.");
          setQuote(null);
          return;
        }
        setQuote(data);
      } catch {
        if (controller.signal.aborted) return;
        setQuoteError("Could not calculate your appointment total. Please try again.");
      } finally {
        if (!controller.signal.aborted) {
          setQuoteLoading(false);
        }
      }
    };
    void run();

    return () => controller.abort();
  }, [hydrated, itemsKey, rpcItems]);

  // Fetch available stylists whenever selected items change
  useEffect(() => {
    if (!hydrated) return;
    if (rpcItems.length === 0) {
      Promise.resolve().then(() => {
        setStaffList([]);
        setStaffLoading(false);
        setStaffError(null);
      });
      return;
    }

    const controller = new AbortController();
    const run = async () => {
      setStaffLoading(true);
      setStaffError(null);
      try {
        const res = await fetch("/api/booking/staff", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items: rpcItems }),
          signal: controller.signal,
        });
        const data = (await res.json()) as StaffApiResponse & { error?: string };
        if (controller.signal.aborted) return;
        if (!res.ok) {
          setStaffError(data.error ?? "Could not load available stylists.");
          setStaffList([]);
          return;
        }
        setStaffList(data.staff);
        // Check if previously chosen stylist can still perform all services
        setSelectedStaffId((current) => {
          if (current !== null) {
            const stillQualified = data.staff.some((s) => s.id === current);
            if (!stillQualified) {
              setStylistResetNotice(
                "Your chosen stylist cannot perform this service combination, so we've reset to Any available stylist."
              );
              return null;
            }
          }
          return current;
        });
      } catch {
        if (controller.signal.aborted) return;
        setStaffError("Could not load available stylists. Please try again.");
      } finally {
        if (!controller.signal.aborted) {
          setStaffLoading(false);
        }
      }
    };
    void run();

    return () => controller.abort();
  }, [hydrated, itemsKey, rpcItems]);

  // Load dates when entering Step 2 or changing month or changing stylist
  useEffect(() => {
    if (!hydrated || step !== "datetime" || rpcItems.length === 0) return;
    const timer = window.setTimeout(() => {
      void fetchDates(rpcItems, visibleMonth, effectiveStaffId);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [hydrated, step, visibleMonth, itemsKey, rpcItems, effectiveStaffId, fetchDates]);

  // Load slots when Step 2 has a selectedDate or changing stylist
  useEffect(() => {
    if (!hydrated || step !== "datetime" || !selectedDate || rpcItems.length === 0) {
      return;
    }
    const timer = window.setTimeout(() => {
      void fetchSlots(rpcItems, selectedDate, effectiveStaffId);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [hydrated, step, selectedDate, itemsKey, rpcItems, effectiveStaffId, fetchSlots]);

  // Hold countdown ticker + key-moment screen reader announcements
  useEffect(() => {
    if (!hold) {
      return;
    }

    const expiresMs = Date.parse(hold.holdExpiresAt);
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((expiresMs - Date.now()) / 1000));
      setSecondsLeft(remaining);

      if (remaining === 0) {
        announcedMilestoneRef.current = "expired";
        setLiveCountdownAnnouncement(
          "Your held time has expired. Please choose another available slot."
        );
        setHold(null);
        setGlobalMessage(
          "Your held time has expired. Please choose another available slot."
        );
        setStep("datetime");
        if (selectedDate && rpcItems.length > 0) {
          void fetchSlots(rpcItems, selectedDate, effectiveStaffId);
        }
        if (rpcItems.length > 0) {
          void fetchDates(rpcItems, visibleMonth, effectiveStaffId);
        }
        return;
      }

      if (remaining <= 30 && announcedMilestoneRef.current !== "30s") {
        announcedMilestoneRef.current = "30s";
        setLiveCountdownAnnouncement("30 seconds left to complete your booking.");
      } else if (remaining <= 60 && remaining > 30 && announcedMilestoneRef.current !== "1m") {
        announcedMilestoneRef.current = "1m";
        setLiveCountdownAnnouncement("1 minute left to complete your booking.");
      } else if (remaining <= 120 && remaining > 60 && announcedMilestoneRef.current !== "2m") {
        announcedMilestoneRef.current = "2m";
        setLiveCountdownAnnouncement("2 minutes left to complete your booking.");
      } else if (remaining <= 300 && remaining > 120 && announcedMilestoneRef.current !== "5m") {
        announcedMilestoneRef.current = "5m";
        setLiveCountdownAnnouncement("5 minutes left to complete your booking.");
      }
    };

    const initialTimeout = window.setTimeout(tick, 0);
    const interval = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(initialTimeout);
      window.clearInterval(interval);
    };
  }, [
    hold,
    selectedDate,
    rpcItems,
    visibleMonth,
    effectiveStaffId,
    fetchSlots,
    fetchDates,
  ]);

  // Move keyboard focus to step heading when navigating between steps
  useEffect(() => {
    if (step === "details") {
      detailsOpenedAtRef.current = Date.now();
    }
    if (!hasInteractedStepRef.current) return;
    stepHeadingRef.current?.focus();
  }, [step]);

  const navigateStep = (nextStep: StepId) => {
    hasInteractedStepRef.current = true;
    setMobileDrawerOpen(false);
    setStep(nextStep);
  };

  // Service selection handlers — modifying services releases any old hold cleanly
  const clearHoldBecauseServicesChanged = () => {
    if (hold) {
      const old = hold;
      setHold(null);
      setSecondsLeft(0);
      void releaseHoldOnServer(old);
    }
    setSelectedDate(null);
    setSlots([]);
    setNextAvailableDate(null);
  };

  const handleToggleSimpleService = (service: BookingService) => {
    clearHoldBecauseServicesChanged();
    setGlobalMessage(null);
    setSelected((prev) => {
      const exists = prev.some((item) => item.serviceId === service.id);
      if (exists) {
        return prev.filter((item) => item.serviceId !== service.id);
      }
      if (prev.length >= settings.max_services_per_booking) {
        return prev;
      }
      return [...prev, { serviceId: service.id }];
    });
  };

  const handleOpenOptionService = (service: BookingService) => {
    setPendingOptionServiceId((prev) => (prev === service.id ? null : service.id));
  };

  const handleSelectOption = (service: BookingService, optionId: string) => {
    clearHoldBecauseServicesChanged();
    setGlobalMessage(null);
    setSelected((prev) => {
      const existing = prev.find((item) => item.serviceId === service.id);
      if (existing) {
        if (existing.optionId === optionId) {
          return prev.filter((item) => item.serviceId !== service.id);
        }
        return prev.map((item) =>
          item.serviceId === service.id ? { serviceId: service.id, optionId } : item
        );
      }
      if (prev.length >= settings.max_services_per_booking) {
        return prev;
      }
      return [...prev, { serviceId: service.id, optionId }];
    });
    setPendingOptionServiceId(null);
  };

  const handleRemoveService = (serviceId: string) => {
    clearHoldBecauseServicesChanged();
    setGlobalMessage(null);
    setSelected((prev) => prev.filter((item) => item.serviceId !== serviceId));
    if (pendingOptionServiceId === serviceId) {
      setPendingOptionServiceId(null);
    }
    if (step !== "services" && selected.length <= 1) {
      navigateStep("services");
    }
  };

  const handleSelectStylist = (staffId: string | null) => {
    if (selectedStaffId === staffId) return;
    setStylistResetNotice(null);
    setSelectedStaffId(staffId);
    if (hold) {
      const old = hold;
      setHold(null);
      setSecondsLeft(0);
      void releaseHoldOnServer(old);
    }
    setSelectedDate(null);
    setSlots([]);
    setNextAvailableDate(null);
  };

  // Slot holding
  const handleSelectSlot = async (slotIso: string) => {
    if (holdingSlotIso !== null) return;
    if (hold && hold.startAt === slotIso && Date.parse(hold.holdExpiresAt) > Date.now()) {
      return;
    }

    setGlobalMessage(null);
    setHoldingSlotIso(slotIso);

    try {
      if (hold) {
        const previousHold = hold;
        setHold(null);
        await releaseHoldOnServer(previousHold);
      }

      const res = await fetch("/api/booking/hold", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: rpcItems,
          startAt: slotIso,
          staffId: effectiveStaffId,
        }),
      });

      const data = (await res.json()) as HoldApiResponse & {
        code?: string;
        error?: string;
      };

      if (!res.ok) {
        if (res.status === 409 || data.code === "slot_unavailable") {
          setGlobalMessage(
            "Sorry, someone just took that time. Fresh times are shown below."
          );
          if (selectedDate) {
            void fetchSlots(rpcItems, selectedDate, effectiveStaffId);
          }
          void fetchDates(rpcItems, visibleMonth, effectiveStaffId);
          return;
        }
        setGlobalMessage(
          data.error ?? "We could not hold that time right now. Please try again."
        );
        return;
      }

      const newHold: ActiveHold = {
        bookingId: data.bookingId,
        reference: data.reference,
        manageToken: data.manageToken,
        holdExpiresAt: data.holdExpiresAt,
        startAt: data.startAt,
        endAt: data.endAt,
        totalCents: data.totalCents,
        staffId: data.staffId,
        staffName: data.staffName,
      };
      const initialSeconds = Math.max(
        1,
        Math.ceil((Date.parse(newHold.holdExpiresAt) - Date.now()) / 1000)
      );
      setHold(newHold);
      setSecondsLeft(initialSeconds);
      announcedMilestoneRef.current = "started";
      setLiveCountdownAnnouncement(
        `We're holding this time for you for ${Math.ceil(initialSeconds / 60)} minutes.`
      );
    } catch {
      setGlobalMessage(
        "Network error while holding this time. Please check your connection and try again."
      );
    } finally {
      setHoldingSlotIso(null);
    }
  };

  // Step transitions
  const handleContinueFromServices = () => {
    if (selected.length === 0) return;
    setGlobalMessage(null);
    setStylistResetNotice(null);
    if (staffList.length === 1) {
      setSelectedStaffId(staffList[0].id);
      navigateStep("datetime");
    } else {
      navigateStep("stylist");
    }
  };

  const handleContinueFromStylist = () => {
    setGlobalMessage(null);
    setStylistResetNotice(null);
    navigateStep("datetime");
  };

  const handleContinueFromDateTime = () => {
    if (!hold) return;
    setGlobalMessage(null);
    navigateStep(requiresSafetyCheck ? "safety" : "details");
  };

  const handleContinueFromSafety = () => {
    if (!safetyConsent) {
      setSafetyError("Please tick the box to confirm you are happy to proceed.");
      return;
    }
    setSafetyError(null);
    navigateStep("details");
  };

  const handleConfirmBooking = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingRef.current) return;
    if (!hold) {
      setGlobalMessage(
        "Your held time has expired. Please choose another available slot."
      );
      navigateStep("datetime");
      return;
    }

    const trimmedName = details.name.trim();
    const trimmedEmail = details.email.trim();
    const trimmedNotes = details.notes.trim();

    const nextErrors: GuestDetailsErrors = {};
    if (trimmedName.length < 2) {
      nextErrors.name = "Please enter your full name.";
    } else if (trimmedName.length > 120) {
      nextErrors.name = "Name is too long.";
    }
    if (!isValidAustralianMobile(details.mobile)) {
      nextErrors.mobile = MOBILE_ERROR_MESSAGE;
    }
    if (!EMAIL_PATTERN.test(trimmedEmail) || trimmedEmail.length > 200) {
      nextErrors.email = "Please enter a valid email address.";
    }
    if (trimmedNotes.length > 1000) {
      nextErrors.notes = "Notes must be 1000 characters or fewer.";
    }
    if (!details.acceptedPolicies) {
      nextErrors.acceptedPolicies =
        "Please accept the Refund & Cancellation Policy and Terms & Conditions.";
    }

    setDetailsErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setErrorFocusTick((prev) => prev + 1);
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setSubmitError(null);

    const patchLabel =
      patchTest === "yes" ? "Yes" : patchTest === "no" ? "No" : "Not sure";
    const combinedAllergyNotes = requiresSafetyCheck
      ? [
          `Patch test: ${patchLabel}`,
          allergyText.trim() ? `Notes: ${allergyText.trim()}` : "",
        ]
          .filter(Boolean)
          .join(". ")
      : undefined;

    try {
      const res = await fetch("/api/booking/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: hold.bookingId,
          manageToken: hold.manageToken,
          name: trimmedName,
          email: trimmedEmail,
          mobile: normalizeAustralianMobile(details.mobile),
          notes: trimmedNotes.length > 0 ? trimmedNotes : undefined,
          allergyNotes: combinedAllergyNotes,
          safetyConsent: requiresSafetyCheck ? safetyConsent : false,
          tnb_hp_note: details.tnb_hp_note,
          formLoadedAt:
            detailsOpenedAtRef.current > 0 ? detailsOpenedAtRef.current : undefined,
        }),
      });

      const data = (await res.json()) as ConfirmApiResponse & {
        code?: string;
        error?: string;
        fields?: Record<string, string>;
      };

      if (!res.ok) {
        if (res.status === 410 || data.code === "hold_expired") {
          setHold(null);
          setGlobalMessage(
            "Your held time has expired. Please choose another available slot."
          );
          navigateStep("datetime");
          if (selectedDate) {
            void fetchSlots(rpcItems, selectedDate, effectiveStaffId);
          }
          return;
        }
        if (res.status === 422 && data.fields) {
          if (data.fields.safetyConsent) {
            setSafetyError(data.fields.safetyConsent);
            navigateStep("safety");
            return;
          }
          const serverFieldErrors: GuestDetailsErrors = {};
          if (data.fields.name) serverFieldErrors.name = data.fields.name;
          if (data.fields.mobile) serverFieldErrors.mobile = data.fields.mobile;
          if (data.fields.email) serverFieldErrors.email = data.fields.email;
          if (data.fields.notes) serverFieldErrors.notes = data.fields.notes;
          if (Object.keys(serverFieldErrors).length > 0) {
            setDetailsErrors(serverFieldErrors);
            setErrorFocusTick((prev) => prev + 1);
            return;
          }
        }
        setSubmitError(
          data.error ?? "We could not confirm your booking. Please try again."
        );
        return;
      }

      try {
        window.sessionStorage.removeItem(SESSION_KEY);
      } catch {
        // Ignore storage error
      }

      const isMatchedAny = selectedStaffId === null;
      router.push(
        `/book/confirmed?id=${encodeURIComponent(data.bookingId)}&token=${encodeURIComponent(data.manageToken)}${
          isMatchedAny ? "&any=1" : ""
        }`
      );
    } catch {
      setSubmitError(
        "Network error while confirming your booking. Please try again."
      );
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const canReachStep = (target: StepId): boolean => {
    if (target === "services") return true;
    if (target === "stylist") return selected.length > 0 && staffList.length > 1;
    if (target === "datetime") return selected.length > 0;
    if (target === "safety") return selected.length > 0 && Boolean(hold);
    if (target === "details") {
      if (selected.length === 0 || !hold) return false;
      if (requiresSafetyCheck && !safetyConsent) return false;
      return true;
    }
    return false;
  };

  const activeTotalCents = hold ? hold.totalCents : (quote?.totalCents ?? null);
  const activeDurationLabel = quote?.durationLabel ?? "";

  const currentStepTitle = {
    services: "Choose your services",
    stylist: "Choose your stylist",
    datetime: "Choose a date & time",
    safety: "Quick safety check",
    details: "Your details",
  }[step];

  const showSummaryPrimaryAction = step !== "details";
  const primaryActionLabel =
    step === "services"
      ? staffList.length > 1
        ? "Continue to stylist"
        : "Continue to date & time"
      : step === "stylist"
        ? "Continue to date & time"
        : step === "datetime"
          ? requiresSafetyCheck
            ? "Continue to safety check"
            : "Continue to your details"
          : "Continue to your details";
  const primaryActionDisabled =
    step === "services"
      ? selected.length === 0 || quoteLoading
      : step === "stylist"
        ? staffLoading
        : step === "datetime"
          ? !hold || holdingSlotIso !== null
          : !safetyConsent;

  const handlePrimarySummaryAction = () => {
    if (step === "services") {
      handleContinueFromServices();
    } else if (step === "stylist") {
      handleContinueFromStylist();
    } else if (step === "datetime") {
      handleContinueFromDateTime();
    } else if (step === "safety") {
      handleContinueFromSafety();
    }
  };

  return (
    <>
      <section className={styles.pageHero} aria-labelledby="booking-hero-heading">
        <div className={`container ${styles.heroInner}`}>
          <p className={styles.eyebrow}>Online booking</p>
          <h1 id="booking-hero-heading" className={styles.heroTitle}>
            Book an appointment
          </h1>
          <p className={styles.heroNote}>
            Choose one or more treatments below. All times are shown in{" "}
            <strong>Melbourne time</strong> ({timezone}).
          </p>
        </div>
      </section>

      <section className={styles.workspace} aria-label="Booking workflow">
        <div className="container">
          <nav className={styles.stepNav} aria-label="Booking steps">
            <ol className={styles.stepList}>
              {visibleSteps.map((item, idx) => {
                const isActive = item.id === step;
                const clickable = !isActive && canReachStep(item.id);
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      disabled={!clickable}
                      aria-current={isActive ? "step" : undefined}
                      className={`${styles.stepItem} ${
                        isActive ? styles.stepItemActive : ""
                      } ${clickable ? styles.stepItemClickable : ""}`}
                      onClick={() => clickable && navigateStep(item.id)}
                    >
                      <span className={styles.stepNum}>{idx + 1}.</span>
                      <span>{item.label}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>

          {/* Screen-reader-only milestone announcements for countdown */}
          <div className="sr-only" aria-live="polite" aria-atomic="true">
            {liveCountdownAnnouncement}
          </div>

          {hold ? (
            <div className={`${styles.alertBanner} ${styles.alertHold}`}>
              <span>
                We&apos;re holding{" "}
                <strong>{formatMelbourneDateTime(hold.startAt, timezone)}</strong>{" "}
                (Melbourne time) for you for{" "}
                <span className={styles.holdTime}>
                  {formatCountdownMmSs(secondsLeft)}
                </span>
              </span>
            </div>
          ) : null}

          {globalMessage ? (
            <div
              className={`${styles.alertBanner} ${styles.alertError}`}
              role="alert"
            >
              <span>{globalMessage}</span>
            </div>
          ) : null}

          {stylistResetNotice ? (
            <div
              className={`${styles.alertBanner} ${styles.alertHold}`}
              role="status"
            >
              <span>{stylistResetNotice}</span>
            </div>
          ) : null}

          <div className={styles.layout}>
            <div className={styles.mainCol}>
              <header className={styles.stepHeader}>
                <h2
                  ref={stepHeadingRef}
                  tabIndex={-1}
                  className={styles.stepHeading}
                >
                  {currentStepTitle}
                </h2>
                {step === "services" ? (
                  <p className={styles.stepSubcopy}>
                    Select up to {settings.max_services_per_booking} treatments.
                    Where a treatment offers options such as Wax or Thread, pick
                    your preferred option to add it.
                  </p>
                ) : null}
                {step === "stylist" ? (
                  <p className={styles.stepSubcopy}>
                    Select your preferred stylist or choose Any available
                    stylist for the quickest appointment match.
                  </p>
                ) : null}
                {step === "datetime" ? (
                  <p className={styles.stepSubcopy}>
                    Pick an open date, then choose a start time. Selecting a time
                    reserves it for {settings.hold_minutes} minutes while you
                    finish booking.
                  </p>
                ) : null}
              </header>

              {step === "services" ? (
                <>
                  <StepServices
                    categories={categories}
                    selected={selected}
                    pendingOptionServiceId={pendingOptionServiceId}
                    maxServices={settings.max_services_per_booking}
                    onToggleSimpleService={handleToggleSimpleService}
                    onOpenOptionService={handleOpenOptionService}
                    onSelectOption={handleSelectOption}
                    onRemoveService={handleRemoveService}
                  />
                  {quoteError ? (
                    <p className={styles.fieldError} role="alert">
                      {quoteError}
                    </p>
                  ) : null}
                  <div className={styles.stepActions}>
                    <span />
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={selected.length === 0 || quoteLoading}
                      onClick={handleContinueFromServices}
                    >
                      {staffList.length > 1
                        ? "Continue to stylist"
                        : "Continue to date & time"}
                    </button>
                  </div>
                </>
              ) : null}

              {step === "stylist" ? (
                <>
                  <StepStylist
                    staffList={staffList}
                    selectedStaffId={selectedStaffId}
                    loading={staffLoading}
                    error={staffError}
                    onSelectStylist={handleSelectStylist}
                    onRetry={() => {
                      if (rpcItems.length > 0) {
                        setStaffLoading(true);
                        setStaffError(null);
                        fetch("/api/booking/staff", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ items: rpcItems }),
                        })
                          .then((r) => r.json())
                          .then((d: StaffApiResponse & { error?: string }) => {
                            if (d.staff) setStaffList(d.staff);
                            else setStaffError(d.error ?? "Failed to load stylists.");
                          })
                          .catch(() => setStaffError("Failed to load stylists."))
                          .finally(() => setStaffLoading(false));
                      }
                    }}
                  />
                  <div className={styles.stepActions}>
                    <button
                      type="button"
                      className="btn btn-outline-charcoal"
                      onClick={() => navigateStep("services")}
                    >
                      Back to services
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={staffLoading}
                      onClick={handleContinueFromStylist}
                    >
                      Continue to date &amp; time
                    </button>
                  </div>
                </>
              ) : null}

              {step === "datetime" ? (
                <>
                  <StepDateTime
                    timezone={timezone}
                    today={today}
                    maxDate={maxDate}
                    visibleMonth={visibleMonth}
                    availableDates={availableDates}
                    loadingDates={loadingDates}
                    datesError={datesError}
                    selectedDate={selectedDate}
                    slots={slots}
                    nextAvailableDate={nextAvailableDate}
                    loadingSlots={loadingSlots}
                    slotsError={slotsError}
                    holdingSlotIso={holdingSlotIso}
                    heldSlotIso={hold?.startAt ?? null}
                    onChangeMonth={(nextMonth) => {
                      setVisibleMonth(nextMonth);
                    }}
                    onRetryDates={() => void fetchDates(rpcItems, visibleMonth, effectiveStaffId)}
                    onSelectDate={(dateStr) => {
                      setSelectedDate(dateStr);
                      setGlobalMessage(null);
                    }}
                    onRetrySlots={() =>
                      selectedDate && void fetchSlots(rpcItems, selectedDate, effectiveStaffId)
                    }
                    onSelectSlot={(slotIso) => void handleSelectSlot(slotIso)}
                  />
                  <div className={styles.stepActions}>
                    <button
                      type="button"
                      className="btn btn-outline-charcoal"
                      onClick={() =>
                        navigateStep(staffList.length > 1 ? "stylist" : "services")
                      }
                    >
                      {staffList.length > 1 ? "Back to stylist" : "Back to services"}
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={!hold || holdingSlotIso !== null}
                      onClick={handleContinueFromDateTime}
                    >
                      {requiresSafetyCheck
                        ? "Continue to safety check"
                        : "Continue to your details"}
                    </button>
                  </div>
                </>
              ) : null}

              {step === "safety" ? (
                <>
                  <StepSafety
                    allergyText={allergyText}
                    patchTest={patchTest}
                    safetyConsent={safetyConsent}
                    errorMessage={safetyError}
                    onChangeAllergyText={setAllergyText}
                    onChangePatchTest={setPatchTest}
                    onChangeSafetyConsent={(checked) => {
                      setSafetyConsent(checked);
                      if (checked) setSafetyError(null);
                    }}
                  />
                  <div className={styles.stepActions}>
                    <button
                      type="button"
                      className="btn btn-outline-charcoal"
                      onClick={() => navigateStep("datetime")}
                    >
                      Back to date &amp; time
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={handleContinueFromSafety}
                    >
                      Continue to your details
                    </button>
                  </div>
                </>
              ) : null}

              {step === "details" && hold ? (
                <StepDetails
                  values={details}
                  errors={detailsErrors}
                  errorFocusTick={errorFocusTick}
                  submitError={submitError}
                  submitting={submitting}
                  reviewItems={selectedServicesResolved.map(
                    ({ service, option }) => ({
                      key: service.id,
                      name: service.name,
                      optionLabel: option?.label,
                      priceCents:
                        service.priceCents === null
                          ? null
                          : service.priceCents +
                            (option?.priceAdjustmentCents ?? 0),
                    })
                  )}
                  startAtIso={hold.startAt}
                  timezone={timezone}
                  durationLabel={activeDurationLabel}
                  totalCents={activeTotalCents}
                  staffName={hold.staffName}
                  matchedStylist={selectedStaffId === null}
                  onChange={(patch) => {
                    setDetails((prev) => ({ ...prev, ...patch }));
                    setDetailsErrors((prev) => {
                      const next = { ...prev };
                      if ("name" in patch) delete next.name;
                      if ("mobile" in patch) delete next.mobile;
                      if ("email" in patch) delete next.email;
                      if ("notes" in patch) delete next.notes;
                      if ("acceptedPolicies" in patch) delete next.acceptedPolicies;
                      return next;
                    });
                  }}
                  onSubmit={(e) => void handleConfirmBooking(e)}
                  onBack={() =>
                    navigateStep(requiresSafetyCheck ? "safety" : "datetime")
                  }
                />
              ) : null}
            </div>

            {/* Desktop sticky summary */}
            <aside className={styles.desktopSummary} aria-label="Booking summary">
              <div className={styles.summaryCard}>
                <h2 className={styles.summaryTitle}>Your booking</h2>

                {selectedServicesResolved.length === 0 ? (
                  <p style={{ fontSize: "0.9375rem", opacity: 0.85 }}>
                    No treatments selected yet. Choose one or more services on
                    the left to begin.
                  </p>
                ) : (
                  <>
                    <ul className={styles.summaryList}>
                      {selectedServicesResolved.map(({ service, option }) => (
                        <li key={service.id} className={styles.summaryItem}>
                          <div>
                            <strong>{service.name}</strong>
                            {option ? (
                              <div style={{ fontSize: "0.85rem", opacity: 0.85 }}>
                                {option.label}
                              </div>
                            ) : null}
                          </div>
                          <button
                            type="button"
                            className={styles.removeItemBtn}
                            onClick={() => handleRemoveService(service.id)}
                          >
                            Remove
                          </button>
                        </li>
                      ))}
                    </ul>

                    <div className={styles.summaryMeta}>
                      <div className={styles.summaryRow}>
                        <span>Stylist</span>
                        <strong style={{ textAlign: "right" }}>
                          {hold ? (
                            <>
                              With {hold.staffName}
                              {selectedStaffId === null ? (
                                <span
                                  style={{
                                    display: "block",
                                    fontSize: "0.8rem",
                                    fontWeight: 400,
                                  }}
                                >
                                  Matched by availability
                                </span>
                              ) : null}
                            </>
                          ) : singleQualifiedStaff ? (
                            `With ${singleQualifiedStaff.name}`
                          ) : selectedStaffId ? (
                            `With ${
                              staffList.find((s) => s.id === selectedStaffId)?.name ??
                              "Stylist"
                            }`
                          ) : (
                            "Any available stylist"
                          )}
                        </strong>
                      </div>
                      <div className={styles.summaryRow}>
                        <span>Estimated time</span>
                        <strong>
                          {quoteLoading ? "Calculating..." : activeDurationLabel || "—"}
                        </strong>
                      </div>
                      {hold ? (
                        <div className={styles.summaryRow}>
                          <span>Date &amp; time</span>
                          <strong style={{ textAlign: "right" }}>
                            {formatMelbourneDateTime(hold.startAt, timezone)}
                            <br />
                            <span style={{ fontSize: "0.8rem", fontWeight: 400 }}>
                              Melbourne time
                            </span>
                          </strong>
                        </div>
                      ) : null}
                      <div className={`${styles.summaryRow} ${styles.summaryTotal}`}>
                        <span>Total</span>
                        <span>
                          {quoteLoading
                            ? "…"
                            : formatAudPrice(activeTotalCents)}
                        </span>
                      </div>
                    </div>

                    {showSummaryPrimaryAction ? (
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={primaryActionDisabled}
                        onClick={handlePrimarySummaryAction}
                        style={{ width: "100%" }}
                      >
                        {primaryActionLabel}
                      </button>
                    ) : null}
                  </>
                )}
              </div>
            </aside>
          </div>
        </div>
      </section>

      {/* Mobile sticky summary bar */}
      <div className={styles.mobileBar} aria-label="Booking summary bar">
        {mobileDrawerOpen && selectedServicesResolved.length > 0 ? (
          <div className={styles.mobileDrawerPanel}>
            {selectedServicesResolved.map(({ service, option }) => (
              <div
                key={service.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: "0.75rem",
                }}
              >
                <span>
                  {service.name}
                  {option ? ` (${option.label})` : ""}
                </span>
                <button
                  type="button"
                  className={styles.mobileRemoveBtn}
                  onClick={() => handleRemoveService(service.id)}
                >
                  Remove
                </button>
              </div>
            ))}
            <p style={{ fontSize: "0.85rem", opacity: 0.9 }}>
              Stylist:{" "}
              {hold ? (
                `With ${hold.staffName}${
                  selectedStaffId === null ? " (matched)" : ""
                }`
              ) : singleQualifiedStaff ? (
                `With ${singleQualifiedStaff.name}`
              ) : selectedStaffId ? (
                `With ${
                  staffList.find((s) => s.id === selectedStaffId)?.name ?? "Stylist"
                }`
              ) : (
                "Any available stylist"
              )}
            </p>
            {hold ? (
              <p style={{ fontSize: "0.85rem", opacity: 0.9 }}>
                {formatMelbourneDateTime(hold.startAt, timezone)} (Melbourne
                time)
              </p>
            ) : null}
          </div>
        ) : null}

        <div className={styles.mobileBarInner}>
          <button
            type="button"
            className={styles.mobileSummaryToggle}
            aria-expanded={mobileDrawerOpen}
            onClick={() => setMobileDrawerOpen((prev) => !prev)}
          >
            <span className={styles.mobileBarPrimary}>
              {selectedServicesResolved.length === 0
                ? "0 treatments selected"
                : `${selectedServicesResolved.length} ${
                    selectedServicesResolved.length === 1
                      ? "treatment"
                      : "treatments"
                  } · ${formatAudPrice(activeTotalCents)}`}
            </span>
            <span className={styles.mobileBarSecondary}>
              {selectedServicesResolved.length === 0
                ? "Pick a service to begin"
                : `${activeDurationLabel || "Calculating..."} · ${
                    mobileDrawerOpen ? "Hide list" : "View summary"
                  }`}
            </span>
          </button>

          {showSummaryPrimaryAction ? (
            <button
              type="button"
              className="btn btn-primary"
              disabled={primaryActionDisabled}
              onClick={handlePrimarySummaryAction}
            >
              Continue
            </button>
          ) : null}
        </div>
      </div>
    </>
  );
}

