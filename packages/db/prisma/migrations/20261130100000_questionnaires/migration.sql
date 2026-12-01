-- Questionários da equipe (#391): só aditiva. Tabelas novas, enums novos e
-- QUESTIONNAIRE em ReviewKind. Os limites de verdade ficam no service; os
-- CHECK abaixo são o teto de segurança.

-- CreateEnum
CREATE TYPE "QuestionnaireRecurrence" AS ENUM ('NONE', 'WEEKLY', 'MONTHLY');

-- CreateEnum
CREATE TYPE "QuestionType" AS ENUM ('TEXT', 'CHOICE', 'SCALE', 'NUMBER', 'YES_NO');

-- CreateEnum
CREATE TYPE "QuestionnaireDispatchKind" AS ENUM ('DIRECT', 'POST_WORKOUT');

-- CreateEnum
CREATE TYPE "QuestionnaireResponseStatus" AS ENUM ('PENDING', 'DRAFT', 'SUBMITTED', 'SKIPPED');

-- AlterEnum
ALTER TYPE "ReviewKind" ADD VALUE 'QUESTIONNAIRE';

-- CreateTable
CREATE TABLE "Questionnaire" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "authorId" TEXT,
    "title" TEXT NOT NULL,
    "intro" TEXT,
    "templateKey" TEXT,
    "recurrence" "QuestionnaireRecurrence" NOT NULL DEFAULT 'NONE',
    "linkedPlanId" TEXT,
    "visibleToAuthorOnly" BOOLEAN NOT NULL DEFAULT true,
    "dueDays" INTEGER NOT NULL DEFAULT 3,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Questionnaire_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuestionnaireQuestion" (
    "id" TEXT NOT NULL,
    "questionnaireId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "type" "QuestionType" NOT NULL,
    "text" TEXT NOT NULL,
    "options" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "required" BOOLEAN NOT NULL DEFAULT false,
    "minLabel" TEXT,
    "maxLabel" TEXT,
    "unit" TEXT,
    "alertOnYes" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "QuestionnaireQuestion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuestionnaireDispatch" (
    "id" TEXT NOT NULL,
    "questionnaireId" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "authorId" TEXT,
    "kind" "QuestionnaireDispatchKind" NOT NULL DEFAULT 'DIRECT',
    "trigger" TEXT NOT NULL DEFAULT 'manual',
    "title" TEXT NOT NULL,
    "questions" JSONB NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dueAt" TIMESTAMP(3),
    "nextAt" TIMESTAMP(3),
    "visibleToAuthorOnly" BOOLEAN NOT NULL DEFAULT true,
    "anchorAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuestionnaireDispatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuestionnaireResponse" (
    "id" TEXT NOT NULL,
    "dispatchId" TEXT NOT NULL,
    "questionnaireId" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "status" "QuestionnaireResponseStatus" NOT NULL DEFAULT 'PENDING',
    "answers" JSONB NOT NULL DEFAULT '{}',
    "submittedAt" TIMESTAMP(3),
    "late" BOOLEAN NOT NULL DEFAULT false,
    "alert" BOOLEAN NOT NULL DEFAULT false,
    "remindedAt" TIMESTAMP(3),
    "sessionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QuestionnaireResponse_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Questionnaire_groupId_createdAt_idx" ON "Questionnaire"("groupId", "createdAt");

-- CreateIndex
CREATE INDEX "Questionnaire_linkedPlanId_idx" ON "Questionnaire"("linkedPlanId");

-- CreateIndex
CREATE INDEX "Questionnaire_authorId_idx" ON "Questionnaire"("authorId");

-- CreateIndex
CREATE UNIQUE INDEX "QuestionnaireQuestion_questionnaireId_position_key" ON "QuestionnaireQuestion"("questionnaireId", "position");

-- CreateIndex
CREATE INDEX "QuestionnaireDispatch_questionnaireId_sentAt_idx" ON "QuestionnaireDispatch"("questionnaireId", "sentAt");

-- CreateIndex
CREATE INDEX "QuestionnaireDispatch_nextAt_idx" ON "QuestionnaireDispatch"("nextAt");

-- CreateIndex
CREATE INDEX "QuestionnaireDispatch_groupId_idx" ON "QuestionnaireDispatch"("groupId");

-- CreateIndex
CREATE INDEX "QuestionnaireDispatch_authorId_idx" ON "QuestionnaireDispatch"("authorId");

-- CreateIndex
CREATE UNIQUE INDEX "QuestionnaireResponse_sessionId_key" ON "QuestionnaireResponse"("sessionId");

-- CreateIndex
CREATE INDEX "QuestionnaireResponse_userId_status_idx" ON "QuestionnaireResponse"("userId", "status");

-- CreateIndex
CREATE INDEX "QuestionnaireResponse_groupId_userId_idx" ON "QuestionnaireResponse"("groupId", "userId");

-- CreateIndex
CREATE INDEX "QuestionnaireResponse_questionnaireId_idx" ON "QuestionnaireResponse"("questionnaireId");

-- CreateIndex
CREATE UNIQUE INDEX "QuestionnaireResponse_dispatchId_userId_key" ON "QuestionnaireResponse"("dispatchId", "userId");

-- AddForeignKey
ALTER TABLE "Questionnaire" ADD CONSTRAINT "Questionnaire_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Questionnaire" ADD CONSTRAINT "Questionnaire_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Questionnaire" ADD CONSTRAINT "Questionnaire_linkedPlanId_fkey" FOREIGN KEY ("linkedPlanId") REFERENCES "GroupPlanTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionnaireQuestion" ADD CONSTRAINT "QuestionnaireQuestion_questionnaireId_fkey" FOREIGN KEY ("questionnaireId") REFERENCES "Questionnaire"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionnaireDispatch" ADD CONSTRAINT "QuestionnaireDispatch_questionnaireId_fkey" FOREIGN KEY ("questionnaireId") REFERENCES "Questionnaire"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionnaireDispatch" ADD CONSTRAINT "QuestionnaireDispatch_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionnaireDispatch" ADD CONSTRAINT "QuestionnaireDispatch_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionnaireResponse" ADD CONSTRAINT "QuestionnaireResponse_dispatchId_fkey" FOREIGN KEY ("dispatchId") REFERENCES "QuestionnaireDispatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionnaireResponse" ADD CONSTRAINT "QuestionnaireResponse_questionnaireId_fkey" FOREIGN KEY ("questionnaireId") REFERENCES "Questionnaire"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionnaireResponse" ADD CONSTRAINT "QuestionnaireResponse_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionnaireResponse" ADD CONSTRAINT "QuestionnaireResponse_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionnaireResponse" ADD CONSTRAINT "QuestionnaireResponse_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "WorkoutSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Tetos de segurança (o service confere os limites de verdade).
ALTER TABLE "Questionnaire" ADD CONSTRAINT "Questionnaire_dueDays_check" CHECK ("dueDays" BETWEEN 1 AND 30);
ALTER TABLE "Questionnaire" ADD CONSTRAINT "Questionnaire_title_check" CHECK (char_length("title") BETWEEN 1 AND 200);
ALTER TABLE "QuestionnaireQuestion" ADD CONSTRAINT "QuestionnaireQuestion_text_check" CHECK (char_length("text") BETWEEN 1 AND 600);
ALTER TABLE "QuestionnaireQuestion" ADD CONSTRAINT "QuestionnaireQuestion_position_check" CHECK ("position" >= 0);
ALTER TABLE "QuestionnaireResponse" ADD CONSTRAINT "QuestionnaireResponse_submitted_check" CHECK (("status" IN ('SUBMITTED', 'SKIPPED')) = ("submittedAt" IS NOT NULL));
