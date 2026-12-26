import "server-only";
import { q, one } from "./db";
import { audit, type Admin } from "./auth";
import { sendEmail } from "./email";
import { getSettings, siteUrl } from "./settings";
import { accessEndsAt } from "./guests";
import { demoMode } from "./demo";
import { cleanRetention, eraseDueMs, retentionNoticeEmail, retentionPhase, NOTICE_DAYS, type RetentionState } from "./retention-core";

// Guest data retention (Admin > Data & privacy). The rules are in retention-core.ts.

export async function getRetention(): Promise<RetentionState> {
  const row = await one<{ data: unknown }>("SELECT data FROM site_content WHERE key='retention'");
  return cleanRetention(row?.data);
}

export async function saveRetention(patch: Partial<RetentionState>, by: string) {
  const next = { ...(await getRetention()), ...patch };
  await q(`INSERT INTO site_content (key, data, updated_by, updated_at) VALUES ('retention', $1, $2, now())
           ON CONFLICT (key) DO UPDATE SET data=EXCLUDED.data, updated_by=EXCLUDED.updated_by, updated_at=now()`, [JSON.stringify(next), by]);
}

/** How much personal data is held right now (shown on the page, and recorded when it is erased). */
export async function dataCounts() {
  const n = async (sql: string) => (await one<{ n: number }>(sql))?.n ?? 0;
  return {
    parties: await n("SELECT count(*)::int AS n FROM parties"),
    people: await n("SELECT count(*)::int AS n FROM party_members"),
    messages: await n("SELECT count(*)::int AS n FROM messages"),
    checkins: await n("SELECT count(*)::int AS n FROM checkins"),
    gifts: await n("SELECT count(*)::int AS n FROM gifts WHERE from_label IS NOT NULL OR note IS NOT NULL OR payer_email IS NOT NULL"),
    photos: await n("SELECT count(*)::int AS n FROM guest_uploads"),
    logRows: await n("SELECT count(*)::int AS n FROM audit_log WHERE ip IS NOT NULL"),
  };
}

/** Everything held about guests, as one JSON file the owner can keep or hand to a guest who asks. Passwords are left out. */
export async function exportAllData() {
  const parties = await q(`SELECT p.id, p.label, p.status, p.email, p.phone, p.sms_ok, p.sms_agreed_at, p.sms_wording, p.address, p.relationship, p.admin_notes, p.guest_note,
      p.ceremony, p.card_wanted, p.card_mailed_at, p.rsvp_at, p.rsvp_by, p.rsvp_due, p.created_at,
      (SELECT json_agg(json_build_object('title', title, 'first_name', first_name, 'last_name', last_name, 'meal_choices', menu) ORDER BY position) FROM party_members WHERE party_id=p.id) AS people
      FROM parties p ORDER BY p.created_at`);
  const messages = await q("SELECT party_id, channel, kind, status, to_addr, error, created_at, sent_at FROM messages ORDER BY created_at");
  const gifts = await q("SELECT from_label, payer_email, amount_cents, note, status, test_mode, created_at, paid_at FROM gifts ORDER BY created_at");
  const checkins = await q("SELECT c.party_id, m.first_name, m.last_name, c.event_id, c.checked_in_at FROM checkins c JOIN party_members m ON m.id=c.member_id ORDER BY c.checked_in_at");
  const photos = await q("SELECT from_label, pathname, content_type, size, caption, status, created_at FROM guest_uploads ORDER BY created_at");
  return { exported_at: new Date().toISOString(), note: "Guest passwords are not included.", parties, messages, gifts, checkins, photos };
}

/**
 * Erases guest personal data. Safe to run again: every step only removes or blanks. Photos and gift amounts stay.
 * Returns what was held before, for the activity log.
 */
export async function eraseGuestData(me: Pick<Admin, "id" | "email"> | null) {
  const by = me?.email ?? "system";
  const before = await dataCounts();
  await q("UPDATE gifts SET from_label=NULL, note=NULL, payer_email=NULL, party_id=NULL");
  await q("UPDATE guest_uploads SET from_label=NULL, party_id=NULL");
  await q("DELETE FROM messages");
  await q("DELETE FROM guest_sessions");
  await q("DELETE FROM guest_previews");
  await q("DELETE FROM guest_attempts");
  await q("DELETE FROM parties"); // takes their people and QR check-ins with them
  await q("DELETE FROM admin_login_codes WHERE used OR expires_at < now()");
  // The activity log keeps what an admin did, but loses guest names and every IP address.
  await q("UPDATE audit_log SET detail='{}'::jsonb WHERE action LIKE 'guest.%' OR action LIKE 'guests.%' OR action LIKE 'cards.%' OR action LIKE 'checkin.%' OR action LIKE 'messages.%' OR action LIKE 'notify.%' OR action LIKE 'uploads.%'");
  await q("UPDATE audit_log SET ip=NULL");
  await saveRetention({ erasedAt: Date.now() }, by);
  await audit(me, "retention.erased", { ...before, by });
  return before;
}

/** Where the erase rule stands right now (a helper so pages do not read the clock while rendering). */
export const phaseNow = (accessEndsMs: number, st: RetentionState) => retentionPhase(Date.now(), accessEndsMs, st);

/** Run by the scheduler. Emails the owners 30 days ahead, then erases on the date. Does nothing unless switched on. */
export async function retentionStep() {
  if (demoMode()) return "off"; // demos never erase or email
  try {
    const st = await getRetention();
    const settings = await getSettings();
    const accessEnds = (await accessEndsAt()).getTime();
    const phase = retentionPhase(Date.now(), accessEnds, st);
    if (phase === "notice_due") {
      const owners = await q<{ email: string }>("SELECT email FROM admins WHERE role='owner' AND NOT disabled");
      const mail = retentionNoticeEmail(eraseDueMs(accessEnds, st.days), await siteUrl(), settings.couple.names);
      let sent = 0;
      for (const [i, o] of owners.entries()) {
        if (i) await new Promise((r) => setTimeout(r, 600));
        try { await sendEmail({ to: o.email, ...mail }); sent++; } catch (e) { console.error("[retention] notice failed", (e as Error).message); }
      }
      if (sent) { await saveRetention({ noticeAt: Date.now() }, "system"); await audit(null, "retention.notice_sent", { owners: sent, days: NOTICE_DAYS }); }
      return phase;
    }
    if (phase === "erase_due") { await eraseGuestData(null); return phase; }
    return phase;
  } catch (e) {
    console.error("[retention]", (e as Error).message);
    return "error";
  }
}
