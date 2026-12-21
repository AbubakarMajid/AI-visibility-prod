import "server-only";
import { Environment, Paddle } from "@paddle/paddle-node-sdk";
import { env } from "@/lib/env";

let client: Paddle | null = null;
export function paddle(): Paddle {
  if (!client) {
    client = new Paddle(env("PADDLE_API_KEY"), {
      environment: env("NEXT_PUBLIC_PADDLE_ENV") === "production" ? Environment.production : Environment.sandbox,
    });
  }
  return client;
}

export type PriceKey = "pro_monthly" | "pro_yearly" | "agency_monthly";
export type PriceInfo = { plan: "pro" | "agency"; interval: "month" | "year" };

export function priceMap(): Record<string, PriceInfo> {
  return {
    [env("NEXT_PUBLIC_PADDLE_PRICE_PRO_MONTHLY")]: { plan: "pro", interval: "month" },
    [env("NEXT_PUBLIC_PADDLE_PRICE_PRO_YEARLY")]: { plan: "pro", interval: "year" },
    [env("NEXT_PUBLIC_PADDLE_PRICE_AGENCY_MONTHLY")]: { plan: "agency", interval: "month" },
  };
}

export function priceIdFor(key: PriceKey): string {
  return {
    pro_monthly: env("NEXT_PUBLIC_PADDLE_PRICE_PRO_MONTHLY"),
    pro_yearly: env("NEXT_PUBLIC_PADDLE_PRICE_PRO_YEARLY"),
    agency_monthly: env("NEXT_PUBLIC_PADDLE_PRICE_AGENCY_MONTHLY"),
  }[key];
}
