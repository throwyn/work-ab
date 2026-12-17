import { describe, expect, it } from "vitest";
import { formatBookingRange, formatBookingTime, formatOfficeSlot, toOfficeDate } from "@rezerwo/date-utils";
describe("booking date utilities", () => {
  it("formats a booking time and range", () => {
    expect(formatBookingTime("2026-01-15T13:00:00.000Z")).toMatch(/13:00|14:00/);
    expect(formatBookingRange("2026-01-15T13:00:00.000Z", "2026-01-15T14:30:00.000Z")).toMatch(/13:00|14:00/);
  });
  it("converts a timestamp to the office calendar date", () => { expect(toOfficeDate("2026-01-15T23:30:00.000Z", "Europe/Warsaw")).toBe("2026-01-16"); });
  it("formats a slot in the office time zone", () => {
    expect(formatOfficeSlot("2026-11-23T09:00:00Z", "2026-11-23T10:00:00Z", "Europe/Warsaw")).toBe("23 lis, 10:00–11:00");
    expect(formatOfficeSlot("2026-11-23T09:00:00Z", "2026-11-23T10:00:00Z", "Europe/Lisbon")).toBe("23 lis, 09:00–10:00");
  });
  it("shows the end date when the slot crosses midnight in the office", () => {
    expect(formatOfficeSlot("2026-11-23T22:30:00Z", "2026-11-23T23:30:00Z", "Europe/Warsaw")).toBe("23 lis, 23:30–24 lis 00:30");
  });
});
