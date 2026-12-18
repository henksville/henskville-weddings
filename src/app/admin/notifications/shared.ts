// Shared by the Audit Activity and Message Activity pages (src/app/admin/notifications/audit, /messages).
import { TZ } from "@/lib/tz";

export const when = (d: string | null) =>
  d ? new Date(d).toLocaleString("en-US", { timeZone: TZ, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "";

export const STATUS: Record<string, string> = { queued: "Waiting", sending: "Sending", sent: "Sent", failed: "Failed", skipped: "Skipped", cancelled: "Cancelled" };

export type AuditRow = { id: string; admin_email: string | null; action: string; detail: Record<string, string> | null; ip: string | null; created_at: string };
export const ACTION_LABEL: Record<string, string> = {
  "login.success": "Signed in", "login.demo": "Signed in to the demo", "login.code_sent": "Requested a sign-in code", "login.code_ok": "Entered a correct email code",
  "login.code_wrong": "Entered a wrong email code", "login.mfa_wrong": "Entered a wrong two-step code",
  "login.unknown_email": "Sign-in attempt from an unknown email", "login.rate_limited": "Blocked: too many code requests",
  "mfa.enrolled": "Set up two-step sign-in", "mfa.recovery_codes_created": "Created recovery codes", logout: "Signed out", "admin.added": "Added an admin",
  "admin.removed": "Removed an admin", "admin.role_changed": "Changed a role", "admin.two_step_reset": "Reset someone's two-step sign-in",
  "guests.imported": "Imported guests", "guests.exported": "Downloaded the guest list with passwords", "guest.added": "Added a party",
  "guest.updated": "Edited a party", "guest.deleted": "Deleted a party", "guest.password_viewed": "Viewed a guest password",
  "guest.password_changed": "Changed a guest password", "guest.previewed": "Previewed the guest site", "guest.title_changed": "Changed a title", "titles.added": "Added a title to the list", "titles.removed": "Removed a title from the list", "guest.deadline_changed": "Changed a reply-by date", "reminders.auto_on": "Turned automatic reminders on", "reminders.auto_off": "Turned automatic reminders off", "guests.ceremony_added": "Invited guests to the ceremony", "guests.ceremony_removed": "Removed guests from the ceremony", "guest.rsvp_reset": "Reopened an RSVP",
  "content.saved": "Edited the site content", "settings.saved": "Edited the settings", "messages.queued": "Queued invitations", "messages.sent_now": "Sent the next batch",
  "messages.cancelled": "Cancelled waiting messages", "uploads.approved": "Approved guest photos", "uploads.hidden": "Hid guest photos", "uploads.review": "Moved photos back to review", "uploads.deleted": "Deleted a guest photo",
  "cards.downloaded": "Downloaded invitation cards", "cards.downloaded_pw": "Downloaded invitation cards with passwords", "cards.mailed": "Marked cards as mailed", "cards.unmailed": "Marked cards as not mailed", "cards.mailing_list": "Downloaded the card mailing list",
  "sending.hourly_rate": "Changed the sending rate", "sending.daily_cap": "Changed the daily email cap",
};
