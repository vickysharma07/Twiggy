# Architecture
```
Browser (Genie UI) ──SSE──► /api/chat ─► agent loop ─► in-memory MCP client ─┐
External MCP client ──────► /mcp (bearer) ───────────────────────────────────┼► MCP tools (buildServer(user))
REST / UI ───────────────► /api/*  ──────────────────────────────────────────┘          │
                                                                                domain/service.ts ─► domain/rules.ts
                                                                                            │
                                                                                     Postgres (Neon)
```
## Layers
- `domain/rules.ts` pure rules: diet, allergens (conservative substring + synonyms), ETA, lazy simulator, cart hash, injection sanitizer.
- `domain/service.ts` every business operation. REST, MCP and agent all call it, so no path skips a guardrail.
- `domain/mcp-tools.ts` the 8 MCP tools. The Genie agent lists tools from this same server, so schemas never drift.
- `domain/agent.ts` + `agent-rules.ts` LLM loop (OpenAI-compatible, streaming) with code-level gates.

## Why the confirmation id lives in code
A prompt can be argued with; a database row cannot. `preview_order` stores `{id, user, cart_hash, expires}`. `place_order` checks: exists, owned by caller, unused (atomic claim), unexpired, cart unchanged. Even a jailbroken or injected model cannot order without a fresh preview.

## Ask vs act
Prompt: decide when possible, ask exactly one short question only when a wrong guess wastes money or there is no food preference. Code: `DIFFERENT_RESTAURANT` forces a question before replacing a cart; `place_order` is blocked unless the user's latest message is a short, unconditional yes and no preview happened this turn; acknowledge flags (>₹2000, over budget) are only honoured if the server demanded them in an earlier turn; `preview_order` is blocked if the cart exceeds a budget the user stated.

## Data model
users, tokens (sha256 of bearer), restaurants, dishes, carts (one per user), previews (confirmation ids), orders. Every query filters by `user_id`.

## Trade-offs
- Simulator is derived from timestamps (no workers on serverless); `SIM_SPEED` compresses time.
- Tokens never expire (simplicity); would add expiry + rotation.
- Allergen match is conservative (may hide "nuts" dishes from a peanut-allergic user) — safety over recall.
- Injection defence = sanitize on output + untrusted-data framing + server-side guardrails; regex list is not exhaustive.
- SSE order tracking polls the DB every 2s; would use pub/sub at scale.
- Agent history is client-held (stateless server); a forged history can't bypass guardrails because they live in the service.
