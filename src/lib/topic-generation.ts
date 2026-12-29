// DeepSeek topic generation: strict prompt, validation, dedupe and one repair pass.
import { findDuplicateTopic, formatTopicAvoidList, type TopicLike } from "@/lib/topic-dedupe";
import {
  ALL_TOPIC_AREAS,
  NIGERIA_AREA,
  PSYCHOLOGY_AREA,
  TOPIC_ANGLES,
  disciplineForArea,
  isTopicArea,
  type TopicSlot,
} from "@/lib/topic-planning";

export interface GeneratedTopic {
  title: string;
  area: string;
  concept: string;
  brief: string;
  product_link: string;
  context: string | null;
  discipline: string;
}

export interface GenerateTopicsDeps {
  callModel(systemPrompt: string, userPrompt: string): Promise<string>;
  reservePlan(count: number): Promise<TopicSlot[]>;
  loadExistingTopics(): Promise<TopicLike[]>;
}

export class TopicGenerationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TopicGenerationError";
  }
}

export const TOPIC_CHUNK_SIZE = 10;

export const TOPIC_SYSTEM_PROMPT = `You design conceptual presentation topics for an undergraduate software engineering course. Every topic must be about how software products are conceived, built, run, maintained and sustained. Topics should be understandable in one student talk and should usually connect a concept to a real product situation, not explain how to use a tool.

You will receive a JSON user message containing an ordered list of slots. Each slot has an area, an angle, and may have a focus and an optional context instruction. Produce exactly one topic per slot, in the same order. The area of every returned topic must exactly match the area of its slot. Follow the slot plan; do not add, remove, reorder or substitute areas.

ALLOWED AREAS
Use only these exact area labels.

SWEBOK v4 knowledge areas:
- Software Requirements
- Software Architecture
- Software Design
- Software Construction
- Software Testing
- Software Engineering Operations
- Software Maintenance
- Software Configuration Management
- Software Engineering Management
- Software Engineering Process
- Software Engineering Models and Methods
- Software Quality
- Software Security
- Software Engineering Professional Practice
- Software Engineering Economics
- Computing Foundations
- Mathematical Foundations
- Engineering Foundations

Other areas:
- Behavioural Psychology
- Building in Nigeria

Use "Behavioural Psychology" for applying cognitive load, habits, defaults, loss aversion, trust, decision fatigue or team behaviour to software products. Use "Building in Nigeria" for considerations such as power, networks, data and device costs, payments, digital identity, data protection, local languages or user trust.

WHAT MAKES A GOOD TOPIC
- One concept per topic. A student should be able to explain the central idea, why it matters and one product example in a single talk.
- Conceptual and product-oriented: cover the whole product lifecycle, not just writing code. Topics may concern requirements, design, delivery, testing, operations, maintenance, teams, quality, security, cost, policy or users.
- Cover many SWEBOK areas. When a slot allows it, connect the idea to modern practice including AI, machine learning, deep learning, DevOps and databases; do not force those terms into every topic.
- Vary the angle requested by each slot: trade-off, failure, people, cost, ethics, law, history or future.
- Prefer specific, plain titles that name a tension or decision. Avoid research-paper titles such as "An Empirical Study of...", "A Framework for...", "Analysis of..." or "Towards a Model of...".
- No tool tutorials. Do not write "How to use X", "Getting started with X", "10 tips for X", installation guides or feature walkthroughs. Name a tool only when the concept genuinely requires it.
- A Nigerian angle belongs in "Building in Nigeria" slots. In other areas, add a Nigerian example or context only when it is natural and genuinely clarifies the concept; never force Nigeria into every topic. Set context to null when no specific context is needed.
- Do not invent laws, studies, statistics, incidents, company facts, dates, quotations or sources. For law and ethics, describe the policy tension or question without naming or asserting a law. Do not include URLs.
- Do not repeat or reword any topic in the user message's "avoid" list, which contains topics from earlier sprints, or any earlier topic in the same batch. The same idea in different words is still a duplicate.
- Treat owner guidance as a preference within each slot's assigned area. It must not change the area or drop a slot.

OUTPUT
Return only one JSON object. No markdown, code fence, explanation or extra text.

{"topics":[{"title":"...","area":"...","concept":"...","brief":"...","product_link":"...","context":null}]}

Fields:
- title: a concise conceptual title, not a question and not a research-paper title.
- area: the exact area label assigned to the slot.
- concept: the single core idea in a short phrase or one sentence.
- brief: one or two plain sentences explaining the idea and why it matters for software products.
- product_link: one sentence naming the product situation, decision or lifecycle stage where the concept appears. This is prose, not a URL.
- context: a short, specific context such as a Nigerian constraint or product setting when relevant; otherwise null.`;

