/** The storefront is exported at the root of the public HTTPS origin. */
export function configuredShopOrigin(value) {
  const raw = value?.trim();
  if (!raw) return "";
  const url = URL.canParse(raw) ? new URL(raw) : null;
  if (!url || !/^https:\/\//i.test(raw) || url.username || url.password ||
      url.pathname !== "/" || url.search || url.hash) {
    throw new Error("NEXT_PUBLIC_SHOP_ORIGIN must be an HTTPS origin such as https://shop.example, or blank for a local demo.");
  }
  return url.origin;
}
