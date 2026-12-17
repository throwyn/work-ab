# REZ-206: najbliższa rezerwacja w tabeli sal (admin)

## Zmiana

- **Admin:** tabela „Sale biura” ma nową ostatnią kolumnę „Najbliższa rezerwacja”. Pokazuje dzień i godziny albo „brak”.
- **Wybór rezerwacji:** `nearestBookings.ts` bierze tylko rezerwacje `confirmed`, które jeszcze się nie skończyły (trwająca się liczy), i wybiera tę z najwcześniejszym startem. Czas `now` jest ustalany raz przy ładowaniu danych.
- **Strefa czasowa:** `api-client` dostał `getOffices()` (`/offices`, `time_zone` → `timeZone`; w trybie mock `sampleOffices`). `date-utils` dostał `formatOfficeSlot`, który formatuje godziny w strefie biura.
- **Pozostałe:** plan `.plans/REZ-206.md`, testy (admin, api-client, date-utils, `nearestBookings`), jedna linia w `rezerwo-e2e/tests/admin-rooms.spec.ts`, zmiana w `date-utils/package.json` (nieprzejrzana).

## Dowody

- Testów nie uruchamiałem w tej sesji.
- Wcześniej podany wynik (.NET 41/41, web 19 testów zielonych, typecheck OK) pochodzi z cudzego raportu i nie został tu zweryfikowany.
- Testy e2e nie były częścią przebiegu; nie wiadomo, czy zmiana w `admin-rooms.spec.ts` została uruchomiona.
- Uwaga: commit `e2ee328` z raportu istnieje tylko na gałęzi `w3` i ma inne pliki (`nearest-booking.ts`) niż ta gałąź (`nearestBookings.ts`).

## Ryzyka

- Format „18 gru” w `pl-PL` zależy od wersji Node/ICU.
