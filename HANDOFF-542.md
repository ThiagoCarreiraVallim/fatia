# HANDOFF #542 — correções do treino do app levadas para a web

- Branch: fix/542-web-correcoes-treino (de origin/main bec55357)
- Worktree: /home/thiago/.t3/worktrees/fatia/t3-4c5a7111-11f09e50f1abbcbe
- Portas: API 4542, web 3542. Banco: fatia_t542 (DROP DATABASE fatia_t542 no fim)
- Prints: ~/.cache/fatia-vis/542/

## Checklist

- [x] #491 fila de toasts (web Toaster)
- [x] #491 menu ⋯ da sessão: Encerrar exercício / Retomar / Sair sem salvar
- [x] #491 figura com foco (figureSideFor, muscleFocusViewBox, view="auto")
- [x] #491 número de peso/reps que some ao editar
- [x] #483/#484 prévia do plano antes de começar
- [x] #483/#484 "Descartar alterações?" ao fechar editor/folha suja
- [x] #475 nome do plano 22px quando longo
- [x] #476 séries por músculo como MuscleDiagram com intensidade
- [x] #479 carrosséis sangrando até a borda
- [x] #480 WeekPager (GET /workout/week?date=)
- [x] "+" abre novo plano
- [ ] prints app | web (390/1440, escuro/claro)
- [ ] REDESIGN_PROGRESS, rebase, gitleaks, PR, CI

## Estado

- Feito até 724f306f: toasts, menu ⋯ (encerrar/retomar/sair sem salvar), figura com foco,
  campo de número, descartar alterações (discard-guard da #543: e4422be9, 8e7938f8, 0d10f0ea),
  prévia do plano (PlanPreviewSheet em cards, planos, bloco e agenda), título 22 px, séries na figura.
- useStartSession saiu para components/workout/use-start-session.ts.
- Provas de vermelho: ~/.cache/fatia-vis/542/red/01..07.
- Feito também: carrosséis com bleed=20 (Carousel ganhou `bleed`), "+" e card → /workout/plans/new,
  faixa da semana com WeekPager (daa7ef19 da #543) + setas; hoje vem da semana do servidor.
- Próximo: prints app | web; depois REDESIGN_PROGRESS, rebase, gitleaks, PR.
- (antigo) carrosséis até a borda, "+" → /workout/plans/new, faixa da semana com WeekPager
  (git checkout daa7ef19 -- apps/web/src/components/ui/week-pager.tsx week-pager-math.ts **tests**/week-pager-math.test.ts).
- Banco fatia_t542 semeado; seed:demo precisa do usuário demo (login no PWA) antes dos prints.
