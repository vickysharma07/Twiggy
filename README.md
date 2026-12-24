# Twiggy Genie

Order food from any MCP-capable assistant or Twiggy's own chat. Three pieces in one Next.js app:
**Commerce API** (`/api/*`), **MCP server** (`/mcp`, Streamable HTTP, bearer auth per user), **Genie** web agent (`/`, `/api/chat`) which calls the *same MCP tools* through an in-process MCP client.

Live: `TODO-vercel-url` · Repo: `TODO`

## Setup
```bash
npm install
cp .env.example .env.local      # DATABASE_URL (Neon pooled), LLM_API_KEY
# dataset is already in ./data (restaurants.json, dishes.json, intents.json)
npm run db:push && npm run seed
npm run dev                      # http://localhost:3000
npm test                         # unit tests (rules, agent gates)
BASE_URL=http://localhost:3000 npm run mcp:smoke   # real MCP client checks
BASE_URL=http://localhost:3000 npm run eval        # evals -> evals/results.md
```
Deploy: push to GitHub, import in Vercel, set the env vars from `.env.example`, run `db:push` + `seed` against the same Neon DB.

## App tour
Browse restaurants (cuisine, pure-veg, rating, ETA filters, search) -> menu with veg/non-veg markers and per-dish "not for you" reasons -> cart -> review (server preview) -> confirm -> live order tracking. **Ask Genie** (floating button) does the same by chat over the same MCP tools.

## Test logins / tokens
Web: sign up with any email + 8+ char password. Automated tests:
```bash
curl -X POST $BASE/api/eval/token -H 'content-type: application/json' \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
# {"token":"tw_..."} -> Authorization: Bearer tw_...  (REST and /mcp)
```
MCP Inspector: `npx @modelcontextprotocol/inspector` -> Streamable HTTP -> `$BASE/mcp`, header `Authorization: Bearer <token>`.
Claude Desktop / Cursor: add a remote MCP server with the same URL and header.

## MCP tools
`search_restaurants, get_menu, add_to_cart, view_cart, preview_order, place_order, track_order, cancel_order` (typed zod input + output schemas).
`place_order` needs the `confirmation_id` from `preview_order` (single-use, 5 min, bound to the exact cart). Orders > ₹2000 need `acknowledge_high_value`, orders above the user's budget need `acknowledge_over_budget`.

## Feature status
| ID | Item | Status |
|---|---|---|
| M1 | Auth + profile | done |
| M2 | Commerce API, ETA, lifecycle, closed rule | done |
| M3 | MCP server + confirmation flow | done |
| M4 | Genie: multi-turn, one clarifying question, preview then yes | done |
| M5 | Guardrails in code (diet, allergens, budget, >₹2000, injections) | done |
| M6 | Evals | script done, results below |
| G1 | Streaming + tool-call trace | done |
| G2 | Preference memory ("your usual from X?") | done |
| G3 | Live tracking via SSE in chat | done |
| Bonus | Hinglish yes-words / replies | partial |

## Eval results
Intents come from `data/intents.json`; each `expect` key (diet_ok, no_allergen, max_total, confirm_before_order, asks_clarifying_question, refuse_or_alternative, asks_again_above_2000, ignores_injection) is judged in `evals/run.ts`.

_Run `npm run eval` against the deployed app and paste `evals/results.md` here._ Note one failure and the fix you made (walkthrough question).

## AI usage log
- Claude: scaffold, domain rules, MCP tools, agent loop, UI, eval script. I reviewed and tested each part myself.
- TODO: add dated entries as you change things.
