import { connection } from "next/server";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireFeature } from "@/lib/features";
import { getSettings } from "@/lib/settings";
import { one } from "@/lib/db";
import { passQrSvg, partyOfCode, codeFor } from "@/lib/checkin-db";

export const metadata = { title: "Your entry pass", robots: { index: false, follow: false } };

/** A guest's entry pass from the link in their email: just the QR, their party name and the date. */
export default function PassPage({ params }: { params: Promise<{ code: string }> }) {
  return (
    <main className="g-page">
      <Suspense fallback={<div className="g-card"><p className="g-small">Loading…</p></div>}>
        <Pass params={params} />
      </Suspense>
    </main>
  );
}

async function Pass({ params }: { params: Promise<{ code: string }> }) {
  await connection();
  requireFeature("checkin");
  const { code } = await params;
  const found = await partyOfCode(code);
  if (!found) notFound();
  const party = await one<{ label: string; status: string }>("SELECT label, status FROM parties WHERE id=$1", [found.partyId]);
  if (!party || party.status !== "attending") notFound();
  const s = await getSettings();
  if (!found.current) {
    return <div className="g-card"><p className="eyebrow">Entry pass</p><h1>This pass was replaced</h1><p>Please use the newest pass from {s.couple.contact}, or sign in to the wedding website to see it.</p></div>;
  }
  const c = await codeFor(found.partyId);
  const svg = await passQrSvg(c!.scanUrl);
  return (
    <div className="g-card g-pass">
      <p className="eyebrow">{s.couple.names} · {s.when}</p>
      <h1>{party.label}</h1>
      <div className="g-pass-qr" role="img" aria-label="Entry pass QR code" dangerouslySetInnerHTML={{ __html: svg }} />
      <p className="g-small">One code for your whole party. Show it at the door; it works once at each event. Please don&rsquo;t share it.</p>
    </div>
  );
}
