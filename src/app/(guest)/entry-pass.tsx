import { passQrSvg, codeFor } from "@/lib/checkin-db";

/** The party's wedding-day entry pass: one QR for everyone in the party. */
export async function EntryPass({ partyId, label }: { partyId: string; label: string }) {
  const c = await codeFor(partyId);
  if (!c) return null;
  const svg = await passQrSvg(c.scanUrl);
  return (
    <div className="g-sum g-pass">
      <h3>Your entry pass</h3>
      <div className="g-pass-qr" role="img" aria-label={`Entry pass QR code for ${label}`} dangerouslySetInnerHTML={{ __html: svg }} />
      <p className="g-small">One code for your whole party. Show it at the door on the day; it works once at each event. Please don&rsquo;t share it.</p>
      {/* A file download, not a page. */}
      <p style={{ margin: ".6rem 0 0" }}><a className="g-btn ghost" href="/entry-pass" download>Save image</a></p>
    </div>
  );
}
