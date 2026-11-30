# HANDOFF #391 — Questionários

- Branch: `redesign/391-questionarios` (de origin/main 318eb740)
- Portas: API 3191, web 3291
- Banco: `fatia_t391` (criado, migrations aplicadas)
- Brief: `/home/thiago/.cache/fatia-briefs/kiro-redesign.md`

## Achados

- As pranchas Al-S7*, Pn-29* NÃO estão na cópia local do canvas (só o título em canvas.json). O artifact não abre sem login. Trabalhar pela descrição da issue + pranchas vizinhas (Al-T5b, Pn-18, Cm-20, Pn-05).
- Já existe `WorkoutCheckin` (#377): dificuldade, fadiga, dor+local, motivação, nota; folha Al-T5b.
- `NotificationKind.QUESTIONNAIRE` já existe.

## Decisões

(ver abaixo, atualizar)

## Checklist

- [ ] schema + migration
- [ ] API equipe
- [ ] API aluno
- [ ] jobs recorrência/lembrete
- [ ] MCP aluno
- [ ] export/exclusão/isolamento
- [ ] api-client
- [ ] web aluno
- [ ] web painel
- [ ] app
- [ ] docs (PERMISSIONS, DATA_RETENTION, REDESIGN_PROGRESS)
- [ ] visual
- [ ] PR + CI

## Estado

Explorando o código.
