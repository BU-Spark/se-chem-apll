import { prisma } from '@/lib/prisma';
jest.mock('@/lib/auth/content', () => ({ referencedContentAllowed: async () => true }));
import { appUser, mockGetAppUser } from '@/test/mocks/appIdentity';
jest.mock('@/lib/auth/identity', () => ({
  getAppUser: jest.requireActual('@/test/mocks/appIdentity').mockGetAppUser,
}));
import { PATCH } from './route';

const mockLessonFindFirst = jest.fn();
const mockNodeFindMany = jest.fn();
const mockLessonUpdate = jest.fn();
const mockLessonFindUnique = jest.fn();
const mockEdgeCreateMany = jest.fn();

jest.mock('next/server', () => ({
  NextResponse: {
    json: (body: unknown, init?: { status?: number }) => ({
      status: init?.status ?? 200,
      json: async () => body,
    }),
  },
}));

jest.mock('@/lib/prisma', () => ({
  prisma: {
    $transaction: (work: (tx: unknown) => unknown) => work(prisma),
    $queryRaw: jest.fn().mockResolvedValue([]),
    lesson: {
      findFirst: (...args: unknown[]) => mockLessonFindFirst(...args),
      update: (...args: unknown[]) => mockLessonUpdate(...args),
      findUnique: (...args: unknown[]) => mockLessonFindUnique(...args),
    },
    node: { findMany: (...args: unknown[]) => mockNodeFindMany(...args) },
    lessonNodeEdge: { createMany: (...args: unknown[]) => mockEdgeCreateMany(...args) },
  },
}));

const context = { params: Promise.resolve({ lessonId: 'lesson-1' }) };

function patchRequest(body: unknown) {
  return { json: async () => body };
}

describe('PATCH /api/instructor/lessons/[lessonId]', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetAppUser.mockResolvedValue(appUser({ clerkUserId: 'instructor-1' }));
    mockLessonFindFirst.mockResolvedValue({
      id: 'lesson-1',
      title: 'Existing lesson',
      slug: 'existing-lesson',
      summary: 'Existing summary',
      isDraft: false,
      lessonNodes: [],
    });
    mockNodeFindMany.mockResolvedValue([]);
    mockLessonUpdate.mockResolvedValue({ id: 'lesson-1', lessonNodes: [] });
    mockLessonFindUnique.mockResolvedValue({ id: 'lesson-1', lessonNodes: [], lessonNodeEdges: [] });
  });

  it('allows incomplete lesson content when saving as a draft', async () => {
    const response = await PATCH(
      patchRequest({ title: '', slug: '', summary: '', lessonNodes: [], edges: [], isDraft: true }) as never,
      context
    );

    expect(response.status).toBe(200);
    expect(mockLessonUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ title: '', slug: null, summary: '', isDraft: true }),
      })
    );
  });

  it('rejects publishing an incomplete draft', async () => {
    mockLessonFindFirst.mockResolvedValue({
      id: 'lesson-1',
      title: '',
      slug: null,
      summary: '',
      isDraft: true,
      lessonNodes: [],
    });

    const response = await PATCH(patchRequest({ isDraft: false }) as never, context);

    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ error: 'title is required' });
    expect(mockLessonUpdate).not.toHaveBeenCalled();
  });

  it('rejects a draft node before updating lesson relationships', async () => {
    mockNodeFindMany.mockResolvedValue([{ id: 'draft-node', isDraft: true }]);

    const response = await PATCH(
      patchRequest({
        title: 'Lesson',
        slug: 'lesson',
        summary: 'Summary',
        isDraft: false,
        lessonNodes: [
          { nodeId: 'draft-node', sortOrder: 0, passingPercent: 80, quizQuestionCount: 1, isRequired: true },
        ],
        edges: [],
      }) as never,
      context
    );

    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ error: 'Draft nodes cannot be added to a lesson.' });
    expect(mockLessonUpdate).not.toHaveBeenCalled();
  });

  it('updates the existing lesson node when only the attempt limit changes', async () => {
    const entry = { nodeId: 'node', sortOrder: 0, passingPercent: 80, quizQuestionCount: 1, isRequired: false };
    mockLessonFindFirst.mockResolvedValue({
      id: 'lesson-1',
      title: 'Lesson',
      slug: 'lesson',
      summary: 'Summary',
      isDraft: false,
      lessonNodes: [{ ...entry, id: 'original' }],
    });
    mockNodeFindMany.mockResolvedValue([{ id: 'node', isDraft: false, nodeType: 'QUIZ_ONLY' }]);
    const response = await PATCH(
      patchRequest({ lessonNodes: [{ ...entry, allowedAttempts: 4 }], edges: [] }) as never,
      context
    );
    expect(response.status).toBe(200);
    expect(mockLessonUpdate.mock.calls[0][0].data.lessonNodes).toEqual({
      update: [{ where: { id: 'original' }, data: { ...entry, allowedAttempts: 4 } }],
    });
  });

  it.each([0, -1, 1.5, '2', 2147483648])('rejects invalid attempt limit %p', async (allowedAttempts) => {
    const response = await PATCH(
      patchRequest({ isDraft: true, lessonNodes: [{ nodeId: 'node', sortOrder: 0, allowedAttempts }] }) as never,
      context
    );
    expect(response.status).toBe(422);
    expect(mockLessonUpdate).not.toHaveBeenCalled();
  });
});
