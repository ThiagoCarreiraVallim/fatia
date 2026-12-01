# HANDOFF #414 — painel no celular e sessão presencial

- Branch `redesign/414-painel-celular`; API 3114, web 3214; banco `fatia_t414` (URL em /tmp/t414-dburl).
- Pranchas renderizadas em `~/.cache/fatia-vis/414/board/`.
- Migration `20261201300000_in_person_sessions` (aditiva).

## Decisões

- Aceite por sessão (sem escopo permanente): rascunho em `InPersonSession`; só "Salvar" com ACCEPTED vira `WorkoutSession` da aluna com `recordedByUserId`/`inPersonConfirmedAt`.
- Autorização: `assertReadable(pro, membershipId, WORKOUT, action)` em toda chamada (grava `ProfessionalAccessLog`).
- Aviso: `COMMUNITY` (sem kind novo), url `/in-person/<id>`. Aceite vence em 2 h; rascunho vence em 24 h.
- Recusar/revogar apaga o rascunho. Nota final vira `SessionFeedback` (Pn-35).

## Checklist

- [x] schema + migration
- [ ] service + rotas + testes (isolamento)
- [ ] MCP: recordedBy em list/get
- [ ] api-client
- [ ] mobile: presencial (equipe), aceite (aluna), selo no histórico
- [ ] mobile: Para revisar, Enviar (tirar de MOBILE_MISSING_SECTIONS)
- [ ] docs, prints, PR
