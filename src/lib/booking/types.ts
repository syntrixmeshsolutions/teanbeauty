export interface SiteSettingsRow {
  id: number;
  timezone: string;
  buffer_minutes: number;
  slot_interval_minutes: number;
  min_notice_minutes: number;
  max_advance_days: number;
  cancellation_cutoff_hours: number;
  hold_minutes: number;
  allow_guest_booking: boolean;
  max_services_per_booking: number;
}

export interface BookingServiceOption {
  id: string;
  serviceId: string;
  label: string;
  priceAdjustmentCents: number;
  durationAdjustmentMin: number;
  sortOrder: number;
}

export interface BookingService {
  id: string;
  categoryId: string;
  slug: string;
  name: string;
  description: string;
  durationMin: number;
  durationMax: number;
  blockMinutes: number;
  priceCents: number | null;
  requiresOnlinePayment: boolean;
  requiresSafetyCheck: boolean;
  sortOrder: number;
  options: BookingServiceOption[];
}

export interface BookingCategoryGroup {
  id: string;
  name: string;
  sortOrder: number;
  services: BookingService[];
}

export interface BookingCatalogData {
  settings: SiteSettingsRow;
  categories: BookingCategoryGroup[];
}

export interface BookingRpcItem {
  service_id: string;
  option_id?: string;
}

export interface BookingStaff {
  id: string;
  name: string;
  bio: string | null;
  photoUrl: string | null;
  sortOrder: number;
}

export interface StaffApiResponse {
  staff: BookingStaff[];
}

export interface QuoteApiResponse {
  blockMinutes: number;
  totalCents: number | null;
  durationLabel: string;
}

export interface DatesApiResponse {
  month: string;
  availableDates: string[];
  today: string;
  maxDate: string;
}

export interface SlotsApiResponse {
  date: string;
  slots: string[];
  nextAvailableDate: string | null;
}

export interface HoldApiResponse {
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

export interface ConfirmApiResponse {
  bookingId: string;
  reference: string;
  manageToken: string;
  startAt: string;
  endAt: string;
  totalCents: number | null;
  staffId: string;
  staffName: string;
}

export interface ConfirmedBookingItemView {
  id: string;
  serviceName: string;
  optionLabel: string | null;
  priceCents: number | null;
  blockMinutes: number;
}

export interface ConfirmedBookingView {
  id: string;
  reference: string;
  manageToken: string;
  status: string;
  startAt: string;
  endAt: string;
  staffId: string;
  staffName: string;
  guestName: string;
  guestEmail: string;
  guestMobile: string;
  notes: string | null;
  allergyNotes: string | null;
  safetyConsent: boolean;
  totalCents: number | null;
  timezone: string;
  items: ConfirmedBookingItemView[];
}

