import { canOpenQuiz, canWatchVideo, getStudentNode, nodeScreen } from './studentNode';

const mockGetStudentLessonRoadmap = jest.fn();
const mockGetStudentCourse = jest.fn();
const mockLessonNodeFindUnique = jest.fn();
const mockAttemptFindMany = jest.fn();
const mockProgressFindUnique = jest.fn();

jest.mock('@/lib/studentLessonRoadmap', () => ({
  getStudentLessonRoadmap: (...args: unknown[]) => mockGetStudentLessonRoadmap(...args),
}));
jest.mock('@/lib/studentCourses', () => ({
  ...jest.requireActual('@/lib/studentCourses'),
  getStudentCourse: (...args: unknown[]) => mockGetStudentCourse(...args),
}));
jest.mock('@/lib/prisma', () => ({
  prisma: {
    lessonNode: { findUniqueOrThrow: (...args: unknown[]) => mockLessonNodeFindUnique(...args) },
    nodeAttempt: { findMany: (...args: unknown[]) => mockAttemptFindMany(...args) },
    nodeVideoProgress: { findUnique: (...args: unknown[]) => mockProgressFindUnique(...args) },
  },
}));

describe('nodeScreen', () => {
  it.each([
    ['LOCKED', 0, false, 'LOCKED'],
    ['COMPLETED', 1, true, 'COMPLETE'],
    ['NOT_STARTED', 0, false, 'QUIZ'],
    ['NOT_STARTED', 1, false, 'REFRESH'],
    ['NOT_STARTED', 1, true, 'VIDEO_RESULT'],
    ['NOT_STARTED', 2, false, 'RETRY'],
    ['NOT_STARTED', 2, true, 'VIDEO_RESULT'],
    ['INCOMPLETE', 3, false, 'INCOMPLETE'],
  ] as const)(
    'foundational: %s with %i failed quizzes, video watched=%p shows %s',
    (status, failedQuizzes, watched, screen) => {
      expect(nodeScreen(status, { isFoundational: true, failedQuizzes, watchedVideoSinceFail: watched })).toBe(screen);
    }
  );

  it.each([
    ['LOCKED', 0, false, 'LOCKED'],
    ['NOT_STARTED', 0, false, 'INTRO'],
    ['NOT_STARTED', 0, true, 'VIDEO_RESULT'],
    ['NOT_STARTED', 1, false, 'RETRY'],
    ['NOT_STARTED', 1, true, 'VIDEO_RESULT'],
    ['COMPLETED', 0, true, 'COMPLETE'],
    ['INCOMPLETE', 2, true, 'INCOMPLETE'],
  ] as const)(
    'regular: %s with %i failed quizzes, video watched=%p shows %s',
    (status, failedQuizzes, watched, screen) => {
      expect(nodeScreen(status, { isFoundational: false, failedQuizzes, watchedVideoSinceFail: watched })).toBe(screen);
    }
  );
});

describe('canWatchVideo and canOpenQuiz', () => {
  it('opens the video from the intro or after a failed quiz', () => {
    expect(canWatchVideo('QUIZ')).toBe(false);
    expect(canWatchVideo('INTRO')).toBe(true);
    expect(canWatchVideo('REFRESH')).toBe(true);
    expect(canWatchVideo('RETRY')).toBe(true);
    expect(canWatchVideo('VIDEO_RESULT')).toBe(true);
    expect(canWatchVideo('COMPLETE')).toBe(false);
  });

  it('opens the quiz after the video lesson, or right away when the video has no questions', () => {
    expect(canOpenQuiz('VIDEO_RESULT', true)).toBe(true);
    expect(canOpenQuiz('REFRESH', true)).toBe(false);
    expect(canOpenQuiz('REFRESH', false)).toBe(true);
    expect(canOpenQuiz('INTRO', true)).toBe(false);
    expect(canOpenQuiz('INTRO', false)).toBe(true);
    expect(canOpenQuiz('QUIZ', false)).toBe(false);
    expect(canOpenQuiz('INCOMPLETE', false)).toBe(false);
  });

  it('sends every retry back through the video lesson before the quiz', () => {
    expect(canOpenQuiz('RETRY', true)).toBe(false);
  });
});

