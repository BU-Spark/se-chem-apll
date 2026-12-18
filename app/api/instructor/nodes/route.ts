import { nodeLibraryScope } from '@/lib/workspaces/permissions';
import { creationWorkspace } from '@/lib/workspaces/access';
import { authErrorResponse } from '@/lib/workspaces/http';
import { NextRequest, NextResponse } from 'next/server';
import { apiAccess } from '@/lib/auth/api';
import { prisma } from '@/lib/prisma';
import type { NodeType } from '@prisma/client';
import {
  nodeInclude,
  serializeCheckpointCreate,
  serializeQuestionCreate,
  validateNodeContent,
  validateNodeFormat,
  type CheckpointPayload,
  type QuestionPayload,
} from '@/app/utils/nodeContent';

// GET /api/instructor/nodes — list all nodes
export async function GET() {
  const { user, error } = await apiAccess('member');
  if (error) return error;

  const nodes = await prisma.node.findMany({
    where: {
      ...nodeLibraryScope(user),
    },
    select: {
      id: true,
      title: true,
      summary: true,
      nodeType: true,
      videoUrl: true,
      isDraft: true,
      createdAt: true,
      updatedAt: true,
      _count: { select: { lessonNodes: true, checkpoints: true, quizQuestions: true } },
    },
    orderBy: [{ isDraft: 'desc' }, { updatedAt: 'desc' }],
  });
  return NextResponse.json(nodes);
}

function rejectIfNotArray(value: unknown, field: string): NextResponse | null {
  if (value === undefined) return null;
  if (!Array.isArray(value)) {
    return NextResponse.json({ error: `${field} must be an array` }, { status: 422 });
  }
  return null;
}

// POST /api/instructor/nodes — create a new node with checkpoints + quiz bank
export async function POST(req: NextRequest) {
  const { user, error } = await apiAccess('member');
  if (error) return error;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  if (!body || typeof body !== 'object' || Array.isArray(body))
    return NextResponse.json({ error: 'Body must be an object' }, { status: 422 });

  let workspaceId: string | null;
  try {
    workspaceId = await creationWorkspace(user, (body as { workspaceId?: unknown })?.workspaceId);
  } catch (error) {
    return authErrorResponse(error);
  }

  const {
    nodeType = 'STANDARD',
    muxPlaybackId,
    title,
    summary,
    videoUrl,
    tags,
    learningObjectives,
    checkpoints,
    quizQuestions,
    isDraft = false,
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

  if (typeof isDraft !== 'boolean') {
    return NextResponse.json({ error: 'isDraft must be a boolean' }, { status: 422 });
  }

  if (!isDraft && (typeof title !== 'string' || !title.trim())) {
    return NextResponse.json({ error: 'title is required' }, { status: 422 });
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

  {
    const contentError = validateNodeContent({ checkpoints, quizQuestions }, isDraft ? 'draft' : 'publish');
    if (contentError) {
      return NextResponse.json({ error: contentError }, { status: 422 });
    }
  }
  const formatError = validateNodeFormat({
    nodeType,
    videoUrl,
    muxPlaybackId,
    checkpoints,
    learningObjectives,
    isDraft,
  });
  if (formatError) return NextResponse.json({ error: formatError }, { status: 422 });
  if (!isDraft && !quizQuestions?.length) {
    return NextResponse.json({ error: 'At least one quiz bank question is required.' }, { status: 422 });
  }

  const normalizedTags = (tags ?? []).map((item) => item.trim()).filter((item) => item.length > 0);
  const normalizedLearningObjectives = (learningObjectives ?? [])
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

  const node = await prisma.node.create({
    data: {
      nodeType,
      title: title?.trim() ?? '',
      summary: summary?.trim() ?? null,
      videoUrl: videoUrl?.trim() || null,
      tags: normalizedTags,
      learningObjectives: normalizedLearningObjectives,
      createdByClerkId: user.clerkUserId,
      workspaceId,
      isDraft,
      checkpoints: {
        create: (checkpoints ?? []).map(serializeCheckpointCreate),
      },
      quizQuestions: {
        create: (quizQuestions ?? []).map(serializeQuestionCreate),
      },
    },
    include: nodeInclude,
  });

  return NextResponse.json(node, { status: 201 });
}
