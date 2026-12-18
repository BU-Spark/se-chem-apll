import { creationPicker, type CreationQuery } from '@/app/workspaces/creationPicker';
import { prisma } from '@/lib/prisma';
import { requireAppUser } from '@/lib/auth/server';
import { requireWorkspace } from '@/lib/workspaces/access';
import { workspacePageAccess } from '@/lib/workspaces/pages';
import { workspaceNodeScope } from '@/lib/workspaces/permissions';
import LessonCreateForm from '@/app/instructor/lessons/new/LessonCreateForm';
import { selectableQuizQuestionCount } from '@/app/utils/quizQuestionCount';

export default async function NewWorkspaceLesson(query: CreationQuery & { params: Promise<{ workspaceId: string }> }) {
  const user = await requireAppUser();
  const { workspaceId } = await query.params;
  const workspace = await workspacePageAccess(() => requireWorkspace(user, workspaceId, 'content.create'));
  const picker = await creationPicker(user, 'lessons', query, workspaceId);
  if (picker) return picker;
  const nodes = await prisma.node.findMany({
    where: { isDraft: false, ...workspaceNodeScope(workspaceId) },
    include: {
      _count: { select: { quizQuestions: true, checkpoints: true } },
      quizQuestions: { select: { blockTag: true } },
    },
    orderBy: { title: 'asc' },
  });
  return (
    <>
      <p>
        Creating in <strong>{workspace.name}</strong>
      </p>
      <LessonCreateForm
        workspaceId={workspaceId}
        returnTo={`/workspaces/${workspaceId}`}
        availableNodes={nodes.map((n) => ({
          id: n.id,
          title: n.title,
          summary: n.summary,
          nodeType: n.nodeType,
          quizBankCount: n._count.quizQuestions,
          quizSelectableCount: selectableQuizQuestionCount(n.quizQuestions),
          checkpointCount: n._count.checkpoints,
        }))}
      />
    </>
  );
}
