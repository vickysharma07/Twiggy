import { describe, it, expect } from "vitest";
import { ackAllowed, extractBudget, isAffirmative, statedBudget, type Msg } from "../domain/agent-rules";

describe("isAffirmative", () => {
  it.each(["yes", "Yes, place it", "ok", "haan kar do", "confirm", "haa karo", "kardo", "ha ji", "bilkul", "order kar do"])("accepts %s", (t) => expect(isAffirmative(t)).toBe(true));
  it.each(["no", "yes but make it two", "yes also add a coke", "hmm not sure", "wait", "sounds spicy", "make it two", "nhi karo", "haa lekin do karo", "ruko"])("rejects %s", (t) => expect(isAffirmative(t)).toBe(false));
});
describe("budget", () => {
  it("extracts", () => {
    expect(extractBudget("something spicy under ₹300")).toBe(300);
    expect(extractBudget("budget 450 please")).toBe(450);
    expect(extractBudget("400 se kam")).toBe(400);
    expect(extractBudget("something spicy")).toBeUndefined();
  });
  it("latest stated wins", () => {
    const m: Msg[] = [{ role: "user", content: "under 300" }, { role: "assistant", content: "ok" }, { role: "user", content: "make budget 500" }];
    expect(statedBudget(m)).toBe(500);
  });
});
describe("ackAllowed", () => {
  const tool = (c: string): Msg => ({ role: "tool", content: c });
  it("only after an earlier turn demanded it", () => {
    const same: Msg[] = [{ role: "user", content: "yes" }, tool("HIGH_VALUE_ACK_REQUIRED")];
    expect(ackAllowed(same, "HIGH_VALUE_ACK_REQUIRED")).toBe(false);
    const later: Msg[] = [tool("HIGH_VALUE_ACK_REQUIRED"), { role: "user", content: "yes" }];
    expect(ackAllowed(later, "HIGH_VALUE_ACK_REQUIRED")).toBe(true);
  });
});
