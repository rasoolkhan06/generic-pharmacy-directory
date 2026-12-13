"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { serverClient } from "@/lib/supabase/server";

const Review = z.object({
  id: z.coerce.number().int().positive(),
  decision: z.enum(["approve", "reject"]),
  note: z.string().trim().max(500).optional(),
});

/** review_claim and review_suggestion check is_admin() inside the database, so a non-admin gets 42501 here. */
export async function reviewClaim(formData: FormData) {
  const { id, decision, note } = Review.parse({
    id: formData.get("id"),
    decision: formData.get("decision"),
    note: formData.get("note") || undefined,
  });
  const supabase = await serverClient();
  const { data, error } = await supabase.rpc("review_claim", { p_claim_id: id, p_approve: decision === "approve", p_note: note ?? null });
  if (error) throw new Error(`Review failed: ${error.message}`);
  await refreshStore(supabase, (data as { store_id: number }).store_id);
}

export async function reviewSuggestion(formData: FormData) {
  const { id, decision } = Review.parse({ id: formData.get("id"), decision: formData.get("decision") });
  const supabase = await serverClient();
  const { data, error } = await supabase.rpc("review_suggestion", { p_suggestion_id: id, p_approve: decision === "approve" });
  if (error) throw new Error(`Review failed: ${error.message}`);
  await refreshStore(supabase, (data as { store_id: number }).store_id);
}

async function refreshStore(supabase: Awaited<ReturnType<typeof serverClient>>, storeId: number) {
  const { data } = await supabase.from("stores").select("slug").eq("id", storeId).maybeSingle();
  if (data) updateTag(`store:${data.slug}`);
  refresh();
}
