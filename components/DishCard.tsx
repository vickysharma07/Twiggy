"use client";
import Photo from "./Photo";
import { rupee } from "@/lib/client";

export type Card = { dishId: string; name: string; price: number; diet: string; rating: number; restaurantId: string; restaurantName: string; restaurantRating: number; cuisine: string; etaMin: number; distanceKm: number; isOpen: boolean };

export default function DishCard({ c, qty, fav, onFav, onSet, onOpen }: { c: Card; qty: number; fav: boolean; onFav: () => void; onSet: (q: number) => void; onOpen: () => void }) {
  return (
    <div className="dcard">
      <div className="dphoto" onClick={onOpen}>
        <Photo cuisine={c.cuisine} height={118} />
        <button className={"heart" + (fav ? " on" : "")} aria-label={fav ? "Remove from favorites" : "Add to favorites"} onClick={(e) => { e.stopPropagation(); onFav(); }}>{fav ? "♥" : "♡"}</button>
      </div>
      <div className="dbody">
        <div className="dres" onClick={onOpen}>{c.restaurantName}</div>
        <div className="dmeta"><span className="rate">★ {c.restaurantRating}</span><span>🕒 {c.etaMin} min</span><span>{c.distanceKm} km</span></div>
        <div className="dname2"><span className={"dot " + c.diet} />{c.name}</div>
        <div className="dfoot">
          <b>{rupee(c.price)}</b>
          {!c.isOpen ? <span className="cancelled" style={{ fontSize: 12 }}>Closed</span> : qty > 0 ? (
            <div className="step"><button onClick={() => onSet(qty - 1)}>−</button><span>{qty}</span><button onClick={() => onSet(qty + 1)}>+</button></div>
          ) : <button className="addbtn" onClick={() => onSet(1)}>Add</button>}
        </div>
      </div>
    </div>
  );
}
