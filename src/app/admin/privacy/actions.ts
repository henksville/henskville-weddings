"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { audit, currentAdmin } from "@/lib/auth";
import { clampDays } from "@/lib/retention-core";
import { eraseGuestData, saveRetention } from "@/lib/retention";
import { demoBlocked } from "@/lib/demo";

export type PrivacyState = { ok?: boolean; error?: string; message?: string } | undefined;

async function owner() {
  const me = await currentAdmin("full");
  if (!me) redirect("/admin/login");
  if (me.role !== "owner") throw new Error("Only the owner can change this.");
  return me;
}

/** The owner's choice: erase guest data automatically, and how long after guest access ends. Changing it restarts the 30-day notice. */
export async function saveRetentionRule(_: PrivacyState, fd: FormData): Promise<PrivacyState> {
  const me = await owner();
  const blocked = demoBlocked();
  if (blocked) return { error: blocked };
  const auto = fd.get("auto") === "on";
  const days = clampDays(fd.get("days"));
  await saveRetention({ auto, days, noticeAt: undefined }, me.email);
  await audit(me, auto ? "retention.rule_on" : "retention.rule_off", { days });
  revalidatePath("/admin/privacy");
  return { ok: true, message: auto ? "Saved. Guest data will be erased automatically, and you will get an email 30 days before." : "Saved. Nothing will be erased automatically." };
}

/** Erases guest data right now. The owner has to type ERASE. */
export async function eraseNow(_: PrivacyState, fd: FormData): Promise<PrivacyState> {
  const me = await owner();
  const blocked = demoBlocked();
  if (blocked) return { error: blocked };
  if (String(fd.get("confirm") || "").trim() !== "ERASE") return { error: "Type ERASE (capital letters) to confirm." };
  const before = await eraseGuestData(me);
  revalidatePath("/", "layout");
  return { ok: true, message: `Erased ${before.parties} guest ${before.parties === 1 ? "party" : "parties"}, ${before.messages} messages and the related records.` };
}
