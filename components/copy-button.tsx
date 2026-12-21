"use client";
import { useState } from "react";

export function CopyButton({ text, label = "Copy", className = "btn btn-sm", openUrl, onCopied }: { text: string; label?: string; className?: string; openUrl?: string | null; onCopied?: () => void }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
        } catch {
          /* clipboard blocked; still open the link */
        }
        setDone(true);
        onCopied?.();
        setTimeout(() => setDone(false), 1800);
        if (openUrl) window.open(openUrl, "_blank", "noopener,noreferrer");
      }}
    >
      {done ? "Copied" : label}
    </button>
  );
}
