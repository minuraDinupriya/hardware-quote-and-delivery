"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api, ApiError, reason } from "@/lib/api";
import { formatDay, formatSlot, localDay, stageText, type Delivery, type Detail, type Material, type Summary } from "@/lib/types";
import { Field, Notice, Shell } from "@/components/ui";
import { StaffRequest } from "@/components/StaffRequest";

type Tab = "new" | "answered" | "deliveries";
export default function StaffPage() {
  const [auth, setAuth] = useState<"checking" | "out" | "in">("checking");
  const [tab, setTab] = useState<Tab>("new");
  const [offset, setOffset] = useState(0);
  const [day, setDay] = useState(localDay);
  const [requests, setRequests] = useState<Summary[]>([]);
  const [stops, setStops] = useState<Delivery[]>([]);
  const [catalog, setCatalog] = useState<Material[]>([]);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const fail = useCallback((e: unknown) => {
    if (e instanceof ApiError && e.status === 401) { setAuth("out"); setDetail(null); setRequests([]); setStops([]); }
    setError(reason(e));
  }, []);
  useEffect(() => {
    api<{ staff: boolean }>("/session").then(s => setAuth(s.staff ? "in" : "out"))
      .catch(e => { setAuth("out"); fail(e); });
  }, [fail]);
  useEffect(() => {
    if (auth !== "in" || detail) return;
    let active = true;
    setLoading(true); setError("");
    const result = tab === "deliveries"
      ? api<Delivery[]>("/staff/deliveries?date=" + day).then(rows => { if (active) setStops(rows); })
      : api<Summary[]>(`/staff/requests?answered=${tab === "answered"}&offset=${offset}`).then(rows => { if (active) setRequests(rows); });
    result.catch(e => { if (active) fail(e); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [auth, tab, offset, day, refresh, detail, fail]);

  async function login(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setBusy(true); setError("");
    try {
      await api("/staff/login", { method: "POST", body: new URLSearchParams({
        username: String(data.get("username")), password: String(data.get("password")),
      }) });
      setAuth("in");
    } catch (ex) { setError(ex instanceof ApiError && ex.status === 401 ? "Check the username and password." : reason(ex)); }
    finally { setBusy(false); }
  }
  async function logout() {
    setBusy(true); setError("");
    try { await api("/staff/logout", { method: "POST" }); setAuth("out"); setDetail(null); setRequests([]); setStops([]); }
    catch (ex) { fail(ex); } finally { setBusy(false); }
  }
  async function open(id: string) {
    setBusy(true); setError("");
    try {
      const [request, materials] = await Promise.all([api<Detail>("/staff/requests/" + id), api<Material[]>("/materials")]);
      setCatalog(materials); setDetail(request); window.scrollTo(0, 0);
    } catch (e) { fail(e); } finally { setBusy(false); }
  }
  function switchTab(t: Tab) { setTab(t); setOffset(0); setRequests([]); setStops([]); }
  if (auth === "checking") return <Shell title="Staff workspace" staff><p role="status">Checking session…</p></Shell>;
  if (auth === "out") return <Shell title="Staff sign in" staff><form className="form-card" onSubmit={login}>
    <Field label="Username" name="username" autoComplete="username" required />
    <Field label="Password" name="password" type="password" autoComplete="current-password" required />
    <Notice message={error} /><button className="button primary" disabled={busy}>Sign in</button></form></Shell>;
  if (detail) return <Shell title={detail.request.reference} staff>
    <div className="detail-tools"><button className="text-link" onClick={() => setDetail(null)}>Back to workspace</button>
      <button className="text-link" disabled={busy} onClick={() => open(detail.request.id)}>Refresh request</button></div>
    <Notice message={error} /><StaffRequest key={detail.request.id + detail.request.stage} detail={detail} catalog={catalog} saved={setDetail} /></Shell>;

  return <Shell title={tab === "deliveries" ? "Lorry diary" : "Quote requests"} eyebrow="Counter workspace" staff>
    <div className="staff-view panel-stack">
      <nav className="owner-tabs" aria-label="Staff views">{([["new", "Needs reply"], ["answered", "Answered"], ["deliveries", "Lorry diary"]] as const).map(([t, label]) =>
        <button key={t} className={tab === t ? "active" : ""} aria-pressed={tab === t} onClick={() => switchTab(t)}>{label}</button>)}</nav>
      {tab === "deliveries" && <Field label="Diary date" type="date" required value={day} onChange={e => { if (e.target.value) setDay(e.target.value); }} />}
      <Notice message={error} />
      {loading ? <p role="status">Loading…</p> : !error && (tab === "deliveries" ? <div className="request-list">
        {!stops.length && <p className="empty-state">No lorry bookings for {formatDay(day)}.</p>}
        {stops.map(s => <button key={s.request.id} className="request-card" disabled={busy} onClick={() => open(s.request.id)}>
          <span className="status blue">{stageText[s.request.stage]}</span><h2>{s.request.name}</h2>
          <p>{formatSlot(s.slot)} · {s.request.destination}</p><div className="load-box">{s.load.map(i => `${i.quantity} ${i.unit} ${i.name}`).join(", ")}</div></button>)}
      </div> : <div className="request-list">
        {requests.length === 0 && <p className="empty-state">{tab === "new" ? "No requests waiting for a price." : "No answered requests on this page."}</p>}
        {requests.map(r => <button className="request-card" key={r.id} onClick={() => open(r.id)} disabled={busy}>
          <div className="request-top"><span className="status blue">{stageText[r.stage]}</span><span>{r.reference}</span></div>
          <h2>{r.name}</h2><p>{r.destination}</p><div className="request-foot"><span>Requested for {formatDay(r.preferredDate)}</span><b>Open request</b></div>
        </button>)}
        <div className="detail-tools">{offset > 0 && <button className="text-link" onClick={() => setOffset(offset - 30)}>Previous page</button>}
          {requests.length === 30 && <button className="text-link" onClick={() => setOffset(offset + 30)}>Next page</button>}</div>
      </div>)}
      <div className="detail-tools"><button className="text-link" onClick={() => setRefresh(r => r + 1)}>Refresh workspace</button>
        <button className="text-link" onClick={logout} disabled={busy}>Sign out</button></div>
    </div></Shell>;
}
