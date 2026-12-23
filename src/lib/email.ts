import "server-only";
import { getSettings } from "./settings";
import { paperColors, type Settings } from "./settings-core";

type Mail = { to: string; subject: string; text: string; html: string; /** Files to attach; give content_id to show one inline in the html as cid:<content_id>. content is base64. */ attachments?: { filename: string; content: string; content_id?: string }[] };

/** Sends through Resend. In local development without a key, prints the email to the terminal instead. */
export async function sendEmail(m: Mail): Promise<string> {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) {
    if (process.env.NODE_ENV === "production") throw new Error("RESEND_API_KEY is not set.");
    console.log(`\n[dev email] to ${m.to}\nSubject: ${m.subject}\n${m.text}\n`);
    return `dev-${Date.now()}`;
  }
  const s = await getSettings();
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      // EMAIL_FROM is the shared sending address (e.g. invitations@send.henskville.com); the couple's name is shown.
      from: process.env.EMAIL_FROM_ADDRESS ? `${s.couple.names} <${process.env.EMAIL_FROM_ADDRESS}>` : process.env.EMAIL_FROM || `${s.couple.names} <${s.contactEmail}>`,
      reply_to: process.env.EMAIL_REPLY_TO || s.contactEmail,
      to: [m.to],
      subject: m.subject,
      text: m.text,
      html: m.html,
      ...(m.attachments?.length ? { attachments: m.attachments } : {}),
    }),
  });
  if (!res.ok) {
    // Resend explains the problem (bad key, unverified domain, invalid sender). Log it; it holds no secrets.
    const reason = (await res.text().catch(() => "")).slice(0, 300);
    console.error(`[email] Resend refused (${res.status}): ${reason}`);
    throw new Error(`Email could not be sent (${res.status}).`);
  }
  return ((await res.json().catch(() => ({}))) as { id?: string }).id ?? "";
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

export function frame(s: Settings, title: string, bodyHtml: string): string {
  const c = paperColors(s.theme.colors);
  return `<div style="background:${c.bg};padding:32px 16px;font-family:Georgia,serif;color:${c.ink}">
  <div style="max-width:480px;margin:0 auto;background:#fff;border:1px solid ${c.line};border-top:3px solid ${c.highlight};padding:28px">
    <div style="letter-spacing:.3em;color:${c.accent};text-align:center">${esc(s.couple.monogram)}</div>
    <h1 style="font-weight:400;font-size:22px;text-align:center;margin:12px 0 20px">${esc(title)}</h1>
    ${bodyHtml}
    <p style="color:${c.muted};font-size:13px;margin-top:28px">${esc(s.couple.names)} &middot; ${esc(s.domain)}</p>
  </div></div>`;
}

export const loginCodeEmail = (s: Settings, code: string) => ({
  subject: `Your sign-in code: ${code}`,
  text: `Your sign-in code for the ${s.couple.names} admin panel is ${code}. It expires in 10 minutes. If you did not try to sign in, you can ignore this email.`,
  html: frame(s, "Your sign-in code", `<p style="font-size:34px;letter-spacing:.3em;text-align:center;margin:8px 0 16px"><b>${code}</b></p>
    <p>Enter this code to sign in to the admin panel. It expires in 10 minutes.</p>
    <p style="color:${paperColors(s.theme.colors).muted}">If you did not try to sign in, you can ignore this email.</p>`),
});

export const inviteEmail = (s: Settings, url: string, role: string, by: string) => ({
  subject: `You have been added as a wedding website ${role}`,
  text: `${by} added you as ${role} on the ${s.couple.names} wedding website. Sign in at ${url}/admin with this email address. You will set up two-step sign-in the first time.`,
  html: frame(s, "You have been added as an admin", `<p>${esc(by)} added you as <b>${esc(role)}</b> on the ${esc(s.couple.names)} wedding website.</p>
    <p>Sign in at <a href="${url}/admin" style="color:${paperColors(s.theme.colors).highlight}">${esc(url.replace(/^https?:\/\//, ""))}/admin</a> with this email address. The first time, you will set up two-step sign-in with an authenticator app.</p>`),
});
