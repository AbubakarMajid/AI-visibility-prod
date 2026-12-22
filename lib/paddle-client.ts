"use client";
import { initializePaddle, type Paddle, type PaddleEventData } from "@paddle/paddle-js";

let instance: Promise<Paddle | undefined> | null = null;
let listener: ((e: PaddleEventData) => void) | null = null;

/** Paddle.js runs client-side only, for the overlay checkout. */
export function getPaddle(): Promise<Paddle | undefined> {
  if (!instance) {
    instance = initializePaddle({
      environment: process.env.NEXT_PUBLIC_PADDLE_ENV === "production" ? "production" : "sandbox",
      token: process.env.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN!,
      eventCallback: (e) => listener?.(e),
    });
  }
  return instance;
}

export const PRICES = {
  pro_monthly: process.env.NEXT_PUBLIC_PADDLE_PRICE_PRO_MONTHLY!,
  pro_yearly: process.env.NEXT_PUBLIC_PADDLE_PRICE_PRO_YEARLY!,
  agency_monthly: process.env.NEXT_PUBLIC_PADDLE_PRICE_AGENCY_MONTHLY!,
};
export type PriceKey = keyof typeof PRICES;

export async function openCheckout(opts: {
  price: PriceKey;
  email: string;
  userId: string;
  businessId?: string | null;
  scanId?: string | null;
  onEvent?: (e: PaddleEventData) => void;
}) {
  const paddle = await getPaddle();
  if (!paddle) throw new Error("Paddle didn't load");
  listener = opts.onEvent ?? null;
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? window.location.origin;
  paddle.Checkout.open({
    items: [{ priceId: PRICES[opts.price], quantity: 1 }],
    customer: { email: opts.email },
    customData: { user_id: opts.userId, business_id: opts.businessId ?? null, scan_id: opts.scanId ?? null },
    settings: {
      displayMode: "overlay",
      theme: "light",
      successUrl: opts.businessId ? `${site}/app/b/${opts.businessId}?paid=1` : `${site}/app?paid=1`,
    },
  });
}

/** Update the card on a subscription in Paddle's overlay, staying on our page. */
export async function openCardUpdate(transactionId: string, onEvent?: (e: PaddleEventData) => void) {
  const paddle = await getPaddle();
  if (!paddle) throw new Error("Paddle didn't load");
  listener = onEvent ?? null;
  paddle.Checkout.open({ transactionId, settings: { displayMode: "overlay", theme: "light" } });
}
