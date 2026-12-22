"use client";
import Link from "next/link";
import { useSyncExternalStore } from "react";

/**
 * Whether a session cookie is present, read in the browser. Lets public pages
 * stay static without loading the Supabase library just for the header link.
 * For display only: every action is checked again on the server.
 */
export function hasSessionCookie(): boolean {
  return /(?:^|;\s*)sb-[^=]+-auth-token(?:\.0)?=/.test(document.cookie);
}

const noSubscribe = () => () => {};

/** `ready` is false during server rendering and hydration, then the cookie decides. */
export function useSignedIn(): { ready: boolean; signedIn: boolean } {
  const v = useSyncExternalStore(noSubscribe, hasSessionCookie, () => null);
  return { ready: v !== null, signedIn: v === true };
}

/** "Sign in" or "My businesses" in the public header. */
export function AccountNavLink() {
  const { ready, signedIn } = useSignedIn();
  return (
    <Link
      href={signedIn ? "/app" : "/login"}
      className={`no-underline text-muted transition-opacity hover:text-ink ${ready ? "opacity-100" : "opacity-0"}`}
    >
      {signedIn ? "My businesses" : "Sign in"}
    </Link>
  );
}
