/*
 * The tour as a visit to the lab's server: after the opening, four parts, each
 * a folder the tour "changes into" (`cd ../how-we-work`). Every slide belongs
 * to one part and shows the command it "runs" above its title.
 */

export const TOUR_PARTS = [
  { folder: "what-we-do", name: "What we do" },
  { folder: "how-we-work", name: "How we work" },
  { folder: "our-research", name: "Our research" },
  { folder: "who-we-are", name: "Who we are" },
] as const;

/** 0 is the opening (the welcome); 1 to 4 are TOUR_PARTS. */
export type TourPartNumber = 0 | 1 | 2 | 3 | 4;

/** The folder a part's slides sit in, as the window bar shows it. */
export function partPath(part: number): string {
  const folder = part >= 1 ? TOUR_PARTS[part - 1]?.folder : undefined;
  return folder ? `~/lab-tour/${folder}` : "~/lab-tour";
}

/** The command between two parts: from one folder into the next. */
export function partCommand(part: number): string {
  const folder = TOUR_PARTS[part - 1]?.folder ?? "";
  return part === 1 ? `cd ${folder}` : `cd ../${folder}`;
}
