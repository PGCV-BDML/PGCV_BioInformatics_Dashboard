import { useEffect, useRef, type CSSProperties, type ReactNode, type RefObject } from "react";
import { InlineScript } from "./inline-script";
import o from "./opening.module.css";

/*
 * The tour's opening, about seven seconds: the lab's server rack beside a
 * monitor; the monitor boots and reports the cluster; "bioinformatics" is
 * typed at the prompt; Enter, and the welcome slide loads on the screen; then
 * the camera moves into the screen until it is the slide.
 *
 * It plays once when the tour opens, and again when Present mode starts on the
 * welcome slide or auto-advance comes back round to it. Any key, click or
 * clicker press finishes it (without moving to the next slide), and so does
 * scrolling it off screen. Phones, reduced motion and pages opened at another
 * slide get the welcome straight away; so does a page whose script never runs.
 */

/** The word typed at the prompt. The welcome's title draws the same word in its gradient. */
export const OPENING_WORD = "bioinformatics";

/**
 * In order: the room dark, the server booting, the word typed, Enter, the
 * welcome on the monitor, the camera's move into the screen, and done (the
 * welcome slide alone, as without the opening).
 */
export type OpeningPhase = "off" | "boot" | "type" | "enter" | "loaded" | "zoom" | "done";

/** Milliseconds between the beats. */
export const OPENING_MS = {
  dark: 650,
  firstLine: 300,
  line: 270,
  beforePrompt: 450,
  beforeTyping: 450,
  keyMin: 68,
  keyMax: 130,
  beforeEnter: 380,
  loading: 850,
  onScreen: 650,
  zoom: 1500,
} as const;

/** Keys that move the tour on. During the opening they only finish it. */
const ADVANCE_KEYS = new Set(["ArrowRight", "ArrowDown", "PageDown", " ", "Enter"]);

const MOTION = "(prefers-reduced-motion: no-preference)";
const CANVAS = "(min-width: 48rem)";

/** After this long without the page's script, the CSS shows the welcome anyway; don't start late. */
const LATEST_START_MS = 5500;

/**
 * Before the first paint, darkens the room when the opening will play, so the
 * welcome never flashes up first: not with reduced motion, on a phone (no
 * canvas), or when the address points at another slide.
 */
export const OPENING_SCRIPT = `(function(){try{var r=document.currentScript.previousElementSibling,m=window.matchMedia,h=location.hash;if(!r||!m||!m(${JSON.stringify(MOTION)}).matches||!m(${JSON.stringify(CANVAS)}).matches||(h&&h!=="#welcome"))return;r.setAttribute("data-phase","off")}catch(e){}})()`;

/** A fixed scatter, so the server and the browser draw the same lights. */
function scatter(seed: number) {
  let s = seed;
  return () => (s = (Math.imul(s, 1_103_515_245) + 12_345) >>> 0) / 4_294_967_296;
}
const rand = scatter(20_241_130);
const blink = () => ({ "--t": `${(0.7 + rand() * 2.4).toFixed(2)}s`, "--d": `${(-rand() * 3).toFixed(2)}s` }) as CSSProperties;
const CAP_LIGHT = blink();
const PORT_LIGHTS = Array.from({ length: 16 }, () => ({ style: blink(), orange: rand() < 0.3 }));
const NODE_LIGHTS = Array.from({ length: 4 }, () => [blink(), blink(), blink()]);
const BAY_LIGHTS = Array.from({ length: 12 }, () => blink());
/** 4 rows of 13 keys, then the space bar; key 25 (end of the second row) stands in for Enter. */
const KEY_COUNT = 53;
const SPACE_KEY = 52;
const ENTER_KEY = 25;

function Light({ style, orange = false }: { style: CSSProperties; orange?: boolean }) {
  return <i className={`${o.led} ${orange ? o.orange : ""}`} style={style} />;
}

/**
 * The HPC cluster: a network switch, its four compute nodes and its storage
 * server. In the room it stands left of the monitor; `free` lets a slide place it.
 */
export function ServerRack({ storage, free = false }: { storage: string | null; free?: boolean }) {
  return (
    <div className={`${o.rack} ${free ? o.free : ""}`}>
      <div className={o.cap}>
        <span>hpc</span>
        <Light style={CAP_LIGHT} />
      </div>
      <div className={`${o.unit} ${o.u1}`}>
        <span className={o.ports}>
          {PORT_LIGHTS.map((light, i) => (
            <Light key={i} style={light.style} orange={light.orange} />
          ))}
        </span>
      </div>
      {NODE_LIGHTS.map((lights, n) => (
        <div key={n} className={`${o.unit} ${o.u2}`}>
          <span className={o.label}>node0{n + 1}</span>
          <span className={o.vents} />
          <Light style={lights[0]!} />
          <Light style={lights[1]!} orange />
          <Light style={lights[2]!} />
        </div>
      ))}
      <div className={`${o.unit} ${o.u4}`}>
        <span className={o.label}>storage{storage ? ` · ${storage}` : ""}</span>
        <span className={o.bays}>
          {BAY_LIGHTS.map((style, i) => (
            <b key={i}>
              <Light style={style} orange />
            </b>
          ))}
        </span>
      </div>
      <div className={o.plinth} />
    </div>
  );
}

