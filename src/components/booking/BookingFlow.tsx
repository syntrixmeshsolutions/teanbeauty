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
  ConfirmApiResponse,
  DatesApiResponse,
  HoldApiResponse,
  SafetyCheckAnswers,
  SlotsApiResponse,
} from "@/lib/booking/types";
import {
  MOBILE_ERROR_MESSAGE,
  isValidAustralianMobile,
  normalizeAustralianMobile,
} from "@/lib/booking/validation";
import {
  addDaysToDateStr,
  formatAudPrice,
  formatDurationRange,
  formatMelbourneDateTime,
  getMonthStrFromDate,
  getTodayDateStr,
} from "@/lib/melbourne-time";
import styles from "./BookingFlow.module.css";
import { StepDateTime } from "./StepDateTime";
import {
  StepDetails,
  type GuestDetailsErrors,
  type GuestDetailsFormState,
} from "./StepDetails";
import { StepSafety } from "./StepSafety";
import { StepServices, type SelectedServiceEntry } from "./StepServices";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

type StepId = "services" | "datetime" | "safety" | "details";

interface ActiveHold {
  bookingId: string;
  reference: string;
  manageToken: string;
  holdExpiresAt: string;
  startAt: string;
  endAt: string;
  totalCents: number | null;
}

interface StoredBookingSession {
  selected: SelectedServiceEntry[];
  selectedDate: string | null;
  visibleMonth: string | null;
  hold: ActiveHold | null;
  step: StepId;
  safety: SafetyCheckAnswers;
}

