"use client";

import Form from "next/form";
import { useRef, useState } from "react";

const EMPTY = ["", "", "", "", "", ""];

/** Six boxes, like the PIN field on an Indian postal form. Paste or type; it moves along by itself. */
export function PinSearch({ initial = "" }: { initial?: string }) {
  const [digits, setDigits] = useState(() =>
    /^\d{6}$/.test(initial) ? initial.split("") : EMPTY,
  );
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const pin = digits.join("");
  const complete = /^[1-9]\d{5}$/.test(pin);

  function fill(from: number, text: string) {
    const incoming = text.replace(/\D/g, "").slice(0, 6 - from).split("");
    if (incoming.length === 0) return;
    setDigits((d) => {
      const next = [...d];
      incoming.forEach((ch, i) => (next[from + i] = ch));
      return next;
    });
    refs.current[Math.min(from + incoming.length, 5)]?.focus();
  }

  return (
    <Form action="/search" className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <fieldset>
        <legend className="mb-2 text-sm font-semibold tracking-wide text-ink-2 uppercase">PIN code</legend>
        <div className="flex gap-1.5 sm:gap-2">
          {digits.map((digit, i) => (
            <input
              key={i}
              ref={(el) => {
                refs.current[i] = el;
              }}
              value={digit}
              inputMode="numeric"
              autoComplete={i === 0 ? "postal-code" : "off"}
              aria-label={`PIN digit ${i + 1} of 6`}
              maxLength={6}
              onChange={(e) => {
                let v = e.target.value.replace(/\D/g, "");
                if (v === "") {
                  setDigits((d) => d.map((x, j) => (j === i ? "" : x)));
                  return;
                }
                // Typed over an existing digit without selecting it: keep only the new keystroke.
                if (digit && v.length === 2) v = v.startsWith(digit) ? v.slice(1) : v.slice(0, 1);
                // Anything longer is autofill or a paste-like entry: spread it across the boxes.
                fill(i, v);
              }}
              onPaste={(e) => {
                e.preventDefault();
                fill(0, e.clipboardData.getData("text"));
              }}
              onKeyDown={(e) => {
                if (e.key === "Backspace" && !digit && i > 0) refs.current[i - 1]?.focus();
                if (e.key === "ArrowLeft" && i > 0) refs.current[i - 1]?.focus();
                if (e.key === "ArrowRight" && i < 5) refs.current[i + 1]?.focus();
              }}
              onFocus={(e) => e.target.select()}
              className={`h-14 w-11 rounded-lg border-2 bg-card text-center font-mono text-2xl font-medium transition-colors focus:border-green focus:outline-none sm:h-16 sm:w-13 ${
                i === 3 ? "ml-2 sm:ml-3" : ""
              } ${digit ? "border-ink" : "border-rule border-dashed"}`}
            />
          ))}
        </div>
      </fieldset>
      <input type="hidden" name="q" value={pin} />
      <button type="submit" disabled={!complete} className="btn btn-primary h-14 disabled:opacity-40 sm:h-16">
        Find stores
      </button>
    </Form>
  );
}

export function AreaSearch({ initial = "" }: { initial?: string }) {
  return (
    <Form action="/search" role="search" className="flex gap-2">
      <label htmlFor="area-q" className="sr-only">
        Area, district or store code
      </label>
      <input
        id="area-q"
        name="q"
        defaultValue={initial}
        minLength={2}
        maxLength={80}
        required
        placeholder="Area, district or store code"
        className="field"
      />
      <button type="submit" className="btn btn-ghost shrink-0">
        Search
      </button>
    </Form>
  );
}
