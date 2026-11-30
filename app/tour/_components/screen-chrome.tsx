import type { SlideMeta } from "./slide-frame";
import { partPath, TOUR_PARTS } from "./tour-parts";
import c from "./screen-chrome.module.css";

/*
 * Every slide is a window on the lab's server: a title bar with the folder the
 * tour is in, and a status line with the four parts and one light per slide
 * (tmux's, more or less). Both are decoration: aria-hidden, and only on the
 * canvas.
 */

export const chrome = { mono: c.mono, label: c.label };

type Tone = "light" | "dark";

/** The window's title bar. A slide whose words don't show its command (the dark ones) shows it here. */
export function WindowBar({ meta, tone, command }: { meta?: SlideMeta; tone: Tone; command?: string }) {
  return (
    <div className={`${c.bar} ${tone === "dark" ? c.dark : ""}`} aria-hidden="true">
      <i style={{ background: "#ff8601" }} />
      <i style={{ background: "#9c1f7a" }} />
      <i style={{ background: "#0176c3" }} />
      <span className={c.path}>
        visitor@pgcv-bdml: <b>{partPath(meta?.part ?? 0)}</b>
      </span>
      {command && (
        <span className={c.cmd}>
          <span className={c.chev}>❯</span> {command}
        </span>
      )}
      <span className={c.who}>Lab tour · PGC Visayas</span>
    </div>
  );
}

/** The status line, in the footer's place: the host, the four parts, a light per slide and the count. */
export function StatusLine({ meta, tone }: { meta: SlideMeta; tone: Tone }) {
  const width = String(meta.total).length;
  return (
    <div className={`${c.status} ${tone === "dark" ? c.dark : ""}`} aria-hidden="true">
      <span className={c.host}>● pgcv-bdml</span>
      {TOUR_PARTS.map((part, i) => (
        <span key={part.folder} className={c.win} data-on={meta.part === i + 1 ? "" : undefined}>
          {i + 1}:{part.folder}
          {meta.part === i + 1 ? "*" : ""}
        </span>
      ))}
      <span className={c.spacer} />
      <span className={c.lights}>
        {Array.from({ length: meta.total }, (_, i) => (
          <i key={i} data-past={i < meta.number - 1 ? "" : undefined} data-now={i === meta.number - 1 ? "" : undefined} />
        ))}
      </span>
      <span className={c.count}>
        {String(meta.number).padStart(width, "0")}/{meta.total}
      </span>
    </div>
  );
}

/** The command a slide "runs", in its eyebrow's place: `❯ ls services/`. */
export function PromptEyebrow({ command }: { command: string }) {
  return (
    <span className={c.prompt}>
      <span className={c.chev} aria-hidden="true">
        ❯
      </span>
      {command}
      <span className={c.caret} aria-hidden="true" />
    </span>
  );
}