describe('getStudentNode', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockProgressFindUnique.mockResolvedValue(null);
    mockGetStudentLessonRoadmap.mockResolvedValue({
      courseTitle: 'Course #3',
      lessonTitle: 'Lesson 2',
      nodes: [{ id: 'ln1', title: 'Atoms', isFoundational: true, status: 'NOT_STARTED', canOpen: true }],
      edges: [],
      availability: 'OPEN',
    });
    mockLessonNodeFindUnique.mockResolvedValue({
      passingPercent: 60,
      node: {
        quizQuestions: [{ id: 'q1' }],
        learningObjectives: ['Balance equations.'],
        videoUrl: 'https://youtu.be/abc',
        muxPlaybackId: null,
        checkpoints: [
          { timeOffsetSeconds: 30, questions: [{ id: 'cq1', kind: 'QUESTION', prompt: 'Q1' }] },
          { timeOffsetSeconds: null, questions: [{ id: 'cq2', kind: 'QUESTION', prompt: 'Q2' }] },
        ],
      },
    });
    mockGetStudentCourse.mockResolvedValue({
      lessons: [
        { id: 'a', number: 1, title: 'A', status: 'COMPLETED', nodeCount: 1, finishedNodeCount: 1 },
        { id: 'b', number: 2, title: 'B', status: 'NOT_STARTED', nodeCount: 1, finishedNodeCount: 0 },
      ],
    });
  });

  it('returns null for a node the student cannot see in this lesson', async () => {
    expect(await getStudentNode('student-1', 'course-1', 'cl-1', 'other-node')).toBeNull();
    mockGetStudentLessonRoadmap.mockResolvedValue(null);
    expect(await getStudentNode('student-1', 'course-1', 'cl-1', 'ln1')).toBeNull();
  });

  const at = (minute: number) => new Date(`2026-10-24T12:${String(minute).padStart(2, '0')}:00Z`);
  const quiz = (minute: number, isPassing: boolean, correct: number, total: number) => ({
    kind: 'QUIZ',
    isPassing,
    completedAt: at(minute),
    responses: Array.from({ length: total }, (_, i) => ({ isCorrect: i < correct })),
  });
  const video = (minute: number, correct: number, total: number) => ({
    kind: 'CHECKPOINT',
    isPassing: true,
    completedAt: at(minute),
    responses: Array.from({ length: total }, (_, i) => ({ isCorrect: i < correct })),
  });

  it('routes an exhausted knowledge check to outstanding video work without offering a retry', async () => {
    mockGetStudentLessonRoadmap.mockResolvedValue({
      nodes: [
        {
          id: 'ln1',
          isFoundational: true,
          allowedAttempts: 1,
          status: 'IN_PROGRESS',
          canOpen: true,
          needsCheckpoint: true,
        },
      ],
      availability: 'OPEN',
    });
    mockAttemptFindMany.mockResolvedValue([quiz(10, false, 1, 3)]);
    expect(await getStudentNode('student-1', 'course-1', 'cl-1', 'ln1')).toMatchObject({
      screen: 'INTRO',
      quizAttempts: { limit: 1, remaining: 0 },
    });
  });

  it('shows Refresh after a first failed quiz, with the score, objectives, video, and course progress', async () => {
    mockAttemptFindMany.mockResolvedValue([quiz(10, false, 1, 3)]);

    expect(await getStudentNode('student-1', 'course-1', 'cl-1', 'ln1')).toEqual({
      quizAttempts: { limit: 3, remaining: 2 },
      hasQuiz: true,
      courseTitle: 'Course #3',
      lessonTitle: 'Lesson 2',
      node: {
        id: 'ln1',
        title: 'Atoms',
        isFoundational: true,
        status: 'NOT_STARTED',
        canOpen: true,
        learningObjectives: ['Balance equations.'],
      },
      screen: 'REFRESH',
      lastQuiz: { correct: 1, total: 3 },
      lastVideo: undefined,
      video: { url: 'https://youtu.be/abc', muxPlaybackId: null },
      timeline: [
        { kind: 'QUESTION', id: 'cq1', at: 30 },
        { kind: 'QUESTION', id: 'cq2', at: null },
      ],
      hasVideoQuestions: true,
      resumeAt: 0,
      coursePercent: 50,
    });
  });

  it('shows the video result after the video lesson, passed at the node pass mark', async () => {
    mockAttemptFindMany.mockResolvedValue([video(20, 3, 5), quiz(10, false, 1, 3)]);
    expect(await getStudentNode('student-1', 'course-1', 'cl-1', 'ln1')).toMatchObject({
      screen: 'VIDEO_RESULT',
      lastVideo: { correct: 3, total: 5, passed: true },
    });

    mockAttemptFindMany.mockResolvedValue([video(20, 2, 5), quiz(10, false, 1, 3)]);
    expect(await getStudentNode('student-1', 'course-1', 'cl-1', 'ln1')).toMatchObject({
      lastVideo: { correct: 2, total: 5, passed: false },
    });
  });

  it('ignores a video watched before the quiz was failed', async () => {
    mockAttemptFindMany.mockResolvedValue([quiz(30, false, 0, 3), video(20, 5, 5)]);
    expect(await getStudentNode('student-1', 'course-1', 'cl-1', 'ln1')).toMatchObject({ screen: 'REFRESH' });
  });

  it('shows a regular node the intro first, then the video result after the video lesson', async () => {
    mockGetStudentLessonRoadmap.mockResolvedValue({
      courseTitle: 'Course #3',
      lessonTitle: 'Lesson 2',
      nodes: [{ id: 'ln1', title: 'Atoms', isFoundational: false, status: 'NOT_STARTED', canOpen: true }],
      edges: [],
      availability: 'OPEN',
    });
    mockAttemptFindMany.mockResolvedValue([]);
    expect(await getStudentNode('student-1', 'course-1', 'cl-1', 'ln1')).toMatchObject({ screen: 'INTRO' });

    mockAttemptFindMany.mockResolvedValue([video(20, 4, 5)]);
    expect(await getStudentNode('student-1', 'course-1', 'cl-1', 'ln1')).toMatchObject({
      screen: 'VIDEO_RESULT',
      lastVideo: { correct: 4, total: 5, passed: true },
    });
  });

  it.each(['LOCKED', 'IN_PROGRESS', 'COMPLETED'])(
    'shows a %s node of a past-due lesson the review screen, never the quiz or video lesson',
    async (status) => {
      mockGetStudentLessonRoadmap.mockResolvedValue({
        courseTitle: 'Course #3',
        lessonTitle: 'Lesson 2',
        nodes: [{ id: 'ln1', title: 'Atoms', isFoundational: true, status, canOpen: true }],
        edges: [],
        availability: 'CLOSED',
      });
      mockAttemptFindMany.mockResolvedValue([quiz(10, false, 1, 3)]);
      const view = await getStudentNode('student-1', 'course-1', 'cl-1', 'ln1');
      expect(view).toMatchObject({ screen: 'CLOSED' });
      expect(canWatchVideo(view!.screen)).toBe(false);
      expect(canOpenQuiz(view!.screen, false)).toBe(false);
    }
  );

  it('shows the quiz when the node has not been tried yet', async () => {
    mockAttemptFindMany.mockResolvedValue([]);
    expect(await getStudentNode('student-1', 'course-1', 'cl-1', 'ln1')).toMatchObject({
      screen: 'QUIZ',
      lastQuiz: undefined,
    });
  });

  it('handles a video with zero questions', async () => {
    mockLessonNodeFindUnique.mockResolvedValue({
      passingPercent: 60,
      node: {
        quizQuestions: [{ id: 'q1' }],
        learningObjectives: [],
        videoUrl: 'https://youtu.be/abc',
        muxPlaybackId: null,
        checkpoints: [{ timeOffsetSeconds: 30, questions: [] }],
      },
    });
    mockAttemptFindMany.mockResolvedValue([quiz(10, false, 1, 3)]);
    expect(await getStudentNode('student-1', 'course-1', 'cl-1', 'ln1')).toMatchObject({
      screen: 'REFRESH',
      timeline: [],
      hasVideoQuestions: false,
      lastVideo: undefined,
    });
  });

  it('resumes the video where the student left it this round', async () => {
    mockAttemptFindMany.mockResolvedValue([quiz(10, false, 1, 3)]);
    mockProgressFindUnique.mockResolvedValue({ positionSeconds: 42.5, watchedAt: null, updatedAt: at(20) });
    expect(await getStudentNode('student-1', 'course-1', 'cl-1', 'ln1')).toMatchObject({ resumeAt: 42.5 });

    // Saved before the latest failed quiz: a new round starts the video over.
    mockProgressFindUnique.mockResolvedValue({ positionSeconds: 42.5, watchedAt: null, updatedAt: at(5) });
    expect(await getStudentNode('student-1', 'course-1', 'cl-1', 'ln1')).toMatchObject({ resumeAt: 0 });

    mockProgressFindUnique.mockResolvedValue(null);
    expect(await getStudentNode('student-1', 'course-1', 'cl-1', 'ln1')).toMatchObject({ resumeAt: 0 });
  });

  describe('a saved watch (videos without questions)', () => {
    const noQuestions = {
      passingPercent: 60,
      node: {
        quizQuestions: [{ id: 'q1' }],
        learningObjectives: [],
        videoUrl: 'https://youtu.be/abc',
        muxPlaybackId: null,
        checkpoints: [],
      },
    };
    const regularNode = {
      courseTitle: 'Course #3',
      lessonTitle: 'Lesson 2',
      nodes: [{ id: 'ln1', title: 'Atoms', isFoundational: false, status: 'NOT_STARTED', canOpen: true }],
      edges: [],
      availability: 'OPEN',
    };

    it('counts as watched, so the student goes on to the quiz', async () => {
      mockGetStudentLessonRoadmap.mockResolvedValue(regularNode);
      mockLessonNodeFindUnique.mockResolvedValue(noQuestions);
      mockAttemptFindMany.mockResolvedValue([]);
      mockProgressFindUnique.mockResolvedValue({ positionSeconds: 0, watchedAt: at(20), updatedAt: at(20) });
      expect(await getStudentNode('student-1', 'course-1', 'cl-1', 'ln1')).toMatchObject({
        screen: 'VIDEO_RESULT',
        lastVideo: undefined,
      });
      expect(mockProgressFindUnique).toHaveBeenCalledWith({
        where: {
          studentId_courseLessonId_lessonNodeId: {
            studentId: 'student-1',
            courseLessonId: 'cl-1',
            lessonNodeId: 'ln1',
          },
        },
        select: { positionSeconds: true, watchedAt: true, updatedAt: true },
      });
    });

    it('only counts a watch after the latest failed quiz', async () => {
      mockLessonNodeFindUnique.mockResolvedValue(noQuestions);
      mockAttemptFindMany.mockResolvedValue([quiz(30, false, 0, 3)]);
      mockProgressFindUnique.mockResolvedValue({ positionSeconds: 0, watchedAt: at(20), updatedAt: at(20) });
      expect(await getStudentNode('student-1', 'course-1', 'cl-1', 'ln1')).toMatchObject({ screen: 'REFRESH' });

      mockProgressFindUnique.mockResolvedValue({ positionSeconds: 0, watchedAt: at(40), updatedAt: at(40) });
      expect(await getStudentNode('student-1', 'course-1', 'cl-1', 'ln1')).toMatchObject({ screen: 'VIDEO_RESULT' });
    });

    it('is ignored for a video with questions, which needs its answers', async () => {
      mockGetStudentLessonRoadmap.mockResolvedValue(regularNode);
      mockAttemptFindMany.mockResolvedValue([]);
      mockProgressFindUnique.mockResolvedValue({ positionSeconds: 0, watchedAt: at(20), updatedAt: at(20) });
      expect(await getStudentNode('student-1', 'course-1', 'cl-1', 'ln1')).toMatchObject({ screen: 'INTRO' });
    });
  });

  it("includes notes in the timeline, in the instructor's order, without counting them as questions", async () => {
    mockLessonNodeFindUnique.mockResolvedValue({
      passingPercent: 60,
      node: {
        quizQuestions: [{ id: 'q1' }],
        learningObjectives: [],
        videoUrl: 'https://youtu.be/abc',
        muxPlaybackId: null,
        checkpoints: [
          {
            timeOffsetSeconds: 30,
            questions: [
              { id: 'n1', kind: 'NOTE', prompt: 'Watch the **flame**.' },
              { id: 'q1', kind: 'QUESTION', prompt: 'What color?' },
            ],
          },
          { timeOffsetSeconds: null, questions: [{ id: 'n2', kind: 'NOTE', prompt: 'Well done.' }] },
        ],
      },
    });
    mockAttemptFindMany.mockResolvedValue([]);
    expect(await getStudentNode('student-1', 'course-1', 'cl-1', 'ln1')).toMatchObject({
      timeline: [
        { kind: 'NOTE', id: 'n1', at: 30, prompt: 'Watch the **flame**.' },
        { kind: 'QUESTION', id: 'q1', at: 30 },
        { kind: 'NOTE', id: 'n2', at: null, prompt: 'Well done.' },
      ],
      hasVideoQuestions: true,
    });

    // A video with only notes has no questions to grade.
    mockLessonNodeFindUnique.mockResolvedValue({
      passingPercent: 60,
      node: {
        quizQuestions: [{ id: 'q1' }],
        learningObjectives: [],
        videoUrl: 'https://youtu.be/abc',
        muxPlaybackId: null,
        checkpoints: [{ timeOffsetSeconds: 30, questions: [{ id: 'n1', kind: 'NOTE', prompt: 'Only a note' }] }],
      },
    });
    expect(await getStudentNode('student-1', 'course-1', 'cl-1', 'ln1')).toMatchObject({ hasVideoQuestions: false });
  });

  it('shows Incomplete with the last score after three failed quizzes', async () => {
    mockGetStudentLessonRoadmap.mockResolvedValue({
      courseTitle: 'Course #3',
      lessonTitle: 'Lesson 2',
      nodes: [{ id: 'ln1', title: 'Atoms', isFoundational: true, status: 'INCOMPLETE', canOpen: true }],
      edges: [],
      availability: 'OPEN',
    });
    // Newest first, as the query orders them.
    mockAttemptFindMany.mockResolvedValue([
      quiz(50, false, 2, 3),
      video(40, 3, 5),
      quiz(30, false, 1, 3),
      video(20, 2, 5),
      quiz(10, false, 0, 3),
    ]);
    expect(await getStudentNode('student-1', 'course-1', 'cl-1', 'ln1')).toMatchObject({
      screen: 'INCOMPLETE',
      lastQuiz: { correct: 2, total: 3 },
    });
  });

  it('uses only the newest video after the newest failed quiz when attempts are mixed', async () => {
    // Fail → video → fail → video: the second round's video result shows.
    mockAttemptFindMany.mockResolvedValue([
      video(40, 4, 5),
      quiz(30, false, 1, 3),
      video(20, 1, 5),
      quiz(10, false, 0, 3),
    ]);
    expect(await getStudentNode('student-1', 'course-1', 'cl-1', 'ln1')).toMatchObject({
      screen: 'VIDEO_RESULT',
      lastQuiz: { correct: 1, total: 3 },
      lastVideo: { correct: 4, total: 5, passed: true },
    });
    // The mocks above are newest first, so the query must ask the database for that order.
    expect(mockAttemptFindMany).toHaveBeenCalledWith(expect.objectContaining({ orderBy: { completedAt: 'desc' } }));

    // Fail → video → fail: the old video doesn't count, so the student retries.
    mockAttemptFindMany.mockResolvedValue([quiz(30, false, 1, 3), video(20, 5, 5), quiz(10, false, 0, 3)]);
    expect(await getStudentNode('student-1', 'course-1', 'cl-1', 'ln1')).toMatchObject({
      screen: 'RETRY',
      lastVideo: undefined,
    });
  });

  it('scores attempts with zero responses as 0/0 instead of failing', async () => {
    mockAttemptFindMany.mockResolvedValue([video(20, 0, 0), quiz(10, false, 0, 0)]);
    expect(await getStudentNode('student-1', 'course-1', 'cl-1', 'ln1')).toMatchObject({
      lastQuiz: { correct: 0, total: 0 },
      // No questions to get wrong, so the video counts as passed (no division by zero).
      lastVideo: { correct: 0, total: 0, passed: true },
    });
  });

  it('opens the video path for a foundational node with no quiz', async () => {
    mockLessonNodeFindUnique.mockResolvedValue({
      passingPercent: 60,
      node: { quizQuestions: [], learningObjectives: [], videoUrl: null, muxPlaybackId: null, checkpoints: [] },
    });
    mockAttemptFindMany.mockResolvedValue([]);
    expect(await getStudentNode('student-1', 'course-1', 'cl-1', 'ln1')).toMatchObject({
      hasQuiz: false,
      screen: 'INTRO',
      hasVideoQuestions: false,
    });
  });

  it('passes a database error on to the page instead of hiding it', async () => {
    mockAttemptFindMany.mockResolvedValue([]);
    mockLessonNodeFindUnique.mockRejectedValue(new Error('database unavailable'));
    await expect(getStudentNode('student-1', 'course-1', 'cl-1', 'ln1')).rejects.toThrow('database unavailable');

    mockGetStudentLessonRoadmap.mockRejectedValue(new Error('connection lost'));
    await expect(getStudentNode('student-1', 'course-1', 'cl-1', 'ln1')).rejects.toThrow('connection lost');
  });
});
