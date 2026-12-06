import type { Metadata } from "next";
import Link from "next/link";
import { after, connection } from "next/server";
import { Suspense } from "react";
import { Allura, Bodoni_Moda, Cinzel, Cormorant_Garamond, DM_Sans, EB_Garamond, Great_Vibes, Lora, Parisienne, Pinyon_Script, Playfair_Display, Raleway } from "next/font/google";
import { getSettings } from "@/lib/settings";
import { themeVars } from "@/lib/settings-core";
import { fillFromHandoffIfEmpty } from "@/lib/handoff";
import "./globals.css";

// Every font a theme can choose. Each only downloads in the browser when the chosen theme uses it.
const bodoni = Bodoni_Moda({ variable: "--f-bodoni", subsets: ["latin"] });
const cormorant = Cormorant_Garamond({ variable: "--f-cormorant", subsets: ["latin"], weight: ["400", "500"], style: ["normal", "italic"] });
const pinyon = Pinyon_Script({ variable: "--f-pinyon", subsets: ["latin"], weight: "400" });
const playfair = Playfair_Display({ variable: "--f-playfair", subsets: ["latin"] });
const lora = Lora({ variable: "--f-lora", subsets: ["latin"], style: ["normal", "italic"] });
const greatvibes = Great_Vibes({ variable: "--f-greatvibes", subsets: ["latin"], weight: "400" });
const ebgaramond = EB_Garamond({ variable: "--f-ebgaramond", subsets: ["latin"], style: ["normal", "italic"] });
const parisienne = Parisienne({ variable: "--f-parisienne", subsets: ["latin"], weight: "400" });
const cinzel = Cinzel({ variable: "--f-cinzel", subsets: ["latin"] });
const raleway = Raleway({ variable: "--f-raleway", subsets: ["latin"], style: ["normal", "italic"] });
const allura = Allura({ variable: "--f-allura", subsets: ["latin"], weight: "400" });
const dmsans = DM_Sans({ variable: "--f-dmsans", subsets: ["latin"], style: ["normal", "italic"] });
const FONTS = [bodoni, cormorant, pinyon, playfair, lora, greatvibes, ebgaramond, parisienne, cinzel, raleway, allura, dmsans].map((f) => f.variable).join(" ");

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  const s = await getSettings();
  return {
    title: { default: `${s.couple.names} | ${s.when}`, template: `%s | ${s.couple.names}` },
    description: `The wedding website of ${s.couple.names}.`,
    // A private wedding site: keep it out of search engines.
    robots: { index: false, follow: false },
  };
}

/** The client's colours and fonts. globals.css holds the same defaults, so pages look right while this streams in. */
async function Theme() {
  await connection();
  // A newly built client site fills itself from the couple's details on first use (once; no-op afterwards).
  if (process.env.HANDOFF_URL) after(() => fillFromHandoffIfEmpty().catch((e) => console.error(e)));
  const vars = themeVars((await getSettings()).theme);
  const css = `:root{${Object.entries(vars).map(([k, v]) => `${k}:${v}`).join(";")}}`;
  return <style dangerouslySetInnerHTML={{ __html: css }} />;
}

async function Footer() {
  await connection();
  const s = await getSettings();
  return (
    <footer className="foot">
      <span>{s.couple.names} &middot; {s.when} &middot; {s.where}</span>
      <nav>
        <Link href="/privacy">Privacy policy</Link>
        <Link href="/sms-terms">SMS terms</Link>
        <a href={`mailto:${s.contactEmail}`}>{s.contactEmail}</a>
      </nav>
    </footer>
  );
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={FONTS}>
      <body>
        <Suspense fallback={null}><Theme /></Suspense>
        {children}
        <Suspense fallback={<footer className="foot" />}><Footer /></Suspense>
      </body>
    </html>
  );
}
