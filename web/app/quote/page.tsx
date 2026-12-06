"use client";

import { useEffect, useState } from "react";
import { Notice, QuoteCard, Shell } from "@/components/ui";
import { api, ApiError, reason } from "@/lib/api";
import { stageText, type CustomerQuote } from "@/lib/types";

export default function QuotePage() {
  const [quote, setQuote] = useState<CustomerQuote | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [shareText, setShareText] = useState("");
  const phone = process.env.NEXT_PUBLIC_SHOP_PHONE;
  useEffect(() => {
    function openLink() {
      setQuote(null);
      setShareText("");
      setError("");
      setToken(window.location.hash.slice(1));
    }
    openLink();
    window.addEventListener("hashchange", openLink);
    return () => window.removeEventListener("hashchange", openLink);
  }, []);
  useEffect(() => {
    if (token === null) return;
    let active = true;
    setError("");
    if (!token) { setError("Open the private quote link sent by the shop."); return; }
    api<CustomerQuote>("/customer/quote", { headers: { "X-Quote-Token": token } })
      .then(result => { if (active) setQuote(result); })
      .catch(e => { if (active) setError(reason(e)); });
    return () => { active = false; };
  }, [refresh, token]);
  async function accept() {
    if (!token || token !== window.location.hash.slice(1)) return;
    setBusy(true); setError("");
    try {
      const accepted = await api<CustomerQuote>("/customer/accept", { method: "POST", headers: { "X-Quote-Token": token } });
      if (token === window.location.hash.slice(1)) setQuote(accepted);
    } catch (e) {
      if (token === window.location.hash.slice(1)) {
        if (e instanceof ApiError && e.status === 404) {
          setQuote(null);
          setShareText("");
        }
        setError(reason(e));
      }
    }
    finally { setBusy(false); }
  }
  async function share() {
    if (!quote) return;
    const text = ["Materials from Wasantha Hardware", ...quote.bill.items.map(i => `${i.name} — ${i.quantity} ${i.unit}`)].join("\n");
    if (navigator.share) {
      try { await navigator.share({ text }); return; } catch (e) { if (e instanceof Error && e.name === "AbortError") return; }
    }
    setShareText(text);
  }
  return <Shell title="Your delivered quote" eyebrow={quote?.reference}>
    <Notice message={error} />{!quote && !error && <p role="status">Opening your quote…</p>}
    {quote && <div className="panel-stack">
      <p className="status blue">{stageText[quote.stage]}</p>
      <QuoteCard bill={quote.bill} slot={quote.scheduled ?? quote.proposed} reference={quote.reference} confirmed={!!quote.scheduled} />
      {quote.stage === "QUOTED" && <button className="button primary" onClick={accept} disabled={busy}>{busy ? "Accepting…" : "Accept quote"}</button>}
      {quote.stage === "ACCEPTED" && <div className="info-note"><p><b>Quote accepted</b><br />The shop can now book a delivery window.</p></div>}
      <div className="detail-tools"><button className="text-link" onClick={share}>Share material list</button>
        {phone && <a className="text-link" href={`tel:${phone}`}>Ask the shop a question</a>}</div>
      {shareText && <label className="field"><span>Copy this material list</span><textarea readOnly value={shareText} rows={4} onFocus={e => e.target.select()} /></label>}
    </div>}
    <button className="text-link" disabled={busy} onClick={() => {
      setQuote(null);
      setShareText("");
      setError("");
      setRefresh(x => x + 1);
    }}>Refresh quote</button>
  </Shell>;
}
