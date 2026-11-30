import { Suspense } from "react";
import { q } from "@/lib/db";
import { attendingGuest } from "@/lib/guest-page";
import { requireFeature } from "@/lib/features";
import { isVideoPath } from "@/lib/upload-rules";
import { Banner } from "../blocks";
import { RemoveButton, Uploader } from "./uploader";

export const metadata = { title: "Share Memories" };

export default function SharePage() {
  return <Suspense fallback={<Banner img="" eyebrow="Photos & videos" title="Share Memories" />}><Body /></Suspense>;
}

type U = { id: string; pathname: string; caption: string | null; from_label: string | null; status: string; party_id: string | null };
const src = (p: string) => `/files/${p}`;

function Media({ u }: { u: U }) {
  return isVideoPath(u.pathname)
    ? <video src={src(u.pathname)} controls playsInline preload="metadata" />
    // eslint-disable-next-line @next/next/no-img-element
    : <img src={src(u.pathname)} alt={u.caption || "Shared by a guest"} loading="lazy" />;
}

async function Body() {
  const { party, settings: s } = await attendingGuest();
  requireFeature("uploads");
  const mine = await q<U>("SELECT id, pathname, caption, from_label, status, party_id FROM guest_uploads WHERE party_id=$1 ORDER BY created_at DESC", [party.id]);
  const shared = await q<U>("SELECT id, pathname, caption, from_label, status, party_id FROM guest_uploads WHERE status='approved' ORDER BY created_at DESC LIMIT 300");
  return (
    <>
      <Banner img={s.theme.images.share} eyebrow="Photos & videos" title="Share Memories" />
      <section className="g-section g-narrow center">
        <p>Help us keep every moment. Add the photos and videos you take before, during and after the celebration, and we will treasure them.</p>
        {party.preview ? <p className="g-small">Uploading is turned off in an admin preview.</p> : <Uploader couple={s.couple.names} />}
      </section>
      {mine.length > 0 && (
        <section className="g-section g-wide">
          <h2 className="center">Your uploads</h2>
          <div className="g-shared">
            {mine.map((u) => (
              <figure key={u.id}><Media u={u} />
                <figcaption>{u.caption}<small>{u.status === "approved" ? "Shared with guests" : u.status === "hidden" ? "Kept private by the couple" : "Waiting for the couple to review"}</small>
                  {!party.preview && <RemoveButton id={u.id} />}</figcaption></figure>
            ))}
          </div>
        </section>
      )}
      <section className="g-section g-wide">
        <h2 className="center">Shared by our guests</h2>
        {shared.length ? (
          <div className="g-shared">
            {shared.map((u) => <figure key={u.id}><Media u={u} /><figcaption>{u.caption}<small>Shared by {u.from_label ?? "a guest"}</small></figcaption></figure>)}
          </div>
        ) : <p className="g-small center">Approved photos and videos will appear here.</p>}
      </section>
    </>
  );
}
