import { createHmac, timingSafeEqual } from "node:crypto";
import { syncByPaymentId } from "@/domain/service";

export async function POST(req: Request) {
  const secret = process.env.PAYGRID_WEBHOOK_SECRET;
  const m = /^t=(\d{1,12}),v1=([0-9a-f]{64})$/.exec(req.headers.get("paygrid-signature") ?? "");
  const raw = await req.text();
  if (!secret || !m || Math.abs(Date.now() / 1000 - Number(m[1])) > 300) return new Response(null, { status: 401 });
  const want = createHmac("sha256", secret).update(`${m[1]}.${raw}`).digest();
  if (!timingSafeEqual(want, Buffer.from(m[2], "hex"))) return new Response(null, { status: 401 });
  const id = JSON.parse(raw)?.data?.payment_id;
  if (typeof id === "string") await syncByPaymentId(id);
  return Response.json({ received: true });
}
