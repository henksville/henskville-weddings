"use server";
import { revalidatePath } from "next/cache";
import { q } from "@/lib/db";
import { can, currentAdmin } from "@/lib/auth";
import { requireFeature } from "@/lib/features";

export async function setThanked(id: string, thanked: boolean) {
  requireFeature("gifts");
  const me = await currentAdmin("full");
  if (!me || !can.managePayments(me.role)) throw new Error("Only Owners can update gifts.");
  await q("UPDATE gifts SET thanked=$2 WHERE id=$1", [id, !!thanked]);
  revalidatePath("/admin/gifts");
}
