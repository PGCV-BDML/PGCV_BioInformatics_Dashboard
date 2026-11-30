/**
 * Lab Tour content model. The live copy is tour.json in the private
 * pgcv-tour-content repo (see lib/tour-content.ts); FALLBACK_TOUR below is
 * used when GitHub is unreachable or the file fails validation, so a tour
 * never shows an error page in front of visitors.
 */

import { isSafeTourPhyloPath } from "@/lib/tour-phylo";
import { isSafeTourVirusPath } from "@/lib/tour-virus";

/**
 * Who the tour is written for. Visual is for a screen nobody reads aloud
 * (a lobby, a noisy room): slides keep their pictures and numbers and drop
 * most of their words, and Present mode starts with auto-advance on. What
 * text it does show is the General copy unless a `visual` version is given.
 */
export const AUDIENCES = ["students", "general", "technical", "visual"] as const;
export type Audience = (typeof AUDIENCES)[number];

export const AUDIENCE_LABELS: Record<Audience, string> = {
  students: "Students",
  general: "General",
  technical: "Technical",
  visual: "Visual",
};

/** A plain string, or one string per audience with `general` required. */
export type TourText = string | ({ general: string } & Partial<Record<Audience, string>>);

export const SERVICE_COLORS = ["purple", "magenta", "mint", "coral", "indigo"] as const;
export type ServiceColor = (typeof SERVICE_COLORS)[number];

export type TourService = {
  id: string;
  code: string;
  color: ServiceColor;
  name: string;
  tag: string;
  summary: TourText;
};

export type TourSpec = { value: string; unit: string; label: string };

export type TourInfrastructureItem = {
  id: string;
  kicker: string;
  name: string;
  image: string | null;
  description: TourText;
  specs: TourSpec[];
};

/**
 * A training on the trainings slide: an icon on the path, then `scale` (what
 * it works on, e.g. "One gene"), the name and a one-line `summary`. `id`
 * picks the icon (see training-icons.tsx); without one it is the name as a
 * slug, so "Basic Coding" draws the basic-coding icon.
 */
export type TourTraining = {
  id: string;
  color: ServiceColor;
  name: string;
  scale: string | null;
  summary: TourText | null;
};

/** Trainings without a `color` take these in turn: navy, deep teal, magenta, teal, purple. */
const TRAINING_COLORS: ServiceColor[] = ["indigo", "coral", "magenta", "mint", "purple"];

/** "16S Metabarcoding Analysis" -> "16s-metabarcoding-analysis". */
export function trainingSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export type TourMember = {
  id: string;
  nickname: string;
  fullName: string;
  position: string;
  image: string | null;
};

export const PROJECT_STEP_STATES = ["done", "now", "next"] as const;
export type ProjectStepState = (typeof PROJECT_STEP_STATES)[number];

export type TourProjectStep = { label: string; note: string; state: ProjectStepState };

export type TourProject = {
  id: string;
  title: string;
  /** Scientific name, shown in italics, e.g. "Rusa alfredi". */
  species: string | null;
  /** Everyday name shown after the species, e.g. "Philippine spotted deer". */
  commonName: string | null;
  status: string | null;
  image: string | null;
  /** Which part of the photo stays in frame when it is cropped, as CSS "x% y%". */
  imageFocus: string | null;
  /** Caption on the photo, e.g. "Meet Abraham". */
  imageTitle: string | null;
  /** Shown on the photo; required in practice for any photo we didn't take. */
  imageCredit: string | null;
  /** Red List badge on the photo, e.g. { code: "EN", label: "Endangered · IUCN Red List" }. */
  conservation: { code: string; label: string } | null;
  /** Short extra chips on the photo, e.g. "~700 adults left in the wild". */
  facts: string[];
  /** Where the species lives; `former` islands are shown struck through. */
  range: { title: string; current: string[]; former: string[] } | null;
  summary: TourText;
  highlights: TourSpec[];
  /** Sample-to-result timeline. */
  steps: TourProjectStep[];
  /** "What's next" line under the timeline. */
  next: TourText | null;
  partners: string[];
  /** Paper to cite; `url` (usually the DOI link) also becomes a QR code. */
  citation: { text: string; url: string; note: string | null } | null;
};

export type TourVideo = {
  id: string;
  title: string;
  duration: string | null;
  youtubeId: string | null;
  url: string | null;
};

