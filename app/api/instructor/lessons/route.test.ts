import { prisma } from '@/lib/prisma';
jest.mock('@/lib/auth/content', () => ({ referencedContentAllowed: async () => true }));
import { appUser, mockGetAppUser } from '@/test/mocks/appIdentity';
jest.mock('@/lib/auth/identity', () => ({
  getAppUser: jest.requireActual('@/test/mocks/appIdentity').mockGetAppUser,
}));
import { POST } from './route';

const mockNodeFindMany = jest.fn();
const mockLessonCreate = jest.fn();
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
    node: { findMany: (...args: unknown[]) => mockNodeFindMany(...args) },
    lesson: {
      create: (...args: unknown[]) => mockLessonCreate(...args),
      findUnique: (...args: unknown[]) => mockLessonFindUnique(...args),
    },
    lessonNodeEdge: { createMany: (...args: unknown[]) => mockEdgeCreateMany(...args) },
  },
}));

function postRequest(body: unknown) {
  return { json: async () => body };
}

describe('POST /api/instructor/lessons', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetAppUser.mockResolvedValue(appUser({ clerkUserId: 'instructor-1' }));
    mockNodeFindMany.mockResolvedValue([]);
    mockLessonCreate.mockResolvedValue({ id: 'lesson-1', lessonNodes: [] });
    mockLessonFindUnique.mockResolvedValue({ id: 'lesson-1', lessonNodes: [], lessonNodeEdges: [] });
  });

  it('persists an incomplete draft with a nullable slug', async () => {
    const response = await POST(
      postRequest({ title: '', slug: '', summary: '', lessonNodes: [], edges: [], isDraft: true }) as never
    );

    expect(response.status).toBe(201);
    expect(mockLessonCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          title: '',
          slug: null,
          summary: '',
          isDraft: true,
        }),
      })
    );
  });

  it('rejects the same incomplete content when publishing', async () => {
    const response = await POST(
      postRequest({ title: '', slug: '', summary: '', lessonNodes: [], edges: [], isDraft: false }) as never
    );

    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ error: 'title is required' });
    expect(mockLessonCreate).not.toHaveBeenCalled();
  });

  it('uses the stored quiz-only type for lesson settings', async () => {
    mockNodeFindMany.mockResolvedValue([{ id: 'quiz', nodeType: 'QUIZ_ONLY', isDraft: false }]);
    const lesson = { title: 'Test', slug: 'test', summary: 'Summary' };
    const entry = { nodeId: 'quiz', sortOrder: 0, isRequired: true, passingPercent: 80 };
    const create = (quizQuestionCount: number) =>
      POST(postRequest({ ...lesson, lessonNodes: [{ ...entry, quizQuestionCount }] }) as never);
    expect((await create(0)).status).toBe(422);
    expect((await create(1)).status).toBe(201);
    expect(mockLessonCreate.mock.calls[0][0].data.lessonNodes.create[0]).toMatchObject({
      isRequired: false,
      quizQuestionCount: 1,
    });
  });

  it('rejects importing a draft node', async () => {
    mockNodeFindMany.mockResolvedValue([{ id: 'node-draft', isDraft: true }]);

    const response = await POST(
      postRequest({
        title: 'Lesson',
        slug: 'lesson',
        summary: 'Summary',
        isDraft: false,
        lessonNodes: [
          { nodeId: 'node-draft', sortOrder: 0, passingPercent: 80, quizQuestionCount: 1, isRequired: true },
        ],
      }) as never
    );

    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ error: 'Draft nodes cannot be added to a lesson.' });
    expect(mockNodeFindMany).toHaveBeenCalledWith({
      where: { id: { in: ['node-draft'] } },
      select: { id: true, isDraft: true, nodeType: true },
    });
    expect(mockLessonCreate).not.toHaveBeenCalled();
  });
});
