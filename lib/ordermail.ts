// Order-confirmation email. Runs only AFTER the order row is committed; failures never affect the order.
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { orders } from "@/db/schema";
import { orderEmail } from "./emailTemplates";
import { sendEmail } from "./providers";

type OrderRow = typeof orders.$inferSelect;
type Who = { name: string; email: string | null; emailVerifiedAt: Date | null; address: string; city: string };

export async function notifyOrderPlaced(user: Who, o: OrderRow) {
  try {
    if (!user.email || !user.emailVerifiedAt || user.email.endsWith(".local")) return; // test accounts never get mail
    // atomic claim => at most one sender per order, even with retries or concurrent requests
    const [claimed] = await db.update(orders).set({ confirmationClaimedAt: new Date() })
      .where(and(eq(orders.id, o.id), isNull(orders.confirmationClaimedAt))).returning({ id: orders.id });
    if (!claimed) return;
    try {
      const m = orderEmail({ name: user.name, orderId: o.id, restaurant: o.restaurantName, items: o.items, total: o.total, payment: o.paymentStatus === "PAID" ? "Paid online via PayGrid (test payment)" : "Cash on delivery (payment due at delivery)", address: user.address || user.city || "Address not provided", etaMin: o.etaMin });
      await sendEmail({ to: user.email, ...m, idempotencyKey: `order-confirmation-${o.id}` });
      await db.update(orders).set({ confirmationSentAt: new Date() }).where(eq(orders.id, o.id));
    } catch (e) {
      await db.update(orders).set({ confirmationClaimedAt: null }).where(eq(orders.id, o.id)); // allow a later retry
      console.error("[order-email] not sent:", (e as Error).message);
    }
  } catch (e) {
    console.error("[order-email] unexpected:", (e as Error).message);
  }
}
