"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { q, one } from "@/lib/db";
import { audit, currentAdmin } from "@/lib/auth";
import { deleteStored } from "@/lib/uploads";
import { requireFeature } from "@/lib/features";
import { demoBlocked } from "@/lib/demo";

async function staff() {
  const me = await currentAdmin("full");
  if (!me) redirect("/admin/login");
  return me;
}

export async function setUploadStatus(ids: string[], status: "approved" | "hidden" | "review") {
  requireFeature("uploads");
  const me = await staff();
  if (!["approved", "hidden", "review"].includes(status)) return;
  const list = ids.filter((x) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 500);
  for (const id of list) await q("UPDATE guest_uploads SET status=$2, reviewed_by=$3 WHERE id=$1", [id, status, me.email]);
  await audit(me, `uploads.${status}`, { count: list.length });
  revalidatePath("/admin/uploads"); revalidatePath("/share");
}

export async function deleteUpload(id: string) {
  if (demoBlocked()) return;
  requireFeature("uploads");
  const me = await staff();
  const u = await one<{ pathname: string; from_label: string | null }>("DELETE FROM guest_uploads WHERE id=$1 RETURNING pathname, from_label", [id]);
  if (u) { await deleteStored(u.pathname).catch(() => {}); await audit(me, "uploads.deleted", { party: u.from_label ?? "" }); }
  revalidatePath("/admin/uploads"); revalidatePath("/share");
}
