"use client";

import { useAsync } from "@/hooks/use-async";
import { bookingsApi } from "@/lib/api/services";
import type { ExtrasCatalog } from "@/lib/api/types";
import { cancellationPolicyText, cancellationSummary } from "@/lib/site-settings";

function slots(from: number, count: number) {
  return Array.from({ length: count }, (_, i) => {
    const mins = from + i * 15;
    return `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
  });
}

const FALLBACK_PICKUP_SLOTS = slots(8 * 60, 57);
const FALLBACK_RETURN_SLOTS = slots(0, 96);

// Many components on one page read the catalog (time slots, airport transfer, cancellation, terms): share one
// request. Kept briefly so a change in Admin → Site Settings shows up on the next visit without a hard reload.
const CATALOG_MAX_AGE_MS = 60_000;
let catalogCache: { at: number; promise: Promise<ExtrasCatalog> } | null = null;

function loadCatalog() {
  if (!catalogCache || Date.now() - catalogCache.at > CATALOG_MAX_AGE_MS) {
    const promise = bookingsApi.extras().then((res) => res.data);
    catalogCache = { at: Date.now(), promise };
    // Don't keep a failure: the next caller (or "Try again") fetches afresh.
    promise.catch(() => {
      if (catalogCache?.promise === promise) catalogCache = null;
    });
  }
  return catalogCache.promise;
}

export function useBookingExtras() {
  return useAsync(loadCatalog, "booking-extras");
}

/**
 * Cancellation wording from the admin settings. `summary` is one line built from the hours; `policy` is the full
 * text (keep its line breaks). Both are null until known, so no wording is ever hard-coded.
 */
export function useCancellationPolicy(fallbackHours?: number | null) {
  const { data } = useBookingExtras();
  const hours = data?.cancellation?.freeCancellationHours ?? fallbackHours;
  return {
    hours: hours ?? null,
    summary: cancellationSummary(hours),
    policy: cancellationPolicyText(data?.cancellation, fallbackHours),
  };
}

/** Pickup and return times are distinct API-controlled lists. */
export function useTimeSlots() {
  const { data } = useBookingExtras();
  return {
    pickupTimes: data?.pickupTimeSlots?.length ? data.pickupTimeSlots : data?.timeSlots?.length ? data.timeSlots : FALLBACK_PICKUP_SLOTS,
    returnTimes: data?.returnTimeSlots?.length ? data.returnTimeSlots : data?.timeSlots?.length ? data.timeSlots : FALLBACK_RETURN_SLOTS,
  };
}

/** Keep the API's HH:mm value for both the option value and its visible label. */
export function slotLabel(slot: string) {
  return slot;
}
