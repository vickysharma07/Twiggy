import { DomainError } from "@/domain/errors";

export const paygridEnabled = () => !!process.env.PAYGRID_SECRET_KEY;

export async function paygrid(path: string, body?: unknown, idempotencyKey?: string): Promise<any> {
  const res = await fetch(`${process.env.PAYGRID_URL ?? "http://localhost:8080"}${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      authorization: `Bearer ${process.env.PAYGRID_SECRET_KEY}`,
      "content-type": "application/json",
      ...(idempotencyKey ? { "idempotency-key": idempotencyKey } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  if (!res?.ok) throw new DomainError("PAYMENT_ERROR", "Payment service is unavailable or refused the request");
  return res.json();
}