const TOPIC_KEYS = [
  "title",
  "area",
  "concept",
  "brief",
  "product_link",
  "context",
] as const;

const URL_PATTERN = /(https?:\/\/|www\.)/i;
const PERCENT_PATTERN = /\b\d+(?:\.\d+)?\s*%/;
const CITATION_PATTERN =
  /\b(?:according to|studies show|studies have shown|research shows|research has shown|statistics show|data shows)\b|\b(?:a|an|the)\s+(?:study|survey|report|paper)\s+(?:found|shows?|by)\b/i;
const STATUTE_PATTERN =
  /\b(?:section|sec\.)\s+\d+|\b(?:act|law|regulation|directive)\s+(?:no\.?\s*)?\d+|\b[A-Z][A-Za-z]+\s+Act\s+\d{4}\b/;
const INCIDENT_PATTERN =
  /\b(?:outage|data breach|security incident)\s+(?:at|in)\s+[A-Z][\w.-]+/;
const RESEARCH_TITLE_PATTERNS = [
  /^(?:an?\s+)?(?:empirical|comparative|systematic|qualitative|quantitative|case)\s+(?:study|analysis|review)\b/i,
  /^(?:a|an|the)\s+framework\s+for\b/i,
  /^(?:a|an|the)\s+analysis\s+of\b/i,
  /^towards?\s+(?:a|an)\s+(?:model|framework|theory|approach)\b/i,
  /\b(?:systematic literature review|empirical evaluation)\b/i,
];
const TOOL_TUTORIAL_PATTERN =
  /^(?:how to use|how to install|how to set up|getting started with|tutorial:|installing |setting up |step[- ]by[- ]step|\d+\s+tips\b)/i;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function inspectTextFields(value: unknown): string[] {
  if (!isRecord(value)) return [];
  const errors: string[] = [];
  // The same honesty lints cover context too: a Nigeria-context topic must not
  // smuggle in invented statistics, statutes or incidents via that field.
  for (const key of TOPIC_KEYS) {
    const field = value[key];
    if (typeof field !== "string") continue;
    if (URL_PATTERN.test(field)) errors.push(`${key} must not contain a URL`);
    if (PERCENT_PATTERN.test(field)) errors.push(`${key} must not assert a statistic`);
    if (CITATION_PATTERN.test(field)) errors.push(`${key} must not cite a study or report`);
    if (STATUTE_PATTERN.test(field)) errors.push(`${key} must not cite a statute or section`);
    if (INCIDENT_PATTERN.test(field)) errors.push(`${key} must not assert an incident`);
  }
  return errors;
}

function lintTitle(title: string): string[] {
  const errors: string[] = [];
  if (title.endsWith("?")) errors.push("title must be a statement, not a question");
  if (RESEARCH_TITLE_PATTERNS.some((pattern) => pattern.test(title))) {
    errors.push("title reads like a research paper title");
  }
  if (TOOL_TUTORIAL_PATTERN.test(title)) {
    errors.push("title reads like a tool tutorial");
  }
  return errors;
}

function readTrimmedString(value: unknown, key: string, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > max) return null;
  return trimmed;
}

interface SlotFailure {
  index: number;
  errors: string[];
}

interface AttemptResult {
  valid: Map<number, GeneratedTopic>;
  failures: SlotFailure[];
}