/** The room round the monitor: the rack, the desk, the monitor showing `children`, and its keyboard. */
function Room({ storage, children }: { storage: string | null; children: ReactNode }) {
  return (
    <div className={o.cam} aria-hidden="true">
      <span className={o.room} />
      <span className={o.grid} />
      <span className={o.glow} />
      <ServerRack storage={storage} />
      <span className={o.desk} />
      <div className={o.monitor}>
        <div className={o.bezel}>
          <div className={o.screen}>
            {children}
            <span className={o.glass} />
          </div>
          <span className={o.power} />
        </div>
        <span className={o.neck} />
        <span className={o.base} />
      </div>
      <div className={o.keyboard}>
        {Array.from({ length: KEY_COUNT }, (_, i) => (
          <i key={i} className={`${o.key} ${i === SPACE_KEY ? o.space : ""}`} data-key />
        ))}
      </div>
      <span className={o.dim} />
    </div>
  );
}

/** The terminal's prompt on the monitor: the folder, then what is typed into `typedRef`. */
function Prompt({ path, typedRef, children }: { path: string; typedRef: RefObject<HTMLSpanElement | null>; children?: ReactNode }) {
  return (
    <div className={o.prompt}>
      <p className={o.ps1}>
        visitor@pgcv-bdml <span>{path}</span>
      </p>
      <p className={o.cmd}>
        <span className={o.chev}>❯</span> <span ref={typedRef} className={o.typed} />
        <span className={o.caret} />
      </p>
      {children}
    </div>
  );
}

/** Runs the opening whenever it should play; see the top of this file. */
function useOpening(rootRef: RefObject<HTMLDivElement | null>, typedRef: RefObject<HTMLSpanElement | null>, run: number) {
  // Decided once, on the first run: React's development double-run must not undo it.
  const firstVisit = useRef<boolean | null>(null);

  useEffect(() => {
    const root = rootRef.current;
    const typed = typedRef.current;
    if (!root || !typed) return;
    const canPlay = () => Boolean(window.matchMedia?.(MOTION).matches && window.matchMedia(CANVAS).matches);
    if (firstVisit.current === null) {
      const box = root.getBoundingClientRect();
      firstVisit.current =
        root.dataset.phase === "off" &&
        performance.now() < LATEST_START_MS &&
        box.top < window.innerHeight / 2 &&
        box.bottom > window.innerHeight / 2;
    }
    if (!(run > 0 ? canPlay() : firstVisit.current)) {
      if (root.dataset.phase) root.dataset.phase = "done";
      return;
    }

    const lines = [...root.querySelectorAll<HTMLElement>("[data-line]")];
    const keys = [...root.querySelectorAll<HTMLElement>("[data-key]")];
    const timers = new Set<number>();
    let stopped = false;
    const later = (fn: () => void, ms: number) => {
      const t = window.setTimeout(() => {
        timers.delete(t);
        fn();
      }, ms);
      timers.add(t);
    };
    const wait = (ms: number) => new Promise<void>((resolve) => later(resolve, ms));
    const phase = (p: OpeningPhase) => {
      root.dataset.phase = p;
    };
    const press = (key = keys[Math.floor(Math.random() * SPACE_KEY)]) => {
      if (!key) return;
      key.dataset.hit = "";
      later(() => delete key.dataset.hit, 140);
    };

    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      finish();
      if (ADVANCE_KEYS.has(event.key)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };
    const onPointer = () => finish();
    // Finished once it leaves the screen, not before it first arrives (auto-advance scrolls back to it).
    let seen = false;
    const observer =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(
            (entries) => {
              for (const entry of entries) {
                if (entry.isIntersecting) seen = true;
                else if (seen) finish();
              }
            },
            { threshold: 0.35 },
          );

    function finish() {
      if (stopped) return;
      stopped = true;
      timers.forEach((t) => window.clearTimeout(t));
      timers.clear();
      typed!.textContent = OPENING_WORD;
      phase("done");
      window.removeEventListener("keydown", onKey, true);
      root!.removeEventListener("pointerdown", onPointer);
      observer?.disconnect();
    }

    // Capturing, so the first key finishes the opening before the tour sees it.
    window.addEventListener("keydown", onKey, true);
    root.addEventListener("pointerdown", onPointer);
    observer?.observe(root);

    const M = OPENING_MS;
    void (async () => {
      typed.textContent = "";
      lines.forEach((line) => delete line.dataset.on);
      keys.forEach((key) => delete key.dataset.hit);
      phase("off");
      await wait(M.dark);
      phase("boot");
      await wait(M.firstLine);
      for (const line of lines) {
        line.dataset.on = "";
        await wait(M.line);
      }
      await wait(M.beforePrompt);
      phase("type");
      await wait(M.beforeTyping);
      for (const letter of OPENING_WORD) {
        typed.textContent += letter;
        press();
        await wait(M.keyMin + Math.random() * (M.keyMax - M.keyMin));
      }
      await wait(M.beforeEnter);
      press(keys[ENTER_KEY]);
      phase("enter");
      await wait(M.loading);
      phase("loaded");
      await wait(M.onScreen);
      phase("zoom");
      await wait(M.zoom);
      finish();
    })();
    // A stopped run's timers are cleared, so its next `await` never resolves.

    return finish;
  }, [rootRef, typedRef, run]);
}

