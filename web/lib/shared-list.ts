import type { Material } from "./types";

export type MaterialRow = { code: string; quantity: string };

export function materialListLink(rows: MaterialRow[], origin: string) {
  const items = new URLSearchParams();
  for (const row of rows) items.append(row.code, String(Number(row.quantity)));
  const link = new URL("/request/", origin);
  link.hash = "materials?" + items.toString();
  return link.href;
}

export function readMaterialList(fragment: string, catalog: Material[]): MaterialRow[] | null {
  if (!fragment.startsWith("#materials?") || fragment.length > 4096) return null;
  const rows: MaterialRow[] = [];
  for (const [code, quantity] of new URLSearchParams(fragment.slice("#materials?".length))) {
    const material = catalog.find(item => item.code === code);
    if (!material || rows.some(row => row.code === code) || !/^\d+(\.\d+)?$/.test(quantity)
      || (quantity.split(".")[1]?.length ?? 0) > material.scale
      || Number(quantity) <= 0 || Number(quantity) > 999999999) return null;
    rows.push({ code, quantity });
  }
  return rows.length ? rows : null;
}
