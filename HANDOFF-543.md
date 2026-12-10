# HANDOFF #543 — correções de nutrição do app levadas para a web

- Branch: fix/543-web-correcoes-nutricao (de origin/main bec55357)
- Worktree: /home/thiago/.t3/worktrees/fatia/t3-8efa02d3-33cb47f7f66595d5
- Portas: API 4543, web 3543. Banco: fatia_t543 (DROP DATABASE fatia_t543 no fim)
- Prints: ~/.cache/fatia-vis/543/ (app/, web/, side-*)
- Outro agente: #542 (treino) em fix/542-web-correcoes-treino — também quer "Descartar alterações?" e WeekPager na web.

## Referência (app)

- 4d021c6e (#489): #477 chips/carrossel até a borda + sem barra de rolagem; #478 chip ativo centralizado (centeredScrollX); #479 faixa de dias arrastável (WeekPager).
- 5b9e896d (#495): #483 useDiscardGuard/DiscardGuard ("Descartar alterações?", "Continuar editando").
- 11833979 (#459): Nutrição segue o novo hoje na virada do dia (followToday) e skeleton no carregar.

## Checklist

- [x] #478 chip ativo vai ao centro (centeredScrollX na web)
- [x] #477 faixas horizontais de nutrição até a borda e sem barra
- [x] #479 faixa de dias arrastável na nutrição (WeekPager web)
- [x] #483 useDiscardGuard genérico em components/ui + editores de nutrição
- [x] #459 virada do dia (followToday)
- [x] prints app | web (390/1440, escuro/claro) — side/ em ~/.cache/fatia-vis/543
- [ ] REDESIGN_PROGRESS, rebase, gitleaks, PR, CI

## Estado

Código pronto (commits e4422be9 guard, 8e7938f8 editores, daa7ef19 faixas/WeekPager, + useToday).
Provas de vermelho em ~/.cache/fatia-vis/543/red-*.txt.
#542 reaproveita discard-guard (e4422be9 + discard-guard.tsx do 8e7938f8) e WeekPager (daa7ef19): não reescrever esses commits.
#544 não tem useToday; o meu fica em apps/web/src/lib/use-today.ts.
Falta: suíte web completa, lint/typecheck, REDESIGN_PROGRESS, rebase, PR. Emulador já liberado (Metro principal religado). Arrasto curto do mouse corrigido (SWIPE 48).
