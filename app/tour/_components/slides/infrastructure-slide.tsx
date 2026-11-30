import type { CSSProperties } from "react";
import { CountUp } from "../count-up";
import { ServerRack } from "../opening";
import { chrome, PromptEyebrow } from "../screen-chrome";
import { DarkSlide } from "../slide-frame";
import { TourCopy } from "../tour-copy";
import styles from "../tour-motion.module.css";
import room from "./infrastructure.module.css";
import { ROOM_BACKGROUND } from "./dark-parts";
import { delay, stagger, type SlideProps } from "./shared";

/** Where the brackets sit beside the rack (canvas pixels, the rack drawn at 1.2x). */
const top = (px: number) => ({ top: `calc(${px}px + var(--bleed-y, 0px))` }) as CSSProperties;

/**
 * Back in the server room: the rack from the tour's opening, its compute nodes
 * and storage server labelled, beside the cluster's numbers. The first machine
 * is the one in the rack; any others (the storage cluster being set up) follow
 * as smaller cards. The "in simple terms" analogy is the slide's intro.
 */
export function InfrastructureSlide({ content, audience, meta }: SlideProps) {
  const { infrastructure } = content;
  const [main, ...others] = infrastructure.items;
  const storage = main?.specs.find((spec) => /\b(tb|pb)\b/i.test(spec.unit));
  const storageSize = storage ? `${storage.value} ${storage.unit}` : null;
  return (
    <DarkSlide
      background={ROOM_BACKGROUND}
      meta={meta}
      commandInBar={false}
      innerClassName="canvas:flex canvas:flex-col canvas:justify-center canvas:pl-[566px]"
      art={
        <div className={room.art} aria-hidden="true">
          <div className={room.rack}>
            <ServerRack storage={storageSize} free />
          </div>
          <span className={room.bracket} style={{ ...top(186), height: 236 }} />
          <div className={room.note} style={top(268)}>
            <p className={`${room.key} ${chrome.mono}`}>node01–04</p>
            <p className={room.what}>4 compute nodes, 48 cores each</p>
          </div>
          <span className={room.bracket} style={{ ...top(434), height: 120 }} />
          <div className={room.note} style={top(470)}>
            <p className={`${room.key} ${chrome.mono}`}>storage</p>
            <p className={room.what}>Storage server{storageSize ? `, ${storageSize}` : ""}</p>
          </div>
        </div>
      }
    >
      <p className={`text-sm text-[#9ff0d8] canvas:text-[15px] ${styles.fadeIn}`} style={delay(150)}>
        <PromptEyebrow command={meta.command ?? "ssh hpc"} />
      </p>
      <h2 className={`mt-3 text-3xl font-black leading-tight tracking-tight canvas:mt-2.5 canvas:text-[46px] canvas:leading-[1.08] ${styles.enter}`} style={delay(80)}>
        {infrastructure.title}
      </h2>
      {audience !== "visual" && (
        <p className={`mt-3 text-lg text-white/85 canvas:mt-3 canvas:text-[19px] canvas:leading-[1.5] ${styles.enter}`} style={delay(160)}>
          <TourCopy text={infrastructure.analogy} audience={audience} />
        </p>
      )}
      {main && (
        <dl className="mt-6 grid grid-cols-3 gap-3 canvas:mt-5">
          {main.specs.map((spec, i) => (
            <div
              key={spec.label || i}
              className={`flex flex-col-reverse justify-end rounded-2xl border border-white/15 bg-white/[0.08] px-4 py-3 canvas:px-4 canvas:py-3 ${styles.enter}`}
              style={stagger(i, 240)}
            >
              <dt className={`mt-1 text-[11px] text-white/75 canvas:text-[14px] canvas:leading-snug ${chrome.label}`}>{spec.label}</dt>
              <dd className="flex flex-wrap items-baseline gap-x-1.5">
                <span className={`text-3xl font-extrabold tracking-tight canvas:text-[36px] canvas:leading-tight ${chrome.mono}`}>
                  <CountUp value={spec.value} />
                </span>
                <span className="text-base font-bold text-[#9ff0d8] canvas:text-[17px]">{spec.unit}</span>
              </dd>
            </div>
          ))}
        </dl>
      )}
      {others.map((item, i) => (
        <article
          key={item.id}
          className={`mt-4 rounded-2xl border-[1.5px] border-dashed border-white/30 px-4 py-3 canvas:mt-4 canvas:px-4 canvas:py-3 ${styles.enter}`}
          style={stagger(i, 420)}
        >
          {item.kicker && <p className={`text-[11px] text-[#ffc145] canvas:text-[14px] ${chrome.label}`}>{item.kicker}</p>}
          <h3 className="mt-1 text-lg font-black canvas:text-[20px] canvas:leading-tight">{item.name}</h3>
          {audience !== "visual" && (
            <p className="mt-1 text-sm text-white/80 canvas:text-[15px] canvas:leading-[1.45]">
              <TourCopy text={item.description} audience={audience} />
            </p>
          )}
          {item.specs.length > 0 && (
            <p className={`mt-1.5 text-sm text-[#9ff0d8] canvas:text-[15px] ${chrome.mono}`}>
              {item.specs.map((spec) => `${spec.value} ${spec.unit}`).join(" · ")}
            </p>
          )}
        </article>
      ))}
    </DarkSlide>
  );
}
