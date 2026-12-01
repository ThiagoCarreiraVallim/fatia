-- #390: hábitos (biblioteca da comunidade, hábito da pessoa e a marcação do dia),
-- visitas à academia pelo QR da recepção, o segredo do QR por comunidade, as
-- métricas de desafio HABIT_DAYS e GYM_VISITS e o tipo de aviso do resumo da
-- semana. Só aditiva: nenhuma linha existente muda de sentido.

-- CreateEnum
CREATE TYPE "HabitKind" AS ENUM ('BOOLEAN', 'COUNT', 'DURATION');

-- CreateEnum
CREATE TYPE "HabitFrequency" AS ENUM ('DAILY', 'WEEKDAYS', 'TIMES_PER_WEEK');

-- CreateEnum
CREATE TYPE "HabitStatus" AS ENUM ('PENDING', 'ACTIVE', 'DECLINED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "GymVisitSource" AS ENUM ('QR', 'MANUAL');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ChallengeMetric" ADD VALUE 'HABIT_DAYS';
ALTER TYPE "ChallengeMetric" ADD VALUE 'GYM_VISITS';

-- AlterEnum
ALTER TYPE "NotificationKind" ADD VALUE 'WEEK_SUMMARY';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "weekSummarySentFor" TEXT;

-- CreateTable
CREATE TABLE "HabitTemplate" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "createdById" TEXT,
    "name" TEXT NOT NULL,
    "emoji" TEXT,
    "kind" "HabitKind" NOT NULL,
    "target" INTEGER,
    "unit" TEXT,
    "frequency" "HabitFrequency" NOT NULL,
    "weekdays" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "timesPerWeek" INTEGER,
    "reminderMinute" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HabitTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Habit" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "emoji" TEXT,
    "kind" "HabitKind" NOT NULL,
    "target" INTEGER,
    "unit" TEXT,
    "frequency" "HabitFrequency" NOT NULL,
    "weekdays" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "timesPerWeek" INTEGER,
    "status" "HabitStatus" NOT NULL DEFAULT 'ACTIVE',
    "fromTemplateId" TEXT,
    "libraryKey" TEXT,
    "assignedById" TEXT,
    "groupId" TEXT,
    "seenAt" TIMESTAMP(3),
    "respondedAt" TIMESTAMP(3),
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Habit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HabitLog" (
    "id" TEXT NOT NULL,
    "habitId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "value" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HabitLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GroupCheckinKey" (
    "groupId" TEXT NOT NULL,
    "secret" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GroupCheckinKey_pkey" PRIMARY KEY ("groupId")
);

-- CreateTable
CREATE TABLE "GymVisit" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "localDate" TEXT NOT NULL,
    "source" "GymVisitSource" NOT NULL,
    "registeredById" TEXT,

    CONSTRAINT "GymVisit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "HabitTemplate_groupId_createdAt_idx" ON "HabitTemplate"("groupId", "createdAt");

-- CreateIndex
CREATE INDEX "Habit_userId_status_idx" ON "Habit"("userId", "status");

-- CreateIndex
CREATE INDEX "Habit_groupId_fromTemplateId_idx" ON "Habit"("groupId", "fromTemplateId");

-- CreateIndex
CREATE INDEX "HabitLog_userId_date_idx" ON "HabitLog"("userId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "HabitLog_habitId_date_key" ON "HabitLog"("habitId", "date");

-- CreateIndex
CREATE INDEX "GymVisit_groupId_at_idx" ON "GymVisit"("groupId", "at");

-- CreateIndex
CREATE INDEX "GymVisit_userId_at_idx" ON "GymVisit"("userId", "at");

-- CreateIndex
CREATE UNIQUE INDEX "GymVisit_groupId_userId_localDate_key" ON "GymVisit"("groupId", "userId", "localDate");

-- CreateIndex
CREATE INDEX "Reminder_habitId_idx" ON "Reminder"("habitId");

-- O lembrete de hábito era recusado pela API até aqui (#389): nenhum habitId
-- aponta para hábito. Limpa por garantia antes da FK.
UPDATE "Reminder" SET "habitId" = NULL WHERE "habitId" IS NOT NULL;

-- AddForeignKey
ALTER TABLE "Reminder" ADD CONSTRAINT "Reminder_habitId_fkey" FOREIGN KEY ("habitId") REFERENCES "Habit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HabitTemplate" ADD CONSTRAINT "HabitTemplate_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HabitTemplate" ADD CONSTRAINT "HabitTemplate_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Habit" ADD CONSTRAINT "Habit_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Habit" ADD CONSTRAINT "Habit_fromTemplateId_fkey" FOREIGN KEY ("fromTemplateId") REFERENCES "HabitTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Habit" ADD CONSTRAINT "Habit_assignedById_fkey" FOREIGN KEY ("assignedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Habit" ADD CONSTRAINT "Habit_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HabitLog" ADD CONSTRAINT "HabitLog_habitId_fkey" FOREIGN KEY ("habitId") REFERENCES "Habit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HabitLog" ADD CONSTRAINT "HabitLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupCheckinKey" ADD CONSTRAINT "GroupCheckinKey_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GymVisit" ADD CONSTRAINT "GymVisit_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GymVisit" ADD CONSTRAINT "GymVisit_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GymVisit" ADD CONSTRAINT "GymVisit_registeredById_fkey" FOREIGN KEY ("registeredById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Tetos de segurança (a API confere antes, com mensagem).
ALTER TABLE "Habit" ADD CONSTRAINT "Habit_name_len" CHECK (char_length("name") BETWEEN 1 AND 200);
ALTER TABLE "Habit" ADD CONSTRAINT "Habit_target_range" CHECK ("target" IS NULL OR "target" BETWEEN 1 AND 100000);
ALTER TABLE "Habit" ADD CONSTRAINT "Habit_times_range" CHECK ("timesPerWeek" IS NULL OR "timesPerWeek" BETWEEN 1 AND 7);
ALTER TABLE "Habit" ADD CONSTRAINT "Habit_weekdays_range" CHECK ("weekdays" <@ ARRAY[1,2,3,4,5,6,7]);
ALTER TABLE "HabitTemplate" ADD CONSTRAINT "HabitTemplate_name_len" CHECK (char_length("name") BETWEEN 1 AND 200);
ALTER TABLE "HabitTemplate" ADD CONSTRAINT "HabitTemplate_target_range" CHECK ("target" IS NULL OR "target" BETWEEN 1 AND 100000);
ALTER TABLE "HabitTemplate" ADD CONSTRAINT "HabitTemplate_times_range" CHECK ("timesPerWeek" IS NULL OR "timesPerWeek" BETWEEN 1 AND 7);
ALTER TABLE "HabitTemplate" ADD CONSTRAINT "HabitTemplate_weekdays_range" CHECK ("weekdays" <@ ARRAY[1,2,3,4,5,6,7]);
ALTER TABLE "HabitTemplate" ADD CONSTRAINT "HabitTemplate_reminder_range" CHECK ("reminderMinute" IS NULL OR "reminderMinute" BETWEEN 0 AND 1439);
ALTER TABLE "HabitLog" ADD CONSTRAINT "HabitLog_value_range" CHECK ("value" BETWEEN 0 AND 100000);
ALTER TABLE "HabitLog" ADD CONSTRAINT "HabitLog_date_format" CHECK ("date" ~ '^\d{4}-\d{2}-\d{2}$');
ALTER TABLE "GymVisit" ADD CONSTRAINT "GymVisit_localDate_format" CHECK ("localDate" ~ '^\d{4}-\d{2}-\d{2}$');

