// Pure, code-level agent gates (not prompt-level).
export type Msg = {
  role: "system" | "user" | "assistant" | "tool";
  content?: string | null;
  tool_calls?: { id: string; type: "function"; function: { name: string; arguments: string } }[];
  tool_call_id?: string;
};

const YES = /^\s*(y|yes|yeah|yep|yup|sure|ok|okay|confirm|confirmed|go ahead|place( it| the order| order)?|order( it)?|do it|haa+n?( ?ji)?|han( ?ji)?|ha( ?ji)?|ji haa+n?|kar ?do|kar ?dijiye|kardo|karo|kar de|bilkul|chalega|theek hai|thik hai|order kar ?do|order karo|place kar ?do)\b/i;
const NOT = /\b(no|not|don'?t|nahi|nahin|nhi|mat|ruko|rehne|badlo|hatao|aur|lekin|wait|stop|cancel|change|but|instead|also|add|remove)\b/i;
/** Explicit, short, unconditional yes. Anything that edits or hedges is NOT a yes. */
export const isAffirmative = (t: string) => t.length <= 40 && YES.test(t) && !NOT.test(t);

const BUDGET = [
  /(?:under|below|within|upto|up to|max(?:imum)?|budget(?: of| is)?|less than|at most|not more than|<=?|≤)\s*(?:rs\.?|inr|₹)?\s*(\d{2,5})/i,
  /(?:rs\.?|inr|₹)\s*(\d{2,5})\s*(?:or less|max|budget|tak|se kam)/i,
  /(\d{2,5})\s*(?:rupees?\s*)?(?:se kam|tak)\b/i,
];
export function extractBudget(text: string): number | undefined {
  for (const re of BUDGET) { const m = re.exec(text); if (m) return Number(m[1]); }
}
/** Latest budget the user stated anywhere in the conversation. */
export function statedBudget(msgs: Msg[]): number | undefined {
  for (let i = msgs.length - 1; i >= 0; i--) {
    if (msgs[i].role !== "user") continue;
    const b = extractBudget(msgs[i].content ?? "");
    if (b != null) return b;
  }
}

export const lastUserIdx = (msgs: Msg[]) => msgs.map((m) => m.role).lastIndexOf("user");

/** An "acknowledge" flag is honoured only if the server demanded it in an EARLIER user turn. */
export function ackAllowed(msgs: Msg[], code: string): boolean {
  const idx = lastUserIdx(msgs);
  return msgs.slice(0, Math.max(idx, 0)).some((m) => m.role === "tool" && (m.content ?? "").includes(code));
}
