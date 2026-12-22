// Pure mapping of the Twiggy dataset (restaurants.json / dishes.json) to DB rows.
export interface RawRestaurant { id: string; name: string; city: string; cuisine: string; description: string; lat: number; lng: number; rating: number; is_open: boolean }
export interface RawDish { id: string; restaurant_id: string; name: string; veg_type: string; jain_friendly: boolean; spice_level: number; allergens: string[]; price: number; prep_minutes: number; rating: number }

export const mapRestaurant = (r: RawRestaurant) => ({
  id: r.id, name: r.name, cuisines: [r.cuisine], city: r.city, lat: r.lat, lng: r.lng,
  rating: r.rating, isOpen: r.is_open, description: r.description,
});

export const mapDish = (d: RawDish, cuisine: string) => ({
  id: d.id, restaurantId: d.restaurant_id, name: d.name, description: "", cuisine,
  diet: d.veg_type === "veg" ? "veg" : d.veg_type === "egg" ? "egg" : "nonveg", // unknown -> nonveg (safe side)
  jain: !!d.jain_friendly, spice: d.spice_level,
  allergens: d.allergens.map((a) => a.toLowerCase().replace(/_/g, " ")), // tree_nut -> "tree nut"
  price: Math.round(d.price), prepMin: Math.round(d.prep_minutes), rating: d.rating,
});
