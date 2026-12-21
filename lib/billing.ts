import "server-only";
import { paddle } from "@/lib/paddle";

export type Invoice = { id: string; number: string | null; date: string; total: string; status: string };

/** Completed transactions for a Paddle customer, newest first. */
export async function listInvoices(customerId: string): Promise<Invoice[]> {
  const out: Invoice[] = [];
  const coll = paddle().transactions.list({ customerId: [customerId], status: ["completed", "billed", "paid"], perPage: 20 } as never);
  const page = await coll.next();
  for (const t of page) {
    const total = t.details?.totals?.grandTotal ?? t.details?.totals?.total ?? "0";
    out.push({
      id: t.id,
      number: t.invoiceNumber,
      date: t.billedAt ?? t.createdAt,
      total: new Intl.NumberFormat("en-US", { style: "currency", currency: t.currencyCode }).format(Number(total) / 100),
      status: t.status,
    });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}
