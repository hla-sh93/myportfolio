/**
 * The guided request: which questions are asked for each service, in order.
 * Wording lives in messages/*.json under contact.request.steps, by step id.
 */
export const SERVICES = ["uiux", "website", "graphic", "video", "question"] as const;
export type Service = (typeof SERVICES)[number];

export type Step =
  | { id: string; type: "choice"; options: readonly string[] }
  | {
      id: string;
      type: "text" | "long";
      maxLength: number;
      /** What the skip button stores; without one the answer is required. */
      skip?: "undecided" | "none";
    };

const choice = (id: string, options: readonly string[]): Step => ({ id, type: "choice", options });

const SERVICE_STEP = choice("service", SERVICES);

const SERVICE_STEPS: Record<Service, Step[]> = {
  uiux: [
    choice("uiuxKind", ["app", "website", "dashboard", "other"]),
    choice("uiuxStage", ["new", "redesign"]),
  ],
  website: [
    choice("websiteStage", ["new", "existing"]),
    choice("websitePages", ["one", "few", "several", "many", "undecided"]),
  ],
  graphic: [
    choice("graphicKind", ["identity", "social", "print", "other"]),
    choice("graphicBrand", ["ready", "refresh", "none"]),
  ],
  video: [
    choice("videoKind", ["ad", "motion", "editing", "other"]),
    choice("videoLength", ["short", "medium", "long", "undecided"]),
    choice("videoSize", ["vertical", "square", "wide", "several"]),
  ],
  question: [{ id: "question", type: "long", maxLength: 800 }],
};

const PROJECT_STEPS: Step[] = [
  choice("deadline", ["soon", "month", "quarter", "undecided"]),
  { id: "budget", type: "text", maxLength: 60, skip: "undecided" },
  { id: "details", type: "long", maxLength: 800, skip: "none" },
];

const PERSON_STEPS: Step[] = [
  { id: "name", type: "text", maxLength: 100 },
  { id: "contact", type: "text", maxLength: 254 },
];

/** A choice's option key, or the text as written. */
export type Answers = Record<string, string>;

/** Stored for a skipped question: never something a visitor could type. */
export const SKIPPED = "\u0000skipped";

export function stepsFor(answers: Answers): Step[] {
  const service = answers.service as Service | undefined;
  // Before the first answer the shortest project path stands in for the total.
  const own = SERVICE_STEPS[service ?? "uiux"];
  return [SERVICE_STEP, ...own, ...(service === "question" ? [] : PROJECT_STEPS), ...PERSON_STEPS];
}

/** Changing the service drops only the answers that belonged to the old one. */
export function withAnswer(answers: Answers, id: string, value: string): Answers {
  const next = { ...answers, [id]: value };
  if (id !== "service") return next;
  const kept = new Set(stepsFor(next).map((s) => s.id));
  return Object.fromEntries(Object.entries(next).filter(([key]) => kept.has(key)));
}
