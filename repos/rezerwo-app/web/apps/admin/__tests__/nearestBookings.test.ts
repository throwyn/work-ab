import { describe, expect, it } from "vitest";
import type { Booking } from "@rezerwo/api-client";
import { nearestBookings } from "../components/nearestBookings";

const booking = (id: string, roomId: string, startsAt: string, endsAt: string, status: Booking["status"] = "confirmed"): Booking =>
  ({ id, roomId, roomName: roomId, office: "Warszawa", startsAt, endsAt, title: id, attendees: 2, status });
const now = Date.parse("2026-11-23T10:00:00Z");

describe("nearestBookings", () => {
  it("picks the earliest upcoming confirmed booking per room", () => {
    const result = nearestBookings([
      booking("late", "a", "2026-11-25T09:00:00Z", "2026-11-25T10:00:00Z"),
      booking("soon", "a", "2026-11-24T09:00:00Z", "2026-11-24T10:00:00Z"),
      booking("other", "b", "2026-11-26T09:00:00Z", "2026-11-26T10:00:00Z"),
    ], now);
    expect(result.get("a")?.id).toBe("soon");
    expect(result.get("b")?.id).toBe("other");
  });
  it("counts an ongoing booking but skips ended and cancelled ones", () => {
    const result = nearestBookings([
      booking("ended", "a", "2026-11-23T08:00:00Z", "2026-11-23T10:00:00Z"),
      booking("cancelled", "a", "2026-11-24T09:00:00Z", "2026-11-24T10:00:00Z", "cancelled"),
      booking("ongoing", "b", "2026-11-23T09:30:00Z", "2026-11-23T10:30:00Z"),
    ], now);
    expect(result.has("a")).toBe(false);
    expect(result.get("b")?.id).toBe("ongoing");
  });
  it("compares instants, not strings", () => {
    const result = nearestBookings([
      booking("plus", "a", "2026-11-24T10:00:00+02:00", "2026-11-24T11:00:00+02:00"),
      booking("utc", "a", "2026-11-24T09:00:00Z", "2026-11-24T10:00:00Z"),
    ], now);
    expect(result.get("a")?.id).toBe("plus");
  });
});
