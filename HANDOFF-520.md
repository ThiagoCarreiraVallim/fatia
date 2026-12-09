# HANDOFF #520: bugs de layout no painel da comunidade

- Branch local `t3/layout-painel-comunidade` (o nome `fix/520-layout-painel` já está preso em outro worktree vazio, `t3-ca120a9d…`); o push vai para `origin fix/520-layout-painel`.
- Portas: API 4520 (`/tmp/520-api.pid`), web 3520 (`/tmp/520-web.pid`, `next dev`). Banco `fatia_t520` (migrations, exercícios, TACO e `seed:demo`).
- Login: `.taste-skill/login.mjs` (o Logto só volta para a 3030; a web roda com `LOGTO_BASE_URL=http://localhost:3030` e o callback é reaberto na 3520). Sessões em `.taste-skill/auth/{demo,equipe}.json`. Dono: equipe@fatia.local (Bruno Equipe), Academia Demo `1da66912-d2cd-46f9-8498-b314e40be610`.
- A Academia Demo do seed não tem a Marca salva, e o painel do dono volta para a Marca: no banco descartável, `setupSteps` = os 8 passos e `kind = GYM` (comunidade ativa, como uma de verdade).
- Prints: `~/.cache/fatia-vis/520/<página>/{antes,depois}/` (`<tema>-<largura>.png`, `.full.png`, `checks.json`, `sheet.png`). Pranchas: `~/.cache/fatia-vis/520/board/`.
- Ferramentas (fora do git, em `.taste-skill/`): `shoot-panel.mjs` (prints em 1440, 1024 e 390, escuro e claro, e checagens: rolagem lateral, corte, texto truncado, alvo < 44 px, coberto por barra, texto sobre texto, contraste), `checks.js`, `batch.sh`, `render-boards.mjs`, `chrome-logged.mjs` (Chrome logado para o `consistency.mjs` da taste skill).

## Achados globais

- Aviso "Instale o Fatia" (PWA, app todo): fixo no rodapé, cobre o conteúdo e o "Agora não" passa 7 px da tela em 320. Fora do painel: fica para depois. Nos prints ele é dispensado.
- O "N" no canto de baixo é o indicador do `next dev`, não existe em produção.

## Páginas

| #   | Página                             | Prancha | Estado   | Bugs |
| --- | ---------------------------------- | ------- | -------- | ---- |
| 1   | visão geral                        | Pn-01   | pendente |      |
| 2   | activation                         | Pn-22   | pendente |      |
| 3   | agenda                             | Pn-39   | pendente |      |
| 4   | agent                              | Pn-12   | pendente |      |
| 5   | announcements                      | Pn-26   | pendente |      |
| 6   | assessments                        | Pn-17   | pendente |      |
| 7   | assistant                          | Pn-36   | pendente |      |
| 8   | automations                        | Pn-31   | pendente |      |
| 9   | benefits                           | Pn-28   | pendente |      |
| 10  | challenges                         | Pn-13   | pendente |      |
| 11  | challenges/first                   | Onb-C5  | pendente |      |
| 12  | content                            | Pn-08   | pendente |      |
| 13  | content/plans/[templateId]         | Pn-09   | pendente |      |
| 14  | content/tips/[tipId]               | Pn-10   | pendente |      |
| 15  | demo                               | Pn-21   | pendente |      |
| 16  | exercises                          | Pn-11   | pendente |      |
| 17  | exercises/[exerciseId]             | Pn-11b  | pendente |      |
| 18  | habits                             | Pn-34   | pendente |      |
| 19  | integrations                       | Pn-38   | pendente |      |
| 20  | invites                            | Pn-06   | pendente |      |
| 21  | members                            | Pn-04   | pendente |      |
| 22  | members/[membershipId]             | Pn-05   | pendente |      |
| 23  | members/…/nutrition-plans/[planId] | Pn-24c  | pendente |      |
| 24  | members/…/plans/[offerId]          | Pn-09e  | pendente |      |
| 25  | moderation                         | Pn-14   | pendente |      |
| 26  | offers                             | Pn-37   | pendente |      |
| 27  | origins                            | Pn-25   | pendente |      |
| 28  | programs                           | Pn-30   | pendente |      |
| 29  | questionnaires                     | Pn-29   | pendente |      |
| 30  | questionnaires/[id]                | Pn-29b  | pendente |      |
| 31  | reception                          | Pn-20   | pendente |      |
| 32  | report                             | Pn-03   | pendente |      |
| 33  | review                             | Pn-02   | pendente |      |
| 34  | review/at-risk                     | Pn-02   | pendente |      |
| 35  | review/sessions/[sessionId]        | Pn-35   | pendente |      |
| 36  | review/what-you-see                | Onb-E2  | pendente |      |
| 37  | seats                              | Pn-07   | pendente |      |
| 38  | send                               | Pn-18   | pendente |      |
| 39  | settings                           | Pn-15   | pendente |      |
| 40  | team                               | Pn-19   | pendente |      |
| 41  | updates                            | Pn-27   | pendente |      |
| 42  | welcome                            | Pn-23   | pendente |      |

## Fica para depois

## Prancha × checagem da skill
