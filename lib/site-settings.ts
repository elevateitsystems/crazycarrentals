import type { AirportTransfer, CancellationSettings } from "@/lib/api/types";
import { money } from "@/lib/format";

// Helpers for the admin-managed settings (Admin → Site Settings). Nothing here may hard-code a price,
// an hour count or policy wording: everything comes from `GET /bookings/extras` or `GET /settings`.

/** Shown only when the backend sent the transfer and the admin hasn't switched it off. */
export function transferOffered(t: AirportTransfer | null | undefined): t is AirportTransfer {
  return t != null && t.enabled !== false;
}

/** "Free" for 0, otherwise the price in AUD. */
export function transferPriceLabel(price: number | null | undefined) {
  if (price == null) return null;
  return Number(price) === 0 ? "Free" : money(price);
}

/** Both ends are inclusive. Without hours (older backend) or without a chosen time, nothing is excluded. */
export function withinTransferHours(t: AirportTransfer | null | undefined, time: string | null | undefined) {
  if (!t?.availableFrom || !t.availableUntil || !time) return true;
  return time >= t.availableFrom && time <= t.availableUntil;
}

/** Whether the transfer may be selected for this pickup time. */
export function transferAvailableAt(t: AirportTransfer | null | undefined, time: string | null | undefined) {
  return transferOffered(t) && withinTransferHours(t, time);
}

export function transferHoursText(t: AirportTransfer | null | undefined) {
  if (!t?.availableFrom || !t.availableUntil) return null;
  return `Available for pickups between ${t.availableFrom} and ${t.availableUntil}`;
}

export function transferUnavailableText(t: AirportTransfer) {
  const hours = t.availableFrom && t.availableUntil ? ` between ${t.availableFrom} and ${t.availableUntil}` : "";
  return `${t.name ?? "Airport transfer"} is only available for pickups${hours}.`;
}

function hoursPhrase(hours: number) {
  return `${hours} ${hours === 1 ? "hour" : "hours"}`;
}

/** One-line summary built from the admin's hour count, for tight spaces (order summary, car page). */
export function cancellationSummary(hours: number | null | undefined) {
  if (hours == null || !Number.isFinite(hours)) return null;
  return hours === 0 ? "Free cancellation up to pickup time." : `Free cancellation up to ${hoursPhrase(hours)} before pickup.`;
}

/**
 * The full policy text: the admin's own wording when set, otherwise the sentence built from the hours.
 * `fallbackHours` covers older backends that only report the hours on the estimate.
 */
export function cancellationPolicyText(c: CancellationSettings | null | undefined, fallbackHours?: number | null) {
  const policy = c?.policy?.trim();
  if (policy) return policy;
  return cancellationSummary(c?.freeCancellationHours ?? fallbackHours);
}

/** Splits the acknowledgement around "Terms and Conditions" so that phrase can be rendered as a link. */
export function splitTermsLink(text: string): [before: string, link: string | null, after: string] {
  const match = /terms (and|&) conditions/i.exec(text);
  if (!match) return [text, null, ""];
  return [text.slice(0, match.index), match[0], text.slice(match.index + match[0].length)];
}
