import type { Metadata } from "next";
import { JetBrains_Mono } from "next/font/google";
import { getTourContent, getTourLabMap, getTourPhylo, getTourVirus } from "@/lib/tour-content";
import { summarizePhylo } from "@/lib/tour-phylo";
import { getTourCovidStats } from "@/lib/tour-stats";
import { TourExperience } from "./_components/tour-experience";

/**
 * Public Lab Tour page for visiting schools and institutions. Lives outside
 * /dashboard so it needs no sign-in. Text and photos come from the
 * pgcv-tour-content repo; COVID-19 numbers are aggregates from Supabase, and
 * the variant tree is a slimmed Nextstrain build (scripts/slim-auspice.mjs),
 * the 3D virus comes from the content repo's pgc-covid-exhibit/ folder, and
 * the lab map is a self-contained page from its lab-map/ folder.
 */
export const revalidate = 300;

/** What the tour's "server" types: commands, numbers, paths and the status line (screen-chrome.tsx). */
const tourMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-tour-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: { absolute: "Lab Tour · PGC Visayas Bioinformatics Lab" },
  description:
    "Services, computing infrastructure, trainings and team of the Bioinformatics and Data Management Laboratory, Philippine Genome Center Visayas.",
};

export default async function TourPage() {
  const [{ content }, stats] = await Promise.all([getTourContent(), getTourCovidStats()]);
  const [phylo, virus, labMap] = await Promise.all([
    getTourPhylo(content.nextstrain?.tree),
    getTourVirus(content.virusModel),
    getTourLabMap(content.labMap),
  ]);
  return (
    <TourExperience
      fontClassName={tourMono.variable}
      content={content}
      stats={stats}
      phylo={phylo ? summarizePhylo(phylo) : null}
      virus={virus}
      labMap={labMap !== null}
    />
  );
}
