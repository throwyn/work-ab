import { describe, expect, it } from "vitest";
import { formatBookingDay, formatBookingRange, formatBookingTime, formatDate, toOfficeDate } from "@rezerwo/date-utils";
describe("booking date utilities", () => {
  it("formats a calendar date in the long Polish form", () => {
    expect(formatDate("2026-01-15")).toBe("15 stycznia 2026");
    expect(formatDate("2026-12-01")).toBe("1 grudnia 2026");
  });
  it("formats a booking time and range", () => {
    expect(formatBookingTime("2026-01-15T13:00:00.000Z")).toMatch(/13:00|14:00/);
    expect(formatBookingRange("2026-01-15T13:00:00.000Z", "2026-01-15T14:30:00.000Z")).toMatch(/13:00|14:00/);
  });
  it("converts a timestamp to the office calendar date", () => { expect(toOfficeDate("2026-01-15T23:30:00.000Z", "Europe/Warsaw")).toBe("2026-01-16"); });
});

describe("booking date utilities in an explicit time zone", () => {
  it("formats time and range in the given zone regardless of the machine zone", () => {
    expect(formatBookingTime("2026-01-15T09:00:00Z", "Europe/Warsaw")).toBe("10:00");
    expect(formatBookingTime("2026-01-15T09:00:00Z", "Europe/Lisbon")).toBe("09:00");
    expect(formatBookingRange("2026-01-15T09:00:00Z", "2026-01-15T10:00:00Z", "Europe/Warsaw")).toBe("10:00–11:00");
    expect(formatBookingRange("2026-07-15T09:00:00Z", "2026-07-15T10:00:00Z", "Europe/Lisbon")).toBe("10:00–11:00");
  });
  it("formats the day in the given zone, including across UTC midnight", () => {
    expect(formatBookingDay("2026-12-17T23:30:00Z", "Europe/Warsaw")).toBe("18 gru");
    expect(formatBookingDay("2026-12-17T23:30:00Z", "Europe/Lisbon")).toBe("17 gru");
  });
});
