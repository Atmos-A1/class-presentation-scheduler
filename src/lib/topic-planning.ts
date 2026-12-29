// Deterministic topic-mix planning: the code decides the area, focus and angle
// for every slot; the model only fills the assigned slot.

export const SWEBOK_AREAS = [
  "Software Requirements",
  "Software Architecture",
  "Software Design",
  "Software Construction",
  "Software Testing",
  "Software Engineering Operations",
  "Software Maintenance",
  "Software Configuration Management",
  "Software Engineering Management",
  "Software Engineering Process",
  "Software Engineering Models and Methods",
  "Software Quality",
  "Software Security",
  "Software Engineering Professional Practice",
  "Software Engineering Economics",
  "Computing Foundations",
  "Mathematical Foundations",
  "Engineering Foundations",
] as const;

export const PSYCHOLOGY_FOCUSES = [
  "cognitive load",
  "habits",
  "defaults",
  "loss aversion",
  "trust",
  "decision fatigue",
  "team behaviour",
] as const;

export const NIGERIA_FOCUSES = [
  "power",
  "networks",
  "data and device costs",
  "payments",
  "digital identity",
  "data protection",
  "local languages",
  "user trust",
] as const;

export const TOPIC_ANGLES = [
  "trade-off",
  "failure",
  "people",
  "cost",
  "ethics",
  "law",
  "history",
  "future",
] as const;

export const PSYCHOLOGY_AREA = "Behavioural Psychology" as const;
export const NIGERIA_AREA = "Building in Nigeria" as const;

export const ALL_TOPIC_AREAS = [
  ...SWEBOK_AREAS,
  PSYCHOLOGY_AREA,
  NIGERIA_AREA,
] as const;

export type TopicArea = (typeof ALL_TOPIC_AREAS)[number];
export type TopicAngle = (typeof TOPIC_ANGLES)[number];

export interface TopicGenerationState {
  swebok_weight: number;
  psychology_weight: number;
  nigeria_weight: number;
  swebok_cursor: number;
  psychology_cursor: number;
  nigeria_cursor: number;
  angle_cursor: number;
}

export const INITIAL_TOPIC_STATE: TopicGenerationState = {
  swebok_weight: 0,
  psychology_weight: 0,
  nigeria_weight: 0,
  swebok_cursor: 0,
  psychology_cursor: 0,
  nigeria_cursor: 0,
  angle_cursor: 0,
};

export interface TopicSlot {
  area: TopicArea;
  angle: TopicAngle;
  focus: string | null;
}

export interface TopicBatchPlan {
  slots: TopicSlot[];
  nextState: TopicGenerationState;
}

type Bucket = "swebok" | "psychology" | "nigeria";

const BUCKET_WEIGHTS: Record<Bucket, number> = {
  swebok: 70,
  psychology: 15,
  nigeria: 15,
};

const BUCKET_ORDER: Bucket[] = ["swebok", "psychology", "nigeria"];

function mod(value: number, length: number): number {
  return ((value % length) + length) % length;
}

/** Plans exactly `count` slots and returns the next persisted rotation state. */
export function planTopicBatch(
  count: number,
  state: TopicGenerationState,
): TopicBatchPlan {
  if (!Number.isInteger(count) || count < 1 || count > 60) {
    throw new Error("Count must be a whole number between 1 and 60.");
  }

  const current: Record<Bucket, number> = {
    swebok: state.swebok_weight,
    psychology: state.psychology_weight,
    nigeria: state.nigeria_weight,
  };
  let swebokCursor = state.swebok_cursor;
  let psychologyCursor = state.psychology_cursor;
  let nigeriaCursor = state.nigeria_cursor;
  let angleCursor = state.angle_cursor;

  const slots: TopicSlot[] = [];
  for (let i = 0; i < count; i += 1) {
    for (const bucket of BUCKET_ORDER) {
      current[bucket] += BUCKET_WEIGHTS[bucket];
    }
    let chosen: Bucket = BUCKET_ORDER[0];
    for (const bucket of BUCKET_ORDER) {
      if (current[bucket] > current[chosen]) chosen = bucket;
    }
    current[chosen] -= 100;

    let area: TopicArea;
    let focus: string | null = null;
    if (chosen === "swebok") {
      area = SWEBOK_AREAS[mod(swebokCursor, SWEBOK_AREAS.length)];
      swebokCursor += 1;
    } else if (chosen === "psychology") {
      area = PSYCHOLOGY_AREA;
      focus = PSYCHOLOGY_FOCUSES[mod(psychologyCursor, PSYCHOLOGY_FOCUSES.length)];
      psychologyCursor += 1;
    } else {
      area = NIGERIA_AREA;
      focus = NIGERIA_FOCUSES[mod(nigeriaCursor, NIGERIA_FOCUSES.length)];
      nigeriaCursor += 1;
    }

    const angle = TOPIC_ANGLES[mod(angleCursor, TOPIC_ANGLES.length)];
    angleCursor += 1;
    slots.push({ area, angle, focus });
  }

  return {
    slots,
    nextState: {
      swebok_weight: current.swebok,
      psychology_weight: current.psychology,
      nigeria_weight: current.nigeria,
      swebok_cursor: swebokCursor,
      psychology_cursor: psychologyCursor,
      nigeria_cursor: nigeriaCursor,
      angle_cursor: angleCursor,
    },
  };
}

export function isTopicArea(value: unknown): value is TopicArea {
  return typeof value === "string" && (ALL_TOPIC_AREAS as readonly string[]).includes(value);
}

export function disciplineForArea(area: TopicArea):
  | "Computing Systems"
  | "Software Development"
  | "Human-Computer Interaction"
  | "Information Management"
  | "Security and Privacy" {
  switch (area) {
    case "Software Security":
      return "Security and Privacy";
    case "Software Engineering Operations":
    case "Software Configuration Management":
      return "Computing Systems";
    case "Computing Foundations":
    case "Mathematical Foundations":
      return "Computing Systems";
    case PSYCHOLOGY_AREA:
      return "Human-Computer Interaction";
    case NIGERIA_AREA:
      return "Information Management";
    default:
      return "Software Development";
  }
}
