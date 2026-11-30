import { Suspense } from "react";
import { attendingGuest } from "@/lib/guest-page";
import { Banner, Paras } from "../blocks";
import { Gallery, VideoButton } from "../ui";

export const metadata = { title: "The Beginning" };

export default function StoryPage() {
  return <Suspense fallback={<Banner img="" eyebrow="Our story" title="The Beginning" />}><Body /></Suspense>;
}

async function Body() {
  const { content: { story, galleries }, settings: s } = await attendingGuest();
  const img = s.theme.images;
  return (
    <>
      <Banner img={img.story} eyebrow="Our story" title="The Beginning" />
      <section className="g-section g-narrow g-story">
        <h2 className="center">{story.title}</h2>
        <p className="eyebrow center">The story of {s.couple.names}</p>
        <div className="rule"><i /></div>
        <Paras items={story.intro} />
      </section>
      {(story.proposal.length > 0 || img.storyPhoto) && (
        <section className="g-band">
          <div className={img.storyPhoto ? "g-split" : "g-narrow"}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {img.storyPhoto && <img src={img.storyPhoto} alt={s.couple.names} />}
            <div>
              <p className="eyebrow">The Proposal</p>
              <h2>{story.proposalTitle}</h2>
              <div className="rule left"><i /></div>
              <Paras items={story.proposal} />
              {s.media.engagement && <VideoButton src={s.media.engagement} label="Watch our engagement video" />}
            </div>
          </div>
        </section>
      )}
      <section className="g-section g-narrow center g-story">
        <Paras items={story.closing} />
        {s.media.saveTheDate && <VideoButton src={s.media.saveTheDate} label="Watch our save the date" />}
      </section>
      {galleries.story.length > 0 && <section className="g-section g-wide"><Gallery images={galleries.story} alt={s.couple.names} /></section>}
    </>
  );
}
