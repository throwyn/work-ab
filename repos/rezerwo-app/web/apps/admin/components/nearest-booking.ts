import type { Booking } from "@rezerwo/api-client";

/**
 * For every room returns its nearest booking: confirmed, not yet ended at `nowMs`
 * (a booking in progress still counts), with the earliest start.
 */
export function nearestBookingByRoom(bookings: Booking[], nowMs: number): Map<string, Booking> {
  const nearest = new Map<string, { booking: Booking; start: number }>();
  for (const booking of bookings) {
    if (booking.status !== "confirmed") continue;
    const start = Date.parse(booking.startsAt);
    const end = Date.parse(booking.endsAt);
    if (Number.isNaN(start) || Number.isNaN(end) || end <= nowMs) continue;
    const current = nearest.get(booking.roomId);
    if (!current || start < current.start) nearest.set(booking.roomId, { booking, start });
  }
  return new Map([...nearest].map(([roomId, { booking }]) => [roomId, booking]));
}
