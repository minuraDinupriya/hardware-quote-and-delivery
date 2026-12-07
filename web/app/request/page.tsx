"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { Field, Notice, Shell } from "@/components/ui";
import { api, reason } from "@/lib/api";
import { localDay, type Material } from "@/lib/types";
import { materialListLink, readMaterialList, type MaterialRow as Row } from "@/lib/shared-list";

type Step = "choose" | "list" | "photo" | "details" | "done";
const newRow = (code = "bricks"): Row => ({ code, quantity: "" });

export default function RequestPage() {
  const [step, setStep] = useState<Step>("choose");
  const [catalog, setCatalog] = useState<Material[]>([]);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [catalogError, setCatalogError] = useState("");
  const [rows, setRows] = useState<Row[]>([newRow()]);
  const [shareLink, setShareLink] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const [photoUrl, setPhotoUrl] = useState("");
  const [details, setDetails] = useState({ name: "", phone: "", destination: "", preferredDate: "" });
  const [receipt, setReceipt] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const key = useRef("");
  const sending = useRef(false);

  useEffect(() => {
    const entry = window.location.hash.slice(1);
    if (entry === "photo") setStep("photo");
    if (entry.startsWith("materials?")) setStep("list");
    if (["list", "bricks", "sand", "cement"].includes(entry)) {
      setRows([newRow(entry === "list" ? "bricks" : entry)]);
      setStep("list");
    }
  }, []);

  useEffect(() => {
    let active = true;
    api<Material[]>("/materials").then(items => { if (active) setCatalog(items); })
      .catch(e => { if (active) setCatalogError(reason(e)); });
    return () => { active = false; };
  }, [loadAttempt]);

  useEffect(() => {
    if (!catalog.length) return;
    function openSharedList() {
      if (!window.location.hash.startsWith("#materials?")) return;
      const items = readMaterialList(window.location.hash, catalog);
      key.current = "";
      setDetails({ name: "", phone: "", destination: "", preferredDate: "" });
      setRows(items ?? [newRow(catalog[0].code)]);
      setPhoto(null);
      setShareLink("");
      setStep("list");
      setError(items ? "" : "This shared list could not be opened. You can build a new list below.");
    }
    openSharedList();
    window.addEventListener("hashchange", openSharedList);
    return () => window.removeEventListener("hashchange", openSharedList);
  }, [catalog]);

  useEffect(() => {
    if (!photo) { setPhotoUrl(""); return; }
    const url = URL.createObjectURL(photo);
    setPhotoUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  function go(target: Step) {
    setError("");
    setStep(target);
    window.scrollTo(0, 0);
  }
  function changeRow(index: number, delta: Partial<Row>) {
    setRows(rows.map((row, i) => i === index ? { ...row, ...delta } : row));
  }
  function clearPhoto() {
    if (photoInput.current) photoInput.current.value = "";
    setPhoto(null);
  }
  function pickPhoto(file?: File) {
    if (!file) return;
    if (!["image/jpeg", "image/png"].includes(file.type) || file.size > 4 * 1024 * 1024) {
      clearPhoto();
      setError("Choose a JPEG or PNG photo up to 4 MB."); return;
    }
    setPhoto(file);
    setError("");
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sending.current) return;
    sending.current = true;
    setBusy(true); setError("");
    try {
      key.current ||= crypto.randomUUID();
      const form = new FormData();
      const items = photo ? [] : rows.map(row => ({ code: row.code, quantity: Number(row.quantity) }));
      form.set("request", new Blob([JSON.stringify({ ...details, key: key.current, items })], { type: "application/json" }));
      if (photo) form.set("photo", photo);
      const reply = await api<{ reference: string }>("/requests", { method: "POST", body: form });
      setReceipt(reply.reference);
      go("done");
    } catch (e) { setError(reason(e)); }
    finally { sending.current = false; setBusy(false); }
  }

  if (step === "done") return <Shell title="Request received" eyebrow={receipt}>
    <div className="state-card success-state"><div className="state-icon" aria-hidden="true">✓</div>
      <h2>Thank you, {details.name}.</h2>
      <p>Keep reference <strong>{receipt}</strong>. The shop will contact you with availability, a delivered price and a proposed time.</p>
      <Link className="button secondary" href="/">Back to home</Link></div></Shell>;

  if (step === "choose") return <Shell title="How would you like to begin?">
    <div className="choices">
      <button className="choice-card" onClick={() => go("photo")}><span className="choice-icon orange" aria-hidden="true">▧</span>
        <span><b>I have a material list</b><small>Photograph or upload a handwritten list</small></span></button>
      <button className="choice-card" onClick={() => { setPhoto(null); go("list"); }}><span className="choice-icon navy" aria-hidden="true">☰</span>
        <span><b>Help me build a list</b><small>Pick materials and enter quantities</small></span></button>
    </div></Shell>;

  if (step === "photo") return <Shell title="Upload your material list" eyebrow="Step 1 of 2">
    <div className="form-card"><label className="field"><span>{photo ? "Replace photo" : "Choose a photo"}</span>
      <input ref={photoInput} type="file" accept="image/jpeg,image/png" onChange={e => pickPhoto(e.target.files?.[0])} /></label>
      <p className="helper-text">JPEG or PNG, up to 4 MB. Make sure the quantities are readable.</p>
      {photo && <div className="photo-preview">{photoUrl && <Image unoptimized width={600} height={400} src={photoUrl} alt="Preview of your material list" />}
        <button className="text-link" onClick={clearPhoto}>Remove photo</button></div>}
      <Notice message={error} /><button className="button primary" disabled={!photo} onClick={() => go("details")}>Continue to delivery details</button>
      <button className="text-link" onClick={() => go("choose")}>Choose another method</button>
    </div></Shell>;

  if (step === "list") return <Shell title="Build your material list" eyebrow="Step 1 of 2">
    <form className="form-card" onChange={() => setShareLink("")} onSubmit={e => {
      e.preventDefault();
      const button = (e.nativeEvent as SubmitEvent).submitter;
      if (button instanceof HTMLButtonElement && button.value === "share") {
        setShareLink(materialListLink(rows, process.env.NEXT_PUBLIC_SHOP_ORIGIN || window.location.origin));
      } else go("details");
    }}>
      {catalog.length > 0 && <Notice message={error} />}
      {!catalog.length && <><p role="status">Loading materials…</p><Notice message={catalogError} />
        {catalogError && <button type="button" className="text-link" onClick={() => { setCatalogError(""); setLoadAttempt(n => n + 1); }}>Retry loading materials</button>}</>}
      {catalog.length > 0 && rows.map((row, i) => {
        const material = catalog.find(m => m.code === row.code) ?? catalog[0];
        return <fieldset className="material-fields" key={i}><legend>Item {i + 1}</legend>
          <label className="field"><span>Material</span><select value={row.code} onChange={e => changeRow(i, { code: e.target.value, quantity: "" })}>
            {catalog.filter(m => !rows.some((r, k) => k !== i && r.code === m.code)).map(m => <option key={m.code} value={m.code}>{m.name}</option>)}
          </select></label>
          <Field label="Quantity" type="number" inputMode="decimal" step={10 ** -material.scale} min={10 ** -material.scale}
            max="999999999" required value={row.quantity} suffix={material.unit} onChange={e => changeRow(i, { quantity: e.target.value })} />
          {rows.length > 1 && <button className="text-link" type="button" onClick={() => { setShareLink(""); setRows(rows.filter((_, k) => k !== i)); }}>Remove item</button>}
        </fieldset>;
      })}
      {rows.length < catalog.length && <button className="add-row" type="button" onClick={() => {
        const next = catalog.find(m => !rows.some(row => row.code === m.code));
        setShareLink("");
        if (next) setRows([...rows, newRow(next.code)]);
      }}>+ Add another material</button>}
      <button className="button primary" disabled={!catalog.length}>Continue to delivery details</button>
      <button className="button secondary" type="submit" value="share" disabled={!catalog.length}>Share material list</button>
      {shareLink && <div className="panel-stack">
        <label className="field"><span>Link to this material list</span><input readOnly value={shareLink} onFocus={e => e.target.select()} /></label>
        <a className="text-link" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent("My material list for Wasantha Hardware: " + shareLink)}`}>Share on WhatsApp</a>
      </div>}
      <button type="button" className="text-link" onClick={() => go("choose")}>Choose another method</button>
    </form></Shell>;

  return <Shell title="Where should we deliver?" eyebrow="Step 2 of 2">
    <form className="form-card" onSubmit={submit}>
      <Field label="Your name" value={details.name} autoComplete="name" required maxLength={100}
        onChange={e => setDetails({ ...details, name: e.target.value })} />
      <Field label="Phone number" type="tel" value={details.phone} autoComplete="tel" required maxLength={32}
        onChange={e => setDetails({ ...details, phone: e.target.value })} />
      <Field label="Delivery village or landmark" value={details.destination} required maxLength={240}
        onChange={e => setDetails({ ...details, destination: e.target.value })} />
      <Field label="Preferred delivery date" type="date" min={localDay()} value={details.preferredDate} required
        onChange={e => setDetails({ ...details, preferredDate: e.target.value })} />
      <p className="helper-text">You’ll receive a delivered price and a proposed time. The shop books the lorry after you accept.</p>
      <Notice message={error} /><button className="button primary" disabled={busy}>{busy ? "Sending…" : "Send quote request"}</button>
      <button className="text-link" type="button" disabled={busy} onClick={() => go(photo ? "photo" : "list")}>Back to material list</button>
    </form></Shell>;
}
