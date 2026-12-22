import "server-only";
import { z } from "zod";

/**
 * Server env, validated lazily so a missing key only fails the feature that
 * needs it (e.g. Resend missing doesn't break the free check).
 */
const schema = z.object({
  NEXT_PUBLIC_SITE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  OPENAI_API_KEY: z.string().min(1),
  OPENAI_ANSWER_MODEL: z.string().min(1),
  OPENAI_EXTRACT_MODEL: z.string().min(1),
  OPENAI_QUESTION_MODEL: z.string().min(1),
  GEMINI_API_KEY: z.string().min(1),
  GOOGLE_CLOUD_PROJECT: z.string().default(""),
  GOOGLE_CLOUD_LOCATION: z.string().default("global"),
  GOOGLE_VERTEX_CREDENTIALS: z.string().default(""),
  GEMINI_MODEL: z.string().min(1),
  ENABLED_ENGINES: z.string().default("chatgpt,gemini"),
  NEXT_PUBLIC_PADDLE_ENV: z.enum(["sandbox", "production"]).default("sandbox"),
  PADDLE_API_KEY: z.string().min(1),
  PADDLE_WEBHOOK_SECRET: z.string().min(1),
  NEXT_PUBLIC_PADDLE_PRICE_PRO_MONTHLY: z.string().min(1),
  NEXT_PUBLIC_PADDLE_PRICE_PRO_YEARLY: z.string().min(1),
  NEXT_PUBLIC_PADDLE_PRICE_AGENCY_MONTHLY: z.string().min(1),
  RESEND_API_KEY: z.string().min(1),
  ALERTS_FROM_EMAIL: z.string().min(1),
  CRON_SECRET: z.string().min(16),
  MAX_ENGINE_CALLS_PER_DAY: z.coerce.number().int().positive().default(600),
  ADMIN_EMAILS: z.string().default(""),
  /** "off" skips the AI result cache; the eval suite sets it so every run calls the models. */
  LLM_CACHE: z.enum(["on", "off"]).default("on"),
});

type Env = z.infer<typeof schema>;

export function env<K extends keyof Env>(key: K): Env[K] {
  const parsed = schema.shape[key].safeParse(process.env[key]);
  if (!parsed.success) {
    throw new Error(`Missing or invalid env var ${key}`);
  }
  return parsed.data as Env[K];
}

export function adminEmails(): string[] {
  return env("ADMIN_EMAILS")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

export function isAdmin(email: string | null | undefined): boolean {
  return !!email && adminEmails().includes(email.toLowerCase());
}
