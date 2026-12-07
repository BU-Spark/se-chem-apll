/* eslint-disable @typescript-eslint/no-require-imports */
// Additive local-only analytics fixtures. Existing activity is never overwritten.
const assert = require('node:assert/strict');
const path = require('node:path');
const Module = require('node:module');
require('@next/env').loadEnvConfig(process.cwd());
const url = new URL(process.env.DATABASE_URL);
assert(
  ['postgres:', 'postgresql:'].includes(url.protocol) &&
    ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) &&
    url.pathname === '/spark_dev',
  'Only local spark_dev is allowed.'
);
assert(
  !url.searchParams.has('host') || ['localhost', '127.0.0.1', '::1'].includes(url.searchParams.get('host')),
  'Remote host override is not allowed.'
);
// Use the application's content identity and analytics calculations without a second implementation.
const resolve = Module._resolveFilename;
Module._resolveFilename = function (name, ...args) {
  return resolve.call(this, name.startsWith('@/') ? path.join(process.cwd(), name.slice(2)) : name, ...args);
};
require.extensions['.ts'] = (module, filename) =>
  module._compile(
    require('typescript').transpileModule(require('node:fs').readFileSync(filename, 'utf8'), {
      compilerOptions: { module: require('typescript').ModuleKind.CommonJS, esModuleInterop: true },
    }).outputText,
    filename
  );
