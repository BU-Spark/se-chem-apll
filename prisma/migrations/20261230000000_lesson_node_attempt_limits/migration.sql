ALTER TABLE "LessonNode" ADD COLUMN "allowedAttempts" INTEGER CHECK ("allowedAttempts" > 0);
