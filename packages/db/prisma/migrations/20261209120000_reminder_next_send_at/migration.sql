-- #524: o job do minuto filtra no banco pelo próximo envio, em vez de carregar
-- todos os lembretes. Só aditiva.

-- AlterTable
ALTER TABLE "Reminder" ADD COLUMN     "nextSendAt" TIMESTAMP(3);

-- Os que já existem ficam "vencidos agora": a primeira rodada depois do deploy
-- carrega cada um uma vez e grava o próximo envio de verdade, no fuso da pessoa
-- (a conta de dia da semana e fuso fica no código, num lugar só).
UPDATE "Reminder" SET "nextSendAt" = CURRENT_TIMESTAMP;

-- CreateIndex
CREATE INDEX "Reminder_enabled_nextSendAt_idx" ON "Reminder"("enabled", "nextSendAt");
