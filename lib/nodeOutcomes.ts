// Null keeps the legacy default, including the foundational knowledge check.
export const quizAttemptsAllowed = (isFoundational: boolean, limit?: number | null) =>
  limit ?? (isFoundational ? 3 : 2);

export const validAttemptLimit = (value: number) => Number.isInteger(value) && value >= 1 && value <= 2147483647;

export type OutcomeNode = {
  id: string;
  allowedAttempts?: number | null;
  isFoundational: boolean;
  completionKind?: 'CHECKPOINT' | 'REVIEW';
};

// Only existence is needed by progress readers, not question content or answer keys.
export const outcomeContentSelect = {
  nodeType: true,
  quizQuestions: { take: 1, select: { id: true } },
  checkpoints: {
    select: { questions: { where: { kind: 'QUESTION' as const }, take: 1, select: { id: true } } },
  },
};

type OutcomeSource = {
  id: string;
  allowedAttempts?: number | null;
  isRequired: boolean;
  node?: {
    nodeType?: import('@prisma/client').NodeType;
    quizQuestions?: unknown[];
    checkpoints?: { questions: unknown[] }[];
  };
};

// The instructor's "Foundational" checkbox is stored on a lesson node as isRequired.
export const toOutcomeNode = ({ id, isRequired, allowedAttempts, node }: OutcomeSource): OutcomeNode => ({
  id,
  allowedAttempts,
  isFoundational: node?.nodeType !== 'QUIZ_ONLY' && isRequired,
  ...(node?.quizQuestions?.length === 0
    ? {
        completionKind: node.checkpoints?.some((c) => c.questions.length)
          ? ('CHECKPOINT' as const)
          : ('REVIEW' as const),
      }
    : {}),
});

export type FinishedQuiz = {
  lessonNodeId: string | null;
  isPassing: boolean | null;
  purpose?: 'STANDARD' | 'IMPROVEMENT';
  kind?: 'QUIZ' | 'CHECKPOINT' | 'REVIEW';
};

/**
 * Outcomes from completed attempts: a quiz pass completes the node; exhausting tries
 * without passing makes it incomplete. Nodes without quizzes finish their checkpoint/review task.
 */
export function quizOutcomes(nodes: OutcomeNode[], quizzes: FinishedQuiz[]) {
  const completedIds = new Set<string>();
  const failures = new Map<string, number>();
  for (const { lessonNodeId, isPassing, kind, purpose } of quizzes) {
    if (!lessonNodeId) continue;
    if (kind && kind !== 'QUIZ') continue;
    if (isPassing) completedIds.add(lessonNodeId);
    else if (isPassing === false && purpose !== 'IMPROVEMENT')
      failures.set(lessonNodeId, (failures.get(lessonNodeId) ?? 0) + 1);
  }
  const incompleteIds = new Set<string>();
  for (const node of nodes) {
    if (node.completionKind) {
      if (quizzes.some((a) => a.lessonNodeId === node.id && a.kind === node.completionKind)) completedIds.add(node.id);
      continue;
    }
    const failed = failures.get(node.id) ?? 0;
    if (!completedIds.has(node.id) && failed >= quizAttemptsAllowed(node.isFoundational, node.allowedAttempts))
      incompleteIds.add(node.id);
  }
  return { completedIds, incompleteIds };
}

// How many of the nodes are finished: completed or incomplete.
export function countFinishedNodes(nodes: OutcomeNode[], quizzes: FinishedQuiz[]) {
  const { completedIds, incompleteIds } = quizOutcomes(nodes, quizzes);
  return nodes.filter((node) => completedIds.has(node.id) || incompleteIds.has(node.id)).length;
}
