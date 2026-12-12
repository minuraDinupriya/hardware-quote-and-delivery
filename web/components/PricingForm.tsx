"use client";

import { useState, type FormEvent } from "react";
import { Field, Notice, QuoteCard } from "./ui";
import { api, post, reason } from "@/lib/api";
import { localDay, type Bill, type Detail, type Material, type Pricing, type Slot } from "@/lib/types";

export function WindowFields({ label, slot, onChange, disabled }: { label: string; slot: Slot; onChange: (s: Slot) => void; disabled?: boolean }) {
  return <fieldset className="form-card schedule-fields" disabled={disabled}><legend>{label}</legend>
    <Field type="date" label="Delivery date" required min={localDay()} value={slot.day} onChange={e => onChange({ ...slot, day: e.target.value })} />
    <div className="two-col">
      <Field type="time" label="From" required value={slot.start} onChange={e => onChange({ ...slot, start: e.target.value })} />
      <Field type="time" label="To" required value={slot.end} onChange={e => onChange({ ...slot, end: e.target.value })} />
    </div></fieldset>;
}
type Line = { code: string; quantity: string; price: string };

export function PricingForm({ detail, catalog, saved }: { detail: Detail; catalog: Material[]; saved: (d: Detail) => void }) {
  const isPhoto = detail.hasPhoto;
  const [items, setItems] = useState<Line[]>(() => detail.items.length
    ? detail.items.map(r => ({ code: r.code, quantity: String(r.quantity), price: "" }))
    : [{ code: catalog[0]?.code ?? "", quantity: "", price: "" }]);
  const [fee, setFee] = useState("");
  const [slot, setSlot] = useState<Slot>({ day: detail.request.preferredDate, start: "", end: "" });
  const [bill, setBill] = useState<Bill | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const base = "/staff/requests/" + detail.request.id;
  function update(i: number, data: Partial<Line>) { setItems(items.map((item, k) => k === i ? { ...item, ...data } : item)); }
  function input(): Pricing {
    return { items: items.map(row => ({ code: row.code, quantity: Number(row.quantity), unitPrice: Number(row.price) })),
      deliveryFee: Number(fee), proposed: slot };
  }
  async function preview(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError("");
    try { setBill(await post<Bill>(base + "/preview", input())); }
    catch (ex) { setError(reason(ex)); } finally { setBusy(false); }
  }
  async function issue() {
    setBusy(true); setError("");
    try { saved(await post<Detail>(base + "/quote", input())); }
    catch (ex) {
      // A response may be lost after the database commits. Recover the actual saved state.
      try {
        const current = await api<Detail>(base);
        if (current.bill) { saved(current); return; }
      } catch { /* Preserve the original issue error. */ }
      setError(reason(ex));
    } finally { setBusy(false); }
  }
  if (bill) return <section className="panel-stack"><h2>Customer preview</h2>
    <QuoteCard bill={bill} reference={detail.request.reference} slot={slot} />
    <Notice message={error} /><button className="button primary" disabled={busy} onClick={issue}>Issue quote</button>
    <button className="text-link" disabled={busy} onClick={() => setBill(null)}>Edit pricing</button></section>;
  return <form className="panel-stack" onSubmit={preview}><h2>Prepare quote</h2><div className="form-card">
    {items.map((r, i) => {
      const m = catalog.find(m => m.code === r.code);
      return <fieldset className="panel-stack" key={i} disabled={busy}><legend>{isPhoto ? `Photo item ${i + 1}` : m?.name}</legend>
        {isPhoto ? <>
          <label className="field"><span>Material</span><select value={r.code} required onChange={e => update(i, { code: e.target.value, quantity: "" })}>
            {catalog.filter(m => !items.some((row, k) => k !== i && row.code === m.code)).map(m => <option value={m.code} key={m.code}>{m.name}</option>)}
          </select></label>
          <Field label="Quantity" suffix={m?.unit} type="number" step={10 ** -(m?.scale ?? 0)} min={10 ** -(m?.scale ?? 0)}
            required value={r.quantity} onChange={e => update(i, { quantity: e.target.value })} />
          {items.length > 1 && <button className="text-link" type="button" onClick={() => setItems(items.filter((_, k) => k !== i))}>Remove item</button>}
        </> : <p>{r.quantity} {m?.unit}</p>}
        <Field label="Unit price" suffix="LKR" type="number" step=".01" min=".01" max="999999999.99" required
          value={r.price} onChange={e => update(i, { price: e.target.value })} />
      </fieldset>;
    })}
    {isPhoto && items.length < catalog.length && <button type="button" className="add-row" disabled={busy} onClick={() => {
      const next = catalog.find(m => !items.some(i => i.code === m.code));
      if (next) setItems([...items, { code: next.code, quantity: "", price: "" }]);
    }}>+ Add another material</button>}
    <Field label="Lorry delivery charge" suffix="LKR" type="number" step=".01" min="0" max="999999999.99" required disabled={busy} value={fee} onChange={e => setFee(e.target.value)} />
    </div><WindowFields label="Proposed delivery window" slot={slot} onChange={setSlot} disabled={busy} />
    <Notice message={error} /><button className="button primary" disabled={busy}>{busy ? "Calculating preview…" : "Preview customer quote"}</button></form>;
}
