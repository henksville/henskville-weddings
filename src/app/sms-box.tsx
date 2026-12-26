"use client";
import Link from "next/link";
import { smsConsentText } from "@/lib/sms-consent";
import { PLATFORM } from "@/lib/platform";

/**
 * The mobile number box and the text message agreement, always shown together. Used on the RSVP form and, without
 * `onChange`, as a picture of it on the SMS terms page that nobody can fill in. The box always starts unticked.
 */
export function SmsBox({ couple, phone = "", agreed = false, onChange }: {
  couple: string; phone?: string; agreed?: boolean; onChange?: (v: { phone?: string; smsOk?: boolean }) => void;
}) {
  return (
    <fieldset className="g-group g-sms" inert={!onChange}>
      <legend>Wedding text updates <small>optional</small></legend>
      <p style={{ margin: ".4rem 0 0" }}><b>{PLATFORM.brand}</b> for {couple}</p>
      <div className="g-field"><label htmlFor="ph">Mobile phone number</label>
        <input id="ph" type="tel" autoComplete="tel" placeholder="(555) 555-0123" value={phone} readOnly={!onChange} onChange={(e) => onChange?.({ phone: e.target.value })} /></div>
      <label className="g-opt"><input type="checkbox" checked={agreed} readOnly={!onChange} onChange={(e) => onChange?.({ smsOk: e.target.checked })} />
        <span>{smsConsentText(couple)}</span></label>
      <p className="g-small">Texts are optional: leave the box unticked and you can still reply and attend. Read our{" "}
        <Link href="/sms-terms" target="_blank">SMS terms</Link> and <Link href="/privacy" target="_blank">privacy policy</Link>.</p>
    </fieldset>
  );
}
