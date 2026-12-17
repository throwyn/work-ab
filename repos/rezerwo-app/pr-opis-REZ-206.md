# REZ-206: najbliższa rezerwacja w tabeli sal (admin)

## Zmiana

- **Admin:** tabela „Sale biura” ma nową ostatnią kolumnę „Najbliższa rezerwacja”. Pokazuje dzień i godziny albo „brak”.
- **Wybór rezerwacji:** `nearestBookings.ts` bierze tylko rezerwacje `confirmed`, które jeszcze się nie skończyły (trwająca się liczy), i wybiera tę z najwcześniejszym startem. Czas `now` jest ustalany raz przy ładowaniu danych.
- **Strefa czasowa:** `api-client` dostał `getOffices()` (`/offices`, `time_zone` → `timeZone`; w trybie mock `sampleOffices`). `date-utils` dostał `formatOfficeSlot`, który formatuje godziny w strefie biura.
- **Pozostałe:** plan `.plans/REZ-206.md`, testy (admin, api-client, date-utils, `nearestBookings`), jedna linia w `rezerwo-e2e/tests/admin-rooms.spec.ts`.

## Dowody

- `./check.sh web`: typecheck i testy vitest przechodzą (admin 5, api-client 3, booking 7 — w tym nowe testy `nearestBookings`, `formatOfficeSlot`, `getOffices` i kolumny w tabeli).
- API (.NET) nie było zmieniane i nie było uruchamiane; e2e (`admin-rooms.spec.ts`, nowy nagłówek kolumny) nie było uruchamiane.

## Ryzyka

- Format „18 gru” w `pl-PL` zależy od wersji Node/ICU.
