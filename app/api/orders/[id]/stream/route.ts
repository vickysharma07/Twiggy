// G3: live order status over SSE. Client reconnects after the ~50s window until terminal state.
import { userFromRequest } from "@/lib/auth";
import { toErr } from "@/lib/http";
import { trackOrder } from "@/domain/service";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  let user, id: string;
  try { user = await userFromRequest(req); id = (await ctx.params).id; await trackOrder(user, id); }
  catch (e) { const { status, body } = toErr(e); return Response.json({ error: body }, { status }); }
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(c) {
      const end = Date.now() + 50_000;
      let last = "";
      try {
        while (Date.now() < end && !req.signal.aborted) {
          const o = await trackOrder(user, id);
          if (o.status !== last) { last = o.status; c.enqueue(enc.encode(`data: ${JSON.stringify(o)}\n\n`)); }
          if (o.status === "DELIVERED" || o.status === "CANCELLED") break;
          await sleep(2000);
        }
      } catch (e) { c.enqueue(enc.encode(`data: ${JSON.stringify({ error: toErr(e).body })}\n\n`)); }
      c.close();
    },
  });
  return new Response(stream, { headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache, no-transform" } });
}
