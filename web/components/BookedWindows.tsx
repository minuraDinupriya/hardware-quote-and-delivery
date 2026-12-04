import { useEffect, useState } from "react";
import { api, reason } from "@/lib/api";
import { formatDay, type Delivery, type Slot } from "@/lib/types";
import { Notice } from "./ui";

export function BookedWindows({ day, refresh }: { day: string; refresh: () => void }) {
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    api<Delivery[]>("/staff/deliveries?date=" + encodeURIComponent(day), { signal: controller.signal })
      .then(rows => { if (!controller.signal.aborted) setSlots(rows.map(row => row.slot)); })
      .catch(ex => { if (!controller.signal.aborted) setError(reason(ex)); });
    return () => controller.abort();
  }, [day]);

  return <section className="form-card" aria-label="Existing lorry bookings">
    <h3>Already booked on {formatDay(day)}</h3>
    <div aria-live="polite">
      {error ? <Notice message={"Could not load the diary. " + error} />
        : slots === null ? <p>Checking the lorry diary…</p>
        : slots.length === 0 ? <p>No bookings for this day.</p>
        : <ul>{slots.map(slot => <li key={slot.start}>{slot.start.slice(0, 5)}–{slot.end.slice(0, 5)}</li>)}</ul>}
    </div>
    <button type="button" className="text-link" onClick={refresh}>Refresh diary</button>
  </section>;
}
