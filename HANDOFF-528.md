# HANDOFF #528: demo do painel (Cutting, questionário, plano alimentar de membro)

- Branch: `t3/painel-academia-demo-erros` (worktree do T3), base origin/main f207fbd5
- Portas: API 4528, web 3528. Banco: `fatia_t528`
- Scripts da #520 copiados em `.taste-skill/` (ignorado pelo git). Prints em `~/.cache/fatia-vis/528/`

## Checklist

- [ ] 1. Cutting não envia: causa
- [ ] 2. Seed: questionário respondido + plano alimentar de membro; id zerado
- [ ] 3. questionnaires/new 400
- [ ] Validação: todas as páginas do painel sem erro de rede
- [ ] lint/typecheck/testes, gitleaks, PR, CI verde
- [ ] Derrubar API/web, DROP DATABASE fatia_t528

## Achados

- Cutting: o modelo do seed tem `foodId: null` e nomes fora da TACO ("Ovo cozido"...).
  `buildNutritionSendInput` recusa de propósito: "não é um alimento da base". Causa: dado do seed.
- id zerado: nenhum código monta essa URL. `file-plans.tsx` usa o id real; o
  `00000000-…` foi escrito à mão no `pages.txt` da #520 porque não havia plano.
- questionnaires/new: a tela "Novo questionário" abre um diálogo e faz `POST questionnaires`,
  depois vai para `/questionnaires/<uuid>`. Nenhum link usa "new"; o 400 veio de a #520 abrir
  `/questionnaires/new` à mão (ParseUUIDPipe).

## Estado

Investigação feita; próximo passo: subir banco, API e web e reproduzir.
