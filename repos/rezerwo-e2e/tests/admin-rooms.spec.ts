import { test, expect } from "@playwright/test";

// The seed creates upcoming bookings at 09/11/13/15 UTC, four per day from tomorrow (UTC day), for rooms 1-5.
// Expected labels are computed in the office time zone, so they hold in winter and in summer.
function seededSlot(daysAhead: number, utcHour: number, timeZone: string): string {
  const start = new Date();
  start.setUTCHours(utcHour, 0, 0, 0);
  start.setUTCDate(start.getUTCDate() + daysAhead);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const day = new Intl.DateTimeFormat("pl-PL", { day: "numeric", month: "short", timeZone }).format(start);
  const time = new Intl.DateTimeFormat("pl-PL", { hour: "2-digit", minute: "2-digit", timeZone });
  return `${day}, ${time.format(start)}–${time.format(end)}`;
}

test("pokazuje sale biura i przełącza miasta", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Sale biura" })).toBeVisible();

  const roomsTable = page.locator("section.card").filter({
    has: page.getByRole("heading", { name: "Sale biura" }),
  }).getByRole("table");
  await expect(roomsTable.getByRole("columnheader")).toHaveText([
    "Sala",
    "Pojemność",
    "Stawka",
    "Wyposażenie",
    "Najbliższa rezerwacja",
  ]);
  await expect(roomsTable.getByRole("row")).toHaveCount(6);
  for (const room of ["Wisła", "Odra", "Warta", "Narew", "Pilica"]) {
    await expect(roomsTable.getByRole("row", { name: new RegExp(room) })).toBeVisible();
  }

  const wisla = roomsTable.getByRole("row", { name: /Wisła/ });
  await expect(wisla.getByRole("cell").nth(2)).toHaveText("120 zł/h");

  const nearest = (room: string) => roomsTable.getByRole("row", { name: new RegExp(room) }).getByRole("cell").nth(4);
  await expect(nearest("Wisła")).toHaveText(seededSlot(1, 9, "Europe/Warsaw"));
  await expect(nearest("Odra")).toHaveText(seededSlot(1, 11, "Europe/Warsaw"));
  await expect(nearest("Pilica")).toHaveText(seededSlot(2, 9, "Europe/Warsaw"));
  await expect(nearest("Narew")).toHaveText(seededSlot(1, 15, "Europe/Warsaw"));

  await page.getByRole("button", { name: "Lizbona" }).click();
  await expect(roomsTable.getByRole("row")).toHaveCount(4);
  for (const room of ["Tejo", "Douro", "Sado"]) {
    await expect(nearest(room)).toHaveText("brak");
  }
  for (const room of ["Tejo", "Douro", "Sado"]) {
    await expect(roomsTable.getByRole("row", { name: new RegExp(room) })).toBeVisible();
  }
});
