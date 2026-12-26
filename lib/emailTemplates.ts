// Branded HTML emails (inline styles for email-client compatibility). All dynamic values are HTML-escaped.
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const BROWN = "#451a03", ORANGE = "#ff6a00", CREAM = "#fff8ee";
const inr = (n: number) => `₹${n}`;

function shell(preheader: string, body: string) {
  const app = (process.env.APP_URL ?? "").replace(/\/$/, "");
  const logo = app ? `<img src="${esc(app)}/brand/logo-full.png" width="96" height="96" alt="twiggy" style="display:block;margin:0 auto 4px">` : `<div style="font-size:30px;font-weight:800;color:${ORANGE};text-align:center">twiggy</div>`;
  return `<!doctype html><html><body style="margin:0;background:${CREAM};font-family:Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:${BROWN}">
<span style="display:none;max-height:0;overflow:hidden">${esc(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" style="max-width:520px;background:#fff;border-radius:18px;overflow:hidden;border:1px solid #f1e3d0">
<tr><td style="background:${CREAM};padding:20px 24px 8px;text-align:center">${logo}</td></tr>
<tr><td style="padding:8px 28px 28px">${body}</td></tr>
<tr><td style="background:${BROWN};color:#f6d9bd;font-size:12px;text-align:center;padding:14px">twiggy · Good food. Great choices.</td></tr>
</table></td></tr></table></body></html>`;
}

export function otpEmail(code: string, action: string) {
  const text = `Your twiggy code is ${code}. It expires in 5 minutes. Never share it with anyone. If you didn't request it, ignore this email.`;
  const html = shell(`Your twiggy code is ${code}`, `
<h2 style="margin:8px 0;font-size:22px">Your verification code</h2>
<p style="margin:0 0 16px;line-height:1.5">Use this code to ${esc(action)}. It expires in 5 minutes.</p>
<div style="font-size:34px;letter-spacing:10px;font-weight:800;color:${ORANGE};background:${CREAM};border-radius:12px;padding:14px;text-align:center">${esc(code)}</div>
<p style="margin:16px 0 0;font-size:13px;color:#7a5a45;line-height:1.5">Never share this code with anyone, including twiggy staff. Didn't ask for it? You can safely ignore this email.</p>`);
  return { subject: `${code} is your twiggy code`, html, text };
}

export interface OrderMail { name: string; orderId: string; restaurant: string; items: { name: string; qty: number; price: number }[]; total: number; payment: string; address: string; etaMin?: number | null }
export function orderEmail(o: OrderMail) {
  const rows = o.items.map((i) => `<tr><td style="padding:6px 0">${esc(i.qty)} × ${esc(i.name)}</td><td align="right" style="padding:6px 0">${inr(i.price * i.qty)}</td></tr>`).join("");
  const text = [`Hi ${o.name || "there"}, your twiggy order is confirmed!`, `Order ID: ${o.orderId}`, `Restaurant: ${o.restaurant}`, ...o.items.map((i) => `${i.qty} x ${i.name} - ${inr(i.price * i.qty)}`), `Total: ${inr(o.total)}`, `Payment: ${o.payment}`, `Delivery address: ${o.address}`, o.etaMin ? `Estimated delivery: ~${o.etaMin} minutes` : ""].filter(Boolean).join("\n");
  const html = shell(`Order ${o.orderId.slice(0, 8)} confirmed`, `
<h2 style="margin:8px 0;font-size:22px">Order confirmed 🎉</h2>
<p style="margin:0 0 14px;line-height:1.5">Hi ${esc(o.name || "there")}, thanks for ordering with twiggy. ${esc(o.restaurant)} has your order and is on it.</p>
<table role="presentation" width="100%" style="font-size:14px;border-top:1px solid #f1e3d0;border-bottom:1px solid #f1e3d0;margin:6px 0">${rows}
<tr><td style="padding:10px 0;font-weight:800">Total</td><td align="right" style="padding:10px 0;font-weight:800;color:${ORANGE}">${inr(o.total)}</td></tr></table>
<table role="presentation" width="100%" style="font-size:14px;line-height:1.6">
<tr><td style="color:#7a5a45;width:130px">Order ID</td><td>${esc(o.orderId)}</td></tr>
<tr><td style="color:#7a5a45">Restaurant</td><td>${esc(o.restaurant)}</td></tr>
<tr><td style="color:#7a5a45">Payment</td><td>${esc(o.payment)}</td></tr>
<tr><td style="color:#7a5a45">Deliver to</td><td>${esc(o.address)}</td></tr>
${o.etaMin ? `<tr><td style="color:#7a5a45">Estimated time</td><td>~${esc(o.etaMin)} minutes</td></tr>` : ""}</table>`);
  return { subject: `Your twiggy order from ${o.restaurant} is confirmed`, html, text };
}
