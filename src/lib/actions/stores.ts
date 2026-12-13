"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { serverClient } from "@/lib/supabase/server";
import type { FormState } from "./types";

/** Every action re-checks the session itself. RLS and column grants enforce the same rules in the database. */
async function signedIn(next: string) {
  const supabase = await serverClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) redirect(`/login?next=${encodeURIComponent(next)}`);
  return { supabase, userId: data.claims.sub as string };
}

const StoreRef = z.object({ storeId: z.coerce.number().int().positive(), slug: z.string().regex(/^[a-z0-9-]{1,40}$/) });

function storeRef(formData: FormData) {
  return StoreRef.parse({ storeId: formData.get("storeId"), slug: formData.get("slug") });
}

export async function claimStore(_prev: FormState, formData: FormData): Promise<FormState> {
  const { storeId, slug } = storeRef(formData);
  const message = String(formData.get("message") ?? "").trim();
  if (message.length < 10 || message.length > 1000) {
    return { ok: false, message: "Tell us in 10 to 1000 characters how you're connected to this store." };
  }
  const { supabase } = await signedIn(`/store/${slug}`);
  const { error } = await supabase.from("claims").insert({ store_id: storeId, message });
  if (error) {
    return {
      ok: false,
      message: error.code === "23505" ? "You already have a claim waiting for review on this store." : "We couldn't send your claim. Try again.",
    };
  }
  refresh();
  return { ok: true, message: "Claim sent. We'll review it, and you'll see the result under Account." };
}

const Suggestion = z.discriminatedUnion("field", [
  z.object({ field: z.literal("phone"), value: z.string().trim().regex(/^[0-9+ -]{6,20}$/, "Phone numbers use digits, spaces, + and - only.") }),
  z.object({ field: z.literal("opening_hours"), value: z.string().trim().min(1).max(200, "Keep opening hours under 200 characters.") }),
  z.object({ field: z.literal("notes"), value: z.string().trim().min(1).max(500, "Keep notes under 500 characters.") }),
]);

export async function suggestEdit(_prev: FormState, formData: FormData): Promise<FormState> {
  const { storeId, slug } = storeRef(formData);
  const parsed = Suggestion.safeParse({ field: formData.get("field"), value: formData.get("value") });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  const { supabase } = await signedIn(`/store/${slug}`);
  const { error } = await supabase.from("edit_suggestions").insert({ store_id: storeId, ...parsed.data });
  if (error) return { ok: false, message: "We couldn't send your suggestion. Try again." };
  return { ok: true, message: "Thanks. An admin will check it before it appears." };
}

const Details = z.object({
  phone: z
    .string()
    .trim()
    .regex(/^([0-9+ -]{6,20})?$/, "Phone numbers use digits, spaces, + and - only (6 to 20 characters)."),
  opening_hours: z.string().trim().max(200, "Keep opening hours under 200 characters."),
  notes: z.string().trim().max(500, "Keep notes under 500 characters."),
});

export async function saveDetails(_prev: FormState, formData: FormData): Promise<FormState> {
  const { storeId, slug } = storeRef(formData);
  const parsed = Details.safeParse({
    phone: formData.get("phone") ?? "",
    opening_hours: formData.get("opening_hours") ?? "",
    notes: formData.get("notes") ?? "",
  });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  const values = {
    phone: parsed.data.phone || null,
    opening_hours: parsed.data.opening_hours || null,
    notes: parsed.data.notes || null,
  };

  const { supabase } = await signedIn(`/store/${slug}`);
  // Update first; insert only if the store has no details row yet. (An upsert would try to write
  // store_id on conflict, which the column grants don't allow.)
  const { data: updated, error } = await supabase.from("store_details").update(values).eq("store_id", storeId).select("store_id");
  if (error) return { ok: false, message: "We couldn't save these details. Try again." };
  if (updated.length === 0) {
    const { error: insertError } = await supabase.from("store_details").insert({ store_id: storeId, ...values });
    if (insertError) {
      return {
        ok: false,
        message: insertError.code === "42501" ? "Only the approved owner of this store can change its details." : "We couldn't save these details. Try again.",
      };
    }
  }
  updateTag(`store:${slug}`);
  return { ok: true, message: "Saved. The store page shows your changes now." };
}
