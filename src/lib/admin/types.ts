export type BookingStatus =
  | "held"
  | "confirmed"
  | "completed"
  | "cancelled"
  | "no_show"
  | "expired";

export interface AdminBookingItem {
  id: string;
  booking_id: string;
  service_id: string;
  option_id?: string | null;
  service_name: string;
  option_label?: string | null;
  price_cents: number;
  block_minutes: number;
}

export interface AdminSafetyCheck {
  id: string;
  booking_id: string;
  allergies?: string | null;
  skin_conditions?: string | null;
  pregnancy?: string | null;
  recent_treatments?: string | null;
  other_notes?: string | null;
  confirmed_accurate: boolean;
  created_at: string;
  updated_at: string;
}

export interface AdminBooking {
  id: string;
  reference: string;
  profile_id?: string | null;
  user_id?: string | null;
  start_at: string;
  end_at: string;
  blocked_until: string;
  status: BookingStatus;
  hold_expires_at?: string | null;
  guest_name?: string | null;
  guest_email?: string | null;
  guest_mobile?: string | null;
  notes?: string | null;
  total_cents: number;
  cancelled_at?: string | null;
  cancel_reason?: string | null;
  admin_override?: boolean;
  created_at: string;
  updated_at: string;
  items: AdminBookingItem[];
  safety_check?: AdminSafetyCheck | null;
}

export interface ServiceCategory {
  id: string;
  name: string;
  sort_order: number;
}

export interface ServiceOption {
  id: string;
  service_id: string;
  label: string;
  price_adjustment_cents: number;
  duration_adjustment_min: number;
  sort_order: number;
}

export interface AdminService {
  id: string;
  category_id: string;
  category_name?: string;
  slug: string;
  name: string;
  description: string;
  duration_min: number;
  duration_max: number;
  block_minutes: number;
  price_cents: number | null;
  requires_online_payment: boolean;
  requires_safety_check: boolean;
  is_active: boolean;
  sort_order: number;
  options: ServiceOption[];
}

export interface BusinessHourRow {
  id: string;
  weekday: number; // 1 = Monday ... 7 = Sunday
  open_time: string; // "10:00:00"
  close_time: string; // "18:00:00"
  is_open?: boolean;
}

export interface TimeOffRow {
  id: string;
  start_at: string;
  end_at: string;
  reason?: string | null;
}

export interface AdminSiteSettings {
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
