import { mapLink } from "@/lib/content-defaults";
import { photoBg } from "@/lib/settings-core";

export function Banner({ img, eyebrow, title, pos = "center 30%" }: { img: string; eyebrow: string; title: string; pos?: string }) {
  return (
    <div className="g-banner">
      <div className="g-banner-img" style={{ backgroundImage: photoBg(img), backgroundPosition: pos }} />
      <div className="g-banner-in"><p className="eyebrow">{eyebrow}</p><h1>{title}</h1></div>
    </div>
  );
}

export const Paras = ({ items, className }: { items: string[]; className?: string }) => (
  <>{items.filter(Boolean).map((t, i) => <p key={i} className={className}>{t}</p>)}</>
);

export const MapLink = ({ name, address }: { name: string; address: string }) =>
  address ? <a className="g-map" href={mapLink(name, address)} target="_blank" rel="noopener noreferrer">Open in Google Maps</a> : null;

