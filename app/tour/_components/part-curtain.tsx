import { useEffect, useRef } from "react";
import { partCommand, partPath, TOUR_PARTS } from "./tour-parts";
import c from "./part-curtain.module.css";

/*
 * Between two parts of the tour, in Present mode: the terminal types
 * `cd ../how-we-work`, the part's name and its slides show, and the curtain
 * lifts off the part's first slide. About 1.7 seconds, and any key finishes it
 * without moving on. It is not a slide: the tour's count stays the same.
 */

/** Keys that move the tour on: during the curtain they only lift it. */
const ADVANCE_KEYS = new Set(["ArrowRight", "ArrowDown", "PageDown", " ", "Enter"]);

const MS = { start: 150, key: 30, beforeName: 150, name: 650, lift: 300 } as const;

export function PartCurtain({ part, slides, onDone }: { part: number; slides: string[]; onDone: () => void }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const typedRef = useRef<HTMLSpanElement>(null);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });

  useEffect(() => {
    const root = rootRef.current;
    const typed = typedRef.current;
    if (!root || !typed) return;
    const command = partCommand(part);
    const timers = new Set<number>();
    let stopped = false;
    const wait = (ms: number) =>
      new Promise<void>((resolve) => {
        const t = window.setTimeout(() => {
          timers.delete(t);
          resolve();
        }, ms);
        timers.add(t);
      });
    const stop = () => {
      stopped = true;
      timers.forEach((t) => window.clearTimeout(t));
      window.removeEventListener("keydown", onKey, true);
    };
    const finish = () => {
      if (stopped) return;
      stop();
      done.current();
    };
    function onKey(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      finish();
      if (ADVANCE_KEYS.has(event.key)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }
    window.addEventListener("keydown", onKey, true);
    void (async () => {
      await wait(MS.start);
      for (const letter of command) {
        typed.textContent += letter;
        await wait(MS.key);
      }
      await wait(MS.beforeName);
      root.dataset.state = "named";
      await wait(MS.name);
      root.dataset.state = "lifting";
      await wait(MS.lift);
      finish();
    })();
    return stop;
  }, [part]);

  const name = TOUR_PARTS[part - 1]?.name ?? "";
  return (
    <div ref={rootRef} className={c.curtain} data-state="typing" aria-hidden="true">
      <div className={c.inner}>
        <p className={c.ps1}>
          visitor@pgcv-bdml <span>{partPath(part - 1)}</span>
        </p>
        <p className={c.cmd}>
          <span className={c.chev}>❯</span> <span ref={typedRef} />
          <span className={c.caret} />
        </p>
        <p className={c.kick}>
          Part {part} of {TOUR_PARTS.length}
        </p>
        <p className={c.name}>
          <span className={c.num}>{String(part).padStart(2, "0")}</span>
          {name}
        </p>
        <p className={c.list}>{slides.join(" · ")}</p>
      </div>
    </div>
  );
}
