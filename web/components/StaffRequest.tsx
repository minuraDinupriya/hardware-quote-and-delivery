"use client";

import Image from "next/image";
import { useState, type FormEvent } from "react";
import { api, ApiError, post, reason } from "@/lib/api";
import { formatDay, formatSlot, nextStage, stageText, type Detail, type Material, type Slot } from "@/lib/types";
import { Notice, QuoteCard } from "./ui";
import { PricingForm, WindowFields } from "./PricingForm";
import { BookedWindows } from "./BookedWindows";

export function StaffRequest({ detail, catalog, saved }: { detail: Detail; catalog: Material[]; saved: (d: Detail) => void }) {
  const { request: r } = detail;
  const path = "/staff/requests/" + r.id;
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState("");
  const [diaryVersion, setDiaryVersion] = useState(0);
  const [slot, setSlot] = useState<Slot>(() => detail.proposed ?? { day: r.preferredDate, start: "", end: "" });
  async function shareLink() {
    setBusy(true); setError("");
    try {
      const { token } = await api<{ token: string }>(path + "/link");
      const url = new URL("/quote/", process.env.NEXT_PUBLIC_SHOP_ORIGIN || window.location.origin);
      url.hash = token;
      setLink(url.href);
    } catch (e) { setError(reason(e)); } finally { setBusy(false); }
  }
  async function book(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError("");
    try { saved(await post<Detail>(path + "/schedule", slot)); }
    catch (ex) {
      // The booking can commit before the confirmation reaches the browser.
      if (!(ex instanceof ApiError) || ex.status === 0 || ex.status >= 500 || ex.status === 409) {
        try {
          const current = await api<Detail>(path);
          if (current.scheduled) {
            saved(current);
            return;
          }
        } catch {
          setError("Could not verify the booking. Refresh the request before trying again.");
          return;
        }
      }
      setError(reason(ex));
      if (ex instanceof ApiError && ex.status === 409) setDiaryVersion(n => n + 1);
    } finally { setBusy(false); }
  }
  async function progress() {
    setBusy(true); setError("");
    try { saved(await post<Detail>(path + "/progress", { stage: nextStage[r.stage] })); }
    catch (ex) { setError(reason(ex)); } finally { setBusy(false); }
  }
  return <div className="panel-stack">
    <div className="form-card"><div className="detail-tools"><h2>{r.name}</h2><span className="status blue">{stageText[r.stage]}</span></div>
      <p>{r.destination}<br />Preferred date: {formatDay(r.preferredDate)}</p>
      <a className="text-link" href={`tel:${detail.phone}`}>Call {detail.phone}</a>
      {detail.hasPhoto && <a className="photo-link" target="_blank" rel="noreferrer" href={pathToPhoto(path)}>
        <Image unoptimized width={600} height={350} src={pathToPhoto(path)} alt="Open customer’s handwritten material list" /></a>}
    </div>
    {r.stage === "REQUESTED" && <PricingForm detail={detail} saved={saved} catalog={catalog} />}
    {detail.bill && detail.proposed && <QuoteCard bill={detail.bill} slot={detail.proposed} reference={r.reference} />}
    {r.stage === "QUOTED" && <div className="form-card">
      <p>Send the customer their private link to review and accept the delivered price.</p>
      <button className="button secondary" onClick={shareLink} disabled={busy}>Get customer link</button>
      {link && <><label className="field"><span>Private customer link</span><input readOnly value={link} onFocus={e => e.target.select()} /></label>
        <a className="button primary" target="_blank" rel="noreferrer" href={`https://wa.me/${detail.phone.slice(1)}?text=${encodeURIComponent("Your Wasantha Hardware quote " + r.reference + ": " + link)}`}>Share on WhatsApp</a></>}
    </div>}
    {r.stage === "ACCEPTED" && <form className="panel-stack" onSubmit={book}>
      <WindowFields label="Book the lorry" slot={slot} onChange={setSlot} disabled={busy} />
      {slot.day && <BookedWindows key={slot.day + "/" + diaryVersion} day={slot.day} refresh={() => setDiaryVersion(n => n + 1)} />}
      <button className="button primary" disabled={busy}>Confirm lorry booking</button></form>}
    {detail.scheduled && <div className="form-card"><h2>Lorry booking</h2><p>{formatSlot(detail.scheduled)}</p>
      {r.stage === "SCHEDULED" && <a className="button secondary" target="_blank" rel="noreferrer"
        href={`https://wa.me/${detail.phone.slice(1)}?text=${encodeURIComponent(
          `Wasantha Hardware: your lorry delivery for ${r.reference} is confirmed for ${formatSlot(detail.scheduled)} (Sri Lanka time).`
        )}`}>Share booking on WhatsApp</a>}
      {r.stage === "ON_THE_WAY" && <a className="button secondary" target="_blank" rel="noreferrer"
        href={`https://wa.me/${detail.phone.slice(1)}?text=${encodeURIComponent(
          `Wasantha Hardware: the lorry carrying your materials for ${r.reference} is on the way. Please have someone ready to receive the delivery.`
        )}`}>Share dispatch on WhatsApp</a>}
      {nextStage[r.stage] && <button className="button primary" disabled={busy} onClick={progress}>Mark as {stageText[nextStage[r.stage]!].toLowerCase()}</button>}</div>}
    <Notice message={error} />
  </div>;
}
function pathToPhoto(path: string) { return "/api" + path + "/photo"; }
