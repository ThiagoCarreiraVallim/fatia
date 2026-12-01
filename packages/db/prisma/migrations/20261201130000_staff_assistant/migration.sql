-- CreateEnum
CREATE TYPE "ConversationKind" AS ENUM ('MEMBER', 'STAFF');

-- CreateEnum
CREATE TYPE "StaffActionStatus" AS ENUM ('PENDING', 'CONFIRMED', 'REJECTED', 'FAILED');

-- AlterTable
ALTER TABLE "Conversation" ADD COLUMN     "kind" "ConversationKind" NOT NULL DEFAULT 'MEMBER',
ADD COLUMN     "staffGroupId" TEXT;

-- AlterTable
ALTER TABLE "GroupAgent" ADD COLUMN     "acceptedAt" TIMESTAMP(3),
ADD COLUMN     "acceptedById" TEXT;

-- CreateTable
CREATE TABLE "StaffAssistantConsent" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "acceptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StaffAssistantConsent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StaffAssistantAction" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "StaffActionStatus" NOT NULL DEFAULT 'PENDING',
    "result" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMP(3),

    CONSTRAINT "StaffAssistantAction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StaffAssistantConsent_groupId_idx" ON "StaffAssistantConsent"("groupId");

-- CreateIndex
CREATE UNIQUE INDEX "StaffAssistantConsent_userId_groupId_key" ON "StaffAssistantConsent"("userId", "groupId");

-- CreateIndex
CREATE INDEX "StaffAssistantAction_conversationId_idx" ON "StaffAssistantAction"("conversationId");

-- CreateIndex
CREATE INDEX "StaffAssistantAction_userId_groupId_idx" ON "StaffAssistantAction"("userId", "groupId");

-- CreateIndex
CREATE INDEX "Conversation_userId_kind_staffGroupId_updatedAt_idx" ON "Conversation"("userId", "kind", "staffGroupId", "updatedAt");

-- CreateIndex
CREATE INDEX "Conversation_kind_updatedAt_idx" ON "Conversation"("kind", "updatedAt");

-- AddForeignKey
ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_staffGroupId_fkey" FOREIGN KEY ("staffGroupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffAssistantConsent" ADD CONSTRAINT "StaffAssistantConsent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffAssistantConsent" ADD CONSTRAINT "StaffAssistantConsent_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffAssistantAction" ADD CONSTRAINT "StaffAssistantAction_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffAssistantAction" ADD CONSTRAINT "StaffAssistantAction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffAssistantAction" ADD CONSTRAINT "StaffAssistantAction_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupAgent" ADD CONSTRAINT "GroupAgent_acceptedById_fkey" FOREIGN KEY ("acceptedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Conversa da equipe sempre tem comunidade; a do aluno nunca tem (#411).
ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_staff_group_check" CHECK (("kind" = 'STAFF') = ("staffGroupId" IS NOT NULL));
