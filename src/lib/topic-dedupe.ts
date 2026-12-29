// Lexical duplicate detection for generated topic titles and concepts.
// semantic duplicates with completely different wording still need owner review.

export interface TopicLike {
  title: string;
  concept?: string | null;
}

const STOPWORDS = new Set([
  "a",
  "an",
  "the",
  "of",
  "and",
  "to",
  "in",
  "for",
  "on",
  "with",
  "how",
  "why",
  "what",
  "when",
  "does",
  "do",
  "is",
  "are",
  "from",
  "by",
  "as",
  "at",
  "or",
]);

export const DEFAULT_DUPLICATE_THRESHOLD = 0.8;

export function normalizeTopicText(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function contentTokens(text: string): Set<string> {
  const tokens = normalizeTopicText(text)
    .split(" ")
    .filter((token) => token.length > 0);
  const content = tokens.filter((token) => !STOPWORDS.has(token));
  return new Set(content.length > 0 ? content : tokens);
}

function trigrams(text: string): Set<string> {
  const normalized = normalizeTopicText(text);
  const padded = ` ${normalized} `;
  const out = new Set<string>();
  for (let i = 0; i <= padded.length - 3; i += 1) {
    out.add(padded.slice(i, i + 3));
  }
  return out;
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 1;
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const value of a) {
    if (b.has(value)) intersection += 1;
  }
  return intersection / (a.size + b.size - intersection);
}

export function topicTextSimilarity(a: string, b: string): number {
  const normA = normalizeTopicText(a);
  const normB = normalizeTopicText(b);
  if (!normA || !normB) return 0;
  if (normA === normB) return 1;
  const tokenScore = jaccard(contentTokens(a), contentTokens(b));
  const trigramScore = jaccard(trigrams(a), trigrams(b));
  return Math.max(tokenScore, trigramScore);
}

export function findDuplicateTopic(
  candidate: TopicLike,
  pool: TopicLike[],
  threshold: number = DEFAULT_DUPLICATE_THRESHOLD,
): TopicLike | null {
  for (const existing of pool) {
    if (topicTextSimilarity(candidate.title, existing.title) >= threshold) {
      return existing;
    }
    if (
      candidate.concept &&
      existing.concept &&
      topicTextSimilarity(candidate.concept, existing.concept) >= threshold
    ) {
      return existing;
    }
  }
  return null;
}

export function formatTopicAvoidList(pool: TopicLike[]): string[] {
  const lines: string[] = [];
  const seen = new Set<string>();
  for (const item of pool) {
    const title = item.title.trim();
    if (!title) continue;
    const key = normalizeTopicText(title);
    if (seen.has(key)) continue;
    seen.add(key);
    lines.push(
      item.concept?.trim()
        ? `${title} (concept: ${item.concept.trim()})`
        : title,
    );
  }
  return lines;
}
