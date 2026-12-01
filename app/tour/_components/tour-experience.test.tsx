import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { FALLBACK_TOUR, type TourContent, type TourProject, type TourText } from "@/lib/tour";
import { SHOWCASE_COPY } from "@/lib/tour-showcase";
import { TourExperience } from "./tour-experience";

beforeAll(() => {
  // jsdom has neither of these.
  globalThis.IntersectionObserver = class {
    observe() {}
    disconnect() {}
    unobserve() {}
    takeRecords() { return []; }
  } as unknown as typeof IntersectionObserver;
  Element.prototype.scrollIntoView = () => {};
});

const content: TourContent = {
  ...FALLBACK_TOUR,
  hero: {
    ...FALLBACK_TOUR.hero,
    intro: { general: "General intro", students: "Students intro", technical: "Technical intro" },
  },
};

const general = (text: TourText) => (typeof text === "string" ? text : text.general);

describe("TourExperience", () => {
  it("offers background music in Present mode only when the content names a track", async () => {
    // jsdom does not play media.
    const play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    const { unmount } = render(<TourExperience content={content} stats={null} />);
    await userEvent.click(screen.getByRole("button", { name: /Present/ }));
    expect(screen.queryByRole("button", { name: "Music" })).not.toBeInTheDocument();
    unmount();

    render(<TourExperience content={{ ...content, music: "audio/corporate.mp3" }} stats={null} />);
    expect(screen.queryByRole("button", { name: "Music" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Present/ }));
    const toggle = screen.getByRole("button", { name: "Music" });
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(play).toHaveBeenCalled();
    play.mockRestore();
  });

  it("switches copy when a different audience is picked", async () => {
    render(<TourExperience content={content} stats={null} />);
    expect(screen.getByText("General intro")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("radio", { name: "Students" }));
    expect(screen.getByText("Students intro")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Students" })).toHaveAttribute("aria-checked", "true");

    await userEvent.click(screen.getByRole("radio", { name: "Technical" }));
    expect(screen.getByText("Technical intro")).toBeInTheDocument();
  });

  it("drops the words for Visual and plays itself in Present mode", async () => {
    render(<TourExperience content={content} stats={null} />);
    await userEvent.click(screen.getByRole("radio", { name: "Visual" }));
    expect(screen.getByRole("radio", { name: "Visual" })).toHaveAttribute("aria-checked", "true");
    expect(screen.queryByText("General intro")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: content.hero.title.replaceAll("**", "") })).toBeInTheDocument();
    // "What is bioinformatics?" becomes a picture sum.
    expect(
      screen.getByRole("img", { name: "Biology plus Computer science plus Statistics make bioinformatics." }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/tells real signal from noise/)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /Present/ }));
    expect(screen.getByRole("button", { name: "Auto-advance" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(screen.getByRole("radio", { name: "General" }));
    expect(screen.getByRole("button", { name: "Auto-advance" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText("General intro")).toBeInTheDocument();
  });

  it("hides sections with nothing to show and omits COVID numbers without stats", () => {
    render(<TourExperience content={content} stats={null} />);
    // Fallback content has no team or videos.
    expect(screen.queryByRole("region", { name: "Team" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Videos" })).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "COVID-19" })).toBeInTheDocument();
    expect(screen.queryByText("samples sequenced")).not.toBeInTheDocument();
  });

  it("shows aggregate COVID numbers when stats are available", () => {
    render(
      <TourExperience
        content={content}
        stats={{
          totalRuns: 85,
          totalSamples: 4812,
          lineageAssigned: 4500,
          pctLineageAssigned: 93.5,
          firstRunDate: "2022-01-27",
          lastRunDate: "2023-06-30",
          quarterly: [{ label: "Q1 2022", samples: 400 }],
        }}
      />,
    );
    expect(screen.getByText("4,812")).toBeInTheDocument();
    expect(screen.getByText("93.5%")).toBeInTheDocument();
    expect(screen.getByText(/Samples sequenced per quarter/)).toBeInTheDocument();
  });

  it("keeps only the headline COVID number for Visual", async () => {
    render(
      <TourExperience
        content={content}
        stats={{
          totalRuns: 85,
          totalSamples: 4812,
          lineageAssigned: 4500,
          pctLineageAssigned: 93.5,
          firstRunDate: "2022-01-27",
          lastRunDate: "2023-06-30",
          quarterly: [{ label: "Q1 2022", samples: 400 }],
        }}
      />,
    );
    await userEvent.click(screen.getByRole("radio", { name: "Visual" }));
    expect(screen.getByText("4,812")).toBeInTheDocument();
    expect(screen.queryByText("93.5%")).not.toBeInTheDocument();
    expect(screen.queryByText("sequencing runs")).not.toBeInTheDocument();
    expect(screen.getByText(/Samples sequenced per quarter/)).toBeInTheDocument();
  });

  it("shows Projects and the Variant tree only when they have content", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("Not found", { status: 404 })));
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <TourExperience
        content={{
          ...content,
          projects: {
            title: "Research projects",
            intro: "Genomes we assembled",
            items: [
              {
                id: "rusa",
                title: "First draft genome of the Visayan spotted deer",
                species: "Rusa alfredi",
                status: null,
                commonName: null,
                image: null,
                imageFocus: null,
                imageTitle: null,
                imageCredit: null,
                conservation: null,
                facts: [],
                range: null,
                summary: "Summary",
                highlights: [],
                steps: [],
                next: null,
                partners: [],
                citation: null,
              },
            ],
          },
          nextstrain: { title: "Watching the virus change", intro: "Intro", tree: "nextstrain/tree.json" },
        }}
        stats={null}
        phylo={{
          tipCount: 5911,
          firstMonth: "2021-12",
          lastMonth: "2023-09",
          sourceUpdated: "2023-10-26",
          groups: [{ id: "ba2", label: "Omicron BA.2", count: 5911 }],
          provinces: [{ name: "Iloilo", count: 5911 }, { name: "Other", count: 0 }],
        }}
      />,
    );
    expect(screen.getByRole("region", { name: "Projects" })).toBeInTheDocument();
    expect(screen.getByText("Rusa alfredi")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Variant tree" })).toBeInTheDocument();
    expect(screen.getByText("5,911")).toBeInTheDocument();
    expect(screen.getByText("Dec 2021 – Sep 2023")).toBeInTheDocument();
    // The sections are ordered Projects → COVID-19 → Variant tree.
    const ids = Array.from(document.querySelectorAll("main > section")).map((s) => s.id);
    expect(ids.indexOf("projects")).toBeLessThan(ids.indexOf("covid-19"));
    expect(ids.indexOf("covid-19") + 1).toBe(ids.indexOf("variant-tree"));
    vi.unstubAllGlobals();
  });

  it("puts the 3D virus right after the Variant tree, and hides it without data", () => {
    const virusModel = {
      title: "Meet the virus up close",
      intro: "Turn it around",
      scene: "pgc-covid-exhibit/models/virus-scene.json",
      structure: "pgc-covid-exhibit/models/spike-7KJ2.pdb",
      data: "pgc-covid-exhibit/public-data.json",
    };
    const phylo = {
      tipCount: 10,
      firstMonth: "2022-01",
      lastMonth: "2023-09",
      sourceUpdated: null,
      groups: [],
      provinces: [],
    };
    const { unmount } = render(
      <TourExperience
        content={{ ...content, nextstrain: { title: "Tree", intro: "I", tree: "nextstrain/tree.json" }, virusModel }}
        stats={null}
        phylo={phylo}
        virus={{
          mutations: [
            { name: "D614G", position: 614, region: null, description: "At spike position 614…", firstMonth: "2022-01", count: 5861, chains: ["A", "B", "C"] },
          ],
          sampleCount: 5903,
          coverage: null,
          structure: { id: "7KJ2", url: null, method: null, resolution: null },
        }}
      />,
    );
    expect(screen.getByRole("heading", { name: "Meet the virus up close" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /D614G/ })).toBeInTheDocument();
    const ids = Array.from(document.querySelectorAll("main > section")).map((s) => s.id);
    expect(ids.indexOf("variant-tree") + 1).toBe(ids.indexOf("virus-model"));
    unmount();

    render(<TourExperience content={{ ...content, virusModel }} stats={null} virus={null} />);
    expect(screen.queryByRole("region", { name: "3D virus" })).not.toBeInTheDocument();
  });

  it("puts the lab map after the services and sample results, in a sandboxed frame, and hides it when the page didn't load", () => {
    const labMap = { title: "Explore the lab", intro: "Walk the rooms", src: "lab-map/index.html" };
    const { unmount } = render(<TourExperience content={{ ...content, labMap }} stats={null} labMap />);
    const ids = Array.from(document.querySelectorAll("main > section")).map((s) => s.id);
    expect(ids.slice(0, 7)).toEqual(["welcome", "intro", "sample-to-sequence", "services", "results", "trainings", "lab-map"]);
    const frame = screen.getByTitle("Explore the lab");
    expect(frame).toHaveAttribute("src", "/api/tour/lab-map");
    expect(frame).toHaveAttribute("sandbox", "allow-scripts");
    // The map gets the slide's whole window; the title stays, for screen readers on the canvas.
    const slide = document.getElementById("lab-map")!;
    expect(slide.querySelector("[data-slide-frame=full]")).toContainElement(frame);
    expect(slide.querySelector("h2")).toHaveTextContent("Explore the lab");
    expect(slide).toHaveTextContent("cd lab/ && ls");
    unmount();

    render(<TourExperience content={{ ...content, labMap }} stats={null} labMap={false} />);
    expect(screen.queryByRole("region", { name: "Lab map" })).not.toBeInTheDocument();
  });

  it("holds the page still while the pointer is over the lab map in Present mode", async () => {
    const labMap = { title: "Explore the lab", intro: "Walk the rooms", src: "lab-map/index.html" };
    render(<TourExperience content={{ ...content, labMap }} stats={null} labMap />);
    const html = document.documentElement;
    const map = screen.getByTitle("Explore the lab").parentElement!;

    // Scrolling the page past the map is left alone outside Present mode.
    fireEvent.pointerEnter(map);
    expect(html.style.overflow).toBe("");
    fireEvent.pointerLeave(map);

    await userEvent.click(screen.getByRole("button", { name: /Present/ }));
    await userEvent.click(screen.getByRole("button", { name: "Go to Lab map" }));
    fireEvent.pointerEnter(map);
    expect(html.style.overflow).toBe("hidden");
    fireEvent.pointerLeave(map);
    expect(html.style.overflow).toBe("");

    // Moving on to another slide lets the page go, even if the pointer never left.
    fireEvent.pointerEnter(map);
    await userEvent.click(screen.getByRole("button", { name: "Go to Infrastructure" }));
    expect(html.style.overflow).toBe("");
  });

  it("shows the trainings as a path of icons, and only their names for Visual", async () => {
    render(<TourExperience content={content} stats={null} />);
    const slide = screen.getByRole("region", { name: "Trainings" });
    const names = within(slide).getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(names).toEqual(content.trainings.items.map((t) => t.name));
    // Every built-in training has a drawn icon, and the slide shows no photos.
    expect(slide.querySelectorAll("[data-training-icon]")).toHaveLength(content.trainings.items.length);
    expect(slide.querySelector("[data-training-icon=fallback]")).toBeNull();
    expect(within(slide).queryByText(/^Photos:/)).not.toBeInTheDocument();
    expect(within(slide).getByText("Many microbes")).toBeInTheDocument();
    expect(within(slide).getByText(/^Choosing the short DNA pieces/)).toBeInTheDocument();
    expect(within(slide).getByText(/^From your first command to a whole genome/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("radio", { name: "Visual" }));
    expect(within(slide).getAllByRole("heading", { level: 3 })).toHaveLength(content.trainings.items.length);
    expect(within(slide).queryByText("Many microbes")).not.toBeInTheDocument();
    expect(within(slide).queryByText(/^Choosing the short DNA pieces/)).not.toBeInTheDocument();
    expect(within(slide).queryByText(/^From your first command/)).not.toBeInTheDocument();
  });

  it("puts the trainings right after the sample results, ahead of the lab map and infrastructure", () => {
    const labMap = { title: "Explore the lab", intro: "Walk the rooms", src: "lab-map/index.html" };
    render(<TourExperience content={{ ...content, labMap }} stats={null} labMap />);
    const ids = Array.from(document.querySelectorAll("main > section")).map((s) => s.id);
    expect(ids.slice(4, 8)).toEqual(["results", "trainings", "lab-map", "infrastructure"]);
  });

  it("puts the research agenda right before the team, with partners for technical visitors", async () => {
    const team = {
      ...content.team,
      members: [{ id: "m1", nickname: "Ana", fullName: "Ana Cruz", position: "Analyst", image: null }],
    };
    render(<TourExperience content={{ ...content, team }} stats={null} />);
    const ids = Array.from(document.querySelectorAll("main > section")).map((s) => s.id);
    expect(ids.indexOf("agenda")).toBe(ids.indexOf("team") - 1);
    const teamList = document.querySelector("#team ul");
    expect(teamList?.className).toContain("justify-center");
    expect(teamList?.className).toContain("flex-wrap");

    expect(screen.getByText("Angelwing clam")).toBeInTheDocument();
    expect(screen.queryByText("Aklan State University")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("radio", { name: "Technical" }));
    expect(screen.getByText("Aklan State University")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Evolutionary and population genetics" })).toBeInTheDocument();
  });

  it("steps through the sample-to-sequence scenes with the arrow keys before moving on", async () => {
    render(<TourExperience content={content} stats={null} />);
    await userEvent.click(screen.getByRole("button", { name: /Present/ }));
    const press = (key: string) => fireEvent.keyDown(window, { key });
    const onSlide = (label: string) => screen.getByRole("button", { name: `Go to ${label}` }).getAttribute("aria-current") === "step";
    const scene = () =>
      screen.getAllByRole("button", { name: /^Step \d: / }).findIndex((b) => b.getAttribute("aria-current") === "step");

    // Into the first part: its curtain types `cd what-we-do`, and the next key only lifts it.
    press("ArrowRight");
    expect(screen.getByText("Part 1 of 4")).toBeInTheDocument();
    press("ArrowRight");
    expect(screen.queryByText("Part 1 of 4")).not.toBeInTheDocument();
    expect(onSlide("Bioinformatics")).toBe(true);
    press("ArrowRight");
    expect(onSlide("Sample to sequence")).toBe(true);
    expect(scene()).toBe(0);

    press("ArrowRight");
    press("ArrowRight");
    press("ArrowRight");
    press("ArrowRight");
    expect(onSlide("Sample to sequence")).toBe(true);
    expect(scene()).toBe(4);
    // The storage and server steps name the HPC specs from the content.
    expect(screen.getByText("360 TB of storage")).toBeInTheDocument();
    expect(screen.getByText("120 cores · 640 GB · 360 TB")).toBeInTheDocument();

    press("ArrowRight");
    expect(onSlide("Services")).toBe(true);

    // Coming back lands on the last scene, then steps back through them.
    press("ArrowLeft");
    expect(onSlide("Sample to sequence")).toBe(true);
    expect(scene()).toBe(4);
    press("ArrowLeft");
    press("ArrowLeft");
    press("ArrowLeft");
    press("ArrowLeft");
    expect(scene()).toBe(0);
    press("ArrowLeft");
    expect(onSlide("Bioinformatics")).toBe(true);

    // A step clicked while presenting is where the keys carry on from.
    press("ArrowRight");
    await userEvent.click(screen.getByRole("button", { name: "Step 4: Analysis" }));
    expect(scene()).toBe(3);
    press("ArrowRight");
    expect(scene()).toBe(4);

    // With auto-advance on, the scenes play by themselves and the keys move whole slides.
    await userEvent.click(screen.getByRole("button", { name: "Auto-advance" }));
    press("ArrowLeft");
    expect(onSlide("Bioinformatics")).toBe(true);
    press("ArrowRight");
    press("ArrowRight");
    expect(onSlide("Services")).toBe(true);
  });

  it("hides the Variant tree without a loaded tree", () => {
    render(
      <TourExperience
        content={{ ...content, nextstrain: { title: "T", intro: "I", tree: "nextstrain/tree.json" } }}
        stats={null}
        phylo={null}
      />,
    );
    expect(screen.queryByRole("region", { name: "Variant tree" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Projects" })).not.toBeInTheDocument();
  });

  it("shows the command each slide runs in its eyebrow's place, and its part's folder", () => {
    render(<TourExperience content={content} stats={null} />);
    expect(document.getElementById("services")).toHaveTextContent("ls services/");
    expect(document.getElementById("services")).toHaveTextContent("~/lab-tour/what-we-do");
    expect(document.getElementById("infrastructure")).toHaveTextContent("ssh hpc");
    expect(document.getElementById("infrastructure")).toHaveTextContent("~/lab-tour/how-we-work");
    expect(document.getElementById("covid-19")).toHaveTextContent("cat covid-19/summary.txt");
    // The dark contact slide shows its command in the window bar.
    expect(document.getElementById("contact")).toHaveTextContent("cat contact.txt");
  });

  it("numbers every slide in its status line, out of the slides shown", () => {
    render(<TourExperience content={content} stats={null} />);
    const sections = Array.from(document.querySelectorAll<HTMLElement>("main > section"));
    const total = sections.length;
    sections.forEach((section, i) => {
      const frame = section.querySelector("[data-slide-frame]");
      expect(frame, section.id).not.toBeNull();
      // Every slide's status line counts it, and its window bar names the tour.
      expect(section).toHaveTextContent(`${String(i + 1).padStart(String(total).length, "0")}/${total}`);
      expect(section).toHaveTextContent("Lab tour · PGC Visayas");
    });
    // The welcome and contact slides are dark, as in the decks.
    expect(sections[0]!.querySelector("[data-slide-frame=dark]")).not.toBeNull();
    expect(sections.at(-1)!.querySelector("[data-slide-frame=dark]")).not.toBeNull();
  });

  it("puts every service's sample result on one slide, a figure and a question each, and only the names for Visual", async () => {
    render(<TourExperience content={content} stats={null} />);
    const slide = document.getElementById("results")!;
    expect(slide.querySelector("h2")).toHaveTextContent("Sample results from each service");
    expect(within(slide).getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(SHOWCASE_COPY.map((item) => item.service));
    expect(within(slide).getAllByRole("img")).toHaveLength(SHOWCASE_COPY.length);
    // Each card takes its service's icon from the services slide.
    expect([...slide.querySelectorAll("[data-service-icon]")].map((icon) => icon.getAttribute("data-service-icon"))).toEqual(
      SHOWCASE_COPY.map((item) => item.serviceId),
    );
    for (const item of SHOWCASE_COPY) expect(slide).toHaveTextContent(general(item.title));
    expect(slide).toHaveTextContent("Sample data for illustration, not from a real project");
    expect(document.querySelector("[id^=results-]")).toBeNull();

    await userEvent.click(screen.getByRole("radio", { name: "Visual" }));
    expect(within(slide).getAllByRole("heading", { level: 3 })).toHaveLength(SHOWCASE_COPY.length);
    expect(within(slide).queryByText(general(SHOWCASE_COPY[0]!.title))).not.toBeInTheDocument();
  });

  it("shows a project's story and its journey from sample to genome on one slide", () => {
    const project: TourProject = {
      id: "rusa",
      title: "First draft genome of the Visayan spotted deer",
      species: "Rusa alfredi",
      status: null,
      commonName: "Philippine spotted deer",
      image: null,
      imageFocus: null,
      imageTitle: null,
      imageCredit: null,
      conservation: null,
      facts: [],
      range: null,
      summary: "Summary",
      highlights: [],
      steps: [{ label: "Sample", note: "Ear tissue", state: "done" }],
      next: null,
      partners: [],
      citation: { text: "Javier et al. (2025), GigaByte", url: "https://doi.org/10.46471/gigabyte.150", note: "Data: GenBank" },
    };
    render(<TourExperience content={{ ...content, projects: { ...content.projects, items: [project] } }} stats={null} />);
    const ids = Array.from(document.querySelectorAll("main > section")).map((s) => s.id);
    expect(ids).toContain("projects");
    expect(ids).not.toContain("projects-genome");
    const slide = screen.getByRole("region", { name: "Projects" });
    expect(slide.querySelector("h2")).toHaveTextContent(content.projects.title);
    expect(slide).toHaveTextContent("From sample to genome");
    expect(slide).toHaveTextContent("Ear tissue");
    expect(slide.querySelector("a[href='https://doi.org/10.46471/gigabyte.150']")).not.toBeNull();
    expect(slide).toHaveTextContent("Data: GenBank");
  });

  it("sets the slides' scale before the first paint, from the window", () => {
    render(<TourExperience content={content} stats={null} />);
    const main = document.querySelector("main")!;
    expect(main.id).toBe("tour-main");
    const script = main.querySelector("script");
    expect(script?.innerHTML).toContain('getElementById("tour-main")');
    expect(script?.innerHTML).toContain("--s");
  });
});
