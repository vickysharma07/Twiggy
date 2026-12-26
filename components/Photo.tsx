import { PHOTO, THUMB } from "@/lib/client";

/** Real food photo for a cuisine; cuisines without a full photo get a round thumbnail on a soft tint. */
export default function Photo({ cuisine, height = 130 }: { cuisine?: string; height?: number }) {
  const src = PHOTO[cuisine ?? ""];
  if (src) return <div className="photo" style={{ height, backgroundImage: `url(${src})` }} />;
  return <div className="photo ph" style={{ height }}><img src={THUMB[cuisine ?? ""] ?? THUMB["Pure Veg"]} alt="" style={{ height: height * 0.8, width: height * 0.8 }} /></div>;
}
