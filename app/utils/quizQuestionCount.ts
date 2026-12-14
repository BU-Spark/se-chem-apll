// type guard for quiz question count
export function isValidQuizQuestionCount(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 0;
}

// calcualtes how many questions you can actually use in the quiz by compared to the bank size
export function effectiveQuizQuestionCount(requested: number, bankSize: number): number {
  if (bankSize <= 0) return 0;
  return Math.min(requested, bankSize);
}

export type BlockTaggedQuestion = {
  blockTag?: string | null;
};

/** Trimmed display value, or null when the question is untagged. */
export function cleanBlockTag(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  return value.trim() || null;
}

/** Tags are grouped case-insensitively while their display casing is retained. */
export function normalizeBlockTag(value: unknown): string | null {
  return cleanBlockTag(value)?.toLowerCase() ?? null;
}

/**
 * Tagged questions share a group. Every untagged question gets its own group,
 * including questions whose tag is empty or whitespace-only.
 */
export function groupQuizQuestions<T extends BlockTaggedQuestion>(bank: readonly T[]): T[][] {
  const tagged = new Map<string, T[]>();
  const groups: T[][] = [];

  for (const question of bank) {
    const tag = normalizeBlockTag(question.blockTag);
    if (!tag) {
      groups.push([question]);
      continue;
    }
    const group = tagged.get(tag);
    if (group) group.push(question);
    else {
      const next = [question];
      tagged.set(tag, next);
      groups.push(next);
    }
  }

  // Preserve first-seen bank order. Randomization happens during selection.
  return groups;
}

export function selectableQuizQuestionCount(bank: readonly BlockTaggedQuestion[]): number {
  return groupQuizQuestions(bank).length;
}

/**
 * Pick one random representative per block, then shuffle those representatives
 * before taking the requested count. This gives every block an equal chance of
 * appearing regardless of how many questions it contains.
 */
export function pickRandomQuizQuestions<T extends BlockTaggedQuestion>(
  bank: readonly T[],
  requestedCount: number,
  randomInt: (upperBound: number) => number = (upperBound) => Math.floor(Math.random() * upperBound)
): T[] {
  const groups = groupQuizQuestions(bank);
  const count = effectiveQuizQuestionCount(requestedCount, groups.length);
  if (count <= 0) return [];

  const candidates = groups.map((group) => (group.length === 1 ? group[0] : group[randomInt(group.length)]));
  for (let i = candidates.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  return candidates.slice(0, count);
}
