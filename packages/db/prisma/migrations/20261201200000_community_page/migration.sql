-- AlterTable
ALTER TABLE "GroupMembership" ADD COLUMN     "publicProfile" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "GroupPageVisitDay" (
    "groupId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "GroupPageVisitDay_pkey" PRIMARY KEY ("groupId","day")
);

-- AddForeignKey
ALTER TABLE "GroupPageVisitDay" ADD CONSTRAINT "GroupPageVisitDay_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