/**
 * The opening round the welcome slide (`children`). `facts` are the boot log's
 * lines from the welcome's facts; `storage` labels the rack's storage server.
 * `run` replays it each time it goes up (Present mode, auto-advance).
 */
export function Opening({
  facts,
  storage,
  run = 0,
  children,
}: {
  facts: string[];
  storage: string | null;
  run?: number;
  children: ReactNode;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const typedRef = useRef<HTMLSpanElement>(null);
  useOpening(rootRef, typedRef, run);
  const lines = ["hpc: 4 compute nodes online", ...facts, "lab tour ready"];

  return (
    <>
      {/* data-phase is the opening's alone: the script below sets it before React starts. */}
      <div ref={rootRef} className={o.root} suppressHydrationWarning>
        <Room storage={storage}>
          <div className={o.boot}>
            <p className={`${o.line} ${o.head}`} data-line>
              PGC Visayas · Bioinformatics &amp; Data Management Lab
            </p>
            {lines.map((line) => (
              <p key={line} className={o.line} data-line>
                <span className={o.ok}>[  OK  ]</span> {line}
              </p>
            ))}
          </div>
          <Prompt path="~" typedRef={typedRef}>
            <p className={o.out}>
              loading the lab tour…
              <span className={o.bar}>
                <i />
              </span>
            </p>
          </Prompt>
        </Room>
        <div className={o.shot}>{children}</div>
      </div>
      <InlineScript html={OPENING_SCRIPT} />
    </>
  );
}

/** Milliseconds from the start of the closing until it rests on its thank-you. */
export const CLOSING_MS = 6000;

/** Runs the closing each time `on` is set with a new `run`; `on` false puts the contact slide back. */
function useClosing(rootRef: RefObject<HTMLDivElement | null>, typedRef: RefObject<HTMLSpanElement | null>, run: number, on: boolean) {
  useEffect(() => {
    const root = rootRef.current;
    const typed = typedRef.current;
    if (!root || !typed) return;
    const canPlay = Boolean(window.matchMedia?.(MOTION).matches && window.matchMedia(CANVAS).matches);
    if (!on || run === 0 || !canPlay) {
      if (root.dataset.phase) root.dataset.phase = "done";
      return;
    }
    const timers = new Set<number>();
    const wait = (ms: number) =>
      new Promise<void>((resolve) => {
        const t = window.setTimeout(() => {
          timers.delete(t);
          resolve();
        }, ms);
        timers.add(t);
      });
    const phase = (p: string) => {
      root.dataset.phase = p;
    };
    void (async () => {
      typed.textContent = "";
      // The camera starts inside the screen, where the contact slide is, then pulls back.
      phase("held");
      await wait(60);
      phase("unzoom");
      await wait(1500);
      phase("logout");
      await wait(450);
      for (const letter of "logout") {
        typed.textContent += letter;
        await wait(OPENING_MS.keyMin + Math.random() * (OPENING_MS.keyMax - OPENING_MS.keyMin));
      }
      await wait(350);
      phase("bye");
    })();
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      phase("done");
    };
  }, [rootRef, typedRef, run, on]);
}

/**
 * The tour's last move, the opening in reverse: from the contact slide the
 * camera pulls back out of the monitor into the server room, `logout` is typed
 * and the screen thanks the visitors. Played by Present mode (one more press on
 * the last slide, or auto-advance before it starts over); `on` false ends it.
 */
export function Closing({ run, on, children }: { run: number; on: boolean; children: ReactNode }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const typedRef = useRef<HTMLSpanElement>(null);
  useClosing(rootRef, typedRef, run, on);
  return (
    <div ref={rootRef} className={o.root}>
      <Room storage={null}>
        <Prompt path="~/lab-tour/who-we-are" typedRef={typedRef}>
          <div className={o.bye}>
            <p className={o.byeBig}>Thank you for visiting!</p>
            <p className={o.byeSite}>pgcvisayas.upv.edu.ph · @PGCVisayas</p>
            <p className={o.byeClosed}>Connection to pgcv-bdml closed.</p>
          </div>
        </Prompt>
      </Room>
      <div className={o.shot}>{children}</div>
    </div>
  );
}
