-- #409: automações (Pn-31). Só aditiva: duas tabelas e três enums.
-- CreateEnum
CREATE TYPE "AutomationTrigger" AS ENUM ('MEMBER_JOINED', 'JOINED_VIA_INVITE', 'PROGRAM_ENDED', 'PROGRAM_PURCHASED', 'RECEPTION_CHECKIN');

-- CreateEnum
CREATE TYPE "AutomationAction" AS ENUM ('SEND_PLAN', 'SEND_QUESTIONNAIRE', 'GRANT_SEAT');

-- CreateEnum
CREATE TYPE "AutomationRunStatus" AS ENUM ('PENDING', 'DONE', 'FAILED');

-- CreateTable
CREATE TABLE "Automation" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "name" TEXT,
    "trigger" "AutomationTrigger" NOT NULL,
    "triggerParams" JSONB NOT NULL DEFAULT '{}',
    "action" "AutomationAction" NOT NULL,
    "actionParams" JSONB NOT NULL DEFAULT '{}',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "pausedById" TEXT,
    "pausedAt" TIMESTAMP(3),
    "activeSince" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "runCount" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Automation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AutomationRun" (
    "id" TEXT NOT NULL,
    "automationId" TEXT NOT NULL,
    "membershipId" TEXT NOT NULL,
    "eventKey" TEXT NOT NULL,
    "status" "AutomationRunStatus" NOT NULL DEFAULT 'PENDING',
    "error" TEXT,
    "resultRef" TEXT,
    "firedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "claimedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "AutomationRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Automation_groupId_createdAt_idx" ON "Automation"("groupId", "createdAt");

-- CreateIndex
CREATE INDEX "Automation_trigger_enabled_idx" ON "Automation"("trigger", "enabled");

-- CreateIndex
CREATE INDEX "Automation_pausedById_idx" ON "Automation"("pausedById");

-- CreateIndex
CREATE INDEX "Automation_createdById_idx" ON "Automation"("createdById");

-- CreateIndex
CREATE INDEX "AutomationRun_membershipId_idx" ON "AutomationRun"("membershipId");

-- CreateIndex
CREATE INDEX "AutomationRun_status_claimedAt_idx" ON "AutomationRun"("status", "claimedAt");

-- CreateIndex
CREATE UNIQUE INDEX "AutomationRun_automationId_membershipId_eventKey_key" ON "AutomationRun"("automationId", "membershipId", "eventKey");

-- AddForeignKey
ALTER TABLE "Automation" ADD CONSTRAINT "Automation_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Automation" ADD CONSTRAINT "Automation_pausedById_fkey" FOREIGN KEY ("pausedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Automation" ADD CONSTRAINT "Automation_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutomationRun" ADD CONSTRAINT "AutomationRun_automationId_fkey" FOREIGN KEY ("automationId") REFERENCES "Automation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutomationRun" ADD CONSTRAINT "AutomationRun_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES "GroupMembership"("id") ON DELETE CASCADE ON UPDATE CASCADE;