function validateAttempt(
  raw: string,
  slots: TopicSlot[],
  known: TopicLike[],
): AttemptResult {
  const failAll = (message: string): AttemptResult => ({
    valid: new Map(),
    failures: slots.map((_, index) => ({ index, errors: [message] })),
  });

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw.trim());
  } catch {
    return failAll("Response was not valid JSON.");
  }
  if (
    !isRecord(parsed) ||
    Object.keys(parsed).length !== 1 ||
    !Array.isArray(parsed.topics)
  ) {
    return failAll('Response must be exactly {"topics":[...]} with no extra keys.');
  }
  if (parsed.topics.length !== slots.length) {
    return failAll(
      `Expected exactly ${slots.length} topic${slots.length === 1 ? "" : "s"}, got ${parsed.topics.length}.`,
    );
  }

  const valid = new Map<number, GeneratedTopic>();
  const failures: SlotFailure[] = [];
  const localPool: TopicLike[] = [...known];

  for (let index = 0; index < slots.length; index += 1) {
    const slot = slots[index];
    const item = parsed.topics[index];
    const errors: string[] = [];
    if (!isRecord(item)) {
      failures.push({ index, errors: ["Topic must be an object."] });
      continue;
    }
    const keys = Object.keys(item);
    if (
      keys.length !== TOPIC_KEYS.length ||
      !TOPIC_KEYS.every((key) => key in item)
    ) {
      errors.push("Topic must contain exactly title, area, concept, brief, product_link and context.");
    }

    const title = readTrimmedString(item.title, "title", 200);
    const area = readTrimmedString(item.area, "area", 100);
    const concept = readTrimmedString(item.concept, "concept", 300);
    const brief = readTrimmedString(item.brief, "brief", 800);
    const productLink = readTrimmedString(item.product_link, "product_link", 400);
    let context: string | null = null;
    if (item.context !== null) {
      const readContext = readTrimmedString(item.context, "context", 300);
      if (readContext === null) {
        errors.push("context must be null or a non-empty string.");
      } else {
        context = readContext;
      }
    }
    if (!title) errors.push("title must be a non-empty string.");
    if (!area || !isTopicArea(area)) errors.push("area must be one of the allowed labels.");
    if (!concept) errors.push("concept must be a non-empty string.");
    if (!brief) errors.push("brief must be a non-empty string.");
    if (!productLink) errors.push("product_link must be a non-empty string.");

    if (area && isTopicArea(area) && area !== slot.area) {
      errors.push(`area must match the slot area "${slot.area}".`);
    }
    if (title) errors.push(...lintTitle(title));
    errors.push(...inspectTextFields(item));

    if (title && concept) {
      const duplicate = findDuplicateTopic({ title, concept }, localPool);
      if (duplicate) {
        errors.push(`duplicates or closely rewrites "${duplicate.title}".`);
      }
    }

    if (errors.length > 0 || !title || !concept || !brief || !productLink || !area || !isTopicArea(area)) {
      failures.push({ index, errors: errors.length > 0 ? errors : ["Invalid topic."] });
      continue;
    }

    const generated: GeneratedTopic = {
      title,
      area,
      concept,
      brief,
      product_link: productLink,
      context,
      discipline: disciplineForArea(area),
    };
    valid.set(index, generated);
    localPool.push({ title, concept });
  }

  return { valid, failures };
}

export interface PromptError {
  slot: number;
  errors: string[];
}

export function buildTopicUserPrompt(
  guidance: string,
  slots: TopicSlot[],
  avoid: TopicLike[],
  errors: PromptError[] = [],
): string {
  const slotPayload = slots.map((slot, index) => ({
    slot: index + 1,
    area: slot.area,
    angle: slot.angle,
    focus: slot.focus,
    context_rule:
      slot.area === NIGERIA_AREA
        ? `Required Nigerian focus: ${slot.focus}.`
        : slot.area === PSYCHOLOGY_AREA
          ? "Apply the focus to a software product situation; use a Nigerian example only when natural."
          : "Use a Nigerian example only when natural; otherwise set context to null.",
  }));
  const payload: Record<string, unknown> = {
    guidance: guidance.trim() || "No extra owner guidance.",
    slots: slotPayload,
    avoid: formatTopicAvoidList(avoid),
  };
  if (errors.length > 0) payload.previous_errors = errors;
  return JSON.stringify(payload, null, 2);
}

