-- #397: agenda da comunidade (ADR 042). Aulas fixas semanais, eventos únicos,
-- ocorrências canceladas ou alteradas e o "Vou" (interesse, nunca reserva).
-- Só aditiva: nenhuma coluna ou linha existente muda. As associações de hoje
-- nascem com a foto desligada e o lembrete de 1 h ligado; os treinos de hoje,
-- sem aula de origem.

-- CreateEnum
CREATE TYPE "AgendaStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'CANCELED');

-- AlterEnum
ALTER TYPE "AutoPostKind" ADD VALUE 'AGENDA';

-- AlterTable
ALTER TABLE "GroupMembership" ADD COLUMN     "agendaRemind1h" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "agendaSheetSeenAt" TIMESTAMP(3),
ADD COLUMN     "agendaShowPhoto" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "WorkoutSession" ADD COLUMN     "agendaRef" TEXT,
ADD COLUMN     "groupClass" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "GroupClass" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "modality" TEXT NOT NULL,
    "weekdays" INTEGER[],
    "startMinute" INTEGER NOT NULL,
    "durationMin" INTEGER NOT NULL,
    "hostName" TEXT,
    "room" TEXT,
    "description" TEXT,
    "bookingUrl" TEXT,
    "activeFrom" TEXT NOT NULL,
    "activeUntil" TEXT,
    "status" "AgendaStatus" NOT NULL DEFAULT 'DRAFT',
    "canceledReason" TEXT,
    "canceledFrom" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GroupClass_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GroupEvent" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "modality" TEXT,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "durationMin" INTEGER NOT NULL,
    "location" TEXT,
    "online" BOOLEAN NOT NULL DEFAULT false,
    "onlineUrl" TEXT,
    "hostName" TEXT,
    "description" TEXT,
    "coverFileId" TEXT,
    "bookingUrl" TEXT,
    "status" "AgendaStatus" NOT NULL DEFAULT 'DRAFT',
    "canceledReason" TEXT,
    "rescheduledTo" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GroupEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GroupAgendaException" (
    "id" TEXT NOT NULL,
    "classId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "canceled" BOOLEAN NOT NULL DEFAULT false,
    "reason" TEXT,
    "startMinute" INTEGER,
    "durationMin" INTEGER,
    "hostName" TEXT,
    "room" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GroupAgendaException_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgendaInterest" (
    "id" TEXT NOT NULL,
    "membershipId" TEXT NOT NULL,
    "classId" TEXT,
    "eventId" TEXT,
    "occurrenceDate" TEXT NOT NULL,
    "occurrenceKey" TEXT NOT NULL,
    "remindedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgendaInterest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "GroupClass_groupId_status_idx" ON "GroupClass"("groupId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "GroupEvent_coverFileId_key" ON "GroupEvent"("coverFileId");

-- CreateIndex
CREATE INDEX "GroupEvent_groupId_startsAt_idx" ON "GroupEvent"("groupId", "startsAt");

-- CreateIndex
CREATE UNIQUE INDEX "GroupAgendaException_classId_date_key" ON "GroupAgendaException"("classId", "date");

-- CreateIndex
CREATE INDEX "AgendaInterest_classId_occurrenceDate_idx" ON "AgendaInterest"("classId", "occurrenceDate");

-- CreateIndex
CREATE INDEX "AgendaInterest_eventId_idx" ON "AgendaInterest"("eventId");

-- CreateIndex
CREATE INDEX "AgendaInterest_occurrenceDate_remindedAt_idx" ON "AgendaInterest"("occurrenceDate", "remindedAt");

-- CreateIndex
CREATE UNIQUE INDEX "AgendaInterest_membershipId_occurrenceKey_key" ON "AgendaInterest"("membershipId", "occurrenceKey");

-- CreateIndex
CREATE UNIQUE INDEX "WorkoutSession_userId_agendaRef_key" ON "WorkoutSession"("userId", "agendaRef");

-- AddForeignKey
ALTER TABLE "GroupClass" ADD CONSTRAINT "GroupClass_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupEvent" ADD CONSTRAINT "GroupEvent_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupEvent" ADD CONSTRAINT "GroupEvent_coverFileId_fkey" FOREIGN KEY ("coverFileId") REFERENCES "MediaFile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupAgendaException" ADD CONSTRAINT "GroupAgendaException_classId_fkey" FOREIGN KEY ("classId") REFERENCES "GroupClass"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgendaInterest" ADD CONSTRAINT "AgendaInterest_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES "GroupMembership"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgendaInterest" ADD CONSTRAINT "AgendaInterest_classId_fkey" FOREIGN KEY ("classId") REFERENCES "GroupClass"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgendaInterest" ADD CONSTRAINT "AgendaInterest_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "GroupEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Formatos e faixas: o service confere antes, o banco fecha a porta. O valor
-- novo de "AutoPostKind" não é usado nesta migration (o Postgres não deixa usar
-- na mesma transação em que foi criado).
ALTER TABLE "GroupClass" ADD CONSTRAINT "GroupClass_weekdays_check"
  CHECK (cardinality("weekdays") BETWEEN 1 AND 7 AND "weekdays" <@ ARRAY[1,2,3,4,5,6,7]);
ALTER TABLE "GroupClass" ADD CONSTRAINT "GroupClass_startMinute_check"
  CHECK ("startMinute" BETWEEN 0 AND 1439);
ALTER TABLE "GroupClass" ADD CONSTRAINT "GroupClass_durationMin_check"
  CHECK ("durationMin" BETWEEN 5 AND 720);
ALTER TABLE "GroupClass" ADD CONSTRAINT "GroupClass_dates_check"
  CHECK ("activeFrom" ~ '^\d{4}-\d{2}-\d{2}$'
    AND ("activeUntil" IS NULL OR ("activeUntil" ~ '^\d{4}-\d{2}-\d{2}$' AND "activeUntil" >= "activeFrom"))
    AND ("canceledFrom" IS NULL OR "canceledFrom" ~ '^\d{4}-\d{2}-\d{2}$'));
ALTER TABLE "GroupEvent" ADD CONSTRAINT "GroupEvent_durationMin_check"
  CHECK ("durationMin" BETWEEN 5 AND 1440);
ALTER TABLE "GroupAgendaException" ADD CONSTRAINT "GroupAgendaException_date_check"
  CHECK ("date" ~ '^\d{4}-\d{2}-\d{2}$');
ALTER TABLE "GroupAgendaException" ADD CONSTRAINT "GroupAgendaException_overrides_check"
  CHECK (("startMinute" IS NULL OR "startMinute" BETWEEN 0 AND 1439)
    AND ("durationMin" IS NULL OR "durationMin" BETWEEN 5 AND 720));
-- O "Vou" é de uma aula ou de um evento, nunca dos dois nem de nenhum.
ALTER TABLE "AgendaInterest" ADD CONSTRAINT "AgendaInterest_target_check"
  CHECK (num_nonnulls("classId", "eventId") = 1 AND "occurrenceDate" ~ '^\d{4}-\d{2}-\d{2}$');
