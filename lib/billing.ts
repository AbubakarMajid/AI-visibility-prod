import "server-only";
import { paddle } from "@/lib/paddle";

export type Invoice = { id: string; number: string | null; date: string; total: string; status: string; description: string };
export type CardOnFile = { brand: string; last4: string; expMonth: number; expYear: number } | null;

const BRAND: Record<string, string> = { visa: "Visa", mastercard: "Mastercard", american_express: "American Express", discover: "Discover", jcb: "JCB", maestro: "Maestro", union_pay: "UnionPay", diners_club: "Diners Club" };

/**
 * Completed transactions for a Paddle customer, newest first, plus the card
 * used on the latest one (Paddle has no "default card" read for customers).
 */
export async function loadBilling(customerId: string): Promise<{ invoices: Invoice[]; card: CardOnFile }> {
  const out: Invoice[] = [];
  let card: CardOnFile = null;
  let cardAt = "";
  const coll = paddle().transactions.list({ customerId: [customerId], status: ["completed", "billed", "paid"], perPage: 20 } as never);
  const page = await coll.next();
  for (const t of page) {
    const total = t.details?.totals?.grandTotal ?? t.details?.totals?.total ?? "0";
    const date = t.billedAt ?? t.createdAt;
    const item = t.details?.lineItems?.[0];
    out.push({
      id: t.id,
      number: t.invoiceNumber,
      date,
      total: new Intl.NumberFormat("en-US", { style: "currency", currency: t.currencyCode }).format(Number(total) / 100),
      status: t.status,
      description: [item?.product?.name, t.origin === "subscription_update" ? "plan change" : null].filter(Boolean).join(" · ") || "Subscription",
    });
    for (const p of t.payments ?? []) {
      const c = p.methodDetails?.card;
      if (c && p.status === "captured" && date > cardAt) {
        card = { brand: BRAND[c.type] ?? c.type, last4: c.last4, expMonth: c.expiryMonth, expYear: c.expiryYear };
        cardAt = date;
      }
    }
  }
  return { invoices: out.sort((a, b) => b.date.localeCompare(a.date)), card };
}
