"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { q } from "@/lib/db";
import { audit, currentAdmin } from "@/lib/auth";
import { noticeRole, readPrefs } from "@/lib/notify-core";
import { demoMode } from "@/lib/demo";

/** Saves the signed-in admin's own notification choices. Nobody can change another admin's. */
export async function saveNotifications(fd: FormData) {
  const me = await currentAdmin("full");
  if (!me) redirect("/admin/login");
  if (!noticeRole(me.role) || demoMode()) redirect("/admin/notifications");
  await q("UPDATE admins SET notify=$2::jsonb WHERE id=$1", [me.id, JSON.stringify(readPrefs((n) => fd.get(n)))]);
  await audit(me, "admin.notifications_saved");
  revalidatePath("/admin/notifications");
  redirect("/admin/notifications?saved=1");
}
