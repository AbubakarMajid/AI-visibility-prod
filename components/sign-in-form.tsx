"use client";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

/** Magic link or Google; both come back through /auth/callback?next=… */
export function SignInForm({ next, cta = "Email me a sign-in link" }: { next: string; cta?: string }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  // Back to the address the person is on (localhost, a preview or the live site); Supabase only allows listed redirect URLs.
  const redirectTo = () => `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;

  async function sendLink(e?: React.FormEvent) {
    e?.preventDefault();
    setState("sending");
    const { error } = await supabaseBrowser().auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: redirectTo() } });
    if (error) {
      setState("error");
      setMessage(error.message.includes("rate") ? "Too many links sent. Wait a minute and try again." : error.message);
    } else setState("sent");
  }

  const [googleBusy, setGoogleBusy] = useState(false);
  async function google() {
    setGoogleBusy(true);
    setMessage(null);
    const unavailable = () => {
      setGoogleBusy(false);
      setState("error");
      setMessage("Google sign-in isn't available right now. Enter your email above and we'll send you a sign-in link instead.");
    };
    // Supabase redirects even when the Google provider is off, landing on a raw JSON error. Check first.
    try {
      const base = process.env.NEXT_PUBLIC_SUPABASE_URL!;
      const res = await fetch(`${base}/auth/v1/settings`, { headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! } });
      const settings = (await res.json()) as { external?: { google?: boolean } };
      if (!settings.external?.google) return unavailable();
    } catch {
      /* can't tell: let Supabase try */
    }
    const { error } = await supabaseBrowser().auth.signInWithOAuth({ provider: "google", options: { redirectTo: redirectTo() } });
    if (error) unavailable();
  }

  if (state === "sent") {
    return (
      <div className="flex flex-col gap-2">
        <h3 className="m-0 text-[22px] font-semibold tracking-[-.02em]">Check your inbox</h3>
        <p className="m-0 text-[15px] leading-relaxed text-[#3A3F4B]">
          We sent a sign-in link to <strong>{email}</strong>. It works for an hour and brings you back here.
        </p>
        <p className="m-0 text-sm">
          <button type="button" className="text-blue underline" onClick={() => sendLink()}>Resend</button> ·{" "}
          <button type="button" className="text-blue underline" onClick={() => setState("idle")}>Use a different email</button>
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={sendLink} className="flex flex-col gap-3">
      <label htmlFor="email" className="text-sm font-semibold">Email</label>
      <input id="email" type="email" required className="input !rounded-xl" placeholder="you@yourbusiness.com" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
      <button className="btn btn-primary w-full" disabled={state === "sending"}>{state === "sending" ? "Sending…" : cta}</button>
      {state === "error" && <p role="alert" className="m-0 text-sm text-ink">{message}</p>}
      <div className="flex items-center gap-3 text-xs text-faint"><span className="h-px flex-1 bg-rule" />or<span className="h-px flex-1 bg-rule" /></div>
      <button type="button" className="btn w-full" onClick={google} disabled={googleBusy}>{googleBusy ? "Opening Google…" : "Continue with Google"}</button>
    </form>
  );
}
