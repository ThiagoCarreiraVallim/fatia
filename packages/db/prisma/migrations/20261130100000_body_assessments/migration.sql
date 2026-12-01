-- Avaliação física (#383): avaliação, pedido da equipe, métrica própria e o link curto do PDF.
-- Só aditiva.

-- CreateEnum
CREATE TYPE "AssessmentSection" AS ENUM ('WEIGHT_HEIGHT', 'CIRCUMFERENCES', 'SKINFOLDS', 'BIOIMPEDANCE', 'VITALS', 'TESTS');

-- CreateEnum
CREATE TYPE "AssessmentPerformer" AS ENUM ('MEMBER', 'TEAM');

-- CreateEnum
CREATE TYPE "AssessmentRequestStatus" AS ENUM ('PENDING', 'DONE', 'CANCELLED');

-- CreateTable
CREATE TABLE "BodyAssessment" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "takenOn" TEXT NOT NULL,
    "authorId" TEXT,
    "requestId" TEXT,
    "confirmedAt" TIMESTAMP(3),
    "weightLogId" TEXT,
    "weightKg" DOUBLE PRECISION,
    "heightCm" DOUBLE PRECISION,
    "chestCm" DOUBLE PRECISION,
    "waistCm" DOUBLE PRECISION,
    "abdomenCm" DOUBLE PRECISION,
    "hipCm" DOUBLE PRECISION,
    "armCm" DOUBLE PRECISION,
    "thighCm" DOUBLE PRECISION,
    "calfCm" DOUBLE PRECISION,
    "skinfoldChestMm" DOUBLE PRECISION,
    "skinfoldMidaxillaryMm" DOUBLE PRECISION,
    "skinfoldTricepsMm" DOUBLE PRECISION,
    "skinfoldSubscapularMm" DOUBLE PRECISION,
    "skinfoldAbdominalMm" DOUBLE PRECISION,
    "skinfoldSuprailiacMm" DOUBLE PRECISION,
    "skinfoldThighMm" DOUBLE PRECISION,
    "skinfoldFatPercent" DOUBLE PRECISION,
    "bioFatPercent" DOUBLE PRECISION,
    "bioLeanMassKg" DOUBLE PRECISION,
    "bioWaterPercent" DOUBLE PRECISION,
    "bioVisceralFat" DOUBLE PRECISION,
    "bioBmrKcal" INTEGER,
    "jumpCm" DOUBLE PRECISION,
    "pushups" INTEGER,
    "plankSeconds" INTEGER,
    "restingHeartRate" INTEGER,
    "bloodPressureSys" INTEGER,
    "bloodPressureDia" INTEGER,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BodyAssessment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssessmentCustomValue" (
    "id" TEXT NOT NULL,
    "assessmentId" TEXT NOT NULL,
    "metricId" TEXT,
    "name" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "AssessmentCustomValue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssessmentRequest" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "requestedById" TEXT,
    "sections" "AssessmentSection"[],
    "dueOn" TEXT NOT NULL,
    "repeatEveryDays" INTEGER,
    "performer" "AssessmentPerformer" NOT NULL DEFAULT 'MEMBER',
    "status" "AssessmentRequestStatus" NOT NULL DEFAULT 'PENDING',
    "doneAt" TIMESTAMP(3),
    "remindedAt" TIMESTAMP(3),
    "previousId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AssessmentRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssessmentCustomMetric" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "AssessmentCustomMetric_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssessmentPdfLink" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "assessmentAId" TEXT NOT NULL,
    "assessmentBId" TEXT NOT NULL,
    "professionalId" TEXT,
    "membershipId" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AssessmentPdfLink_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BodyAssessment_requestId_key" ON "BodyAssessment"("requestId");

-- CreateIndex
CREATE UNIQUE INDEX "BodyAssessment_weightLogId_key" ON "BodyAssessment"("weightLogId");

-- CreateIndex
CREATE INDEX "BodyAssessment_userId_takenOn_idx" ON "BodyAssessment"("userId", "takenOn");

-- CreateIndex
CREATE INDEX "AssessmentCustomValue_assessmentId_idx" ON "AssessmentCustomValue"("assessmentId");

-- CreateIndex
CREATE UNIQUE INDEX "AssessmentRequest_previousId_key" ON "AssessmentRequest"("previousId");

-- CreateIndex
CREATE INDEX "AssessmentRequest_userId_status_idx" ON "AssessmentRequest"("userId", "status");

-- CreateIndex
CREATE INDEX "AssessmentRequest_groupId_status_idx" ON "AssessmentRequest"("groupId", "status");

-- CreateIndex
CREATE INDEX "AssessmentCustomMetric_requestId_idx" ON "AssessmentCustomMetric"("requestId");

-- CreateIndex
CREATE UNIQUE INDEX "AssessmentPdfLink_tokenHash_key" ON "AssessmentPdfLink"("tokenHash");

-- CreateIndex
CREATE INDEX "AssessmentPdfLink_userId_expiresAt_idx" ON "AssessmentPdfLink"("userId", "expiresAt");

-- AddForeignKey
ALTER TABLE "BodyAssessment" ADD CONSTRAINT "BodyAssessment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BodyAssessment" ADD CONSTRAINT "BodyAssessment_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BodyAssessment" ADD CONSTRAINT "BodyAssessment_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "AssessmentRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BodyAssessment" ADD CONSTRAINT "BodyAssessment_weightLogId_fkey" FOREIGN KEY ("weightLogId") REFERENCES "WeightLog"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssessmentCustomValue" ADD CONSTRAINT "AssessmentCustomValue_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "BodyAssessment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssessmentCustomValue" ADD CONSTRAINT "AssessmentCustomValue_metricId_fkey" FOREIGN KEY ("metricId") REFERENCES "AssessmentCustomMetric"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssessmentRequest" ADD CONSTRAINT "AssessmentRequest_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssessmentRequest" ADD CONSTRAINT "AssessmentRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssessmentRequest" ADD CONSTRAINT "AssessmentRequest_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssessmentRequest" ADD CONSTRAINT "AssessmentRequest_previousId_fkey" FOREIGN KEY ("previousId") REFERENCES "AssessmentRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssessmentCustomMetric" ADD CONSTRAINT "AssessmentCustomMetric_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "AssessmentRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssessmentPdfLink" ADD CONSTRAINT "AssessmentPdfLink_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Repetição de 7 a 365 dias, ou nenhuma.
ALTER TABLE "AssessmentRequest" ADD CONSTRAINT "AssessmentRequest_repeat_check" CHECK ("repeatEveryDays" IS NULL OR "repeatEveryDays" BETWEEN 7 AND 365);
