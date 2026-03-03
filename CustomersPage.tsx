import { FormEvent, useEffect, useMemo, useState } from "react";

import { api } from "../api/client";
import type { Customer } from "../api/types";

export function CustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [city, setCity] = useState("");
  const [taxId, setTaxId] = useState("");
  const [error, setError] = useState<string>();

  async function load() {
    const data = await api.listCustomers();
    setCustomers(data);
  }

  useEffect(() => {
    void load().catch((loadError) => setError(loadError instanceof Error ? loadError.message : "Kunden konnten nicht geladen werden."));
  }, []);

  function resetForm() {
    setEditingId(null);
    setFirstName("");
    setLastName("");
    setEmail("");
    setPhone("");
    setAddress("");
    setPostalCode("");
    setCity("");
    setTaxId("");
  }

  function startEdit(customer: Customer) {
    setEditingId(customer.id);
    setSelectedCustomerId(customer.id);
    setFirstName(customer.firstName ?? customer.name.split(" ")[0] ?? "");
    setLastName(customer.lastName ?? customer.name.split(" ").slice(1).join(" ") ?? "");
    setEmail(customer.email ?? "");
    setPhone(customer.phone ?? "");
    setAddress(customer.address ?? "");
    setPostalCode(customer.postalCode ?? "");
    setCity(customer.city ?? "");
    setTaxId(customer.taxId ?? "");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(undefined);

    try {
      const fullName = `${firstName} ${lastName}`.trim();
      const payload = {
        name: fullName,
        firstName,
        lastName,
        email: email || undefined,
        phone: phone || undefined,
        address: address || undefined,
        postalCode: postalCode || undefined,
        city: city || undefined,
        taxId: taxId || undefined
      };

      if (editingId) {
        await api.updateCustomer(editingId, payload);
      } else {
        const created = await api.createCustomer(payload);
        setSelectedCustomerId(created.id);
      }

      resetForm();
      await load();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Kunde konnte nicht gespeichert werden.");
    }
  }

  async function removeCustomer(customer: Customer) {
    const confirmed = window.confirm(`Kunde \"${customer.name}\" wirklich löschen?`);
    if (!confirmed) {
      return;
    }

    try {
      await api.deleteCustomer(customer.id);
      if (editingId === customer.id) {
        resetForm();
      }
      if (selectedCustomerId === customer.id) {
        setSelectedCustomerId(null);
      }
      await load();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Kunde konnte nicht gelöscht werden.");
    }
  }

  const sortedCustomers = useMemo(() => {
    return [...customers].sort((a, b) => {
      const aLast = (a.lastName ?? a.name).toLowerCase();
      const bLast = (b.lastName ?? b.name).toLowerCase();
      if (aLast === bLast) {
        const aFirst = (a.firstName ?? a.name).toLowerCase();
        const bFirst = (b.firstName ?? b.name).toLowerCase();
        return aFirst.localeCompare(bFirst, "de");
      }
      return aLast.localeCompare(bLast, "de");
    });
  }, [customers]);

  const selectedCustomer = sortedCustomers.find((entry) => entry.id === selectedCustomerId) ?? null;

  return (
    <section className="grid two-col">
      <article className="card">
        <h2>{editingId ? "Kunde bearbeiten" : "Neuen Kunden anlegen"}</h2>
        <form onSubmit={submit} className="stack">
          <label>
            Vorname
            <input value={firstName} onChange={(event) => setFirstName(event.target.value)} required />
          </label>
          <label>
            Nachname
            <input value={lastName} onChange={(event) => setLastName(event.target.value)} required />
          </label>
          <label>
            E-Mail
            <input value={email} onChange={(event) => setEmail(event.target.value)} type="email" />
          </label>
          <label>
            Telefon
            <input value={phone} onChange={(event) => setPhone(event.target.value)} />
          </label>
          <label>
            Straße und Hausnummer
            <input value={address} onChange={(event) => setAddress(event.target.value)} />
          </label>
          <div className="row">
            <label>
              Postleitzahl
              <input value={postalCode} onChange={(event) => setPostalCode(event.target.value)} />
            </label>
            <label>
              Ort
              <input value={city} onChange={(event) => setCity(event.target.value)} />
            </label>
          </div>
          <label>
            Steuer-ID
            <input value={taxId} onChange={(event) => setTaxId(event.target.value)} />
          </label>
          <div className="row">
            <button type="submit">{editingId ? "Änderungen speichern" : "Kunde speichern"}</button>
            {editingId ? (
              <button type="button" className="secondary" onClick={resetForm}>
                Abbrechen
              </button>
            ) : null}
          </div>
        </form>
        {error ? <p className="error">{error}</p> : null}
      </article>

      <article className="card">
        <h3>Kundenliste</h3>
        <div className="customer-list" role="list">
          {sortedCustomers.map((entry) => {
            const label = `${entry.firstName ?? entry.name.split(" ")[0] ?? ""} ${entry.lastName ?? entry.name.split(" ").slice(1).join(" ") ?? ""}`.trim();
            const isSelected = selectedCustomerId === entry.id;
            return (
              <button
                key={entry.id}
                type="button"
                className={isSelected ? "customer-name selected" : "customer-name"}
                onClick={() => setSelectedCustomerId(entry.id)}
              >
                {label || entry.name}
              </button>
            );
          })}
        </div>

        {selectedCustomer ? (
          <div className="customer-detail">
            <h4>Details zu {selectedCustomer.firstName ?? selectedCustomer.name}</h4>
            <p><strong>Name:</strong> {selectedCustomer.firstName ?? ""} {selectedCustomer.lastName ?? ""}</p>
            <p><strong>E-Mail:</strong> {selectedCustomer.email ?? "-"}</p>
            <p><strong>Telefon:</strong> {selectedCustomer.phone ?? "-"}</p>
            <p><strong>Adresse:</strong> {selectedCustomer.address ?? "-"}</p>
            <p><strong>PLZ / Ort:</strong> {selectedCustomer.postalCode ?? "-"} {selectedCustomer.city ?? ""}</p>
            <p><strong>Steuer-ID:</strong> {selectedCustomer.taxId ?? "-"}</p>
            <div className="row">
              <button type="button" className="secondary" onClick={() => startEdit(selectedCustomer)}>
                Bearbeiten
              </button>
              <button type="button" className="secondary" onClick={() => void removeCustomer(selectedCustomer)}>
                Löschen
              </button>
            </div>
          </div>
        ) : (
          <p>Kein Kunde ausgewählt.</p>
        )}
      </article>
    </section>
  );
}
