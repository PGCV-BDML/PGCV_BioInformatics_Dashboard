import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FALLBACK_TOUR } from "@/lib/tour";
import { OPENING_SCRIPT, OPENING_WORD, Opening } from "../opening";
import { titleParts } from "./dark-parts";
import { WelcomeSlide, bootFacts, factPicture } from "./welcome-slide";

describe("WelcomeSlide", () => {
  it("draws the cores and the storage for the facts that name them", () => {
    expect(factPicture({ value: "240", label: "CPU cores in our HPC cluster" })).toBe("cores");
    expect(factPicture({ value: "360 TB", label: "of genomic data storage" })).toBe("storage");
    expect(factPicture({ value: "15", label: "years of training" })).toBeNull();
  });

  it("gives a 240-core cluster 240 squares, and keeps the art out of the page's words", () => {
    const content = { ...FALLBACK_TOUR, hero: { ...FALLBACK_TOUR.hero, facts: [{ value: "240", label: "CPU cores in our HPC cluster" }] } };
    const { container } = render(<WelcomeSlide content={content} audience="general" />);
    const grid = container.querySelector("dd [aria-hidden=true] > span");
    expect(grid?.childElementCount).toBe(240);
    // The lead-in line and the gradient word read as one title.
    expect(
      screen.getByRole("heading", { level: 1, name: "Welcome to the Bioinformatics and Data Management Laboratory" }),
    ).toBeInTheDocument();
    // No byline in the content, so no line under the title.
    expect(screen.queryByText("Philippine Genome Center Visayas")).not.toBeInTheDocument();
    // The helix, the flying bases, the read and the server room are decoration.
    for (const art of container.querySelectorAll("[aria-hidden=true]")) {
      expect(art.closest("h1, p")).toBeNull();
    }
    expect(screen.getByText("240")).toBeInTheDocument();
  });

  it("puts the facts' numbers in the server's boot log", () => {
    expect(
      bootFacts([
        { value: "240", label: "CPU cores in our HPC cluster" },
        { value: "360 TB", label: "of genomic data storage" },
      ]),
    ).toEqual({ lines: ["240 CPU cores ready", "mounted /data · 360 TB"], storage: "360 TB" });
    expect(bootFacts([{ value: "15", label: "years of training" }])).toEqual({ lines: [], storage: null });
  });
});

describe("titleParts", () => {
  it("takes the starred word for the gradient, and the words before it as the lead-in", () => {
    expect(titleParts("Welcome to the **Bioinformatics** and Data Management Laboratory")).toEqual({
      lead: "Welcome to the",
      head: "",
      word: "Bioinformatics",
      tail: " and Data Management Laboratory",
    });
    expect(titleParts("**Bioinformatics** at PGC Visayas")).toEqual({ lead: "", head: "", word: "Bioinformatics", tail: " at PGC Visayas" });
  });

  it("falls back to the last word without stars", () => {
    expect(titleParts("Bringing genomic science home to the Visayas")).toEqual({
      lead: "",
      head: "Bringing genomic science home to the ",
      word: "Visayas",
      tail: "",
    });
  });
});

describe("Opening", () => {
  /** Runs the before-paint script against a stand-in page. */
  function runScript({ motion = true, wide = true, hash = "" }) {
    const root = document.createElement("div");
    const matchMedia = (query: string) => ({ matches: query.includes("reduced-motion") ? motion : wide });
    new Function("document", "window", "location", OPENING_SCRIPT)(
      { currentScript: { previousElementSibling: root } },
      { matchMedia },
      { hash },
    );
    return root.dataset.phase;
  }

  it("darkens the room before the first paint only when the opening will play", () => {
    expect(runScript({})).toBe("off");
    expect(runScript({ hash: "#welcome" })).toBe("off");
    expect(runScript({ motion: false })).toBeUndefined();
    expect(runScript({ wide: false })).toBeUndefined();
    expect(runScript({ hash: "#services" })).toBeUndefined();
  });

  describe("when it plays", () => {
    afterEach(() => {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    });

    function play() {
      vi.useFakeTimers();
      vi.stubGlobal("matchMedia", () => ({ matches: true }));
      const view = render(
        <Opening facts={["240 CPU cores ready"]} storage="360 TB" run={1}>
          <p>The welcome</p>
        </Opening>,
      );
      const root = view.container.firstElementChild as HTMLElement;
      return { ...view, root };
    }

    it("boots, types the word, loads the welcome and moves into the screen", async () => {
      const { root, container } = play();
      expect(root.dataset.phase).toBe("off");
      await act(() => vi.advanceTimersByTimeAsync(700));
      expect(root.dataset.phase).toBe("boot");
      expect(container.textContent).toContain("240 CPU cores ready");
      await act(() => vi.advanceTimersByTimeAsync(15_000));
      expect(root.dataset.phase).toBe("done");
      expect(container.textContent).toContain(OPENING_WORD);
    });

    it("finishes on the first key without passing it on to the tour", async () => {
      const { root } = play();
      await act(() => vi.advanceTimersByTimeAsync(2000));
      const tour = vi.fn();
      window.addEventListener("keydown", tour);
      const key = new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true });
      act(() => {
        document.body.dispatchEvent(key);
      });
      window.removeEventListener("keydown", tour);
      expect(root.dataset.phase).toBe("done");
      expect(key.defaultPrevented).toBe(true);
      expect(tour).not.toHaveBeenCalled();
    });

    it("leaves the welcome alone when nothing asks for the opening", () => {
      vi.stubGlobal("matchMedia", () => ({ matches: true }));
      const { container } = render(
        <Opening facts={[]} storage={null}>
          <p>The welcome</p>
        </Opening>,
      );
      expect((container.firstElementChild as HTMLElement).dataset.phase).toBeUndefined();
    });
  });
});
