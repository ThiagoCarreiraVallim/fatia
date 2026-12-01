# HANDOFF #397 — Agenda da comunidade

- Branch: `redesign/397-agenda` (de origin/main 318eb740)
- Portas: API 3197, web 3297
- Banco: `fatia_t397` (criado, migrations aplicadas)
- Install: `SHARP_IGNORE_GLOBAL_LIBVIPS=1 pnpm install --frozen-lockfile` (sem isso o sharp falha)
- Pranchas: Cm-23*, Cm-24*, Al-H1b, Pn-39*, Pn-M5 NÃO estão na cópia local do canvas
  (`/home/thiago/Documentos/pessoal/fatia/.canvas/project/`); só o canvas.json lista. Desenho segue a
  descrição da issue e os padrões de Cm-03 (mural) e Pn-13 (painel). `.canvas` é symlink (ignorado).

## Memória (brief §3b)

- jest de arquivo/padrão: `/tmp/t397-jest.sh <padrão>` (já com --maxWorkers=2 e o banco).
- suíte inteira, tsc, build: `flock /tmp/fatia-heavy.lock ...`, máx. 6 workers. Um pesado por vez.

## Decisões

- NotificationKind: `SCHEDULE` (cancelamento/mudança de horário) e `SCHEDULE_REMINDER` (1 h antes), que já existiam com o rótulo da #397. Sem tipo novo `AGENDA`.
- Recepção edita a agenda: `agenda.manage` = dono, admin, profissional, recepção. `agenda.read` = todos.
- Autodeclaração no registrar a aula: aceito (só o próprio treino). Janela: depois do fim, até 7 dias.
- Fuso: horário da comunidade; segunda linha no fuso do aparelho quando difere.
- "N vão": número e fotos só com 5+; fotos só de quem ligou showPhoto. Equipe vê só a contagem.
- Chave da ocorrência: `c.<classId>.<YYYY-MM-DD>` / `e.<eventId>`.
- Cancelar todas: status CANCELED + canceledFrom; riscada por 14 dias e some.
- WorkoutSession: `agendaRef` (único por pessoa) + `groupClass` boolean (no lugar de um `kind`).
- Mural: `AutoPostKind.AGENDA`, só quando a equipe marca "Publicar no mural também".

## Checklist

- [x] schema + migration (20261130110397_community_agenda)
- [x] API services + job + testes (29 verdes)
- [ ] controller/module/registro
- [ ] MCP (4 tools) + agente Python
- [ ] api-client
- [ ] web aluno (aba, detalhe, Hoje, Sobre)
- [ ] web painel (mês, semana, cancelar, evento, novo)
- [ ] app aluno + Pn-M5
- [ ] export/exclusão/isolamento
- [ ] docs (PERMISSIONS feito, REDESIGN_PROGRESS, DATA)
- [ ] visual
- [ ] PR + CI

## Estado

- Escrevendo controller e módulo.

## Pausa (2026-11-30)
O Kiro atingiu o limite mensal de uso e o agente parou no meio. O orquestrador fez um commit wip do que estava na árvore (pode estar incompleto ou com teste vermelho). Retome lendo este HANDOFF, git log e git diff do último commit; as regras de memória da seção 3b de ~/.cache/fatia-briefs/kiro-redesign.md valem.
