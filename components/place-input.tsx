"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { PlaceSuggestion } from "@/app/api/places/route";

/**
 * Free-text location field with city / region / country suggestions.
 * Typing anything is still allowed; a suggestion just fills in the full "City, State, Country".
 */
export function PlaceInput({
  value,
  onChange,
  className,
  placeholder = "City, country (optional)",
  ...rest
}: {
  value: string;
  onChange: (v: string) => void;
  className?: string;
  placeholder?: string;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "className" | "placeholder">) {
  const [places, setPlaces] = useState<PlaceSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const picked = useRef<string | null>(null);
  const listId = useId();

  useEffect(() => {
    const q = value.trim();
    if (q.length < 2 || q === picked.current) {
      setPlaces([]);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/places?q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
        const data = (await res.json()) as { places: PlaceSuggestion[] };
        setPlaces(data.places);
        setActive(-1);
      } catch {
        /* aborted or offline: keep free text */
      }
    }, 250);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [value]);

  function choose(p: PlaceSuggestion) {
    picked.current = p.label;
    onChange(p.label);
    setPlaces([]);
    setOpen(false);
  }

  const show = open && places.length > 0;
  return (
    <span className="relative flex min-w-0 flex-1">
      <input
        {...rest}
        className={className}
        placeholder={placeholder}
        value={value}
        role="combobox"
        aria-expanded={show}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={show && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        onChange={(e) => {
          picked.current = null;
          onChange(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (!show) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((i) => (i + 1) % places.length);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((i) => (i <= 0 ? places.length - 1 : i - 1));
          } else if (e.key === "Enter" && active >= 0) {
            e.preventDefault();
            choose(places[active]);
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
      />
      {show && (
        <ul id={listId} role="listbox" className="absolute left-[-12px] top-[calc(100%+14px)] z-30 m-0 w-[max(100%,300px)] list-none overflow-hidden rounded-2xl border border-line bg-white p-1.5 text-left shadow-[0_14px_36px_rgba(11,13,18,.14)]">
          {places.map((p, i) => (
            <li
              key={p.label}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault();
                choose(p);
              }}
              onMouseEnter={() => setActive(i)}
              className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 text-[15px] font-normal text-ink ${i === active ? "bg-tint" : ""}`}
            >
              <span className="truncate">{p.label}</span>
              <span className="mono flex-none text-[11px] uppercase text-faint">{p.kind}</span>
            </li>
          ))}
          <li aria-hidden className="px-3 pb-1 pt-1.5 text-[11px] text-faint">Places © OpenStreetMap</li>
        </ul>
      )}
    </span>
  );
}
