# HANDOFF #535: editores e estados abertos do painel

- Branch local `t3/fix-editor-plano-estados-painel`, push em `origin fix/535-estados-painel`.
- Portas: API 4535 (`/tmp/535-api.pid`, `node dist/main` com `dotenv -e <main>/.env`), web 3535 (`/tmp/535-web.pid`, `next dev`). Banco `fatia_t535` (migrations, exercícios, TACO, seed-demo; Academia Demo com os 8 setupSteps).
- Academia Demo `ca0aeb6b-2ec2-47cd-942d-b8e2a8bcdfe8`. Sessões em `.taste-skill/auth/{demo,equipe}.json`.
- Ferramentas (fora do git, `.taste-skill/`): `shoot-panel.mjs` (1440/1280/1024/390, escuro e claro, checagens depois dos cliques), `checks.js` (+ `spill`: campo que vaza do card; textOverlap/covered ignoram o que rolou para fora da caixa e o que está sob camada fixa), `states.txt` + `batch.sh <fase> [estados]`.
- Prints: `~/.cache/fatia-vis/535/<estado>/{antes,depois}/`, pranchas em `~/.cache/fatia-vis/535/board/`.
- Não mexer em `org-shell.tsx` / `<aside>` (#532).

## Achados e correções

| Estado                                                  | Bug                                                                                                                                            | Correção                                                                                                                                                                |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| editor de plano de treino (novo/editar)                 | fieldset `contents`: tudo colado; Período em 1/5 com a 2ª data sob o Nível; rótulo do Nível 4 px mais baixo; 390: campos vazando 14 px do card | fieldset `min-w-0 space-y-4`; grade 2 col (md), 3 col (xl), 5 col (≥1400) com Período ≥ 19rem; `grid-cols-1`; datas `min-w-0 flex-1`; rótulos `block text-xs leading-4` |
| linha de exercício                                      | Séries/Carga/Descanso 4 px abaixo de Repetições (`space-y-1` com rótulo sr-only)                                                               | NumField sem `space-y` quando o rótulo é escondido                                                                                                                      |
| editor de plano alimentar                               | fieldset `contents`: tudo colado; 1024: refeições numa coluna de 300 px ("Ovo, d…")                                                            | fieldset; refeições × equivalentes só no `xl`                                                                                                                           |
| painel lateral aberto (enviar plano, hábito, convidar…) | 1024: título da página espremido em uma palavra por linha, botões por cima do título                                                           | `PanelPageHead` quebra pela largura do conteúdo                                                                                                                         |
| questionário (editar)                                   | 1024: perguntas numa coluna de 300 px; interruptor "Obrigatória" sem texto                                                                     | duas colunas só no `xl`; texto ao lado do interruptor                                                                                                                   |
| desafio (novo)                                          | 1024: cartões "O que conta" em 3 colunas de 90 px, texto em 4 linhas                                                                           | duas colunas só no `xl`; cartões `auto-fill` de 9,5rem                                                                                                                  |
| convites                                                | 1024 com painel: números em 4 colunas de 110 px                                                                                                | `auto-fit` de 9,5rem                                                                                                                                                    |

## Estado atual

Antes da 2ª leva (ficha, programa, exercício do plano, item/grupo da dieta, assistente) rodando com o código da main.
