import { lessonNodeSettings } from '@/lib/lessonNodeSettings';
import { lessonLibraryScope } from '@/lib/workspaces/permissions';
import { creationWorkspace } from '@/lib/workspaces/access';
import { authErrorResponse } from '@/lib/workspaces/http';
import { lockNodes } from '@/lib/workspaces/access';
import { referencedContentAllowed } from '@/lib/auth/content';
import { NextRequest, NextResponse } from 'next/server';
import { apiAccess } from '@/lib/auth/api';
import { prisma } from '@/lib/prisma';
import { isValidPassingPercent } from '@/app/utils/passingPercent';
import { isValidQuizQuestionCount } from '@/app/utils/quizQuestionCount';
import { isAcyclic } from '@/app/utils/dagValidation';

// GET /api/instructor/lessons
export async function GET() {
  const { user, error } = await apiAccess('member');
  if (error) return error;

  const lessons = await prisma.lesson.findMany({
    where: {
      ...lessonLibraryScope(user),
    },
    include: {
      lessonNodes: {
        include: { node: true },
        orderBy: { sortOrder: 'asc' },
      },
    },
    orderBy: [{ isDraft: 'desc' }, { updatedAt: 'desc' }],
  });
  return NextResponse.json(lessons);
}

// POST /api/instructor/lessons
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
    title,
    slug,
    summary,
    description,
    estimatedMinutes,
    lessonNodes,
    edges,
    isDraft = false,
  } = body as {
    title?: string;
    slug?: string;
    summary?: string;
    description?: string | null;
    estimatedMinutes?: number | null;
    lessonNodes?: Array<{
      nodeId: string;
      sortOrder: number;
      passingPercent?: number;
      allowedAttempts?: number | null;
      quizQuestionCount?: number;
      isRequired?: boolean;
    }>;
    edges?: Array<{ sourceSortOrder: number; targetSortOrder: number }>;
    isDraft?: boolean;
  };

  if (typeof isDraft !== 'boolean') {
    return NextResponse.json({ error: 'isDraft must be a boolean' }, { status: 422 });
  }
  if (lessonNodes !== undefined && !Array.isArray(lessonNodes)) {
    return NextResponse.json({ error: 'lessonNodes must be an array' }, { status: 422 });
  }
  if (edges !== undefined && !Array.isArray(edges)) {
    return NextResponse.json({ error: 'edges must be an array' }, { status: 422 });
  }

  if (!isDraft) {
    if (!title?.trim()) return NextResponse.json({ error: 'title is required' }, { status: 422 });
    if (!slug?.trim()) return NextResponse.json({ error: 'slug is required' }, { status: 422 });
    if (!summary?.trim()) return NextResponse.json({ error: 'summary is required' }, { status: 422 });
    if (!lessonNodes || lessonNodes.length === 0) {
      return NextResponse.json({ error: 'At least one node is required.' }, { status: 422 });
    }
  }

  if (!isDraft && (lessonNodes ?? []).some((ln) => !isValidPassingPercent(ln.passingPercent))) {
    return NextResponse.json(
      { error: 'Each lesson node must have a passingPercent between 0 and 100' },
      { status: 422 }
    );
  }

  // same check as above, but for quizQuestionCount
  if (!isDraft && (lessonNodes ?? []).some((ln) => !isValidQuizQuestionCount(ln.quizQuestionCount))) {
    return NextResponse.json(
      { error: 'Each lesson node must have a non-negative integer quizQuestionCount' },
      { status: 422 }
    );
  }

  if (edges && edges.length > 0) {
    const edgesForValidation = edges.map((e) => ({
      sourceId: String(e.sourceSortOrder),
      targetId: String(e.targetSortOrder),
    }));
    if (!isAcyclic(edgesForValidation)) {
      return NextResponse.json({ error: 'Edge set contains a cycle' }, { status: 422 });
    }
  }

  // Validate slug format when publishing. Drafts may contain a partial slug.
  if (!isDraft && !/^[a-z0-9-]+$/.test(slug!)) {
    return NextResponse.json({ error: 'slug must be lowercase letters, numbers, and hyphens only' }, { status: 422 });
  }

  try {
    return await prisma.$transaction(async (tx) => {
      await creationWorkspace(user, workspaceId, tx);
      const nodeIds = [...new Set((lessonNodes ?? []).map((ln) => ln.nodeId))];
      await lockNodes(tx, nodeIds);
      if (nodeIds.length > 0) {
        if (!(await referencedContentAllowed('node', nodeIds, user, workspaceId, tx)))
          return NextResponse.json(
            { error: 'Nodes must be accessible and belong to this workspace or the seed library.' },
            { status: 403 }
          );
      }
      const settings = await lessonNodeSettings(tx, lessonNodes ?? [], isDraft);
      if (settings.error) return NextResponse.json({ error: settings.error }, { status: 422 });

      const lesson = await tx.lesson.create({
        data: {
          title: title?.trim() ?? '',
          slug: slug?.trim() || null,
          summary: summary?.trim() ?? '',
          createdByClerkId: user.clerkUserId,
          workspaceId,
          isDraft,
          description: description ?? null,
          estimatedMinutes: estimatedMinutes ?? null,
          lessonNodes: {
            create: (lessonNodes ?? []).map((ln) => ({
              nodeId: ln.nodeId,
              sortOrder: ln.sortOrder,
              passingPercent: ln.passingPercent ?? 0,
              allowedAttempts: ln.allowedAttempts,
              quizQuestionCount: ln.quizQuestionCount ?? 0,
              isRequired: !settings.quizOnlyIds.has(ln.nodeId) && (ln.isRequired ?? true),
            })),
          },
        },
        include: {
          lessonNodes: { include: { node: true }, orderBy: { sortOrder: 'asc' } },
        },
      });
      if (edges && edges.length > 0) {
        const sortToId = new Map(lesson.lessonNodes.map((ln) => [ln.sortOrder, ln.id]));
        const edgeRows = edges
          .map(({ sourceSortOrder, targetSortOrder }) => ({
            lessonId: lesson.id,
            sourceId: sortToId.get(sourceSortOrder)!,
            targetId: sortToId.get(targetSortOrder)!,
          }))
          .filter((e) => e.sourceId && e.targetId);
        if (edgeRows.length > 0) {
          await tx.lessonNodeEdge.createMany({ data: edgeRows });
        }
      }
      const fullLesson = await tx.lesson.findUnique({
        where: { id: lesson.id },
        include: {
          lessonNodes: { include: { node: true }, orderBy: { sortOrder: 'asc' } },
          lessonNodeEdges: {
            select: { id: true, sourceId: true, targetId: true },
            orderBy: { createdAt: 'asc' },
          },
        },
      });
      return NextResponse.json(fullLesson, { status: 201 });
    });
  } catch (error) {
    return authErrorResponse(error);
  }
}
