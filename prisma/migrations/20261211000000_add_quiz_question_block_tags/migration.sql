-- Optional instructor-facing groups; null keeps every question independently selectable.
ALTER TABLE "QuizQuestion" ADD COLUMN "blockTag" TEXT;
