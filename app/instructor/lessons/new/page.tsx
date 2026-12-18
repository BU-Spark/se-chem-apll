import { creationPicker, type CreationQuery } from '@/app/workspaces/creationPicker';
import { prisma } from '@/lib/prisma';
import LessonCreateForm from './LessonCreateForm';
import { selectableQuizQuestionCount } from '@/app/utils/quizQuestionCount';
import { requireInstructor, contentScope } from '@/lib/auth/server';

export const dynamic = 'force-dynamic';

export default async function NewLessonPage(query: CreationQuery) {
  const user = await requireInstructor();
  const picker = await creationPicker(user, 'lessons', query);
  if (picker) return picker;
  const nodes = await prisma.node.findMany({
    where: {
      isDraft: false,
      ...contentScope(user),
      workspaceId: null,
    },
    include: {
      _count: { select: { quizQuestions: true, checkpoints: true } },
      quizQuestions: { select: { blockTag: true } },
    },
    orderBy: { title: 'asc' },
  });

  const paletteNodes = nodes.map((n) => ({
    id: n.id,
    title: n.title,
    summary: n.summary,
    nodeType: n.nodeType,
    quizBankCount: n._count.quizQuestions,
    quizSelectableCount: selectableQuizQuestionCount(n.quizQuestions),
    checkpointCount: n._count.checkpoints,
  }));

  return (
    <>
      <p>
        Creating in <strong>Personal</strong>
      </p>
      <LessonCreateForm availableNodes={paletteNodes} />
    </>
  );
}
