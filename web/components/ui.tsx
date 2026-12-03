import type { InputHTMLAttributes, ReactNode } from "react";
import Link from "next/link";
import { formatMoney, formatSlot, type Bill, type Slot } from "@/lib/types";

export function Brand() {
  return <span className="brand"><span className="brand-mark" aria-hidden="true">W</span>
    <span>WASANTHA<br /><b>HARDWARE</b></span></span>;
}
export function Header({ staff = false }: { staff?: boolean }) {
  const phone = process.env.NEXT_PUBLIC_SHOP_PHONE;
  return <header className="site-header"><div className="header-inner">
    <Link href="/" aria-label="Wasantha Hardware home"><Brand /></Link>
    <nav aria-label="Main navigation">{staff ? <Link href="/staff/">Staff workspace</Link> :
      <><Link className="nav-materials" href="/#materials">Materials</Link>{phone && <a className="nav-phone" aria-label="Call the shop" href={`tel:${phone}`}>Call<span> the shop</span></a>}
        <Link className="nav-quote" href="/request/">Request a quote</Link></>}</nav>
  </div></header>;
}
export function Shell({ title, eyebrow, children, staff = false }: {
  title: string; eyebrow?: string; children: ReactNode; staff?: boolean;
}) {
  return <><Header staff={staff} /><main id="main" className="page"><div className="narrow">
    <div className="page-heading">{eyebrow && <p className="eyebrow">{eyebrow}</p>}<h1>{title}</h1></div>
    {children}</div></main></>;
}
export function Field({ label, suffix, ...input }: InputHTMLAttributes<HTMLInputElement> & { label: string; suffix?: string }) {
  return <label className="field"><span>{label}</span><span className="input-wrap">
    <input {...input} />{suffix && <b>{suffix}</b>}</span></label>;
}
export function Notice({ message }: { message: string }) {
  return message ? <p role="alert" className="notice">{message}</p> : null;
}
export function QuoteCard({ bill, slot, reference, confirmed = false }: { bill: Bill; slot: Slot; reference: string; confirmed?: boolean }) {
  return <section className="quote-card" aria-label="Delivered price">
    <div className="quote-top"><div><span>QUOTE</span><strong>{reference}</strong></div></div>
    {bill.items.map((line, i) => <div className="quote-item" key={i}>
      <div><b>{line.name}</b><span>{line.quantity} {line.unit} × {formatMoney(line.unitPrice)}</span></div>
      <strong>{formatMoney(line.amount)}</strong></div>)}
    <div className="totals">
      <div><span>Materials</span><b>{formatMoney(bill.subtotal)}</b></div>
      <div><span>Lorry delivery</span><b>{formatMoney(bill.deliveryFee)}</b></div>
      <div className="grand"><span>Delivered total</span><b>{formatMoney(bill.total)}</b></div>
    </div>
    <div className="delivery-window"><div><span>{confirmed ? "Confirmed delivery" : "Proposed delivery"} · Sri Lanka time</span><b>{formatSlot(slot)}</b></div></div>
  </section>;
}