const { workNodeInclude, nodeKey } = require('../lib/submissions/content.ts');
const { assignmentAnalytics, deadlineScore } = require('../lib/courseAnalytics.ts');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const prefix = 'local-analytics-preview-v1';
async function main() {
  const source = await prisma.course.findFirst({
    where: { code: 'LOCAL-CHEM-FLOW' },
    include: { courseLessons: { orderBy: { sortOrder: 'asc' }, take: 3 } },
  });
  assert(source?.courseLessons.length === 3, 'Seed the local flow course first.');
  const now = new Date();
  const day = 86400000;
  const names = [
    'Alex Submitted',
    'Blair Improved',
    'Casey Struggling',
    'Drew In Progress',
    'Emery Not Started',
    'Finley Partial',
  ];
  await prisma.$transaction(
    async (tx) => {
      const course = await tx.course.upsert({
        where: { id: prefix },
        update: {},
        create: {
          id: prefix,
          code: 'LOCAL-ANALYTICS',
          section: 'PREVIEW',
          title: 'Chemistry — Analytics preview',
          description: 'Fictional local analytics fixtures; all students and results are synthetic.',
          createdByClerkId: source.createdByClerkId,
        },
      });
      const students = [];
      for (const [i, name] of names.entries()) {
        const student = await tx.user.upsert({
          where: { email: `analytics.preview.${i + 1}@example.com` },
          update: {},
          create: {
            id: `${prefix}-student-${i + 1}`,
            email: `analytics.preview.${i + 1}@example.com`,
            name: `[Demo] ${name}`,
            appRole: 'STUDENT',
          },
        });
        students.push(student);
        await tx.enrollment.upsert({
          where: { studentId_courseId: { studentId: student.id, courseId: course.id } },
          update: {},
          create: { studentId: student.id, courseId: course.id, role: 'STUDENT' },
        });
      }
      for (const [index, original] of source.courseLessons.entries()) {
        const assignment = await tx.courseLesson.upsert({
          where: { id: `${prefix}-assignment-${index + 1}` },
          update: {},
          create: {
            id: `${prefix}-assignment-${index + 1}`,
            courseId: course.id,
            lessonId: original.lessonId,
            sortOrder: index,
            openDate: new Date(now - 10 * day),
            dueDate: new Date(now.getTime() + (index === 0 ? 7 : -3) * day),
            lateDeadline: new Date(now.getTime() + (index === 0 ? 9 : index === 1 ? -1 : 2) * day),
          },
          include: {
            lesson: { include: { lessonNodes: { orderBy: { sortOrder: 'asc' }, include: workNodeInclude } } },
          },
        });
        for (const [i, student] of students.entries()) {
          if (i === 4) continue; // No progress record at all.
          if (
            await tx.courseLessonProgress.findUnique({
              where: { studentId_courseLessonId: { studentId: student.id, courseLessonId: assignment.id } },
            })
          )
            continue;
          const started = new Date(now - 6 * day);
          const finished = new Date(now - 5 * day);
          const progress = await tx.courseLessonProgress.create({
            data: {
              studentId: student.id,
              courseLessonId: assignment.id,
              status: 'IN_PROGRESS',
              startedAt: started,
              percentComplete: 0,
            },
          });
          const selected = [];
          async function attempt(node, kind, score, key, complete = true, historical = false) {
            const questions =
              kind === 'QUIZ'
                ? node.node.quizQuestions.slice(0, node.quizQuestionCount)
                : node.node.checkpoints.flatMap((c) => c.questions);
            const a = await tx.nodeAttempt.create({
              data: {
                progressId: progress.id,
                courseLessonId: assignment.id,
                userId: student.id,
                lessonNodeId: node.id,
                kind,
                contentKey: historical ? 'fictional-historical-content' : nodeKey(node),
                idempotencyKey: key,
                startedAt: started,
                snapshot: JSON.parse(
                  JSON.stringify({
                    fictional: true,
                    nodeTitle: node.node.title,
                    lessonNodeId: node.id,
                    passingPercent: node.passingPercent,
                    kind,
                    questions,
                  })
                ),
              },
            });
            if (!complete) return a;
            for (const [qIndex, q] of questions.entries()) {
              const correct = qIndex < Math.round((questions.length * score) / 100);
              await tx.nodeResponse.create({
                data: {
                  attemptId: a.id,
                  studentId: student.id,
                  questionKey: q.id,
                  ...(kind === 'QUIZ' ? { quizQuestionId: q.id } : { checkpointQuestionId: q.id }),
                  snapshot: JSON.parse(JSON.stringify(q)),
                  selectedIndices: correct ? q.correctIndices : [],
                  rawAnswer:
                    q.options?.type === 'shortAnswer' ? String(correct ? q.options.expectedAnswer : -999) : null,
                  isCorrect: correct,
                  createdAt: finished,
                },
              });
            }
            return tx.nodeAttempt.update({
              where: { id: a.id },
              data: {
                completedAt: finished,
                videoCompletedAt: kind === 'CHECKPOINT' ? finished : null,
                score: kind === 'QUIZ' ? score : null,
                isPassing: kind === 'QUIZ' ? score >= node.passingPercent : null,
              },
            });
          }
          async function submit(number, attempts, historical = false) {
            const quizzes = attempts.filter((a) => a.kind === 'QUIZ');
            const score = quizzes.length ? quizzes.reduce((s, a) => s + a.score, 0) / quizzes.length : null;
            await tx.lessonSubmission.create({
              data: {
                progressId: progress.id,
                number,
                idempotencyKey: `preview-submission-${number}`,
                submittedAt: finished,
                gradingStatus: score === null ? 'COMPLETION_ONLY' : 'GRADED',
                rawPercent: score,
                finalPercent: score,
                penaltyPercent: 0,
                passed: quizzes.every((a) => a.isPassing),
                snapshot: {
                  fictional: true,
                  version: 1,
                  historical,
                  courseTitle: course.title,
                  lessonTitle: assignment.lesson.title,
                  courseLessonId: assignment.id,
                  lessonId: assignment.lessonId,
                  hoursLate: 0,
                  policy: {
                    openDate: assignment.openDate.toISOString(),
                    dueDate: assignment.dueDate.toISOString(),
                    lateDeadline: assignment.lateDeadline.toISOString(),
                    hideAfterDue: false,
                    latePenaltyType: 'NONE',
                    latePenaltyPercent: 0,
                  },
                  nodes: quizzes.map((a) => ({
                    title: assignment.lesson.lessonNodes.find((n) => n.id === a.lessonNodeId).node.title,
                    attemptId: a.id,
                    score: a.score,
                    passingPercent: assignment.lesson.lessonNodes.find((n) => n.id === a.lessonNodeId).passingPercent,
                  })),
                  attemptIds: attempts.map((a) => a.id),
                },
                attempts: { create: attempts.map((a) => ({ attemptId: a.id })) },
              },
            });
          }
          if (i === 1) {
            const old = [];
            for (const n of assignment.lesson.lessonNodes)
              old.push(await attempt(n, 'QUIZ', 50, `historical-${n.id}`, true, true));
            await submit(1, old, true);
          }
          for (const [nIndex, node] of assignment.lesson.lessonNodes.entries()) {
            if (i === 5 && nIndex > 0) continue;
            if (i === 3) {
              if (!nIndex) await attempt(node, 'QUIZ', 0, `draft-${node.id}`, false);
              continue;
            }
            if (i === 1 || i === 2) selected.push(await attempt(node, 'QUIZ', 0, `retry-first-${node.id}`));
            const score = i === 2 ? 0 : i === 5 ? 50 : 100;
            selected.push(await attempt(node, 'QUIZ', score, `best-${node.id}`));
            if (
              (!node.isRequired || score < node.passingPercent) &&
              node.node.checkpoints.some((c) => c.questions.length)
            )
              selected.push(await attempt(node, 'CHECKPOINT', 100, `checkpoint-${node.id}`));
          }
          if (i < 3) {
            await submit(
              i === 1 ? 2 : 1,
              selected.filter((a) => !a.idempotencyKey.startsWith('retry-first-'))
            );
            await tx.courseLessonProgress.update({
              where: { id: progress.id },
              data: { status: 'COMPLETED', percentComplete: 100, completedAt: finished },
            });
          } else if (i === 5)
            await tx.courseLessonProgress.update({ where: { id: progress.id }, data: { percentComplete: 50 } });
        }
      }
    },
    { timeout: 60000 }
  );
  const assignments = await prisma.courseLesson.findMany({
    where: { courseId: prefix },
    orderBy: { sortOrder: 'asc' },
    include: {
      lesson: { include: { lessonNodes: { include: workNodeInclude } } },
      progress: { include: { attempts: true, submissions: true } },
    },
  });
  const enrolled = await prisma.enrollment.findMany({ where: { courseId: prefix, role: 'STUDENT' } });
  console.log(
    JSON.stringify(
      {
        analytics: `/instructor/courses/${prefix}/analytics`,
        gradebook: `/instructor/courses/${prefix}/gradebook`,
        students: enrolled.length,
        lessons: assignments.map((a) => ({
          ...assignmentAnalytics(
            a,
            enrolled.map((e) => e.studentId),
            a.progress,
            now
          ).lesson,
          historicalSubmissions: a.progress.flatMap((p) => p.submissions).filter((s) => s.snapshot.historical).length,
          fallbackScores: a.progress
            .filter((p) => !p.submissions.length)
            .map((p) => ({ studentId: p.studentId, score: deadlineScore(a, p.attempts, now) })),
        })),
      },
      null,
      2
    )
  );
}
main()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