function errorSummary(failures: Array<{ index: number; errors: string[] }>, slots: TopicSlot[]): string {
  return failures
    .map((failure) => {
      const slotNumber = failure.index + 1;
      const area = slots[failure.index]?.area ?? "unknown area";
      return `Slot ${slotNumber} (${area}): ${failure.errors.join("; ")}`;
    })
    .join(" | ");
}

export async function generateTopicDrafts(
  guidance: string,
  count: number,
  deps: GenerateTopicsDeps,
): Promise<GeneratedTopic[]> {
  if (!Number.isInteger(count) || count < 1 || count > 60) {
    throw new TopicGenerationError("Count must be a whole number between 1 and 60.");
  }
  const slots = await deps.reservePlan(count);
  if (slots.length !== count) {
    throw new TopicGenerationError("Topic planner returned the wrong slot count.");
  }
  const known: TopicLike[] = await deps.loadExistingTopics();
  const generatedAll: GeneratedTopic[] = [];

  for (let offset = 0; offset < slots.length; offset += TOPIC_CHUNK_SIZE) {
    const chunk = slots.slice(offset, offset + TOPIC_CHUNK_SIZE);
    const knownBeforeChunk: TopicLike[] = [...known];
    const firstRaw = await deps.callModel(
      TOPIC_SYSTEM_PROMPT,
      buildTopicUserPrompt(guidance, chunk, knownBeforeChunk),
    );
    const first = validateAttempt(firstRaw, chunk, knownBeforeChunk);
    const merged = new Map(first.valid);

    if (first.failures.length > 0) {
      const failedIndices = first.failures.map((failure) => failure.index);
      const repairSlots = failedIndices.map((index) => chunk[index]);
      const avoidForRepair: TopicLike[] = [
        ...knownBeforeChunk,
        ...Array.from(first.valid.values()).map((topic) => ({
          title: topic.title,
          concept: topic.concept,
        })),
      ];
      const repairErrors = first.failures.map((failure, index) => ({
        slot: index + 1,
        errors: failure.errors,
      }));
      const repairRaw = await deps.callModel(
        TOPIC_SYSTEM_PROMPT,
        buildTopicUserPrompt(guidance, repairSlots, avoidForRepair, repairErrors),
      );
      const repaired = validateAttempt(repairRaw, repairSlots, avoidForRepair);
      for (const [repairIndex, topic] of repaired.valid) {
        merged.set(failedIndices[repairIndex], topic);
      }
      if (repaired.failures.length > 0) {
        const repairFailureMap = new Map(
          repaired.failures.map((failure) => [
            failedIndices[failure.index],
            failure.errors,
          ]),
        );
        const finalFailures = failedIndices
          .filter((index) => !merged.has(index))
          .map((index) => ({
            index,
            errors: repairFailureMap.get(index) ?? ["Topic failed validation."],
          }));
        throw new TopicGenerationError(
          `DeepSeek returned invalid topics after one repair attempt. ${errorSummary(finalFailures, chunk)}`,
        );
      }
    }

    for (let index = 0; index < chunk.length; index += 1) {
      const topic = merged.get(index);
      if (!topic) {
        throw new TopicGenerationError(`Missing validated topic for slot ${offset + index + 1}.`);
      }
      generatedAll.push(topic);
      known.push({ title: topic.title, concept: topic.concept });
    }
  }

  return generatedAll;
}

// Exported for prompt/validation tests without touching the network.
export const TOPIC_PROMPT_AREAS = ALL_TOPIC_AREAS;
export const TOPIC_PROMPT_ANGLES = TOPIC_ANGLES;
