import React from "react";
import { render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AdminPage from "../components/AdminPage";

beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-11-23T09:30:00Z") }); });
afterEach(() => { vi.useRealTimers(); });

describe("admin page", () => {
  it("shows the two manager screens", () => {
    render(<AdminPage />);
    expect(screen.getByRole("heading", { name: "Sale biura" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Rezerwacje biura" })).toBeInTheDocument();
  });

  it("shows the nearest booking in office time, or 'brak'", async () => {
    render(<AdminPage />);
    const roomsTable = within(screen.getByRole("heading", { name: "Sale biura" }).closest("section")!).getByRole("table");
    expect(within(roomsTable).getByRole("columnheader", { name: "Najbliższa rezerwacja" })).toBeInTheDocument();
    const wisla = (await within(roomsTable).findByText("Wisła")).closest("tr")!;
    expect(within(wisla).getByText("23 lis, 10:00–11:00")).toBeInTheDocument();
    expect(within((await within(roomsTable).findByText("Odra")).closest("tr")!).getByText("brak")).toBeInTheDocument();
  });
});