export type TourContent = {
  hero: {
    eyebrow: string;
    /**
     * One **word** in double stars is drawn in the gradient, and the words before it
     * become a smaller line above ("Welcome to the **Bioinformatics** and …"). Without
     * stars, the last word is.
     */
    title: string;
    /** The line under the title, e.g. the centre's name. */
    byline: string | null;
    intro: TourText;
    facts: { value: string; label: string }[];
  };
  services: { title: string; intro: TourText; items: TourService[] };
  infrastructure: { title: string; analogy: TourText; items: TourInfrastructureItem[] };
  trainings: { title: string; intro: TourText; takeaway: TourText | null; items: TourTraining[] };
  projects: { title: string; intro: TourText; items: TourProject[] };
  covid: { title: string; intro: TourText };
  /** Variant tree slide; `tree` is a nextstrain/*.json path in the content repo. */
  nextstrain: { title: string; intro: TourText; tree: string } | null;
  /**
   * 3D virus slide; `scene`, `structure` and `data` are pgc-covid-exhibit/
   * paths in the content repo (the virus recipe, spike PDB and public data).
   */
  virusModel: { title: string; intro: TourText; scene: string; structure: string; data: string } | null;
  /**
   * Lab map slide; `src` is a self-contained lab-map/*.html page in the
   * content repo, served sandboxed by /api/tour/lab-map.
   */
  labMap: { title: string; intro: TourText | null; src: string } | null;
  team: {
    title: string;
    intro: TourText;
    members: TourMember[];
  };
  videos: { title: string; items: TourVideo[] };
  /** Optional Present-mode background track; an audio/* path in the content repo. */
  music: string | null;
  contact: {
    title: string;
    intro: TourText;
    emails: { label: string; address: string }[];
    social: { handle: string; platforms: string[] } | null;
    /** Links shown as QR codes so visitors can scan them on the way out. */
    qrCodes: { label: string; url: string }[];
  };
};

export function resolveText(text: TourText, audience: Audience): string {
  if (typeof text === "string") return text;
  return text[audience] || text.general;
}

export type TextSpan = { text: string; italic: boolean };

/**
 * Splits tour copy on `*...*` so scientific names can be set in italics, e.g.
 * "scaffolded against *Cervus elaphus*". A lone asterisk is kept as typed.
 */
export function italicSpans(text: string): TextSpan[] {
  const spans: TextSpan[] = [];
  let last = 0;
  for (const match of text.matchAll(/\*([^*\n]+)\*/g)) {
    if (match.index > last) spans.push({ text: text.slice(last, match.index), italic: false });
    spans.push({ text: match[1]!, italic: true });
    last = match.index + match[0].length;
  }
  if (last < text.length) spans.push({ text: text.slice(last), italic: false });
  return spans;
}

/** Repo-relative image paths we are willing to proxy from the content repo. */
export function isSafeTourAssetPath(path: string): boolean {
  if (!path || path.length > 256 || path.includes("\\")) return false;
  const segments = path.split("/");
  if (segments[0] !== "images" || segments.length < 2) return false;
  if (!segments.every((s) => s.length > 0 && !s.startsWith("."))) return false;
  return /\.(jpe?g|png|webp)$/i.test(path);
}

/** Background music for Present mode: audio/*.{mp3,m4a,ogg} in the content repo. */
export function isSafeTourAudioPath(path: string): boolean {
  if (!path || path.length > 256 || path.includes("\\")) return false;
  const segments = path.split("/");
  if (segments[0] !== "audio" || segments.length < 2) return false;
  if (!segments.every((s) => s.length > 0 && !s.startsWith("."))) return false;
  return /\.(mp3|m4a|ogg)$/i.test(path);
}

/** The one kind of HTML page the lab map slide may load from the content repo. */
export function isSafeTourLabMapPath(path: string): boolean {
  if (!path || path.length > 256 || path.includes("\\")) return false;
  const segments = path.split("/");
  if (segments[0] !== "lab-map" || segments.length < 2) return false;
  if (!segments.every((s) => s.length > 0 && !s.startsWith("."))) return false;
  return /\.html$/i.test(path);
}

/** Where the tour frames the lab map page. */
export const TOUR_LAB_MAP_URL = "/api/tour/lab-map";

/**
 * Policy the lab map page is served with. `sandbox` without allow-same-origin
 * gives it an opaque origin; it may run its own inline code plus three.js from
 * jsDelivr, and nothing else leaves the page.
 */
