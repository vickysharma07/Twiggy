import { ZodError } from "zod";
import { DomainError } from "@/domain/errors";

const STATUS: Record<string, number> = {
  UNAUTHORIZED: 401, INVALID_CREDENTIALS: 401, FORBIDDEN: 403, NOT_FOUND: 404, CONFLICT: 409,
  RATE_LIMITED: 429, RESEND_COOLDOWN: 429, TOO_MANY_ATTEMPTS: 429, DELIVERY_FAILED: 502, COMING_SOON: 501,
};

export function toErr(e: unknown): { status: number; body: { code: string; message: string; [k: string]: unknown } } {
  if (e instanceof DomainError) return { status: STATUS[e.code] ?? 400, body: { code: e.code, message: e.message, ...e.extra } };
  if (e instanceof ZodError) return { status: 400, body: { code: "BAD_INPUT", message: e.issues.map((i) => i.message).join(" ") } };
  if (e instanceof SyntaxError) return { status: 400, body: { code: "BAD_JSON", message: "Invalid JSON" } };
  console.error(e);
  return { status: 500, body: { code: "INTERNAL", message: "Internal error" } };
}

export const handle = (fn: (req: Request, ctx: any) => Promise<unknown>) => async (req: Request, ctx: any) => {
  try {
    return Response.json(await fn(req, ctx));
  } catch (e) {
    const { status, body } = toErr(e);
    const ra = typeof body.retryAfter === "number" ? { "retry-after": String(body.retryAfter) } : undefined;
    return Response.json({ error: body }, { status, headers: ra });
  }
};

export const num = (sp: URLSearchParams, k: string) => (sp.has(k) && sp.get(k) !== "" ? Number(sp.get(k)) : undefined);
