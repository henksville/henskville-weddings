"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { q } from "@/lib/db";
import { audit, currentAdmin } from "@/lib/auth";
import { requireFeature } from "@/lib/features";

export async function setMailed(ids: string[], mailed: boolean) {
  requireFeature("cards");
  const me = await currentAdmin("full");
  if (!me) redirect("/admin/login");
  const clean = ids.filter((id) => /^[0-9a-f-]{36}$/i.test(id)).slice(0, 1000);
  if (!clean.length) return;
  await q(`UPDATE parties SET card_mailed_at=${mailed ? "now()" : "NULL"}, updated_at=now() WHERE id = ANY($1::uuid[])`, [clean]);
  await audit(me, mailed ? "cards.mailed" : "cards.unmailed", { count: clean.length });
  revalidatePath("/admin/cards");
  if (clean.length === 1) revalidatePath(`/admin/guests/${clean[0]}`);
}
