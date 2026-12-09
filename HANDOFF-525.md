# HANDOFF #525: sobras da #520 no painel (agenda no celular, enquetes, tabela da Visão geral)

- Branch `fix/525-painel-agenda-enquetes` (rebaseada em origin/main 484fb27c, 09/12 19:40).
- Portas: API 4525 (`/tmp/525-api.pid`, `node dist/main`), web 3525 (`/tmp/525-web.pid`, `next dev`). Banco `fatia_t525` (reaproveitado depois do reinício; migrations em dia).
- Ambiente: `. /tmp/525-env.sh` (root .env + 4525/3525/fatia_t525, LOGTO_BASE_URL=3525). Sessão salva em `.taste-skill/auth/equipe.json` ainda vale.
- Ferramentas (fora do git, `.taste-skill/`, copiadas da #520 e trocadas para 525/3525): `shoot-panel.mjs`, `checks.js`, `chrome-logged.mjs`, `login.mjs`, `render-boards.mjs`, `batch.sh`, `taste.sh`, `seed-525.mjs`.
- Pranchas renderizadas: `~/.cache/fatia-vis/525/board/` (Pn-M5, Pn-26, Pn-26b, Pn-01, Pn-M1, Pn-M3).

## Plano

1. Agenda: no celular (< md), lista "Agenda de hoje" da Pn-M5 (hora, aula, professor · sala, N vou ou —, Cancelar → cartão de confirmação com motivo, Voltar e Cancelar aula). Desktop igual. API já existe (`manage` com from=to=hoje, `cancel` scope one).
2. Enquetes: tabela da Pn-26 (Pergunta/por, Opções, Votos, Mais votada com barra, Prazo, Status) + resultado da selecionada ao lado; no celular, lista. Nova enquete no painel lateral (Pn-26b): opções numeradas com remover, "+ Opção", prazo, cartão "Como o resultado aparece". API existente (`moderationApi.polls`, `feedApi.create`).
3. Visão geral: tabela "Precisa de você" com Quando e Responsável só no `xl`, status sem quebra; no celular, lista (forma das Pn-M1/M3).

## Checklist

- [x] testes vermelhos (`~/.cache/fatia-vis/525/red.txt`, commit 45035dcd)
- [x] agenda (64a71ab9)
- [x] enquetes (9ce57730)
- [x] visão geral (9ce57730 + wip)
- [x] banco, API, web, login (de novo depois do reinício)
- [ ] prints + checks 1440/1024/390 escuro/claro (refazer depois do rebase)
- [ ] consistency (taste skill)
- [ ] lint/typecheck/vitest
- [ ] REDESIGN_PROGRESS (linha feita; falta a seção)
- [ ] PR + CI

## Estado

Retomado depois do reinício: rebase em origin/main feito, servidores de pé. Próximo: vitest dos arquivos tocados e checagens visuais.
