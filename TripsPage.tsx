import dayjs from "dayjs";
import { FormEvent, useEffect, useMemo, useState } from "react";

import { api } from "../api/client";
import type { Customer, Trip } from "../api/types";
import { DateCalendarPicker } from "../components/DateCalendarPicker";
import { MonthPicker } from "../components/MonthPicker";

export function TripsPage() {
  const [month, setMonth] = useState(dayjs().format("YYYY-MM"));
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [totalKilometers, setTotalKilometers] = useState(0);
  const [date, setDate] = useState(dayjs().format("YYYY-MM-DD"));
  const [kilometers, setKilometers] = useState("0");
  const [customerId, setCustomerId] = useState("");
  const [purpose, setPurpose] = useState("");
  const [notes, setNotes] = useState("");
  const [showAddCustomer, setShowAddCustomer] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState("");
  const [error, setError] = useState<string>();

  async function load() {
    const [customerData, tripData] = await Promise.all([api.listCustomers(), api.listTrips(month)]);
    setCustomers(customerData);
    setTrips(tripData.data);
    setTotalKilometers(tripData.totalKilometers);
    if (!customerId && customerData[0]) {
      setCustomerId(customerData[0].id);
    }
  }

  useEffect(() => {
    void load().catch((loadError) => {
      setError(loadError instanceof Error ? loadError.message : "Fahrten konnten nicht geladen werden.");
    });
  }, [month]);

  useEffect(() => {
    const defaultDate = `${month}-01`;
    if (!date.startsWith(month)) {
      setDate(defaultDate);
    }
  }, [month]);

  async function submitTrip(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(undefined);

    try {
      if (!customerId) {
        setError("Bitte einen Kunden auswählen.");
        return;
      }

      await api.createTrip({
        date,
        kilometers: Number(kilometers),
        customerId,
        purpose,
        notes
      });
      setPurpose("");
      setNotes("");
      await load();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Fahrt konnte nicht angelegt werden.");
    }
  }

  async function addCustomer() {
    if (!newCustomerName.trim()) return;
    const customer = await api.createCustomer({ name: newCustomerName.trim() });
    setCustomers((prev) => [...prev, customer]);
    setCustomerId(customer.id);
    setNewCustomerName("");
    setShowAddCustomer(false);
  }

  const customerNameById = useMemo(() => new Map(customers.map((entry) => [entry.id, entry.name])), [customers]);

  return (
    <section className="grid two-col">
      <article className="card">
        <h2>Fahrtenbuch</h2>
        <MonthPicker label="Monat" value={month} onChange={setMonth} />
        <form onSubmit={submitTrip} className="stack">
          <DateCalendarPicker label="Datum" value={date} onChange={setDate} />
          <label>
            Kilometer
            <input
              type="number"
              min="0.1"
              step="0.1"
              value={kilometers}
              onChange={(event) => setKilometers(event.target.value)}
              required
            />
          </label>
          <label>
            Kunde
            <div className="inline">
              <select value={customerId} onChange={(event) => setCustomerId(event.target.value)} required>
                <option value="">Bitte wählen</option>
                {customers.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.name}
                  </option>
                ))}
              </select>
              <button type="button" className="secondary" onClick={() => setShowAddCustomer((prev) => !prev)}>
                + Kunde
              </button>
            </div>
          </label>
          {showAddCustomer ? (
            <div className="inline-card">
              <input
                value={newCustomerName}
                onChange={(event) => setNewCustomerName(event.target.value)}
                placeholder="Name des neuen Kunden"
              />
              <button type="button" onClick={() => void addCustomer()}>
                Anlegen
              </button>
            </div>
          ) : null}
          <label>
            Verwendungszweck
            <input value={purpose} onChange={(event) => setPurpose(event.target.value)} required />
          </label>
          <label>
            Notiz
            <textarea value={notes} onChange={(event) => setNotes(event.target.value)} />
          </label>
          <button type="submit">Fahrt hinzufügen</button>
        </form>
      </article>

      <article className="card">
        <h3>Monatsfahrten ({month})</h3>
        <p>Gesamt: {totalKilometers.toFixed(2)} km</p>
        {error ? <p className="error">{error}</p> : null}
        <table>
          <thead>
            <tr>
              <th>Datum</th>
              <th>km</th>
              <th>Kunde</th>
              <th>Zweck</th>
            </tr>
          </thead>
          <tbody>
            {trips.map((entry) => (
              <tr key={entry.id}>
                <td>{entry.date}</td>
                <td>{entry.kilometers.toFixed(2)}</td>
                <td>{customerNameById.get(entry.customerId) ?? entry.customerId}</td>
                <td>{entry.purpose}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </article>
    </section>
  );
}
