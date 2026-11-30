# HANDOFF #397 — Agenda da comunidade

- Branch: `redesign/397-agenda` (de origin/main 318eb740)
- Portas: API 3197, web 3297
- Banco: `fatia_t397` (criado, migrations aplicadas)
- Install: `SHARP_IGNORE_GLOBAL_LIBVIPS=1 pnpm install --frozen-lockfile` (sem isso o sharp falha)
- Pranchas: Cm-23*, Cm-24*, Al-H1b, Pn-39*, Pn-M5 NÃO estão na cópia local do canvas
  (`/home/thiago/Documentos/pessoal/fatia/.canvas/project/`); só o canvas.json lista. Desenho segue a
  descrição da issue e os padrões de Cm-03 (mural) e Pn-13 (painel).

## Decisões

- NotificationKind: usar `SCHEDULE` (cancelamento/mudança) e `SCHEDULE_REMINDER` (1 h antes), que já existem com o rótulo da #397. Sem tipo novo `AGENDA`.
- Recepção edita a agenda (recomendação da issue): ação `agenda.manage` = dono, admin, profissional, recepção.
- Autodeclaração no registrar a aula: aceito (só o próprio treino).
- Fuso: horário da comunidade; segunda linha no fuso do aparelho quando difere.
- Contagem e avatares: só com 5+ interessados; avatares só de quem ligou "mostrar foto". Equipe vê só a contagem.

## Checklist

- [ ] schema + migration
- [ ] API (service, controller, job, permissões)
- [ ] MCP (4 tools) + agente Python
- [ ] api-client
- [ ] web aluno (aba, detalhe, Hoje, Sobre)
- [ ] web painel (mês, semana, cancelar, evento, novo)
- [ ] app aluno + Pn-M5
- [ ] export/exclusão/isolamento
- [ ] docs (PERMISSIONS, REDESIGN_PROGRESS, DATA)
- [ ] visual
- [ ] PR + CI

## Estado

- Explorando o código.