const SESSION_KEY = "tnb_booking_flow_v2";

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
  const [safety, setSafety] = useState<SafetyCheckAnswers>({
    allergies: "",
    skinConditions: "",
    pregnancy: "no",
    recentTreatments: "",
    otherNotes: "",
    confirmedAccurate: false,
  });
  const [safetyError, setSafetyError] = useState<string | null>(null);

  // Guest details state
  const [details, setDetails] = useState<GuestDetailsFormState>({
    name: "",
    mobile: "",
    email: "",
    acceptedPolicies: false,
    tnb_hp_note: "",
  });
  const [detailsErrors, setDetailsErrors] = useState<GuestDetailsErrors>({});
  const [errorFocusTick, setErrorFocusTick] = useState(0);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const detailsOpenedAtRef = useRef<number>(0);

  // If customer is logged in, prefill name, email, and saved/previous booking mobile immediately
  useEffect(() => {
    let active = true;

    fetch("/api/account/profile", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((profileData) => {
        if (!active) return;
        const p = profileData?.profile;
        if (!p) return;
        const profileName = [p.firstName, p.lastName].filter(Boolean).join(" ").trim();
        const profileEmail = typeof p.email === "string" ? p.email.trim() : "";
        const profileMobile = typeof p.mobile === "string" ? p.mobile.trim() : "";
        if (!profileName && !profileEmail && !profileMobile) return;

        setDetails((prev) => ({
          ...prev,
          name: prev.name.trim() ? prev.name : profileName || prev.name,
          email: prev.email.trim() ? prev.email : profileEmail || prev.email,
          mobile: prev.mobile.trim() ? prev.mobile : profileMobile || prev.mobile,
        }));
      })
      .catch(() => {
        // Optional profile prefill fallback
      });

    try {
      const supabase = createBrowserSupabaseClient();
      supabase.auth
        .getUser()
        .then(({ data }) => {
          if (!active) return;
          const u = data.user;
          if (!u) return;

          const fullName =
            (u.user_metadata?.full_name as string | undefined) ||
            (u.user_metadata?.name as string | undefined) ||
            [u.user_metadata?.first_name, u.user_metadata?.last_name]
              .filter(Boolean)
              .join(" ");

          setDetails((prev) => ({
            ...prev,
            name: prev.name.trim() ? prev.name : fullName || prev.name,
            email: prev.email.trim() ? prev.email : u.email || prev.email,
          }));
        })
        .catch(() => {
          // Ignore auth metadata fallback failure
        });
    } catch {
      // Ignore if supabase not configured
    }

    return () => {
      active = false;
    };
  }, []);

  // Mobile sticky drawer
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  // Focus heading & scroll workspace on step change
  const workspaceRef = useRef<HTMLElement | null>(null);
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

  // Standard 4 steps in progress indicator
  const visibleSteps = useMemo<Array<{ id: StepId; label: string; number: number }>>(
    () => [
      { id: "services", label: "Services", number: 1 },
      { id: "datetime", label: "Date & time", number: 2 },
      { id: "safety", label: "Safety check", number: 3 },
      { id: "details", label: "Your details", number: 4 },
    ],
    []
  );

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
    async (items: BookingRpcItem[], month: string) => {
      if (items.length === 0) return;
      setLoadingDates(true);
      setDatesError(null);
      try {
        const res = await fetch("/api/booking/dates", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items, month }),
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
    async (items: BookingRpcItem[], dateStr: string) => {
      if (items.length === 0) return;
      setLoadingSlots(true);
      setSlotsError(null);
      try {
        const res = await fetch("/api/booking/slots", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items, date: dateStr }),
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
            if (saved.safety) setSafety(saved.safety);

            if (saved.hold) {
              const msRemaining = Date.parse(saved.hold.holdExpiresAt) - Date.now();
              if (msRemaining > 2000) {
                setHold(saved.hold);
                setSecondsLeft(Math.ceil(msRemaining / 1000));
                if (saved.step) {
                  setStep(saved.step);
                }
              } else {
                setHold(null);
                setGlobalMessage(
                  "Your held time has expired. Please choose another available slot."
                );
                setStep("datetime");
              }
            } else {
              if (saved.step === "datetime") {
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
        selectedDate,
        visibleMonth,
        hold,
        step,
        safety,
      };
      window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage failures
    }
  }, [hydrated, selected, selectedDate, visibleMonth, hold, step, safety]);

  // Compute live price & duration synchronously from catalog (zero network delay)
  const localQuote = useMemo(() => {
    if (selectedServicesResolved.length === 0) return null;

    let blockMinutes = 0;
    let minMinutes = 0;
    let maxMinutes = 0;
    let totalCents = 0;
    let hasUnpriced = false;

    for (const { service, option } of selectedServicesResolved) {
      const durAdj = option?.durationAdjustmentMin ?? 0;
      const priceAdj = option?.priceAdjustmentCents ?? 0;
      blockMinutes += service.blockMinutes + durAdj;
      minMinutes += service.durationMin + durAdj;
      maxMinutes += service.durationMax + durAdj;
      if (service.priceCents === null) {
        hasUnpriced = true;
      } else {
        totalCents += service.priceCents + priceAdj;
      }
    }

    const durationLabel =
      minMinutes > 0 && maxMinutes >= minMinutes
        ? formatDurationRange(minMinutes, maxMinutes)
        : formatDurationRange(blockMinutes, blockMinutes);

    return {
      blockMinutes,
      totalCents: hasUnpriced ? null : totalCents,
      durationLabel,
    };
  }, [selectedServicesResolved]);

  // Load dates when entering Step 2 or changing month
  useEffect(() => {
    if (!hydrated || step !== "datetime" || rpcItems.length === 0) return;
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        void fetchDates(rpcItems, visibleMonth);
      }
    });
    return () => {
      active = false;
    };
  }, [hydrated, step, visibleMonth, itemsKey, rpcItems, fetchDates]);

  // Load slots when Step 2 has a selectedDate
  useEffect(() => {
    if (!hydrated || step !== "datetime" || !selectedDate || rpcItems.length === 0) {
      return;
    }
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        void fetchSlots(rpcItems, selectedDate);
      }
    });
    return () => {
      active = false;
    };
  }, [hydrated, step, selectedDate, itemsKey, rpcItems, fetchSlots]);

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
          void fetchSlots(rpcItems, selectedDate);
        }
        if (rpcItems.length > 0) {
          void fetchDates(rpcItems, visibleMonth);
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
  }, [hold, selectedDate, rpcItems, visibleMonth, fetchSlots, fetchDates]);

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
    window.requestAnimationFrame(() => {
      workspaceRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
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
            void fetchSlots(rpcItems, selectedDate);
          }
          void fetchDates(rpcItems, visibleMonth);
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
    navigateStep("datetime");
  };

  const handleContinueFromDateTime = () => {
    if (!hold) return;
    setGlobalMessage(null);
    navigateStep("safety");
  };

  const handleContinueFromSafety = () => {
    if (!safety.confirmedAccurate) {
      setSafetyError("Please tick the box to confirm the information above is accurate.");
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
          allergies: safety.allergies.trim() || undefined,
          skinConditions: safety.skinConditions.trim() || undefined,
          pregnancy: safety.pregnancy,
          recentTreatments: safety.recentTreatments.trim() || undefined,
          otherNotes: safety.otherNotes.trim() || undefined,
          confirmedAccurate: safety.confirmedAccurate,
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
            void fetchSlots(rpcItems, selectedDate);
          }
          return;
        }
        if (res.status === 422 && data.fields) {
          if (data.fields.confirmedAccurate) {
            setSafetyError(data.fields.confirmedAccurate);
            navigateStep("safety");
            return;
          }
          const serverFieldErrors: GuestDetailsErrors = {};
          if (data.fields.name) serverFieldErrors.name = data.fields.name;
          if (data.fields.mobile) serverFieldErrors.mobile = data.fields.mobile;
          if (data.fields.email) serverFieldErrors.email = data.fields.email;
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

      router.push(
        `/book/confirmed?id=${encodeURIComponent(data.bookingId)}&token=${encodeURIComponent(data.manageToken)}`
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
    if (target === "datetime") return selected.length > 0;
    if (target === "safety") return selected.length > 0 && Boolean(hold);
    if (target === "details") {
      return (
        selected.length > 0 && Boolean(hold) && safety.confirmedAccurate
      );
    }
    return false;
  };

  const activeTotalCents = hold ? hold.totalCents : (localQuote?.totalCents ?? null);
  const activeDurationLabel = localQuote?.durationLabel ?? "";

  const currentStepTitle = {
    services: "Choose your services",
    datetime: "Choose a date & time",
    safety: "Quick safety check",
    details: "Your details",
  }[step];

  const showSummaryPrimaryAction = step !== "details";
  const primaryActionLabel =
    step === "services"
      ? "Continue to date & time"
      : step === "datetime"
        ? holdingSlotIso !== null
          ? "Holding your time..."
          : "Continue to safety check"
        : "Continue to your details";
  const primaryActionDisabled =
    step === "services"
      ? selected.length === 0
      : step === "datetime"
        ? !hold || holdingSlotIso !== null
        : !safety.confirmedAccurate;

  const handlePrimarySummaryAction = () => {
    if (step === "services") {
      handleContinueFromServices();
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

      <section
        ref={workspaceRef}
        className={styles.workspace}
        aria-label="Booking workflow"
      >
        <div className="container">
          <nav className={styles.stepNav} aria-label="Booking steps">
            <ol className={styles.stepList}>
              {visibleSteps.map((item) => {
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
                      <span className={styles.stepNum}>{item.number}.</span>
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
                {step === "datetime" ? (
                  <p className={styles.stepSubcopy}>
                    Pick an open date, then choose a start time. Selecting a time
                    reserves it for {settings.hold_minutes} minutes while you
                    finish booking.
                  </p>
                ) : null}
                {step === "safety" ? (
                  <p className={styles.stepSubcopy}>
                    Please let us know about any allergies or sensitivities so we can
                    prepare the right products for your treatment.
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
                  <div className={styles.stepActions}>
                    <span />
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={selected.length === 0}
                      onClick={handleContinueFromServices}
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
                    onRetryDates={() => void fetchDates(rpcItems, visibleMonth)}
                    onSelectDate={(dateStr) => {
                      setSelectedDate(dateStr);
                      setGlobalMessage(null);
                    }}
                    onRetrySlots={() =>
                      selectedDate && void fetchSlots(rpcItems, selectedDate)
                    }
                    onSelectSlot={(slotIso) => void handleSelectSlot(slotIso)}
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
                      disabled={!hold || holdingSlotIso !== null}
                      onClick={handleContinueFromDateTime}
                    >
                      Continue to safety check
                    </button>
                  </div>
                </>
              ) : null}

              {step === "safety" ? (
                <StepSafety
                  values={safety}
                  errorMessage={safetyError}
                  onChange={(patch) => {
                    setSafety((prev) => ({ ...prev, ...patch }));
                    if (patch.confirmedAccurate) setSafetyError(null);
                  }}
                  onContinue={handleContinueFromSafety}
                  onBack={() => navigateStep("datetime")}
                />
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
                  onChange={(patch) => {
                    setDetails((prev) => ({ ...prev, ...patch }));
                    setDetailsErrors((prev) => {
                      const next = { ...prev };
                      if ("name" in patch) delete next.name;
                      if ("mobile" in patch) delete next.mobile;
                      if ("email" in patch) delete next.email;
                      if ("acceptedPolicies" in patch) delete next.acceptedPolicies;
                      return next;
                    });
                  }}
                  onSubmit={(e) => void handleConfirmBooking(e)}
                  onBack={() => navigateStep("safety")}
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
                        <span>Estimated time</span>
                        <strong>{activeDurationLabel || "—"}</strong>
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
                        <span>{formatAudPrice(activeTotalCents)}</span>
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
