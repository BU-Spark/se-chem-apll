-- Presentation preferences do not rewrite immutable submission history.
CREATE TYPE "GradingMode" AS ENUM ('CORRECTNESS', 'COMPLETION');
ALTER TABLE "Course" ADD COLUMN "gradingMode" "GradingMode" NOT NULL DEFAULT 'CORRECTNESS';
ALTER TABLE "CourseLesson" ADD COLUMN "gradingMode" "GradingMode";