export const LAB_MAP_CSP = [
  "sandbox allow-scripts",
  "default-src 'none'",
  "script-src 'unsafe-inline' https://cdn.jsdelivr.net",
  "connect-src https://cdn.jsdelivr.net",
  "style-src 'unsafe-inline'",
  "img-src data: blob:",
  "font-src data:",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'self'",
].join("; ");

const assetUrl = (path: string) => `/api/tour/asset/${path.split("/").map(encodeURIComponent).join("/")}`;

export function tourAssetUrl(path: string | null): string | null {
  return path && isSafeTourAssetPath(path) ? assetUrl(path) : null;
}

export function tourMusicUrl(path: string | null): string | null {
  return path && isSafeTourAudioPath(path) ? assetUrl(path) : null;
}

// --- Parsing -----------------------------------------------------------------

export class TourContentError extends Error {}

type Obj = Record<string, unknown>;

function obj(value: unknown, where: string): Obj {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new TourContentError(`${where} must be an object`);
  }
  return value as Obj;
}

function str(value: unknown, where: string): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new TourContentError(`${where} must be a non-empty string`);
  }
  return value.trim();
}

function optStr(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function arr(value: unknown, where: string): unknown[] {
  if (!Array.isArray(value)) throw new TourContentError(`${where} must be an array`);
  return value;
}

function text(value: unknown, where: string): TourText {
  if (typeof value === "string") return str(value, where);
  const o = obj(value, where);
  const out: { general: string } & Partial<Record<Audience, string>> = {
    general: str(o.general, `${where}.general`),
  };
  for (const audience of AUDIENCES) {
    const v = optStr(o[audience]);
    if (v) out[audience] = v;
  }
  return out;
}

function strList(value: unknown, where: string): string[] {
  return arr(value ?? [], where).flatMap((v) => (typeof v === "string" && v.trim() ? [v.trim()] : []));
}

/** "35% 50%"-style crop focus; anything else falls back to the centre. */
function focus(value: unknown): string | null {
  const v = optStr(value);
  return v && /^(100|\d{1,2})% (100|\d{1,2})%$/.test(v) ? v : null;
}

/** Only http(s) links, so a typo can never become a javascript: URL or QR code. */
function httpsUrl(value: unknown): string | null {
  const url = optStr(value);
  if (!url) return null;
  try {
    return ["https:", "http:"].includes(new URL(url).protocol) ? url : null;
  } catch {
    return null;
  }
}

function project(p: unknown, i: number): TourProject {
  const where = `projects.items[${i}]`;
  const o = obj(p, where);

  const conservation = o.conservation == null ? null : obj(o.conservation, `${where}.conservation`);
  const range = o.range == null ? null : obj(o.range, `${where}.range`);
  const citation = o.citation == null ? null : obj(o.citation, `${where}.citation`);
  const citationUrl = citation ? httpsUrl(citation.url) : null;

  return {
    id: str(o.id, `${where}.id`),
    title: str(o.title, `${where}.title`),
    species: optStr(o.species),
    commonName: optStr(o.commonName),
    status: optStr(o.status),
    image: image(o.image),
    imageFocus: focus(o.imageFocus),
    imageTitle: optStr(o.imageTitle),
    imageCredit: optStr(o.imageCredit),
    conservation: conservation
      ? { code: str(conservation.code, `${where}.conservation.code`), label: str(conservation.label, `${where}.conservation.label`) }
      : null,
    facts: strList(o.facts, `${where}.facts`),
    range: range
      ? {
          title: optStr(range.title) ?? "Where it lives",
          current: strList(range.current, `${where}.range.current`),
          former: strList(range.former, `${where}.range.former`),
        }
      : null,
    summary: text(o.summary, `${where}.summary`),
    highlights: arr(o.highlights ?? [], `${where}.highlights`).map((h, j) => {
      const ho = obj(h, `${where}.highlights[${j}]`);
      return {
        value: str(ho.value, `${where}.highlights[${j}].value`),
        unit: optStr(ho.unit) ?? "",
        label: optStr(ho.label) ?? "",
      };
    }),
    steps: arr(o.steps ?? [], `${where}.steps`).map((st, j) => {
      const so = obj(st, `${where}.steps[${j}]`);
      const state = optStr(so.state);
      return {
        label: str(so.label, `${where}.steps[${j}].label`),
        note: optStr(so.note) ?? "",
        // Anything unrecognised reads as finished rather than failing the whole tour.
        state: PROJECT_STEP_STATES.find((s) => s === state) ?? "done",
      };
    }),
    next: o.next == null ? null : text(o.next, `${where}.next`),
    partners: strList(o.partners, `${where}.partners`),
    citation:
      citation && citationUrl
        ? { text: str(citation.text, `${where}.citation.text`), url: citationUrl, note: optStr(citation.note) }
        : null,
  };
}

function image(value: unknown): string | null {
  const path = optStr(value);
  return path && isSafeTourAssetPath(path) ? path : null;
}

export function parseTourContent(raw: unknown): TourContent {
  const root = obj(raw, "tour.json");
  if (root.version !== 1) {
    throw new TourContentError("tour.json version must be 1");
  }

  const hero = obj(root.hero, "hero");
  const services = obj(root.services, "services");
  const infra = obj(root.infrastructure, "infrastructure");
  const trainings = obj(root.trainings, "trainings");
  const covid = obj(root.covid, "covid");
  const team = obj(root.team, "team");
  const videos = obj(root.videos ?? { title: "Videos", items: [] }, "videos");
  const projects = obj(root.projects ?? { title: "Projects", intro: "Projects", items: [] }, "projects");
  const nextstrain = root.nextstrain ? obj(root.nextstrain, "nextstrain") : null;
  const virusModel = root.virusModel ? obj(root.virusModel, "virusModel") : null;
  const labMap = root.labMap ? obj(root.labMap, "labMap") : null;
  const contact = obj(root.contact, "contact");
  const social = contact.social ? obj(contact.social, "contact.social") : null;

  return {
    hero: {
      eyebrow: str(hero.eyebrow, "hero.eyebrow"),
      title: str(hero.title, "hero.title"),
      byline: optStr(hero.byline),
      intro: text(hero.intro, "hero.intro"),
      facts: arr(hero.facts, "hero.facts").map((f, i) => {
        const o = obj(f, `hero.facts[${i}]`);
        return {
          value: str(o.value, `hero.facts[${i}].value`),
          label: str(o.label, `hero.facts[${i}].label`),
        };
      }),
    },
    services: {
      title: str(services.title, "services.title"),
      intro: text(services.intro, "services.intro"),
      items: arr(services.items, "services.items").map((s, i) => {
        const o = obj(s, `services.items[${i}]`);
        const color = o.color as ServiceColor;
        return {
          id: str(o.id, `services.items[${i}].id`),
          code: str(o.code, `services.items[${i}].code`),
          color: SERVICE_COLORS.includes(color) ? color : "purple",
          name: str(o.name, `services.items[${i}].name`),
          tag: optStr(o.tag) ?? "",
          summary: text(o.summary, `services.items[${i}].summary`),
        };
      }),
    },
    infrastructure: {
      title: str(infra.title, "infrastructure.title"),
      analogy: text(infra.analogy, "infrastructure.analogy"),
      items: arr(infra.items, "infrastructure.items").map((it, i) => {
        const o = obj(it, `infrastructure.items[${i}]`);
        return {
          id: str(o.id, `infrastructure.items[${i}].id`),
          kicker: optStr(o.kicker) ?? "",
          name: str(o.name, `infrastructure.items[${i}].name`),
          image: image(o.image),
          description: text(o.description, `infrastructure.items[${i}].description`),
          specs: arr(o.specs ?? [], `infrastructure.items[${i}].specs`).map((sp, j) => {
            const so = obj(sp, `infrastructure.items[${i}].specs[${j}]`);
            return {
              value: str(so.value, `infrastructure.items[${i}].specs[${j}].value`),
              unit: optStr(so.unit) ?? "",
              label: optStr(so.label) ?? "",
            };
          }),
        };
      }),
    },
    trainings: {
      title: str(trainings.title, "trainings.title"),
      intro: text(trainings.intro, "trainings.intro"),
      takeaway: trainings.takeaway == null ? null : text(trainings.takeaway, "trainings.takeaway"),
      items: arr(trainings.items, "trainings.items").map((t, i) => {
        const where = `trainings.items[${i}]`;
        const o = obj(t, where);
        const name = str(o.name, `${where}.name`);
        const color = o.color as ServiceColor;
        return {
          id: optStr(o.id) ?? trainingSlug(name),
          color: SERVICE_COLORS.includes(color) ? color : TRAINING_COLORS[i % TRAINING_COLORS.length]!,
          name,
          scale: optStr(o.scale),
          summary: o.summary == null ? null : text(o.summary, `${where}.summary`),
        };
      }),
    },
    projects: {
      title: str(projects.title, "projects.title"),
      intro: text(projects.intro, "projects.intro"),
      items: arr(projects.items ?? [], "projects.items").map(project),
    },
    covid: {
      title: str(covid.title, "covid.title"),
      intro: text(covid.intro, "covid.intro"),
    },
    nextstrain:
      nextstrain && isSafeTourPhyloPath(optStr(nextstrain.tree) ?? "")
        ? {
            title: str(nextstrain.title, "nextstrain.title"),
            intro: text(nextstrain.intro, "nextstrain.intro"),
            tree: str(nextstrain.tree, "nextstrain.tree"),
          }
        : null,
    virusModel:
      virusModel &&
      isSafeTourVirusPath(optStr(virusModel.scene) ?? "", "json") &&
      isSafeTourVirusPath(optStr(virusModel.structure) ?? "", "pdb") &&
      isSafeTourVirusPath(optStr(virusModel.data) ?? "", "json")
        ? {
            title: str(virusModel.title, "virusModel.title"),
            intro: text(virusModel.intro, "virusModel.intro"),
            scene: str(virusModel.scene, "virusModel.scene"),
            structure: str(virusModel.structure, "virusModel.structure"),
            data: str(virusModel.data, "virusModel.data"),
          }
        : null,
    labMap:
      labMap && isSafeTourLabMapPath(optStr(labMap.src) ?? "")
        ? {
            title: str(labMap.title, "labMap.title"),
            intro: labMap.intro == null ? null : text(labMap.intro, "labMap.intro"),
            src: str(labMap.src, "labMap.src"),
          }
        : null,
    team: {
      title: str(team.title, "team.title"),
      intro: text(team.intro, "team.intro"),
      members: arr(team.members, "team.members").map((m, i) => {
        const o = obj(m, `team.members[${i}]`);
        return {
          id: str(o.id, `team.members[${i}].id`),
          nickname: str(o.nickname, `team.members[${i}].nickname`),
          fullName: optStr(o.fullName) ?? str(o.nickname, `team.members[${i}].nickname`),
          position: str(o.position, `team.members[${i}].position`),
          image: image(o.image),
        };
      }),
    },
    videos: {
      title: optStr(videos.title) ?? "Videos",
      items: arr(videos.items ?? [], "videos.items").flatMap((v, i) => {
        const o = obj(v, `videos.items[${i}]`);
        const youtubeId = optStr(o.youtubeId);
        const url = optStr(o.url);
        const validYoutube = youtubeId && /^[A-Za-z0-9_-]{11}$/.test(youtubeId) ? youtubeId : null;
        const validUrl = url && /^https:\/\//.test(url) ? url : null;
        if (!validYoutube && !validUrl) return [];
        return [{
          id: str(o.id, `videos.items[${i}].id`),
          title: str(o.title, `videos.items[${i}].title`),
          duration: optStr(o.duration),
          youtubeId: validYoutube,
          url: validYoutube ? null : validUrl,
        }];
      }),
    },
    music: isSafeTourAudioPath(optStr(root.music) ?? "") ? str(root.music, "music") : null,
    contact: {
      title: str(contact.title, "contact.title"),
      intro: text(contact.intro, "contact.intro"),
      emails: arr(contact.emails, "contact.emails").map((e, i) => {
        const o = obj(e, `contact.emails[${i}]`);
        return {
          label: str(o.label, `contact.emails[${i}].label`),
          address: str(o.address, `contact.emails[${i}].address`),
        };
      }),
      social: social
        ? {
            handle: str(social.handle, "contact.social.handle"),
            platforms: arr(social.platforms ?? [], "contact.social.platforms").flatMap((p) =>
              typeof p === "string" && p.trim() ? [p.trim()] : [],
            ),
          }
        : null,
      qrCodes: arr(contact.qrCodes ?? [], "contact.qrCodes").flatMap((q, i) => {
        const o = obj(q, `contact.qrCodes[${i}]`);
        const url = httpsUrl(o.url);
        return url ? [{ label: str(o.label, `contact.qrCodes[${i}].label`), url }] : [];
      }),
    },
  };
}

// --- Built-in fallback (text only; no portraits) ------------------------------

export const FALLBACK_TOUR: TourContent = {
  hero: {
    eyebrow: "Lab tour",
    title: "Welcome to the **Bioinformatics** and Data Management Laboratory",
    byline: "Philippine Genome Center Visayas",
    intro: "We turn raw DNA and RNA sequence data into answers — and train the next generation of bioinformaticians.",
    facts: [
      { value: "120", label: "CPU cores in our HPC server" },
      { value: "360 TB", label: "of genomic data storage" },
    ],
  },
  services: {
    title: "Our services",
    intro: "From a single gene to a whole genome — for researchers, hospitals, agencies and schools.",
    items: [
      { id: "sequence-assembly", code: "SA", color: "purple", name: "Sequence Assembly", tag: "amplicons to whole genomes", summary: "Rebuilding a full DNA sequence from many small fragments — from PCR amplicons up to whole genomes." },
      { id: "dna-barcoding", code: "BC", color: "magenta", name: "DNA Barcoding", tag: "fish · plants · microbes", summary: "Identifying species from a short, standard stretch of DNA." },
      { id: "metagenomics", code: "MG", color: "mint", name: "Metagenomics", tag: "16S / 18S rRNA", summary: "Finding out which microbes live together in an environment." },
      { id: "transcriptomics", code: "TX", color: "coral", name: "Transcriptomics", tag: "RNA-seq", summary: "Measuring which genes are switched on or off, and how strongly." },
      { id: "training", code: "TR", color: "indigo", name: "Bioinformatics Training", tag: "students · researchers", summary: "Hands-on courses from basic coding to whole-genome analysis." },
    ],
  },
  infrastructure: {
    title: "Our computing infrastructure",
    analogy: "A laptop would take weeks to process one genome. Our HPC server does it in hours.",
    items: [
      {
        id: "hpc",
        kicker: "High-performance computing",
        name: "HPC Server",
        image: null,
        description: "Where every assembly, barcoding tree and gene expression analysis is computed.",
        specs: [
          { value: "120", unit: "cores", label: "processing power" },
          { value: "640", unit: "GB", label: "RAM (memory)" },
          { value: "360", unit: "TB", label: "storage" },
        ],
      },
    ],
  },
  trainings: {
    title: "Bioinformatics trainings",
    intro: "Hands-on workshops for students, researchers and partner institutions — run in our own computer lab.",
    takeaway: "From your first command to a whole genome — every workshop hands-on.",
    items: [
      { id: "basic-coding", color: "indigo", name: "Basic Coding", scale: "The basics", summary: "The Linux command line and your first scripts: the everyday tools of the trade." },
      { id: "primer-designing", color: "coral", name: "Primer Designing", scale: "One gene", summary: "Choosing the short DNA pieces that let PCR copy only the gene you want to study." },
      { id: "dna-barcoding", color: "magenta", name: "DNA Barcoding", scale: "One gene", summary: "Telling which species a sample came from, using one short, standard stretch of its DNA." },
      { id: "16s-metabarcoding-analysis", color: "mint", name: "16S Metabarcoding Analysis", scale: "Many microbes", summary: "Finding out which bacteria live in a sample, and how many, from one gene they all share." },
      { id: "whole-genome-assembly", color: "purple", name: "Whole Genome Assembly", scale: "A whole genome", summary: "Piecing millions of short DNA reads back together into an organism’s full genome." },
    ],
  },
  projects: { title: "Research projects", intro: "Genomes we have sequenced and assembled.", items: [] },
  covid: {
    title: "COVID-19 genomic surveillance",
    intro: "Our lab was at the forefront of the region's biosurveillance effort during the pandemic.",
  },
  nextstrain: null,
  virusModel: null,
  labMap: null,
  team: { title: "Meet our bioinfo team", intro: "The Bioinformatics and Data Management Laboratory, PGC Visayas.", members: [] },
  videos: { title: "Videos", items: [] },
  music: null,
  contact: {
    title: "Have a sample, a dataset or a question?",
    intro: "Request a service, join a training, or apply for an internship.",
    emails: [{ label: "Bioinformatics Laboratory", address: "bioinfo.pgc.upvisayas@up.edu.ph" }],
    social: { handle: "@PGCVisayas", platforms: [] },
    qrCodes: [],
  },
};
