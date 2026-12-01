import type { CSSProperties, ReactNode } from "react";
import { PromptEyebrow, StatusLine, WindowBar } from "./screen-chrome";
import styles from "./slide.module.css";
import motion from "./tour-motion.module.css";

/**
 * Where a slide sits in the tour: its number, its part (0 is the opening; see
 * tour-parts.ts) and the command it "runs", shown in place of its eyebrow.
 */
export type SlideMeta = { number: number; total: number; part?: number; command?: string };

const delay = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;

/**
 * A light slide: the decks' frame. The logo-gradient line and the dot grid,
 * then the eyebrow, the title (at most two lines), the intro under it, the
 * main element, the takeaway at the foot of the content area, and the footer
 * with the source, the logo, the tour's title and the slide number.
 *
 * On the canvas the main element gets the room left between the header and
 * the takeaway, so its children can fill it with `canvas:h-full`. `aside`
 * (a slide's headline numbers) sits at the right end of the title's row.
 */
export function LightSlide({
  meta,
  eyebrow,
  title,
  intro,
  takeaway,
  source,
  aside,
  children,
  mainClassName = "",
}: {
  meta: SlideMeta;
  eyebrow: ReactNode;
  title: ReactNode;
  intro?: ReactNode;
  takeaway?: ReactNode;
  source?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
  mainClassName?: string;
}) {
  return (
    <div className={`${styles.light} ${source ? styles.hasSource : ""}`} data-slide-frame="light">
      <span className={styles.topline} aria-hidden="true" />
      <WindowBar meta={meta} tone="light" />
      <span className={styles.dots} aria-hidden="true" />
      <div className={styles.wrap} data-slide-wrap>
        <p className={styles.eyebrow}>
          {meta.command ? (
            <span className={motion.fadeIn} style={delay(150)}>
              <PromptEyebrow command={meta.command} />
            </span>
          ) : (
            <>
              <span className={`${styles.ebar} ${motion.growX}`} aria-hidden="true" />
              <span className={motion.fadeIn} style={delay(150)}>
                {eyebrow}
              </span>
            </>
          )}
        </p>
        <h2 className={`${styles.title} ${motion.enter}`} style={delay(80)} data-slide-title>
          {title}
        </h2>
        {aside && (
          <div className={`${styles.aside} ${motion.enter}`} style={delay(240)}>
            {aside}
          </div>
        )}
        {intro && (
          <p className={`${styles.intro} ${motion.enter}`} style={delay(160)}>
            {intro}
          </p>
        )}
        <div className={`${styles.main} ${mainClassName}`} data-slide-main>
          {/* The box the fit check measures, and shrinks on the live site if it still runs over. */}
          <div className={styles.fit} data-slide-fit>
            {children}
          </div>
        </div>
        {takeaway && (
          <div className={styles.takeawayBlock}>
            <p className={`${styles.takeaway} ${motion.enter}`} style={delay(420)}>
              {takeaway}
            </p>
          </div>
        )}
      </div>
      <SlideFoot meta={meta} source={source} />
    </div>
  );
}

/**
 * A full-window slide, for a page that needs the whole screen (the lab map).
 * On the canvas the main element fills the window from edge to edge, between
 * the window bar (which shows the slide's command) and the status line; the
 * eyebrow, title and intro are kept for screen readers only. On phones it is
 * a light slide: the header stacked above the main element.
 *
 * `background` shows wherever the main element doesn't cover, e.g. while a
 * framed page loads, so it should match that page.
 */
export function FullWindowSlide({
  meta,
  eyebrow,
  title,
  intro,
  background,
  children,
}: {
  meta: SlideMeta;
  eyebrow: ReactNode;
  title: ReactNode;
  intro?: ReactNode;
  background: string;
  children: ReactNode;
}) {
  return (
    <div className={styles.full} style={{ "--screen": background } as CSSProperties} data-slide-frame="full">
      <span className={styles.topline} aria-hidden="true" />
      <WindowBar meta={meta} tone="dark" command={meta.command} />
      <span className={styles.dots} aria-hidden="true" />
      <div className={styles.fullHead}>
        <p className={styles.eyebrow}>
          {meta.command ? (
            <PromptEyebrow command={meta.command} />
          ) : (
            <>
              <span className={styles.ebar} aria-hidden="true" />
              {eyebrow}
            </>
          )}
        </p>
        <h2 className={`${styles.title} ${motion.enter}`} style={delay(80)}>
          {title}
        </h2>
        {intro && (
          <p className={`${styles.intro} ${motion.enter}`} style={delay(160)}>
            {intro}
          </p>
        )}
      </div>
      <div className={styles.screen}>{children}</div>
      <StatusLine meta={meta} tone="dark" />
    </div>
  );
}

/** The slide's source above the status line, which takes the footer's place on the canvas. */
function SlideFoot({ meta, source }: { meta: SlideMeta; source?: ReactNode }) {
  return (
    <>
      {source && (
        <div className={styles.foot}>
          <p className={styles.source}>{source}</p>
        </div>
      )}
      <StatusLine meta={meta} tone="light" />
    </>
  );
}

/**
 * A dark slide (welcome, infrastructure, contact): the decks' gradient or the
 * server room, with the content kept inside the same margins as a light slide.
 * `art` sits behind the content, across the whole slide. With `meta`, the
 * window bar and the status line frame it; the bar shows the slide's command
 * too, unless the slide's words do (`commandInBar` false).
 */
export function DarkSlide({
  art,
  background,
  innerClassName = "",
  meta,
  commandInBar = true,
  children,
}: {
  art?: ReactNode;
  background: string;
  innerClassName?: string;
  meta?: SlideMeta;
  commandInBar?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={styles.dark} style={{ background }} data-slide-frame="dark">
      {art}
      {meta && (
        <>
          <WindowBar meta={meta} tone="dark" command={commandInBar ? meta.command : undefined} />
          <StatusLine meta={meta} tone="dark" />
        </>
      )}
      <div className={`${styles.darkInner} ${innerClassName}`} data-slide-inner>
        {children}
      </div>
    </div>
  );
}
