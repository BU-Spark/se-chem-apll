import { nodeLibraryScope } from '@/lib/workspaces/permissions';
import { assertContentPermission, lockNodes } from '@/lib/workspaces/access';
import { authErrorResponse } from '@/lib/workspaces/http';
import { saveCheckpoints, CheckpointSaveConflict } from '@/app/utils/saveCheckpoints';
import { NextRequest, NextResponse } from 'next/server';
import { apiAccess } from '@/lib/auth/api';
import { prisma } from '@/lib/prisma';
import type { NodeType } from '@prisma/client';
import {
  nodeInclude,
  questionContentKey,
  serializeQuestionCreate,
  validateNodeContent,
  validateNodeFormat,
  type CheckpointPayload,
  type QuestionPayload,
} from '@/app/utils/nodeContent';

interface RouteContext {
  params: Promise<{ nodeId: string }>;
}

// GET /api/instructor/nodes/[nodeId]
export async function GET(_req: NextRequest, { params }: RouteContext) {
  const { user, error } = await apiAccess('member');
  if (error) return error;

  const { nodeId } = await params;
  const node = await prisma.node.findFirst({
    where: {
      id: nodeId,
      ...nodeLibraryScope(user),
    },
    include: nodeInclude,
  });
  if (!node) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json(node);
}

function rejectIfNotArray(value: unknown, field: string): NextResponse | null {
  if (value === undefined) return null;
  if (!Array.isArray(value)) {
    return NextResponse.json({ error: `${field} must be an array` }, { status: 422 });
  }
  return null;
}

