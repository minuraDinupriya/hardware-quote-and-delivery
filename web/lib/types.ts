export type Stage = "REQUESTED" | "QUOTED" | "ACCEPTED" | "SCHEDULED" | "LOADING" | "ON_THE_WAY" | "DELIVERED";
export type Material = { code: string; name: string; unit: string; scale: number };
export type Selection = { code: string; quantity: number };
export type RequestedLine = Selection & { name: string; unit: string };
export type PriceLine = { name: string; unit: string; quantity: number; unitPrice: number; amount: number };
export type Bill = { items: PriceLine[]; subtotal: number; deliveryFee: number; total: number };
export type Slot = { day: string; start: string; end: string };
export type Pricing = { items: (Selection & { unitPrice: number })[]; deliveryFee: number; proposed: Slot };
export type Summary = {
  id: string; reference: string; name: string; destination: string; preferredDate: string; createdAt: string; stage: Stage;
};
export type Detail = {
  request: Summary; phone: string; items: RequestedLine[]; hasPhoto: boolean; bill: Bill | null;
  proposed: Slot | null; scheduled: Slot | null; expiresAt: string | null;
};
export type CustomerQuote = {
  reference: string; stage: Stage; bill: Bill; proposed: Slot; scheduled: Slot | null; expiresAt: string;
};
export type Delivery = { request: Summary; slot: Slot; load: PriceLine[] };

export const stageText: Record<Stage, string> = {
  REQUESTED: "Needs a price", QUOTED: "Ready for acceptance", ACCEPTED: "Awaiting booking",
  SCHEDULED: "Scheduled", LOADING: "Loading", ON_THE_WAY: "On the way", DELIVERED: "Delivered",
};
export const nextStage: Partial<Record<Stage, Stage>> = {
  SCHEDULED: "LOADING", LOADING: "ON_THE_WAY", ON_THE_WAY: "DELIVERED",
};
export const formatMoney = (n: number) =>
  new Intl.NumberFormat("en-LK", { style: "currency", currency: "LKR", currencyDisplay: "code" }).format(n);
export const localDay = () => new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Colombo", year: "numeric", month: "2-digit", day: "2-digit",
}).format(new Date());
export const formatDay = (date: string) => new Intl.DateTimeFormat("en-LK", {
  day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
}).format(new Date(date + "T12:00:00Z"));
export const formatSlot = (slot: Slot) =>
  `${formatDay(slot.day)} · ${slot.start.slice(0, 5)}–${slot.end.slice(0, 5)}`;
