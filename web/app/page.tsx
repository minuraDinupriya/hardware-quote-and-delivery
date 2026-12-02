import Image from "next/image";
import { Brand, Header } from "@/components/ui";

const materials = [
  { code: "bricks", style: "brick", mark: "▦", name: "Red clay bricks", unit: "pieces" },
  { code: "sand", style: "sand", mark: "◒", name: "River sand", unit: "cubes" },
  { code: "cement", style: "cement", mark: "◩", name: "Cement", unit: "bags" },
];

export default function Home() {
  const phone = process.env.NEXT_PUBLIC_SHOP_PHONE;
  const map = process.env.NEXT_PUBLIC_SHOP_MAP_URL;
  return <><Header /><main id="main">
    <section className="hero">
      <picture><source media="(max-width: 700px)" srcSet="/images/wasantha-storefront-mobile.webp" />
        <Image src="/images/wasantha-storefront.webp" width={1536} height={1024} priority unoptimized
          alt="Storefront illustration with bricks, cement and the delivery lorry" /></picture>
      <div className="hero-shade" /><div className="hero-content">
        <h1>Building materials<br />delivered to your site</h1>
        <p>Send your material list. We’ll put together a price, including delivery in our own lorry.</p>
        <a className="button primary" href="/request/">Get a delivery quote</a>
      </div>
    </section>
    <section className="quick-links" aria-label="Ordering options">
      <a href="/request/#photo"><span><small>PHOTO QUOTE</small><b>Send a handwritten list</b></span></a>
      <a href="/request/#list"><span><small>MATERIAL QUOTE</small><b>Build your material list</b></span></a>
    </section>
    <section className="section products" id="materials"><div className="section-head"><h2>Building materials</h2></div>
      <div className="product-grid">{materials.map(m => <a className={`product ${m.style}`} key={m.code} href={`/request/#${m.code}`}>
        <div className="product-visual" aria-hidden="true"><span>{m.mark}</span></div>
        <h3>{m.name}</h3><p>Request by {m.unit}</p></a>)}</div>
    </section>
    <section className="lorry-band"><div><h2>Our lorry. Your site.</h2>
      <p>Tell us your village or nearest landmark. Your quote includes the lorry charge and a proposed delivery time.</p></div>
      <a className="button secondary" href="/request/">Price my delivery</a></section>
  </main><footer><Brand /><div className="footer-links">
    {phone && <a href={`tel:${phone}`}>Call the shop</a>}
    {map && <a href={map} target="_blank" rel="noreferrer">Get directions</a>}
    <a href="/staff/">Staff sign in</a></div></footer></>;
}
