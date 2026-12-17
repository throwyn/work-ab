"use client";

import React, { useEffect, useMemo, useState } from "react";
import { getBookings, getOffices, getRooms, type Booking, type Office, type Room } from "@rezerwo/api-client";
import { formatBookingDay, formatBookingRange } from "@rezerwo/date-utils";
import { AppHeader, Badge, Card, Stat, Table } from "@rezerwo/ui";
import { nearestBookingByRoom } from "./nearest-booking";

const officeNames = ["Warszawa", "Lizbona"];

function officeTone(office: string) { return office === "Lizbona" ? "lis" : "waw"; }
function formatMoney(minor: number) { return `${(minor / 100).toLocaleString("pl-PL")} zł`; }

function renderNearest(booking: Booking | undefined, timeZone: string | undefined) {
  if (!booking) return <span className="muted">brak</span>;
  return `${formatBookingDay(booking.startsAt, timeZone)}, ${formatBookingRange(booking.startsAt, booking.endsAt, timeZone)}`;
}

export default function AdminPage() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [offices, setOffices] = useState<Office[]>([]);
  const [office, setOffice] = useState(officeNames[0]);
  const [error, setError] = useState("");
  // The "nearest booking" column reflects the moment the data arrived; it does not refresh.
  const [loadedAt, setLoadedAt] = useState<number | null>(null);

  useEffect(() => {
    void Promise.all([getRooms(), getBookings(), getOffices()])
      .then(([nextRooms, nextBookings, nextOffices]) => { setRooms(nextRooms); setBookings(nextBookings); setOffices(nextOffices); setLoadedAt(Date.now()); })
      .catch(() => setError("Nie udało się pobrać danych biura."));
  }, []);

  const officeRooms = useMemo(() => rooms.filter((room) => room.office === office), [rooms, office]);
  const officeBookings = useMemo(() => bookings.filter((booking) => booking.office === office).sort((a, b) => a.startsAt.localeCompare(b.startsAt)), [bookings, office]);
  const officeTimeZone = offices.find((item) => item.name === office)?.timeZone || undefined;
  const nearestByRoom = useMemo(() => loadedAt === null ? new Map<string, Booking>() : nearestBookingByRoom(bookings, loadedAt), [bookings, loadedAt]);
  const capacity = officeRooms.reduce((sum, room) => sum + room.capacity, 0);
  const confirmed = officeBookings.filter((booking) => booking.status === "confirmed").length;

  return <>
    <AppHeader app="Office manager">
      <nav className="office-switch" aria-label="Biuro">
        {officeNames.map((name) => <button key={name} type="button" className={name === office ? "active" : ""} aria-pressed={name === office} onClick={() => setOffice(name)}>{name}</button>)}
      </nav>
    </AppHeader>
    <main>
      <section className="page-intro"><div><p className="eyebrow">Panel office managera</p><h1>Panel administracyjny</h1><p className="muted">Sale i rezerwacje biura {office === "Lizbona" ? "w Lizbonie" : "w Warszawie"}.</p></div></section>
      {error && <p className="alert" role="alert">{error}</p>}
      <div className="stats">
        <Stat label="Sale w biurze" value={officeRooms.length} hint="aktywne sale" />
        <Stat label="Łączna pojemność" value={capacity} hint="miejsc we wszystkich salach" />
        <Stat label="Rezerwacje" value={confirmed} hint={`potwierdzone, ${officeBookings.length - confirmed} anulowane`} />
      </div>
      <div className="grid">
        <Card title="Sale biura" subtitle={`${officeRooms.length} sal`}>
          <Table columns={["Sala", "Pojemność", "Stawka", "Wyposażenie", "Najbliższa rezerwacja"]} empty={officeRooms.length === 0 ? <p className="empty">Brak sal w tym biurze.</p> : undefined}>
            {officeRooms.map((room) => <tr key={room.id}>
              <td><span className="cell-room"><span className={`dot dot-${officeTone(room.office)}`} aria-hidden="true" />{room.name}</span></td>
              <td>{room.capacity} os.</td>
              <td>{formatMoney(room.hourlyRateMinor)}/h</td>
              <td>{room.equipment?.length ? <span className="chips">{room.equipment.map((item) => <Badge key={item}>{item}</Badge>)}</span> : <span className="muted">brak</span>}</td>
              <td>{renderNearest(nearestByRoom.get(room.id), officeTimeZone)}</td>
            </tr>)}
          </Table>
        </Card>
        <Card title="Rezerwacje biura" subtitle={`${officeBookings.length} łącznie`}>
          <Table columns={["Spotkanie", "Sala", "Termin", "Status"]} empty={officeBookings.length === 0 ? <p className="empty">Brak rezerwacji w tym biurze.</p> : undefined}>
            {officeBookings.map((booking) => <tr key={booking.id}>
              <td><strong className="cell-title">{booking.title}</strong><span className="muted cell-sub">{booking.attendees} os.</span></td>
              <td>{booking.roomName}</td>
              <td><span className="cell-title">{new Date(booking.startsAt).toLocaleDateString("pl-PL", { day: "numeric", month: "short" })}</span><span className="muted cell-sub">{formatBookingRange(booking.startsAt, booking.endsAt)}</span></td>
              <td><Badge tone={booking.status === "confirmed" ? "success" : "neutral"}>{booking.status === "confirmed" ? "Potwierdzona" : "Anulowana"}</Badge></td>
            </tr>)}
          </Table>
        </Card>
      </div>
    </main>
  </>;
}
