# HANDOFF #391 — Questionários

- Branch: `redesign/391-questionarios` (de origin/main 318eb740)
- Portas: API 3191, web 3291
- Banco: `fatia_t391` (criado, migrations aplicadas, seeds exercises+taco)
- Jest da API no banco: `/tmp/t391/jest.sh <padrão> --maxWorkers=2` (suíte inteira: `flock /tmp/fatia-heavy.lock /tmp/t391/jest.sh --maxWorkers=6`)
- Brief: `/home/thiago/.cache/fatia-briefs/kiro-redesign.md` (seção 3b: memória!)

## Achados

- As pranchas Al-S7*, Pn-29* NÃO estão na cópia local do canvas (só o título em canvas.json). Trabalhar pela issue + vizinhas (Al-T5b, Pn-18, Cm-20, Pn-01 lista "Questionário do Legs: dor no joelho" em Revisar/Atenção).
- Já existe `WorkoutCheckin` (#377) com campos fixos; o questionário ligado ao plano toma o lugar das perguntas fixas (`teamQuestionnaire` no summary).

## Decisões

- Responder é consentir, sem categoria nova (recomendação). Leitura: quem pediu (ou equipe que acompanha, se `visibleToAuthorOnly=false`), papel que recebe vínculo, vínculo ativo; trilha `ProfessionalAccessLog` scope null, ações `read_questionnaire_response`, `list_member_questionnaires`, `list_review_queue`.
- Pós-treino: modelo "Pós-treino" pronto; resposta em `QuestionnaireResponse` (dispatch POST_WORKOUT). WorkoutCheckin segue para quem não tem questionário ligado.
- Dor = YES_NO `alertOnYes` → `alert` → "Atenção" em Para revisar (ReviewKind.QUESTIONNAIRE).
- Mensal = mesmo dia do mês seguinte (Al-S7c "próximo em 7 dez").
- Ação nova `questionnaire.manage` (OWNER, PROFESSIONAL).
- `QuestionnaireService.dispatchTo` = porta para a automação #409.
- MCP: 3 tools do aluno (a issue pede). finish_workout_session já aceita os campos (#377).

## Checklist

- [x] schema + migration 20261130100000_questionnaires
- [x] API equipe/aluno/jobs/MCP tools/export/saída/review/for-you/Hoje (spec integração verde 27/27; rules 13/13)
- [x] permission-matrix + PERMISSIONS.md
- [x] MCP guards + docs
- [x] user-isolation.spec.ts (prova vermelha: mutação em assertResponseReader derruba "só quem pediu lê")
- [x] api-client
- [x] web aluno (/questionnaires/[id], pós-treino na sessão)
- [x] web painel (/org/[id]/questionnaires, Pn-18 kind QUESTIONNAIRE, ficha)
- [x] app (/questionnaires/[id], pós-treino)
- [ ] docs (PERMISSIONS, DATA_RETENTION, REDESIGN_PROGRESS)
- [ ] visual
- [ ] PR + CI

## Estado

Commit d67fda78 + não commitado: review kind param 'questionnaire', PANEL_SCREENS questionnaires. Processo caiu por OOM (outro agente); retomado.

## Pausa (2026-11-30)

O Kiro atingiu o limite mensal de uso e o agente parou no meio. O orquestrador fez um commit wip do que estava na árvore (pode estar incompleto ou com teste vermelho). Retome lendo este HANDOFF, git log e git diff do último commit; as regras de memória da seção 3b de ~/.cache/fatia-briefs/kiro-redesign.md valem.

## Retomada (pós-pausa)

- api-client, web (aluno, painel, ficha, Para revisar, Pn-18) e app feitos e commitados; mobile 724 ok, web 1330 ok, api-client ok.
- Última suíte da API: falhas em specs unitários (dashboard.service, account.service exportData, membership leave, rótulos do cartão de confirmação). Corrigir.
- Falta: docs (DATA_RETENTION, REDESIGN_PROGRESS), visual, rebase em origin/main (#372 entrou), PR.