// PATCH /api/instructor/nodes/[nodeId] — replace provided collections only
export async function PATCH(req: NextRequest, { params }: RouteContext) {
  const { user, error } = await apiAccess('member');
  if (error) return error;

  const { nodeId } = await params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  if (!body || typeof body !== 'object' || Array.isArray(body))
    return NextResponse.json({ error: 'Body must be an object' }, { status: 422 });

  const {
    nodeType: requestedType,
    muxPlaybackId,
    title,
    summary,
    videoUrl,
    tags,
    learningObjectives,
    checkpoints,
    quizQuestions,
    isDraft,
  } = body as {
    nodeType?: NodeType;
    muxPlaybackId?: unknown;
    title?: string;
    summary?: string;
    videoUrl?: string | null;
    tags?: string[];
    learningObjectives?: string[];
    checkpoints?: CheckpointPayload[];
    quizQuestions?: QuestionPayload[];
    isDraft?: boolean;
  };
  if (isDraft !== undefined && typeof isDraft !== 'boolean') {
    return NextResponse.json({ error: 'isDraft must be a boolean' }, { status: 422 });
  }

  for (const [field, value] of Object.entries({ title, summary, videoUrl })) {
    if (value !== undefined && !(field === 'videoUrl' && value === null) && typeof value !== 'string')
      return NextResponse.json({ error: `${field} must be text` }, { status: 422 });
  }

  const tagsTypeError = rejectIfNotArray(tags, 'tags');
  if (tagsTypeError) return tagsTypeError;
  const learningObjectivesTypeError = rejectIfNotArray(learningObjectives, 'learningObjectives');
  if (learningObjectivesTypeError) return learningObjectivesTypeError;
  const checkpointsTypeError = rejectIfNotArray(checkpoints, 'checkpoints');
  if (checkpointsTypeError) return checkpointsTypeError;
  const quizQuestionsTypeError = rejectIfNotArray(quizQuestions, 'quizQuestions');
  if (quizQuestionsTypeError) return quizQuestionsTypeError;

  if (tags !== undefined && tags.some((item) => typeof item !== 'string')) {
    return NextResponse.json({ error: 'tags must be an array of strings' }, { status: 422 });
  }
  if (learningObjectives !== undefined && learningObjectives.some((item) => typeof item !== 'string')) {
    return NextResponse.json({ error: 'learningObjectives must be an array of strings' }, { status: 422 });
  }

  try {
    return await prisma.$transaction(async (tx) => {
      // Partial edits must validate omitted fields against the row this transaction will update.
      await lockNodes(tx, [nodeId]);
      const owned = await tx.node.findFirst({
        where: { id: nodeId, ...nodeLibraryScope(user) },
        include: nodeInclude,
      });
      if (!owned) return NextResponse.json({ error: 'Not found' }, { status: 404 });
      await assertContentPermission(user, owned, 'content.edit', tx);

      const savingAsDraft = isDraft ?? owned.isDraft;
      const nodeType = requestedType === undefined ? (owned.nodeType ?? 'STANDARD') : requestedType;
      const formatError = validateNodeFormat({
        nodeType,
        muxPlaybackId,
        videoUrl: videoUrl === undefined ? owned.videoUrl : videoUrl,
        checkpoints: checkpoints ?? owned.checkpoints,
        learningObjectives: learningObjectives ?? owned.learningObjectives,
        isDraft: savingAsDraft,
      });
      if (formatError) return NextResponse.json({ error: formatError }, { status: 422 });
      {
        const effectiveCheckpoints = checkpoints ?? owned.checkpoints;
        const effectiveQuizQuestions = quizQuestions ?? owned.quizQuestions;
        const contentError = validateNodeContent(
          {
            checkpoints: effectiveCheckpoints,
            quizQuestions: effectiveQuizQuestions,
          },
          savingAsDraft ? 'draft' : 'publish'
        );
        if (contentError) {
          return NextResponse.json({ error: contentError }, { status: 422 });
        }
      }
      if (!savingAsDraft) {
        if (!(title ?? owned.title).trim()) {
          return NextResponse.json({ error: 'title is required' }, { status: 422 });
        }
        if ((quizQuestions ?? owned.quizQuestions).length === 0) {
          return NextResponse.json({ error: 'At least one quiz bank question is required.' }, { status: 422 });
        }
      }

      const quizContent = (questions: QuestionPayload[]) =>
        JSON.stringify(questions.map((q) => [q.sortOrder, questionContentKey(q)]));
      const replacingQuizQuestions =
        quizQuestions !== undefined && quizContent(quizQuestions) !== quizContent(owned.quizQuestions);

      if (nodeType === 'QUIZ_ONLY' && (owned.nodeType !== 'QUIZ_ONLY' || (owned.isDraft && !savingAsDraft))) {
        const invalidLink = await tx.lessonNode.findFirst({
          where: { nodeId, lesson: { isDraft: false }, quizQuestionCount: { lt: 1 } },
          select: { id: true },
        });
        if (invalidLink)
          return NextResponse.json(
            {
              error:
                'Select at least one question for this node in every published lesson before switching to Quiz Only.',
            },
            { status: 422 }
          );
      }

      if (checkpoints !== undefined) await saveCheckpoints(tx, nodeId, checkpoints);

      if (replacingQuizQuestions) {
        await tx.quizQuestion.deleteMany({ where: { nodeId } });
      }

      const normalizedTags =
        tags === undefined ? undefined : tags.map((item) => item.trim()).filter((item) => item.length > 0);
      const normalizedLearningObjectives =
        learningObjectives === undefined
          ? undefined
          : learningObjectives.map((item) => item.trim()).filter((item) => item.length > 0);

      const node = await tx.node.update({
        where: { id: nodeId },
        data: {
          ...(requestedType !== undefined && { nodeType }),
          ...(nodeType === 'QUIZ_ONLY' && {
            muxPlaybackId: null,
            thumbnailUrl: null,
          }),
          ...(title !== undefined && { title: title.trim() }),
          ...(summary !== undefined && { summary: summary.trim() || null }),
          ...(videoUrl !== undefined && { videoUrl: (videoUrl ?? '').trim() || null }),
          ...(normalizedTags !== undefined && { tags: normalizedTags }),
          ...(normalizedLearningObjectives !== undefined && { learningObjectives: normalizedLearningObjectives }),
          ...(isDraft !== undefined && { isDraft }),
          ...(replacingQuizQuestions && {
            quizQuestions: {
              create: quizQuestions!.map(serializeQuestionCreate),
            },
          }),
        },
        include: nodeInclude,
      });
      return NextResponse.json(node);
    });
  } catch (error) {
    if (error instanceof CheckpointSaveConflict) return NextResponse.json({ error: error.message }, { status: 409 });
    return authErrorResponse(error);
  }
}

// DELETE /api/instructor/nodes/[nodeId]
export async function DELETE(_req: NextRequest, { params }: RouteContext) {
  const { user, error } = await apiAccess('member');
  if (error) return error;

  const { nodeId } = await params;
  const existing = await prisma.node.findFirst({
    where: {
      id: nodeId,
      ...nodeLibraryScope(user),
    },
    select: { id: true, workspaceId: true },
  });
  if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  try {
    await assertContentPermission(user, existing, 'content.delete');
  } catch (error) {
    return authErrorResponse(error);
  }

  if (await prisma.lessonNode.count({ where: { nodeId } }))
    return NextResponse.json(
      { error: 'Nodes used by a lesson cannot be deleted. Remove the references first.' },
      { status: 409 }
    );
  await prisma.node.delete({ where: { id: nodeId } });

  return new NextResponse(null, { status: 204 });
}
