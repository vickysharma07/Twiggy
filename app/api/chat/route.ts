import { userFromRequest } from "@/lib/auth";
import { toErr } from "@/lib/http";
import { runAgent } from "@/domain/agent";
import type { Msg } from "@/domain/agent-rules";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request) {
  let user, messages: Msg[];
  try {
    user = await userFromRequest(req);
    const b = await req.json();
    messages = (Array.isArray(b.messages) ? b.messages : []).filter((m: any) => ["user", "assistant", "tool"].includes(m?.role));
    if (!messages.length || messages[messages.length - 1].role !== "user" || typeof messages[messages.length - 1].content !== "string") throw new SyntaxError("last message must be a user message");
  } catch (e) {
    const { status, body } = toErr(e);
    return Response.json({ error: body }, { status });
  }
  const enc = new TextEncoder();
  const send = (c: ReadableStreamDefaultController, ev: unknown) => c.enqueue(enc.encode(`data: ${JSON.stringify(ev)}\n\n`));
  const stream = new ReadableStream({
    async start(c) {
      try { for await (const ev of runAgent(user, messages)) send(c, ev); }
      catch (e: any) { send(c, { type: "error", message: String(e?.message ?? e) }); }
      c.close();
    },
  });
  return new Response(stream, { headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache, no-transform" } });
}
