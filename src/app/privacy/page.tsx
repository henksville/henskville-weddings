import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { getSettings } from "@/lib/settings";
import { PLATFORM } from "@/lib/platform";

export const metadata: Metadata = { title: "Privacy policy" };

export default function Privacy() {
  return <Suspense fallback={<main className="doc" />}><Body /></Suspense>;
}

async function Body() {
  await connection();
  const s = await getSettings();
  const operator = `${PLATFORM.operator}, on behalf of ${s.couple.names}`;
  return (
    <main className="doc">
      <Link className="back" href="/">&larr; {s.couple.names}</Link>
      <h1>Privacy policy</h1>
      <p className="meta">Effective {s.policyEffective}</p>

      <p>
        This website, {s.domain}, is the private wedding website of {s.couple.names}. It is run by{" "}
        {operator} (&ldquo;we&rdquo;, &ldquo;us&rdquo;). This policy explains what information we collect from
        our invited guests, how we use it, and the choices you have.
      </p>

      <h2>Information we collect</h2>
      <ul>
        <li>Your name and the names of anyone invited with you.</li>
        <li>Your mobile phone number, email address and, if you share it, your mailing address.</li>
        <li>Your RSVP reply, meal choices, and any notes you send us.</li>
        <li>Photos and videos you choose to upload, with any caption you add.</li>
        <li>
          If you send a gift by card, a record of the gift amount and your note. Card details are handled by our
          payment processor, Stripe; we never see or store your card number.
        </li>
        <li>Basic technical information needed to keep the site secure, such as sign-in times.</li>
      </ul>

      <h2>How we use your information</h2>
      <ul>
        <li>To send your invitation, your personal sign-in password, RSVP reminders and wedding updates by email, and wedding updates by text message if you agreed to texts.</li>
        <li>To manage RSVPs, seating and catering for our celebration.</li>
        <li>To show photos and videos you upload to other confirmed guests, only after we approve them.</li>
        <li>To thank you for gifts and keep records we are required to keep.</li>
      </ul>

      <h2>Who we share it with</h2>
      <p>
        We do not sell, rent or trade your information. We share it only with the service providers that run this
        website for us, and only so they can provide that service: website hosting and storage (Vercel), our
        database provider, email delivery (Resend), text message delivery (Twilio) and card payments
        (Stripe). We may also disclose information if the law requires it.
      </p>
      <div className="box">
        <p style={{ margin: 0 }}>
          <b>Text messaging:</b> No mobile information will be shared with third parties or affiliates for marketing
          or promotional purposes. All the above categories exclude text messaging originator opt-in data and
          consent; this information will not be shared with any third parties.
        </p>
      </div>

      <h2>Text messages</h2>
      <p>
        We text you about our wedding only if you tick the box for text updates when you reply. We keep your number, the
        words you agreed to and when you agreed. Reply <b>STOP</b> at any time to stop
        receiving texts, or <b>HELP</b> for help. Message and data rates may apply. See our{" "}
        <Link href="/sms-terms">SMS terms</Link> for details.
      </p>

      <h2>How long we keep it</h2>
      <p>
        We keep guest information only as long as we need it for our celebration. When this website closes after
        the wedding, we give the couple a copy and then delete guest contact details, RSVP replies and meal choices
        within 30 days, except records we must keep by law, such as gift payment records. You can ask us to delete
        your information sooner.
      </p>

      <h2>Keeping it safe</h2>
      <p>
        Each guest party has its own password. Only the couple and the people they authorise can sign in to manage
        guest information, and they must use two-step sign-in. Data is encrypted in transit.
      </p>

      <h2>Your choices</h2>
      <p>
        You can ask us to see, correct or delete the information we hold about you, or to stop contacting you, by
        emailing <a href={`mailto:${s.contactEmail}`}>{s.contactEmail}</a>.
      </p>

      <h2>Children</h2>
      <p>This website is meant for our adult guests. We do not knowingly collect information from children under 13.</p>

      <h2>Changes</h2>
      <p>If we change this policy, we will update the date at the top of this page.</p>

      <h2>Contact</h2>
      <p>
        {operator}<br />
        <a href={`mailto:${s.contactEmail}`}>{s.contactEmail}</a>
      </p>
    </main>
  );
}
