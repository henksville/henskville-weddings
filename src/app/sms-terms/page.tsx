import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { getSettings } from "@/lib/settings";
import { PLATFORM } from "@/lib/platform";

export const metadata: Metadata = { title: "SMS terms" };

export default function SmsTerms() {
  return <Suspense fallback={<main className="doc" />}><Body /></Suspense>;
}

async function Body() {
  await connection();
  const s = await getSettings();
  const operator = `${PLATFORM.operator}, on behalf of ${s.couple.names}`;
  return (
    <main className="doc">
      <Link className="back" href="/">&larr; {s.couple.names}</Link>
      <h1>SMS terms</h1>
      <p className="meta">Effective {s.policyEffective}</p>

      <h2>Program</h2>
      <p>
        <b>{s.smsProgram}</b> is a text message program run by {operator} for the invited guests of our
        wedding on {s.when} in {s.where}.
      </p>

      <h2>What we send</h2>
      <ul>
        <li>Your wedding invitation, with a link to this website and your personal sign-in password.</li>
        <li>Reminders to reply to your invitation, if you have not replied yet.</li>
        <li>Updates about the wedding events, such as times, venues and changes.</li>
      </ul>
      <p>We do not send advertising or marketing messages.</p>

      <h2>How you join</h2>
      <p>
        You receive these messages only if you agreed to them: by ticking &ldquo;text me&rdquo; when replying on this
        website, or by telling {s.couple.names} you would like texts about the wedding. Consent is not a condition
        of attending or of any purchase.
      </p>

      <h2>Message frequency</h2>
      <p>Message frequency varies. Most guests receive only a few messages in total.</p>

      <h2>Costs</h2>
      <p>Msg &amp; data rates may apply.</p>

      <div className="box">
        <p style={{ margin: 0 }}>
          <b>To stop:</b> reply <b>STOP</b> to any message. You will get one final message confirming you have been
          unsubscribed, and no further texts.<br />
          <b>For help:</b> reply <b>HELP</b>, or email{" "}
          <a href={`mailto:${s.contactEmail}`}>{s.contactEmail}</a>.
        </p>
      </div>

      <h2>Carriers</h2>
      <p>Mobile carriers are not liable for delayed or undelivered messages.</p>

      <h2>Privacy</h2>
      <p>
        No mobile information will be shared with third parties or affiliates for marketing or promotional purposes.
        Text messaging originator opt-in data and consent will not be shared with any third parties. Read our full{" "}
        <Link href="/privacy">privacy policy</Link>.
      </p>

      <h2>Contact</h2>
      <p>
        {operator}<br />
        <a href={`mailto:${s.contactEmail}`}>{s.contactEmail}</a>
      </p>
    </main>
  );
}
