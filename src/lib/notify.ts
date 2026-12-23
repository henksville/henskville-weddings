import "server-only";
import { after } from "next/server";
import { q } from "./db";
import { audit } from "./auth";
import { demoMode } from "./demo";
import { sendEmail } from "./email";
import { getSettings, siteUrl } from "./settings";
import { paperColors } from "./settings-core";
import { noticeEmail, wantsNotice, type NoticeData, type NoticeKind } from "./notify-core";

/**
 * Emails the owners and admins of this site who have this kind of notice on (never the platform team, never
 * planners). Runs after the guest's page has been sent, one admin at a time (the email service allows only a few
 * a second), and never throws: a reply or a gift is never lost over an email. Failures go to the audit log.
 */
export function notifyAdmins(kind: NoticeKind, data: NoticeData, adminPath = "/admin/guests") {
  if (demoMode()) return; // demos never send anything
  const run = async () => {
    try {
      const admins = (await q<{ email: string; role: string; disabled: boolean; notify: unknown }>("SELECT email, role, disabled, notify FROM admins WHERE role IN ('owner','admin') AND NOT disabled"))
        .filter((a) => wantsNotice(a, kind));
      if (!admins.length) return;
      const st = await getSettings();
      const base = await siteUrl();
      const brand = { names: st.couple.names, monogram: st.couple.monogram, colors: paperColors(st.theme.colors) };
      const mail = noticeEmail(kind, data, brand, { admin: `${base}${adminPath}`, settings: `${base}/admin/notifications` });
      for (const [i, a] of admins.entries()) {
        if (i) await new Promise((r) => setTimeout(r, 600));
        try { await sendEmail({ to: a.email, ...mail }); }
        catch (e) { await audit(null, "notify.failed", { kind, to: a.email, error: (e as Error).message.slice(0, 200) }); }
      }
    } catch (e) { console.error("[notify]", e); }
  };
  try { after(run); } catch { void run(); } // outside a request (scripts, tests) just run it
}
