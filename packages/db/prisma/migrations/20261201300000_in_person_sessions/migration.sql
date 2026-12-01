-- CreateEnum
CREATE TYPE "InPersonSessionStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'SAVED', 'CANCELED');

-- AlterTable
ALTER TABLE "WorkoutSession" ADD COLUMN     "inPersonConfirmedAt" TIMESTAMP(3),
ADD COLUMN     "recordedByUserId" TEXT;

-- CreateTable
CREATE TABLE "InPersonSession" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "membershipId" TEXT NOT NULL,
    "studentUserId" TEXT NOT NULL,
    "professionalId" TEXT NOT NULL,
    "planId" TEXT,
    "planName" TEXT,
    "sessionNumber" INTEGER,
    "status" "InPersonSessionStatus" NOT NULL DEFAULT 'PENDING',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "acceptedAt" TIMESTAMP(3),
    "answeredAt" TIMESTAMP(3),
    "lastNotifiedAt" TIMESTAMP(3) NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "draft" JSONB NOT NULL DEFAULT '{}',
    "workoutSessionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InPersonSession_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "InPersonSession_workoutSessionId_key" ON "InPersonSession"("workoutSessionId");

-- CreateIndex
CREATE INDEX "InPersonSession_studentUserId_status_idx" ON "InPersonSession"("studentUserId", "status");

-- CreateIndex
CREATE INDEX "InPersonSession_professionalId_status_idx" ON "InPersonSession"("professionalId", "status");

-- CreateIndex
CREATE INDEX "InPersonSession_membershipId_idx" ON "InPersonSession"("membershipId");

-- CreateIndex
CREATE INDEX "WorkoutSession_recordedByUserId_idx" ON "WorkoutSession"("recordedByUserId");

-- AddForeignKey
ALTER TABLE "WorkoutSession" ADD CONSTRAINT "WorkoutSession_recordedByUserId_fkey" FOREIGN KEY ("recordedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InPersonSession" ADD CONSTRAINT "InPersonSession_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InPersonSession" ADD CONSTRAINT "InPersonSession_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES "GroupMembership"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InPersonSession" ADD CONSTRAINT "InPersonSession_studentUserId_fkey" FOREIGN KEY ("studentUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InPersonSession" ADD CONSTRAINT "InPersonSession_professionalId_fkey" FOREIGN KEY ("professionalId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

