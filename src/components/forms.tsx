"use client";

import { useActionState, useState } from "react";
import { claimStore, saveDetails, suggestEdit } from "@/lib/actions/stores";
import type { FormState } from "@/lib/actions/types";
import type { StoreDetails } from "@/lib/data";

export function Notice({ state }: { state: FormState }) {
  if (!state) return null;
  return (
    <p
      role={state.ok ? "status" : "alert"}
      className={`rounded-lg px-3 py-2 text-[15px] ${state.ok ? "bg-green-soft text-green-dark" : "bg-[#fde8e6] text-danger"}`}
    >
      {state.message}
    </p>
  );
}

function StoreFields({ storeId, slug }: { storeId: number; slug: string }) {
  return (
    <>
      <input type="hidden" name="storeId" value={storeId} />
      <input type="hidden" name="slug" value={slug} />
    </>
  );
}

export function ClaimForm({ storeId, slug }: { storeId: number; slug: string }) {
  const [state, action, pending] = useActionState(claimStore, null);
  if (state?.ok) return <Notice state={state} />;
  return (
    <form action={action} className="space-y-3">
      <StoreFields storeId={storeId} slug={slug} />
      <label htmlFor="claim-message" className="block font-medium">
        How are you connected to this store?
      </label>
      <textarea
        id="claim-message"
        name="message"
        required
        minLength={10}
        maxLength={1000}
        rows={3}
        placeholder="e.g. I'm the licensee. Our drug licence number is …"
        className="field"
      />
      <Notice state={state} />
      <button type="submit" disabled={pending} className="btn btn-primary">
        {pending ? "Sending…" : "Send claim for review"}
      </button>
    </form>
  );
}

const FIELD_LABELS = { phone: "Phone number", opening_hours: "Opening hours", notes: "Something else" } as const;

export function SuggestForm({ storeId, slug }: { storeId: number; slug: string }) {
  const [state, action, pending] = useActionState(suggestEdit, null);
  const [field, setField] = useState<keyof typeof FIELD_LABELS>("opening_hours");
  if (state?.ok) return <Notice state={state} />;
  return (
    <form action={action} className="space-y-3">
      <StoreFields storeId={storeId} slug={slug} />
      <fieldset>
        <legend className="mb-2 font-medium">What should change?</legend>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(FIELD_LABELS) as (keyof typeof FIELD_LABELS)[]).map((f) => (
            <label
              key={f}
              className="cursor-pointer rounded-full border border-rule px-3 py-1.5 text-[15px] has-checked:border-green has-checked:bg-green-soft"
            >
              <input type="radio" name="field" value={f} checked={field === f} onChange={() => setField(f)} className="sr-only" />
              {FIELD_LABELS[f]}
            </label>
          ))}
        </div>
      </fieldset>
      <label htmlFor="suggest-value" className="sr-only">
        Correct value
      </label>
      <input
        id="suggest-value"
        name="value"
        required
        maxLength={field === "notes" ? 500 : field === "phone" ? 20 : 200}
        inputMode={field === "phone" ? "tel" : "text"}
        placeholder={field === "phone" ? "e.g. 080 2345 6789" : field === "opening_hours" ? "e.g. Mon–Sat 9 am – 9 pm" : "What's wrong or missing?"}
        className="field"
      />
      <Notice state={state} />
      <button type="submit" disabled={pending} className="btn btn-ghost">
        {pending ? "Sending…" : "Suggest this change"}
      </button>
    </form>
  );
}

export function DetailsForm({ storeId, slug, details }: { storeId: number; slug: string; details: StoreDetails | null }) {
  const [state, action, pending] = useActionState(saveDetails, null);
  return (
    <form action={action} className="space-y-4">
      <StoreFields storeId={storeId} slug={slug} />
      <div>
        <label htmlFor={`phone-${storeId}`} className="mb-1 block font-medium">
          Business phone
        </label>
        <input
          id={`phone-${storeId}`}
          name="phone"
          inputMode="tel"
          maxLength={20}
          defaultValue={details?.phone ?? ""}
          placeholder="e.g. 080 2345 6789"
          className="field"
        />
        <p className="mt-1 text-sm text-ink-3">Shown publicly. Use the store&apos;s number, not a personal one.</p>
      </div>
      <div>
        <label htmlFor={`hours-${storeId}`} className="mb-1 block font-medium">
          Opening hours
        </label>
        <input
          id={`hours-${storeId}`}
          name="opening_hours"
          maxLength={200}
          defaultValue={details?.opening_hours ?? ""}
          placeholder="e.g. Mon–Sat 9 am – 9 pm, Sun closed"
          className="field"
        />
      </div>
      <div>
        <label htmlFor={`notes-${storeId}`} className="mb-1 block font-medium">
          Notes for customers
        </label>
        <textarea
          id={`notes-${storeId}`}
          name="notes"
          maxLength={500}
          rows={3}
          defaultValue={details?.notes ?? ""}
          placeholder="e.g. Next to the bus stand. Wheelchair ramp at the side entrance."
          className="field"
        />
      </div>
      <Notice state={state} />
      <button type="submit" disabled={pending} className="btn btn-primary">
        {pending ? "Saving…" : "Save details"}
      </button>
    </form>
  );
}
