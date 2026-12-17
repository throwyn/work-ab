import type { Booking } from "@rezerwo/api-client";

/** Earliest confirmed booking per room that has not ended yet (an ongoing one counts). */
export function nearestBookings(bookings: Booking[], now: number): Map<string, Booking> {
  const nearest = new Map<string, Booking>();
  for (const booking of bookings) {
    if (booking.status !== "confirmed" || !(Date.parse(booking.endsAt) > now)) continue;
    const current = nearest.get(booking.roomId);
    if (!current || Date.parse(booking.startsAt) < Date.parse(current.startsAt)) nearest.set(booking.roomId, booking);
  }
  return nearest;
}
