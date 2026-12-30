import { validAttemptLimit } from './nodeOutcomes';
import type { Prisma } from '@prisma/client';

/** Read the authoring type from the locked nodes. Clients cannot override it per lesson. */
export async function lessonNodeSettings(
  tx: Prisma.TransactionClient,
  entries: { nodeId: string; allowedAttempts?: number | null; quizQuestionCount?: number }[],
  isDraft: boolean
) {
  const nodes = await tx.node.findMany({
    where: { id: { in: [...new Set(entries.map((entry) => entry.nodeId))] } },
    select: { id: true, isDraft: true, nodeType: true },
  });
  const quizOnlyIds = new Set(nodes.filter((node) => node.nodeType === 'QUIZ_ONLY').map((node) => node.id));
  if (entries.some(({ allowedAttempts }) => allowedAttempts != null && !validAttemptLimit(allowedAttempts)))
    return { error: 'Allowed attempts must be a positive whole number.', quizOnlyIds };
  if (nodes.some((node) => node.isDraft)) return { error: 'Draft nodes cannot be added to a lesson.', quizOnlyIds };
  if (!isDraft && entries.some((entry) => quizOnlyIds.has(entry.nodeId) && (entry.quizQuestionCount ?? 0) < 1))
    return { error: 'Select at least one question for each quiz-only node.', quizOnlyIds };
  return { error: null, quizOnlyIds };
}
