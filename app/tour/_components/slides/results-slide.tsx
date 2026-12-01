import { SHOWCASE_COPY } from "@/lib/tour-showcase";
import { CARD, SERVICE_HEX } from "../brand";
import { ServiceIcon } from "../service-icons";
import { ShowcaseFigure } from "../service-showcase";
import { LightSlide } from "../slide-frame";
import { TourCopy } from "../tour-copy";
import styles from "../tour-motion.module.css";
import { stagger, type SlideProps } from "./shared";

export const SAMPLE_DATA_NOTE = "Sample data for illustration, not from a real project";

/**
 * The sample results on one slide: a figure per service, two by two on the
 * canvas, each beside the service's icon, name and the question it answers.
 * It shows what bioinformatics turns data into, not how to read each figure.
 */
export function ResultsSlide({ content, audience, meta }: SlideProps) {
  return (
    <LightSlide meta={meta} eyebrow="What you get" title="Sample results from each service" source={SAMPLE_DATA_NOTE}>
      <ul className="flex flex-col gap-4 canvas:grid canvas:h-full canvas:grid-cols-2 canvas:grid-rows-2">
        {SHOWCASE_COPY.map((item, i) => {
          const service = content.services.items.find((s) => s.id === item.serviceId);
          // The services slide's colour for it, or navy if the content dropped the service.
          const color = SERVICE_HEX[service?.color ?? "indigo"];
          return (
            <li
              key={item.id}
              className={`${CARD} ${styles.enter} relative flex flex-col gap-4 overflow-hidden p-5 pl-6 canvas:min-h-0 canvas:flex-row canvas:py-4 canvas:pr-4`}
              style={stagger(i)}
            >
              <span className="absolute inset-y-0 left-0 w-1" style={{ backgroundColor: color }} aria-hidden="true" />
              <div className="flex flex-col gap-2 canvas:w-[190px] canvas:shrink-0 canvas:justify-center">
                <ServiceIcon id={item.serviceId} code={service?.code ?? ""} color={color} delay={i * 90} small />
                <h3 className="text-xl font-bold leading-tight text-[#2b3278] canvas:text-[20px]">{item.service}</h3>
                {audience !== "visual" && (
                  <p className="leading-snug text-[#5b6770] canvas:text-[16px]">
                    <TourCopy text={item.title} audience={audience} />
                  </p>
                )}
              </div>
              <div className="mx-auto w-full max-w-[400px] canvas:relative canvas:min-h-0 canvas:max-w-none canvas:flex-1">
                <ShowcaseFigure id={item.id} />
              </div>
            </li>
          );
        })}
      </ul>
    </LightSlide>
  );
}
