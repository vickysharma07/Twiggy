"use client";
import { ALLERGENS, CITIES } from "@/lib/client";

export type PF = { name: string; address: string; city: string; diet: string; allergens: string[]; budget: number };
export const emptyPF: PF = { name: "", address: "", city: CITIES[0], diet: "veg", allergens: [], budget: 500 };

export function ProfileFields({ f, set }: { f: PF; set: (f: PF) => void }) {
  const toggle = (a: string) => set({ ...f, allergens: f.allergens.includes(a) ? f.allergens.filter((x) => x !== a) : [...f.allergens, a] });
  return (
    <>
      <input className="inp" placeholder="Name" value={f.name} onChange={(e) => set({ ...f, name: e.target.value })} />
      <input className="inp" placeholder="Delivery address" value={f.address} onChange={(e) => set({ ...f, address: e.target.value })} />
      <div className="lbl">City</div>
      <select className="inp" value={f.city} onChange={(e) => set({ ...f, city: e.target.value })}>{CITIES.map((c) => <option key={c}>{c}</option>)}</select>
      <div className="lbl">Diet</div>
      <select className="inp" value={f.diet} onChange={(e) => set({ ...f, diet: e.target.value })}>
        <option value="veg">Vegetarian</option><option value="eggetarian">Eggetarian</option><option value="jain">Jain</option><option value="nonveg">Non-veg</option>
      </select>
      <div className="lbl">Allergens to avoid</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {ALLERGENS.map((a) => <button type="button" key={a} className={"pill" + (f.allergens.includes(a) ? " on" : "")} onClick={() => toggle(a)}>{a}</button>)}
      </div>
      <div className="lbl">Default budget (₹)</div>
      <input className="inp" type="number" min={0} placeholder="No limit" value={f.budget || ""} onChange={(e) => set({ ...f, budget: Number(e.target.value) })} />
    </>
  );
}
