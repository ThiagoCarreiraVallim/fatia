-- Um pedido de avaliação aberto por pessoa e comunidade (#383, revisão do PR #505):
-- dois "Pedir avaliação" juntos não abrem dois. Só aditiva; os pendentes duplicados que
-- já existam ficam só o mais novo.
UPDATE "AssessmentRequest" r SET "status" = 'CANCELLED'
WHERE r."status" = 'PENDING' AND EXISTS (
  SELECT 1 FROM "AssessmentRequest" o
  WHERE o."groupId" = r."groupId" AND o."userId" = r."userId" AND o."status" = 'PENDING'
    AND (o."createdAt", o."id") > (r."createdAt", r."id")
);

CREATE UNIQUE INDEX "AssessmentRequest_one_open_per_member" ON "AssessmentRequest"("groupId", "userId") WHERE "status" = 'PENDING';
