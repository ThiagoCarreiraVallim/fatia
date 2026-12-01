# HANDOFF #409 — Painel: automações

- Branch: `t3/painel-automacoes` (PR vai como `redesign/409-automacoes`)
- Portas: API 3109, web 3209. Banco: `fatia_t409` (apagar no fim com `DROP DATABASE fatia_t409`).
- Pranchas renderizadas: `~/.cache/fatia-vis/409/board/` (cópia temporária em /tmp/409canvas).

## Decisões

- Motor por varredura (60 s) + `emit()` público: o gatilho lê o banco (entrada, compra paga, fim do programa) e o claim é o INSERT do `AutomationRun` com índice único (automationId, membershipId, eventKey). Várias instâncias: só uma ganha o INSERT.
- PENDING parado há 10 min é retomado por claim (`updateMany` com `claimedAt` antigo).
- Quem envia é quem criou a regra (vínculo ativo e papel conferidos pelas portas existentes).
- Gatilho `RECEPTION_CHECKIN` (check-in pelo QR, #390): enum e `AutomationService.emit` prontos; criação recusada até o #504 entrar.
- Demo: regra pode ser criada; o motor nunca roda em comunidade `isDemo`.
- Nova ação `automation.manage` (OWNER, PROFESSIONAL). Dar assento exige `billing.manage`.

## Checklist

- [ ] schema + migration
- [ ] testes vermelhos (regras, motor, isolamento)
- [ ] service/controller/módulo
- [ ] api-client
- [ ] web
- [ ] docs (PERMISSIONS, REDESIGN_PROGRESS, DATA_RETENTION?)
- [ ] prints, PR

## Estado

Explorado; começando schema.
