import { describe, expect, it } from "vitest";
import { AUDIENCES, resolveText } from "@/lib/tour";
import { META_SAMPLES, META_TAXA, SHOWCASE_COPY, VOLCANO } from "@/lib/tour-showcase";

describe("tour showcase sample data", () => {
  it("gives every service a question for each audience that reads it", () => {
    // Visual shows only the services' names.
    const readers = AUDIENCES.filter((a) => a !== "visual");
    expect(SHOWCASE_COPY.map((c) => c.id)).toEqual(["barcoding", "assembly", "metagenomics", "transcriptomics"]);
    for (const item of SHOWCASE_COPY) {
      expect(readers.map((a) => resolveText(item.title, a)).every(Boolean)).toBe(true);
    }
  });

  it("makes each metagenomic sample add up to 100%", () => {
    for (const sample of META_SAMPLES) {
      expect(sample.abundance).toHaveLength(META_TAXA.length);
      expect(sample.abundance.reduce((a, b) => a + b, 0)).toBeCloseTo(100, 0);
    }
  });

  it("labels the most significant genes on both sides of the volcano", () => {
    const labelled = VOLCANO.filter((p) => p.gene);
    expect(labelled.filter((p) => p.change === "up")).toHaveLength(3);
    expect(labelled.filter((p) => p.change === "down")).toHaveLength(3);
  });
});
