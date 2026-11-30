import "server-only";

export const smsReady = () =>
  !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_API_KEY_SID && process.env.TWILIO_API_KEY_SECRET && process.env.TWILIO_MESSAGING_SERVICE_SID);

export type SmsResult = { ok: true; id: string } | { ok: false; error: string; optedOut?: boolean; permanent?: boolean };

/** Sends one text through Twilio's Messaging Service. In local development without Twilio, prints it instead. */
export async function sendSms(to: string, body: string): Promise<SmsResult> {
  if (!smsReady()) {
    if (process.env.NODE_ENV === "production") return { ok: false, error: "Twilio is not connected yet." };
    console.log(`\n[dev sms] to ${to}\n${body}\n`);
    return { ok: true, id: `dev-${Date.now()}` };
  }
  const sid = process.env.TWILIO_ACCOUNT_SID!.trim();
  const auth = Buffer.from(`${process.env.TWILIO_API_KEY_SID!.trim()}:${process.env.TWILIO_API_KEY_SECRET!.trim()}`).toString("base64");
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ To: to, MessagingServiceSid: process.env.TWILIO_MESSAGING_SERVICE_SID!.trim(), Body: body }),
  });
  const data = (await res.json().catch(() => ({}))) as { sid?: string; code?: number; message?: string };
  if (res.ok && data.sid) return { ok: true, id: data.sid };
  // 21610: the person replied STOP. 21211/21614: not a valid mobile number. These will not succeed on retry.
  const code = data.code ?? res.status;
  return {
    ok: false, error: `Twilio ${code}: ${data.message ?? "send failed"}`.slice(0, 300),
    optedOut: code === 21610, permanent: [21610, 21211, 21614, 21408, 21612].includes(code),
  };
}
