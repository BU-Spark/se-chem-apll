import type { Prisma } from '@prisma/client';

export function invalidQuizOnlyCount(quizOnly: boolean, count: number | undefined, isDraft: boolean) {
  return quizOnly && !isDraft && (count ?? 0) < 1;
}

/** Read the authoring type from the locked nodes. Clients cannot override it per lesson. */
export async function lessonNodeSettings(
  tx: Prisma.TransactionClient,
  entries: { nodeId: string; quizQuestionCount?: number }[],
  isDraft: boolean
) {
  const nodes = await tx.node.findMany({
    where: { id: { in: [...new Set(entries.map((entry) => entry.nodeId))] } },
    select: { id: true, isDraft: true, nodeType: true },
  });
  const quizOnlyIds = new Set(nodes.filter((node) => node.nodeType === 'QUIZ_ONLY').map((node) => node.id));
  if (nodes.some((node) => node.isDraft)) return { error: 'Draft nodes cannot be added to a lesson.', quizOnlyIds };
  if (entries.some((entry) => invalidQuizOnlyCount(quizOnlyIds.has(entry.nodeId), entry.quizQuestionCount, isDraft)))
    return { error: 'Select at least one question for each quiz-only node.', quizOnlyIds };
  return { error: null, quizOnlyIds };
}
