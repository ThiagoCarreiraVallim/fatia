# Acompanhamento do redesign (#367)

Onde está cada sub-issue da história #367: o canvas inteiro, com app, web, painel e site. O arquivo é atualizado a cada issue, para que qualquer sessão saiba onde parou.

**Processo.** O trabalho segue issue por issue, em grupos (etapas):

- Entre uma issue e outra: validação, PR com CI verde e merge automático no `main`.
- No fim de cada grupo: o dono testa o app (Expo Go), o PWA e o painel antes de começar o grupo seguinte.
- Como validar: lint, typecheck e testes; prova de vermelho nos testes novos; capturas da web (Playwright) e do app (emulador) contra a prancha do canvas, incluindo o comportamento descrito no script `x-dc` de cada prancha.

Para ler as pranchas: a cópia local fica em `.canvas/project/<Prancha>.dc.html`, fora do git. O canvas original é o artifact `GvL8GtYkJGjK5e4YovhZ3o`.

**Estados:** `a fazer` · `em andamento` · `validado` · `mergeado` · `testado` (pelo dono).

## Etapa 1: Base (`mergeado`, PR #422)

| Issue | Título                                              | Estado   | Observações                                                                                     |
| ----- | --------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------- |
| #368  | Design system: fundamentos, componentes e movimento | mergeado | `@fatia/design` (tokens, contraste, cor de marca)                                               |
| #369  | Navegação: 5 abas, botão da IA e menu               | mergeado | Menu da IA: a tela encolhe até virar notch (Al-H6c5). No app não há "Ver o PRO" (regra da loja) |
| #370  | Dados do redesign × banco, estados e ADRs           | mergeado | `docs/DADOS_REDESIGN.md`                                                                        |

## Etapa 2: Onboarding, Hoje e Você (`mergeado`, PR #424; correções #425)

| Issue | Título                           | Estado   | Superfícies                                       |
| ----- | -------------------------------- | -------- | ------------------------------------------------- |
| #387  | Você e conta                     | mergeado | api, web, app; `fat.ia.br/apagar-conta` no site   |
| #373  | Hoje: resumo, metas, água e peso | mergeado | api, web, app                                     |
| #389  | Lembretes e notificações         | mergeado | api, web, app, MCP                                |
| #371  | Onboarding do aluno              | mergeado | api, web, app; conectores Google e Apple no Logto |

Pendências da etapa 2: cada uma depende de outra issue ou de algo externo.

- **Credenciais:** faltam o cliente OAuth do Google e, da Apple, Service ID, Team ID, Key ID e a chave `.p8`. Depois disso, rodar `pnpm logto:bootstrap`. Sem as credenciais, os botões Google e Apple caem na tela do Logto.
- **Hoje:**
  - "Para fazer", "Novo treino da Helena" e o cartão de evento têm contrato pronto (`today-contracts.ts`), mas a lista volta vazia. Ela é preenchida por #379, #383, #391 e #397.
  - O cartão Hábitos 3/5 depende de #390.
- **Você:** a tela não mostra as linhas que pertencem a issues futuras: Sua semana (#382), Avaliações (#383), Conquistas, IA (#385), Hábitos (#390) e Saúde do celular. Elas estão registradas em `navigation.ts` e na ADR 040.
- **Ajuda:** os tutoriais são só texto. Vídeos e o site de ajuda ficam com #415.
- **Lembretes:**
  - O lembrete de hábito (Al-V3c) depende de #390. `ReminderKind.HABIT` existe, mas a API recusa esse tipo por enquanto.
  - Os tipos de aviso novos (plano recebido, avaliação, questionário, comunicados, agenda, aniversário) já têm a chave na tela, mas ainda nada os envia. Cada emissor vem com a sua issue.
- **Onboarding:**
  - Onb-02b fica com #410, e Cm-04-Sobre com #393 (hoje o código entra com consentimento inline).
  - Onb-P1, saúde do celular, precisa de um dev build com Health Connect e HealthKit. A etapa aparece sozinha quando a integração estiver disponível.
  - Na web, o QR da recepção não é lido: só dá para digitar o código.
  - O teste grátis pela web leva a `/plan` (#386).
  - A categoria "Fotos das refeições" da Onb-03 entrou no enum `ShareScope` com a #374 (`MEAL_PHOTOS`).
- **Revisão de segurança (etapa 2):** sem bloqueante.
  - Corrigido:
    - o token do link de exportação não aparece mais no log nem no span;
    - o limite de baixas conta por link (antes contava por IP);
    - o link dura só mais 15 min depois da primeira baixa;
    - os tutoriais vistos têm limite de linhas.
  - Feito depois, na #524 (PR #529):
    - [x] fotos de perfil soltas (`user_avatar`) têm teto de 5 por pessoa; pedir a sexta apaga a mais antiga, linha e objeto, menos a que ainda pode receber o envio (aí responde 429), sob trava por pessoa (revisão do #529);
    - [x] o job de lembretes filtra no banco pelo próximo envio (`Reminder.nextSendAt`, índice `[enabled, nextSendAt]`, migration só aditiva; a conta do horário de verão olha ±36 h, para fusos a +12:45/+13 como Chatham e Auckland, revisão do #529);
    - [x] o conector Google do Logto descarta e-mail com `email_verified=false` (conferido no Logto 1.30.1 e 1.36.0, THREAT_MODEL §23). No caminho apareceu a falha crítica da Apple até o Logto 1.45 (GHSA-gfg4-7mg4-wpm2): o bootstrap não liga a Apple abaixo do 1.46. A atualização do Logto em produção fica com o dono.
- **Decisão "segue o canvas":**
  - Em Unidades, só carga e distância: peso fica em kg e estatura em cm.
  - Em Lembretes, a tela tem só a chave do silêncio noturno. A API já aceita mudar o horário.

## Etapa 3: Nutrição (`mergeado`, aguardando teste do dono)

| Issue | Título                              | Estado          | Superfícies                                          |
| ----- | ----------------------------------- | --------------- | ---------------------------------------------------- |
| #374  | O dia, a refeição e a foto guardada | mergeado (#427) | api, db, MCP, api-client, web, app                   |
| #375  | Adicionar comida                    | mergeado (#429) | api, db, MCP (2 tools), agente, api-client, web, app |
| #376  | Metas, nutrientes e plano alimentar | mergeado (#428) | api, db, MCP (5 tools), api-client, web, app         |

Validação da etapa: revisão adversarial em cada PR (defeitos achados e corrigidos antes do merge: refeição perdida quando a foto expirava, "comi isso" duplicado, aviso de troca falso, leitura de rótulo derrubada por um campo, chave de nutriente livre, UPC-A × EAN-13); capturas em `e2e/tests/etapa03-telas.spec.ts` (`UI_STAGE=etapa-03`, 15 de 15, axe sem grave).

Pendências da #374 (branch `redesign/374-nutricao-dia-refeicao`):

- **Plano alimentar:** o cartão do lanche do plano ("Comi isso" / "Trocar") tem só o contrato (`PlannedMealSuggestion`, `PlannedMealSlot`); sem plano não desenha nada. Quem preenche é a #376.
- **Foto:** só refeição nova recebe a foto; somar itens por foto a uma refeição que já existe descarta a imagem. A foto do chat fica com a #385. O PWA não tem câmera de refeição: a pergunta "Guardar as fotos das refeições?" está no app, e a preferência fica em Você nos dois.
- **Trocar tipo e hora da refeição** (o lápis e o relógio do Al-N8) e a estrela de favorito do Al-N14 ficam para a #375/#376. O "+ Nutriente" leva às metas de nutrientes até a Al-N7 (#376).
- **Removidos:** anel de calorias, bento de macros, card de metas de nutrientes, timeline e drawer de ações da refeição (web e app), trocados pelas telas novas.
- **Foto em refeição existente:** foto tirada para adicionar itens a uma refeição existente não é ligada (o app não manda `photoFileId`; a limpeza a apaga).
- **Capturas** (Playwright e emulador) contra as pranchas: não feitas nesta sessão.

Pendências da #375 (branch `redesign/375-busca-quantidade-alimentos`):

- **Fora desta issue (ficam com a #374):** trocar tipo e hora da refeição (lápis e relógio do Al-N8) e a estrela de favorito do Al-N14.
- **Benchmark do rótulo:** os casos (`apps/agent/src/fatia_agent/eval/label_cases.py`) e o manifesto de exemplo estão prontos; falta rodar contra fotos reais de rótulo, que não vão ao repositório.
- **Desvio do canvas:** porção, macros e micronutrientes digitáveis (vírgula decimal, teclado numérico) em vez de "−/+"; o vínculo ao código é caixa explícita, desmarcada no cadastro à mão e marcada quando o cadastro vem de um código lido; guardar o produto lido em Meus alimentos já liga o código.
- **Sem "Lidos" (ADR 017):** a aba e o item "lido no código" não existem; o produto do Open Food Facts não é guardado.
- **Capturas** (Playwright e emulador) contra as pranchas e o teste da aba Rótulo no Expo Go: não feitos nesta sessão.

Pendências da #376:

- **Editor e envio:** o plano entra por `NutritionPlanService.send` (seed do demo). O editor da equipe chegou com a #407; o envio e a notificação `PLAN_RECEIVED` ficam com a #405.
- **#374:** o "comi isso" e a troca gravam `MealItem.source = PLAN`. O cartão do plano no dia (`PlannedMealSuggestion`) segue só com contrato: preencher é tocar a tela do dia, fora desta issue.
- **Agregados:** nenhum agregado da equipe sobre planos ainda; quando vier, `MIN_CELL` 5.
- **Desvio do canvas:** metas e nutrientes são digitáveis em vez de "−/+"; o aviso da troca usa o nome sem artigo ("Helena vê no seu diário").

## Etapa 4: Treino A (`mergeado`, PRs #431, #433 e #434; aguardando teste do dono)

| Issue | Título                                     | Estado   | Superfícies                                        |
| ----- | ------------------------------------------ | -------- | -------------------------------------------------- |
| #377  | Início, sessão em andamento e treino feito | mergeado | api, db, MCP (1 tool), api-client, web, app        |
| #378  | Planos, adicionar e configurar exercício   | mergeado | api, db, MCP (1 tool nova), api-client, web, app   |
| #379  | Plano recebido, modelos, bloco e agenda    | mergeado | api, db, MCP (5 tools novas), api-client, web, app |

Pendências da #377 (branch `redesign/377-treino-sessao`, migration `20261116000000_workout_feeling_and_checkin`):

- **Sensação:** a escala de 5 (😎 Leve a 🥵 No limite) grava `SessionSet.rpe` 6–10 por série e `WorkoutSession.feeling` 1–5 no fim. A sensação por exercício é derivada da última série, sem tabela própria.
- **Perguntas pós-treino (T5b):** conjunto fixo (cansaço e dor), mostrado só a quem compartilha o treino com a equipe. A equipe lê pela leitura de treino já registrada no `ProfessionalAccessLog`. As perguntas editáveis ficam com a #391. Ainda falta o alerta de dor para a equipe.
- **Fora desta issue:** a estrela de favorito do T9 e as telas de plano e adicionar exercício ficam com a #378. O aviso de plano recebido fica com a #379 (só o ponto de extensão). Circuito e Modelos ficam com a #380 e a #379. O check-in de desafio também ficou de fora.
- **Desvios do canvas:**
  - Carga e repetições são digitáveis (vírgula decimal), além do −/+.
  - A observação entra no treino feito (T5), não no fim do treino.
  - No app, o vídeo abre no navegador do app; na web, toca na página.
  - O reordenar fica no Treino atual (T17), com setas, nos dois.
  - "+ Série" sem série para copiar leva à sessão; a API recusa série sem repetições, tempo nem distância.
  - Carga, volume e máximo estimado saem na unidade da pessoa (kg ou lb); carga 0 é peso do corpo e não vira recorde.
  - O T9 não tem "Erros comuns".
- **Concorrência:** a série é idempotente pela `clientKey`. Duas séries com chaves diferentes enviadas ao mesmo tempo ainda podem repetir o `setNumber`.
- **Capturas** (Playwright e emulador) contra as pranchas: não feitas nesta sessão.

Pendências da #378 (branch `redesign/378-planos-exercicio`):

- **Variante do Configurar:** a issue deixou em aberto. Entrou a A (Al-T21) como padrão, a tabela da B (Al-T21b) atrás de "Configurar série por série" e a D (Al-T21d) para cardio. A C (compacta) não entrou.
- **Desvios do canvas:** números digitáveis (vírgula, teclado numérico) além do −/+; o tipo de carga é "unidade da pessoa × peso do corpo" (sem kg/lb lado a lado); "Início/Fim" do cardio é a ordem na lista; distância só em km; "Salvar alterações" do Al-T7 virou o check de concluir, porque cada mudança já grava; o Novo plano não configura antes de criar (o Configurar fica no plano criado); remover exercício e excluir plano perguntam antes.
- **Para a #377:** a sessão e o plano expõem `restSeconds`, `technique`, `biSetWithNext`, `startLoadKg`, `loadMode`, `repUnit`, `notes`, `cardio*`, `sets` e `planExerciseId` em `PlannedExercise`. Exercício repetido no plano segue bloqueado (409 "Esse exercício já está no plano"; o lote pula o que já está), porque a sessão agrupa séries, ordem e remoção por `exerciseId`.
- **Para a #379:** o snapshot v1 leva a configuração nova. Não há regra de plano recebido só leitura (ADR 014: o plano adotado é da pessoa).
- **Exercício repetido no plano:** pendente para outra issue. Exige a sessão (`session-view`, `use-session-layout`, `removedExerciseIds`) passar a agrupar por `planExerciseId`.
- **Fora desta issue:** aba Circuitos do Al-T6 (#380); "Modelos das comunidades" e "Começar de um modelo" levam à lista de comunidades até a #379 dar a tela própria.
- **Capturas** contra as pranchas: feitas na web e no app, com as telas T6, T7, T7 editando, T8, T8b, T19, T21, T21b e T21d. Ainda diferente da prancha:
  - o título é "Planos de treino", porque a aba Circuitos ainda não existe;
  - o card de plano recebido virou o card do bloco ativo;
  - cada exercício tem setas para subir e para descer;
  - o descanso também aceita segundos digitados;
  - o T8 mantém "Na minha academia";
  - o T8 e o T21 abrem no app como folhas a 85% da tela, como as outras do app, e não em tela cheia;
  - a imagem do exercício é um placeholder.

## Etapa 5: Treino B e Progresso (`mergeado`, PRs #437, #438 e #439)

| Issue | Título                   | Estado           | Superfícies                                                   |
| ----- | ------------------------ | ---------------- | ------------------------------------------------------------- |
| #381  | Treino livre e histórico | mergeado (#437)  | api, MCP (1 tool nova), api-client, web, app                  |
| #382  | Progresso                | mergeado (#438)  | api, MCP (1 tool nova), api-client, web, app                  |
| #380  | Circuitos                | pronto na branch | api, db, MCP (1 tool nova e 1 ampliada), api-client, web, app |

Pendências da #381 (branch `redesign/381-treino-livre-historico`, sem migration):

- **Tipo da sessão é derivado, não gravado:** `plan` com `planId`, `free` sem. `circuit` é o ponto de extensão da #380 (`helpers/session-kind.ts`, `HISTORY_FILTERS`, `sessionHero` e o detalhe `history/[id]`): a #380 já ligou a aba "Circuitos" do Al-T10 e a tela Al-T11c. Plano apagado deixa a sessão sem `planId`, e ela passa a aparecer como livre.
- **Rotas e MCP:** `GET /workout/history` (totais, filtro `kind`, cursor), `GET /workout/sessions?kind=`, `POST /workout/sessions/:id/plan`; o resumo da sessão ganhou `kind`, as séries de cada exercício, kcal e o recorde de antes. MCP `save_session_as_plan` (152 tools; 153 com o `get_consistency` da #382) e `list_workout_sessions` com `kind` e sensação.
- **Treino livre (Al-T17b):** monta antes de começar; a sessão só nasce no "Iniciar treino". Os escolhidos sem série ficam só no cliente (o cache `pending` da sessão), como na #377: fechar o app antes da primeira série os perde.
- **Recorde de distância do cardio:** passou a somar as séries da sessão (como o resumo já fazia), em vez da maior série. Pode conflitar com a #382 (progresso), que lê os mesmos recordes.
- **Desvios do canvas:** o detalhe tem "Corrigir séries deste treino" (leva à sessão), porque a tela antiga de sessão concluída era o único lugar de corrigir; cartão de cardio e selo de recorde usam `text-background` para contrastar nos dois temas.
- **Ainda não conferido:** capturas contra as pranchas (o dono faz a passada visual).

Pendências da #380 (branch `redesign/380-circuitos`, migration `20261116053800_workout_circuits`):

- **Modelo:** circuito é um `WorkoutPlan` com `kind = CIRCUIT` e um `CircuitConfig` 1:1 (formato e só os campos dele). Os itens são `WorkoutPlanExercise` com `repUnit` (reps ou segundos) e `targetReps` numérico. A sessão congela o circuito em `WorkoutSession.circuit` (JSON v1: definição, `startedAt`, toques com horário, resultado e a última vez).
- **Relógio:** funções puras em `packages/design/src/circuit-timer.ts` (o api-client reexporta; a API usa o `dist/`), por horário (nunca por tique). Cada toque vai para `PUT /workout/sessions/:id/circuit`, e outra aba ou o app retomam do mesmo ponto. "Encerrar" (`POST .../circuit/finish`) é idempotente e atômico; o servidor conta o resultado de novo pelos toques (o do cliente é dica) e cria uma `SessionSet` por exercício por round, minuto ou intervalo. Sem toques (`log_circuit_result`), `checkCircuitResultBounds` confere as faixas (rounds do AMRAP no tempo, um tempo por round, tempo final do For Time, até 2.400 séries). Os toques valem de 1 min antes a 6 h depois do começo da sessão; o teto de 2.000 guarda o último lugar para o "end".
- **MCP:** `create_workout_plan` aceita `circuit` e `exercises` com `reps` ou `seconds`; `log_circuit_result` (nova) registra um circuito feito, fechando a sessão aberta ou criando uma terminada. Não há `update_circuit`: editar é pela tela.
- **Integração com a #381:** a sessão com circuito é `kind: circuit` (filtro "Circuitos" no Al-T10, linha "4 rounds + 2 · 4 exercícios"), o detalhe `history/[id]` mostra o Al-T11c com "Repetir circuito" (`sessionDetailBody`), "Salvar como plano" recusa circuito (400) e some da tela, e o `log_circuit_result` grava o retrato `fromPlan`/`planName`. `finish_workout_session` numa sessão de circuito sem resultado é 409 apontando `log_circuit_result`; a sessão que fechou assim antes ainda recebe o resultado. Exercício pessoal apagado com um circuito aberto: as séries dele ficam de fora no fim (o resultado guarda o total). A comparação com a última vez só vale para o mesmo formato, configuração e exercícios. O fim do circuito (relógio, `log` e `log_circuit_result`) dispara os `WORKOUT_FINISHED_HOOKS` da #382 depois do commit, como o fim normal: conquistas na hora. A sequência por dia ativo e a constância contam o circuito concluído como qualquer treino (`circuit-achievements.integration.spec.ts`).
- **Desvios do canvas:**
  - Números do Novo circuito digitáveis, além do −/+.
  - "Encerrar" pede confirmação.
  - O card da aba Circuitos abre o editor (o "Começar" leva ao relógio). O "Circuito" do Treino leva à aba Circuitos quando já há circuito, e ao Novo circuito quando não há.
  - Tocar num exercício adiante no AMRAP/For Time marca também os anteriores do round.
  - O For Time tem "Pular descanso" no descanso entre rounds (a prancha não desenha esse estado).
  - O AMRAP terminado pelo tempo mostra o fim no desenho do Al-T4e ("rounds + exercícios").
- **Contas escolhidas:** o Tabata conta o último descanso no total (8 × 20/10 = 4 min, como a prancha); pular fase conta a fase como feita; a série do Tabata grava os segundos de trabalho; `targetReps` em faixa vira o maior número.
- **Passe visual (prints em `~/.cache/fatia-vis/380/cmp-<prancha>.png`, prancha | web | app):**
  - Corrigido: o card da aba Circuitos mostra todos os exercícios com o nome inteiro (`circuitExerciseChips`), como no `C()` da prancha; o corte em três e em duas palavras ("Thruster com") era o do plano.
  - Corrigido: no app, o brilho dos intervalos é um gradiente radial em SVG (era um bloco de borda dura) e os pontos ficam no pé da tela, como no Al-T4b/T4d.
  - Corrigido: na web, os cartões do resultado (Al-T11c e Treino feito) têm uma coluna por cartão; na primeira vez, sem comparação, a linha não fica com buraco. Os rótulos "Exercícios" e "Tempo de cada round" usam a fonte do corpo, não a dos títulos.
  - Desvios de propósito: "Encerrar circuito" no AMRAP e no For Time (o Al-T4c diz "Encerrar"), com confirmação; "Salvar treino" verde e sem o botão de pausa morto no fim de todos os formatos (o Al-T4e desenha claro, o T4b/T4d verde); o selo do formato usa a cor do formato também no relógio (o Al-T4d desenha o EMOM azul, o Al-T6 laranja); o selo do relógio mostra o nome do circuito; a linha do exercício da vez no app é tinta lisa (sem `expo-linear-gradient`); o subtítulo do exercício no Al-T11c usa a linha de grupo do resto do treino.
  - Os relógios de AMRAP, EMOM e Tabata foram conferidos com uma sessão falsa (rota interceptada na web, dado em memória no app), sem gravar nada; o For Time rodou de ponta a ponta.
  - Pendência: o relógio aberto no app não acompanha toques feitos em outro aparelho enquanto fica aberto; retoma certo ao abrir de novo.
  - Depois de trocar para esta branch, rode `pnpm install` (o api-client passou a depender do `@fatia/design`) e reinicie o `next dev`: o cache do webpack guarda o `circuitState` como ausente.
- **Ainda não conferido:** som e avisos no aparelho (no Expo Go do Android não há avisos do sistema: o relógio só apita com a tela acesa).

Pendências da #382 (branch `redesign/382-progresso`, migration `20261116050000_achievement_workouts_100`, só dados):

- **Sequência:** um cálculo só (`ConsistencyService`) para `GET /streak`, o Hoje, `get_streak`, `get_day_overview` e as conquistas. A tolerância de faltas da #147 continua. As sub-sequências (nutrição, treino em semanas, passos) saíram do `StreakSummary`, junto com os `StreakCard` mortos da web e do app. O desafio `ACTIVE_DAYS` da comunidade não mudou: é comparação entre pessoas, com regra própria.
- **Constância (G12):** `GET /progress/consistency?range=month|quarter|year` e o MCP `get_consistency`, derivados na leitura, sem tabela. Água conta a soma do dia; passos contam o maior registro (ADR 007). Água e passos sem `UserGoals` ficam "sem meta". O treino conta contra a meta semanal. O recorde é por período (o maior entre o histórico e a janela).
- **Conquistas (G11):** catálogo de 10 com `condition` e `progress` (o "faltam 58"). A tela reavalia (`POST /achievements/evaluate`) antes de listar, como o Hoje; se a contagem já bateu e ainda não gravou, mostra desbloqueada. A `workouts_100` vale retroativa pela migration e também no fim de cada treino (`WORKOUT_FINISHED_HOOKS`, num módulo global para não criar ciclo de módulos).
- **Recordes (G5):** `GET /workout/records` virou `{ records, highlight }`. "Maior evolução do mês" usa os últimos 30 dias corridos, não o mês do calendário, em % de 1RM estimado. Só entram séries de treino concluído. O recorde de distância do cardio soma as séries da sessão, como na #381. `listPersonalRecords` do api-client segue devolvendo a lista.
- **Metas (G9/G10):**
  - "Vencida" é derivada na leitura (`effectiveStatus`). O PATCH com prazo futuro volta a meta para ativa.
  - São três abas, como no canvas: Ativas, Concluídas e Arquivadas. A issue fala em quatro; a vencida fica nas ativas, com o selo.
  - Concluir, arquivar e apagar perguntam antes. "Só a arquivada pode ser apagada" é regra de tela: o servidor (`DELETE /goals/:id`) e o chat (`delete_goal`) continuam apagando qualquer meta.
  - Prazo: no passado volta 400 ("O prazo não pode estar no passado."), no criar e no editar, pela REST e pelo MCP. Só a data (`"2026-12-31"`) vale até o fim desse dia no fuso da pessoa. A vencida continua achável pelo `mark_goal_done`.
  - Metas marcadas à mão (% de gordura e "Outra") ganham "Atualizar". "Outra" também ganhou o campo Unidade.
  - O rodapé não fala de gordura: a % só se atualiza sozinha com a #383.
- **Metas de água e passos valem para trás:** a constância (G12) e a sequência leem a meta atual de `UserGoals` para todos os dias, inclusive os antigos. Mudar a meta reescreve o passado. É comportamento conhecido; guardar o histórico de metas fica para depois.
- **Gráficos (G6):**
  - Cardio usa `GET /progress/cardio` sem `exerciseId`, que soma todo o cardio da sessão. O ritmo somado divide só o tempo das séries com distância (a bike sem distância não puxa o ritmo); as kcal somam tudo.
  - Força usa o exercício de maior 1RM até a pessoa escolher outro.
- **Passe visual (prints em `~/.cache/fatia-vis/382/cmp-<prancha>.png`, prancha | web | app):**
  - O Progresso (G1) não repete o título no topo (`untitled` em `navigation.ts`); a tendência de Força é o volume médio por sessão (`strengthTrend`), para a semana corrente incompleta não puxar para baixo.
  - Desvios de propósito: o G7 abre com o último peso como dica (placeholder), não preenchido, para não gravar um registro repetido sem querer; o G1 mostra "—" em gordura até a #383; o G6 mantém o botão "Registrar peso"; as conquistas são 10 (a prancha desenha 9); as folhas do app abrem em 85%.
  - Treinos na constância pode passar do total (17/16): o denominador é a meta semanal × semanas cheias, e treinar a mais conta. A barra para em 100%.
  - Ganhou "Registrar peso" e "Registrar passos", que não estão no canvas.
- **Registrar peso (G7):** uma folha com Peso e Passos (`body-log-sheet`), aberta pelo menu da IA, pelo Hoje (passos) e pelo "Peso atual" de Você. O miolo é o das gavetas de antes, com `embedded`.
  - O valor é digitável e tem − e +.
  - Apagar continua com "Desfazer", sem pergunta, como nos registros pequenos.
  - O que veio do celular mostra o selo de origem e não se edita nem apaga dali.
- **% de gordura no G1:** o cartão fica sem link e com "—" até a #383 (Al-G2). O ponto de extensão está em `progress-screen.tsx`, em `progress/index.tsx` do app e no `case GoalKind.body_fat` de `goals.service.ts`.
- **App sem calendário nativo:** "Escolher" prazo e "Novo prazo" são datas digitadas (DD/MM/AAAA, `parseDayInput`).
- **Dica da constância:** é só o lado bom. O "Sábado é o que mais falha" da prancha saiu.
- **Ainda não conferido:** as capturas contra as pranchas. O dono faz a passada visual.

## Etapa 6: IA, plano e MCP (`mergeado`, PRs #440, #441, #442, #444 e sobras #445)

| Issue | Título                                                 | Estado           | Superfícies                                                     |
| ----- | ------------------------------------------------------ | ---------------- | --------------------------------------------------------------- |
| #384  | Chat com IA: conversas, cartões, estados e ferramentas | pronto na branch | api, db, agente, MCP (contrato de cartão), api-client, web, app |
| #385  | IA: foto do prato, configurações, memórias e limites   | pronto na branch | api, db, agente, MCP (`save_memory`), api-client, web, app      |
| #386  | Plano e assinatura                                     | pronto na branch | api, db, api-client, web, app, site, e-mail e push              |
| #388  | Conectar sua IA                                        | pronto na branch | api, db, api-client, web, app, docs                             |

Pendências da #384 (branch `redesign/384-chat`, migrations `20261117110000_ai_consent_and_web_search` e `20261117110100_chat_photos_in_media_file`; envs novas `AGENT_CHAT_PAUSE_AFTER_TOOLS`, padrão 14, e `AI_CONSENT_PROVIDER`/`AI_CONSENT_MODEL`/`AI_CONSENT_SEARCH_ENGINE`, vazias = o destino de hoje):

- **Contrato de cartão:** toda tool declara o formato do cartão (`card` no `McpToolDef`), sem Tabela padrão para quem não mapeou (decisão do dono durante a issue). Leitura → um dos 12 formatos de consulta; confirmável → `confirm` (o cartão Gravar/Ajustar; `refresh_achievements` → `badges`); restrita → `appOnly { screen, path }`. As tools do agente também: `web_search` → fontes, `ask_user` → pergunta, `open_in_app` → só no app (`AGENT_LOCAL_TOOLS`). `tool-catalog.spec.ts` reprova tool sem formato; o agente descarta `kind` desconhecido em vez de virar Tabela. Servido em `GET /chat/tool-catalog`. Não vai no fio do MCP: `SHA_ENTIDADE`, contagem e docs do MCP não mudaram (specs rodados depois do merge e do contrato).
- **Produtores:** toda tool de leitura desenha o cartão que declara. As 22 que não tinham produtor (métricas, barras, linhas do tempo, faixas, progresso, comparações, placar) e `refresh_achievements` ganharam `artifact()`; Tabela e Lista genéricas desenham qualquer resultado com o que mostrar (objeto único vira rótulo/valor, nome aninhado resolvido, coluna sem número). `chat-card-coverage.spec.ts` roda toda tool com `card` contra uma amostra realista e reprova formato sem produtor (44 de 70 casos estavam vermelhos antes). Cliente: formato desconhecido (ou sem o campo principal) vira o aviso "Este cartão precisa de uma versão mais nova do Fatia.", no PWA e no app.
- **Só no app:** a IA nunca apaga, sai ou autoriza; chama `open_in_app`, que emite o cartão "… é pelo app" com "Abrir <tela>" (link montado por `appOnlyHref` sobre `ROUTES`; sem o parâmetro, a tela-mãe).
- **Busca na web (só OpenRouter):** tool local `web_search` **sem argumento**: o modelo principal só decide buscar. A pergunta é escrita numa chamada à parte que vê só a última fala da pessoa (sem citação, perfil, memórias nem histórico), depois passa pelo filtro de e-mail, telefone e documento; a mesma pergunta aparece no aceite e é buscada. Chamada separada ao OpenRouter com o plugin `web` (engine `exa`), só com esse texto. Cobra 1 busca antes de sair, mesmo sem `usage` ou parada no meio. Modo `off | ask | on` vem da API a cada turno; `ask` pausa com `web_consent` ("Buscar na web?", com a pergunta à vista). O aceite diz que a retenção zero não cobre a busca. Fontes num cartão. Cada busca cobra na cota (`AiUsage` `web_search`, modelo `openrouter-web-search`).
- **Aceites:** `AiConsent` (chat e busca, com versão) e `User.webSearchEnabled`. Toda chamada do `HostedAiService` (turno, ditado, foto do prato, rótulo) exige o aceite do chat: sem ele, 403 `AI_CONSENT_REQUIRED`, e o PWA e o app abrem o aceite (no chat, no ditado, na foto, no rótulo e no onboarding); carregando ou sem conseguir ler, o campo não aparece. O 403 diz "atualize o app" para o app antigo, que só mostra a mensagem. Os nomes (provedor, modelo, busca) vêm das envs `AI_CONSENT_*` pela API, e o aceite gravado leva os nomes: trocar um pede o aceite de novo. O texto tem hash amarrado à versão (`2026-11-17`) num teste. No lote, a busca conta como decisão e o aceite dela só é gravado no Enviar, se a escolha final for concordar. Entram no export de dados. A chave do globo no topo liga e desliga a busca. A `/privacy` descreve a busca nova.
- **Fila e parada:** depois de uma resposta com erro, a fila para e cada item ganha Enviar/Descartar (nada sai sozinho); "Tentar de novo" reenvia a pergunta que falhou. `POST …/stop` responde só depois de o turno fechar (teto de 10 s), a fila espera essa resposta, e o turno que esbarra no 409 `CHAT_RUN_IN_PROGRESS` tenta de novo com espera crescente. No app, o envio confere parada e conversa depois de subir a foto.
- **Foto do chat passageira:** some em 24 h, presa à mensagem ou não; só fica a que virou refeição (`promoteChatPhotoToMeal`, gancho para a #385, com "guardar as fotos" ligado). A ADR 046 foi emendada para ceder à 038. As fotos entram no export LGPD, na mensagem, com link assinado.
- **Lista de conversas:** a prévia tira a citação (`> …`) da frente.
- **Pausa "Continuo?":** depois de `AGENT_CHAT_PAUSE_AFTER_TOOLS` consultas no turno ("Já consultei N coisas. Continuo?"), com Continuar e Parar aqui; 0 desliga.
- **Merge de `feat/chat-fotos-busca-fila-cartoes`:** ficaram a fila de mensagens, citar trecho, o retry do `/mcp` em falha temporária e a foto do chat no R2 (ADR renumerada para **046**, migration renomeada para ordenar depois das da main). A busca da branch (tool de servidor dentro da chamada do modelo, sem aceite, com a conversa inteira no contexto) saiu; ficou a cobrança por busca dela.
- **Conversas antigas:** o dono liberou apagar mensagens e conversas antigas se o schema limpo pedisse. Não foi preciso: os formatos novos moram no mesmo `metadata.artifacts`, e as conversas antigas abrem como antes. **Nada foi apagado.**
- **Tela (web e app):** linhas da tool com "Consultando …", "· nada encontrado" (neutro), "· não deu certo" (vermelho, detalhe num toque), "· você recusou"; 2+ consultas seguidas viram "Consultei N coisas" (nunca com falha); o cartão da última resposta fica aberto e o das antigas recolhe numa linha com ✓ e o resultado; confirmação Gravar/Ajustar com contorno verde, inválida em vermelho sem Gravar, lote "Enviar N decisões"; respostas rápidas; lista Hoje/Esta semana/Antes com a última fala; motivo "Demorou"; "Ouvindo… O áudio vira texto e é descartado."; plano "n de m passos"; "Você" na fala. O app ganhou os motivos do 👎 (`ChatSession.explainVote`), que só o PWA tinha.
- **Desvios de propósito:**
  - Ajustar recusa a escrita (nada é gravado) e a correção vai pelo campo: a prancha não diz o que o Ajustar faz.
  - Sem o "Abrir"/"Abrir dia" no canto de cada cartão de consulta: só ficam Baixar (arquivo), Ver vídeo (instruções) e Abrir (só no app).
  - O ícone do cartão é o do formato, não o da área.
  - No app a escrita feita recolhe como "· gravado", sem a hora (o app não guarda a hora de cada fala); no PWA, "· gravado às HH:MM".
  - "Agora não" do aceite sai do chat (web volta ao início, app volta uma tela).
  - O anel do progresso no app é um círculo cheio com o número, sem o arco parcial.
  - O topo da conversa mantém globo, memórias, conversas e nova conversa, em vez de um botão só.
  - Campo numérico de pergunta é digitável, sem stepper.
  - O cartão da resposta antiga fica como foi decidido; só o da última resposta fica aberto.
  - Ficam o tempo da resposta e a barra de ações (copiar, citar, 👍/👎) embaixo de cada resposta.
  - O cartão de confirmação não ganha respostas rápidas embaixo: a decisão é no cartão.
  - Sem o selo de iniciais do treinador ("TD") na lista: o resumo da conversa não traz a comunidade.
  - A conversa nova se chama "Nova conversa" até ser aberta de novo (o título vem do servidor depois do primeiro turno).
  - No PWA, o Gravar abre com o foco (anel), para dar para confirmar pelo teclado.
  - O placar usa a inicial como avatar.
  - O ditado (Al-M17) só aparece com `dictation` ligado na disponibilidade do chat; no banco dev está desligado, e a gravação não foi capturada (só o campo da conversa nova).
- **Fora do escopo:** o "Avisando a Helena… Entregue" do CH3 e a execução do Desfazer do "Gravado" (só o componente existe; a #385 emite e executa).
- **Passada visual (2026-11-17):** IA-Estados, IA-Cartoes, IA-Conversas, Al-M6, Al-M16, Al-M17, Al-M20 a Al-M23 comparadas lado a lado (prancha, web, app), escuro e uma amostra no claro.
  - Web e app: linha da tool em pílula cinza da largura da conversa, com selo e o desfecho em negrito; a escrita à espera do sim não ganha linha; a busca diz "Pesquisei na web · N sites" e o aviso "Só a pergunta vai…"; a resposta interrompida virou pílula com pausa.
  - Cartões: Gravar/Continuar/Responder em pílula clara e Ajustar/Parar aqui cinza; pergunta em azul com "Responder"; pausa "Está mais longo que o previsto"; aceites lado a lado (verde e cinza), sem ícone.
  - A primeira fala é o título da conversa (grande, à direita, com linha embaixo); as seguintes, balão.
  - Campo com a câmera dentro e borda verde, "Responda ou peça outra coisa".
  - Linha do tempo sem eixos, com três datas e "em N dias"; meta com ponto de milhar; "Só no app" no cartão só do app.
  - Lista (Al-M6): no app, "Conversas", linhas sem cartão, seção em caixa normal, busca com lupa, ponto verde "Esperando você" e giro "pensando", botão de opções e o atalho "Nova conversa…" embaixo; o PWA ganhou o mesmo ponto e giro na gaveta.
  - O topo da conversa no app mostra o título dela; o nome "Fatia" só aparece para agente de comunidade.
  - A prévia da lista sai sem a marcação do markdown.

Pendências da #386 (branch `redesign/386-plano`, migration `20261117100000_pro_trial_reminders_community`, env nova `BILLING_PRO_TRIAL_DAYS`, padrão 7):

- **Regra das lojas (o app nunca vende fora da loja):** a tela sai de `planStatusView(plan, { surface, canPurchase, now })` no api-client. Com `surface: 'app'` ela nunca devolve pagar, cancelar, preço da web, Pix, boleto nem link (teste com mutação vista falhar). Sem compra no app (`EXPO_PUBLIC_IAP_ENABLED`), a oferta é "O PRO vem pela sua comunidade" + "Tenho código", sem preço. O `webManageNote` ("entre pelo navegador") saiu.
- **Assinatura da web vista no app:** mostra o estado e as datas, com "Fora do app" e "mandamos por e-mail como resolver", **sem botão** (o texto da prancha Al-M13). Quem resolve é o e-mail Ex-03, que leva ao Meu plano da web. O push de cobrança não leva preço, Pix nem link.
- **Loja:** quem assina pela loja resolve na loja nas duas superfícies (Al-M13d), e nunca recebe cobrança nem lembrete de pagamento do Fatia. Só recebe o "a loja não conseguiu cobrar" e o "o teste está acabando".
- **Decisão: o aviso de fim do teste da loja fica** (a prancha Al-M3 promete), mas diz só "se não quiser continuar, cancele nas assinaturas da loja", com o link da tela de assinaturas da loja. Nunca leva preço, link nem instrução de pagamento do Fatia (teste em `billing-reminders.spec.ts`).
- **Teste de 7 dias, uma vez por pessoa** (`User.proTrialStartedAt`):
  - Na web, o primeiro checkout de quem é elegível já é o teste: `TRIALING`, a primeira cobrança vence no fim e nada é cobrado hoje. Nada é cobrado sozinho, nem no cartão: a pessoa paga a primeira cobrança até o fim do teste (Pix, boleto ou cartão), na página de pagamento, que a tela mostra durante o teste.
  - A reserva do teste é da mesma transação que grava a linha, sob uma trava por pessoa (`pg_advisory_xact_lock`): Asaas fora do ar não gasta o teste, assinatura criada no Asaas que não chega ao banco é cancelada lá, e duas abas não abrem duas assinaturas.
  - Teste vencido há 4 dias sem pagamento: a rodada dos avisos cancela no Asaas e grava `EXPIRED`. O checkout cancela no Asaas toda assinatura viva da pessoa antes de criar a nova; webhook da antiga não mexe na nova. Teste cancelado ou vencido volta a ver o formulário ("Voltar ao PRO"; com cobrança aberta, "Pagar" e "Assinar de novo").
  - Na loja, vem do `period_type: TRIAL` da RevenueCat.
  - O app só promete o teste quando o pacote da loja tem oferta introdutória grátis **e** a pessoa é elegível. Quem decide e cobra é a loja.
  - Teste sem pagamento volta ao Free sem carência.
  - Limites (documentados em BILLING.md, sem código): a elegibilidade da oferta da loja é por conta da loja, não do Fatia; quem apaga e recria a conta volta a ser elegível na web.
- **Forma de pagamento:** Pix, boleto ou cartão escolhidos antes (Si-04), gravados em `paymentMethod`. Trocar período ou forma cancela o pendente. O cartão recebe "vence em breve" e "vence hoje" como Pix e boleto.
- **Avisos (Ex-03):** `BillingReminderJob` de hora em hora, a partir das 9h no fuso da pessoa; o "hoje" e o fim do teste também são do fuso dela (Cuiabá, Rio Branco e EUA testados). Fuso inválido cai em São Paulo e uma assinatura que falha não para a rodada; `PATCH /me` e o `update_timezone` do MCP recusam fuso que não existe. `BillingReminder` é gravado antes do envio, com unique por assinatura, tipo e vencimento. Push com `NotificationKind.BILLING`, sem chave na tela de Notificações.
- **PRO pela comunidade:** `GroupSeatPool.mode = ALL_MEMBERS` (só papel MEMBER). O programa é o pool com `programName` e data final. Para dev e E2E: `pnpm billing:grant-group <slug> [--until AAAA-MM-DD] [--program "Nome"] [--revoke]`; o `--until` vale até 23:59:59.999 desse dia em São Paulo. `grant-group`, `grant-pro` e `grant-seat` mostram antes o que mudam e recusam produção sem `--i-know-this-is-production`. O painel vê só se o membro tem PRO pela comunidade, nunca como uma assinatura pessoal foi paga (`user-isolation.spec.ts`).
- **Site (Si-04):** `fat.ia.br/pro` não tem sessão. Ele escolhe período e forma de pagamento e manda para `app/assinar`, que passa pelo login quando preciso e chega ao Meu plano com a escolha (`?periodo=&pagamento=`). O CPF é digitado na web e vai direto ao Asaas. Os preços do site saem do mesmo `BILLING_PRO_*_CENTS` (build args).
- **Renomeados ao tocar:** `plano` → `plan`, `precos` → `prices`, `processarWebhookAsaas` → `handleAsaasWebhook`, `cancelar` → `cancel`, `sincronizar` → `sync`, `encerrarAntesDeApagar` → `cancelBeforeAccountDeletion` (agora também no meio do teste).
- **Desvios do canvas:**
  - O M3 (início do teste) é uma folha de 85% sobre o M2, não uma tela.
  - "Tenho código" no chat leva à Comunidade com a folha do código aberta (`/community?join=1`). No Meu plano, a folha abre ali mesmo.
  - O M2 ganhou "Restaurar compras" (exigência da loja).
  - Na web, o Si-04 fica dentro do Meu plano: período, CPF, forma de pagamento e teste. O pendente ganhou "Trocar a forma de pagamento".
  - O "Pagar com Pix" do M13b/c é o link da cobrança no Asaas, que mostra o Pix (o Fatia não gera QR). Só aparece na web.
  - Os preços do M2 no app são os da loja, não os da web.
  - O selo do Você mostra "Teste · n dias".
  - O cabeçalho do Meu plano é o da tela ("‹ Meu plano"), não o "X" com o selo Free do M2: a mesma tela mostra todos os estados.
  - No app, o cartão de uma assinatura vencida (Expirada, IA pausada) vem sem botão: a oferta da loja ou da comunidade logo abaixo já tem a ação. A IA pausada pela carência "terminou" no fim da carência.
  - O M5 mantém, abaixo do cartão laranja, o cartão do estado ("PRO · Comunidade", "Abrir a IA") e a lista "Seu PRO inclui"; o programa mostra a data e os dias que faltam, sem a barra de progresso.
  - O M13 não tem as abas de estado (são o tweak da prancha) nem o push de exemplo do M13b/c.
  - Os botões das pranchas sem ícone no app ("Tenho código", "Pagar com Pix"): o `Button` do app não tem ícone.
  - Si-04 no site: o CPF é pedido na tela seguinte (o Meu plano da web), porque o site é estático e não tem sessão; a mesma página empilha em uma coluna no celular.
  - Ex-03: sem a imagem do logo (nenhum e-mail do Fatia carrega imagem remota) e com o texto da regra do teste (nada é cobrado sozinho): "Abrir pagamento" no lugar de "Continuar no PRO", sem a contagem de refeições, e "Não conseguimos confirmar o pagamento" no atraso, porque nem sempre é cartão.
- **Passada visual** (prints em `~/.cache/fatia-vis/386/cmp-<prancha>.png`, prancha | web | app; site e e-mail contra Si-04 e Ex-03) feita, com o demo em cada estado pelo banco de dev. A oferta da loja (M2 com compra, M3) só foi conferida por código e testes: o Expo Go não tem a RevenueCat nem pacotes da loja.
- **Fora do escopo:**
  - E-mail de checkout pendente.
  - Aviso no app quando o teste da loja converte.
  - O "Regularizado" do M13b como estado próprio: depois do pagamento a tela volta ao "Ativa".
- **Ainda não conferido:**
  - Compra real na loja (exige build de desenvolvimento e contas de teste).
  - Checkout no sandbox do Asaas.

Pendências da #388 (branch `redesign/388-conectar-ia`, migration `20261117000000_mcp_oauth_connections`):

- **Decisões:**
  - Vínculo pessoa × app de IA: tabelas novas `McpOAuthConnection` (pessoa, cliente DCR, `lastUsedAt`) e `McpOAuthConnectionToken` (SHA-256 dos access e refresh tokens de cada conexão, com validade, podados ao vencer). A `McpOAuthAuthorization` não serve: é apagada minutos depois do login. A conexão nasce só na troca do code (cliente da autorização, dono pelo `sub` do token que o Logto emitiu). O refresh acha a conexão pelo hash do refresh token apresentado e nunca cria linha; o `client_id` do corpo não decide nada. Gravar a conexão roda depois da resposta (sem `await`) e nunca derruba nem atrasa o login da IA.
  - "Último acesso": cada chamada ao `/mcp` acha a conexão pelo hash do Bearer entre os access tokens válidos dela e atualiza `lastUsedAt` (no máximo uma escrita por minuto). Vários aparelhos no mesmo cliente contam. Quem conectou antes da tabela só aparece depois de conectar de novo.
  - "Conectado" só com último acesso nos últimos 30 dias (`CONNECTED_WINDOW_DAYS`); mais velha, "<IA> conectado antes", com o teste à mão. Sem revogação, o Fatia não sabe quando a pessoa removeu o conector.
  - `GET /users/me/mcp-connections` devolve `serverUrl` e as conexões da própria pessoa (`clientName`, `connectedAt`, `lastUsedAt`). Isolamento em `user-isolation.spec.ts`, inclusive o fluxo OAuth inteiro (DCR → token → guard → toque), o refresh com o `client_id` do app de outra pessoa (não cria linha) e o refresh sem `client_id`.
  - Endereço do servidor: `API_PUBLIC_URL` + `/mcp`, servido pela API. É o `resource` do metadata para quem chega pelo endereço público (`public-url.spec.ts`). Sem env nova; nenhuma tela escreve o endereço.
  - Sem revogação no Fatia: a tela diz "para desconectar, remova o conector no app da sua IA".
  - Erros do Logto no `/oauth/token` passam a sair no formato da RFC 6749 (`OAuthError`); antes, um refresh vencido voltava como 401 do Nest. `invalid_grant` só quando o Logto disse isso: Logto fora do ar vira `temporarily_unavailable` (503) e configuração errada do facade (`invalid_client`, `invalid_target`…) vira `server_error` (500), para o Claude não jogar fora o refresh token.
  - O `?tutorial=` da Ajuda marca o tutorial como assistido, como o toque na lista, e sai da URL ao fechar.
  - O export de dados (LGPD) leva as conexões, sem os hashes.
  - Entrada: Você › IA › Conectar sua IA, rota `/profile/connect` no app e na web (o app usava `/profile/tokens`, apagada). "Minha IA (MCP)" do menu da IA também leva para lá.
  - Qual IA é qual: pelo `client_name` do registro (`claude` → Claude, `chatgpt`/`openai` → ChatGPT, o resto → Outro app). A tela abre na IA da conexão mais recente.
- **Diferenças de propósito em relação às pranchas:**
  - O endereço é o da configuração (`https://api.<domínio>/mcp`), não o `https://fatia.app/mcp` da prancha.
  - Al-V6c: "você pode desconectar em Configurações da IA" virou "para desconectar, remova o conector no app da sua IA". A prancha troca o teste pelo cartão de conectado; aqui o cartão fica acima, e o teste (com "Ele responde algo como:") e o "Não funcionou?" continuam embaixo, porque o "Conectado" pode estar velho. O exemplo de resposta vem sem "3 de 5 hábitos" (Hábitos é a #390).
  - Al-V6d: "Ver o tutorial com imagens" virou "Ver o tutorial" (a Ajuda ainda é só texto, #415); ele abre o tutorial "Conectar ao Claude ou ChatGPT" direto (`/you/help?tutorial=conectar-sua-ia`), que ganhou o que fazer quando não funciona. A terceira verificação muda com a IA escolhida.
  - Al-V6e: a prancha só chega lá pelo tweak; na tela, o "Não funcionou" tem "Meu app não aceita MCP". "Exportar dados" já exporta (o mesmo link de 24 h de Você). Os dois cartões têm um X para voltar ao teste.
  - O aviso de privacidade (a IA de fora só lê o que é seu, e passa pela política dela) não está na prancha; a issue pede.
  - O primeiro passo vem aberto ao entrar e ao trocar de IA; copiar o endereço abre o "Entre e autorize".
  - Se não deu para copiar (navegador na web; recusa ou `false` do `expo-clipboard` no app), a tela diz para copiar à mão.
  - O selo "grátis" é o `done` do DS (contorno, minúsculo), não o `bdg ok` cheio em caixa-alta da prancha: no claro o verde sobre véu não passa 4,5:1. O cartão de conectado usa o verde a 10% (a prancha usa 16%), pelo mesmo motivo.
  - Passada visual (prints de web e app contra Al-V6 a Al-V6e) feita: textos de apoio em 12/13 px como `b3`/`b2`, título em 700, cartões com o respiro da prancha, teste em `s2`, botões dos cartões visíveis sobre o cartão na web, endereço em monoespaçada no app e verde de texto (`primary-text`) no claro.
- **Falta:**
  - **ChatGPT precisa de teste com conta real antes do lançamento:** os passos seguem a prancha, mas falta confirmar que o ChatGPT faz DCR com PKCE contra o facade, em que plano o modo desenvolvedor existe, e que `client_name` ele manda (se não tiver "ChatGPT"/"OpenAI", a conexão aparece em "Outro app").
  - Domínio de produção do endereço (a história de Produção).

Pendências da #385 (branch `redesign/385-ia-config`, sobre a #384; migrations `20261117120000_ai_write_modes_and_memory_category` e `20261118090000_ai_auto_write_hardening`; nenhuma env nova, a credencial é a `AGENT_API_KEY` que já existe):

- **Modo por categoria (ADR 039):** Registros do dia, Treino, Metas e Memórias, padrão Perguntar antes. A API decide (`toolModes` a cada turno) e confere de novo no `/mcp` com o header `x-fatia-auto-write`: modo, até 5 gravações por resposta, até 10 itens, nunca apagar; fora disso volta ao cartão de confirmação. Cada gravação automática guarda o "antes" (`AiAutoWrite`) e tem inversa por tool; "Gravado" com Desfazer (`POST /chat/auto-writes/:id/undo`, dono, uma vez, 24 h). Desligado tira as escritas da categoria do catálogo. Cobrança, equipe e mural não têm categoria: sempre pedem OK.
- **Endurecimento da revisão (ADR 039, nota de 2026-11-18):**
  - Cada gravação automática guarda também o "depois". O Desfazer recusa com `AUTO_WRITE_CHANGED` se o registro ou os filhos mudaram.
  - Num timeout o agente consulta pelo `toolCallId` e nunca abre o cartão.
  - O header só vale com `X-Fatia-Agent-Key` e com o token de um turno ativo.
  - O teto de 5 conta por mensagem da pessoa, atravessando a retomada e o "Continuar".
  - `toolCallId` repetido é idempotente.
  - As cópias somem em 24 h, ao desfazer ou quando o registro é apagado.
  - O cartão mostra os erros, lembra "Desfeito" ao recarregar e mostra antes → depois.
  - Falha ao gravar a escolha de guardar a foto avisa e deixa tentar de novo.
- **Config da IA (Al-M24):** engrenagem no topo do chat (web e app), com as categorias (toque gira o modo), "Nunca é automático", busca na web (a mesma preferência do globo) e Mais (memórias com "n de 50", Usar sua própria IA, Meu plano).
- **Memórias (Al-M9):** `category` (preferência, rotina, treino, hábito) e data; "n de 50"; com 50 a IA pede para apagar uma; "Apagar todas" com confirmação (`DELETE /chat/memories`, sem tool no MCP); a equipe nunca lê.
- **Estados (Al-M11):** cota com "volta amanhã às 00:00", "Registrar à mão" e campo "Volta amanhã"; fora do ar com "Sua mensagem ficou salva" e Tentar de novo; interrompida com Continuar; "Pode sair da tela" enquanto pensa (o aviso de pronto já existia).
- **Foto do prato (Al-M12, Al-M10):** PWA por arquivo em `/nutrition/photo` (o menu da IA já apontava para lá); aviso do provedor (o nome vem de `AiConsentStatus.processor`, como no aceite do chat) com "Como tratamos seus dados" antes da primeira foto, que é o aceite do chat (o 403 `AI_CONSENT_REQUIRED` traz o aviso de volta); revisão com desmarcar, ±10 g, total, aviso de 20–30% e "Gravar no almoço"; "Vai para:" troca a refeição. Permissão da câmera e da galeria reescritas (a foto só fica com permissão).
- **MCP:** `save_memory` ganhou `category` (opcional); números e `SHA_ENTIDADE` regerados pelos specs. Nenhuma tool lê ou muda o modo.
- **Desvios de propósito:**
  - Só grava sozinha a tool com inversa exata; as outras de uma categoria em Automático continuam pedindo OK (criar plano, bloco, exercício próprio, copiar dia, entre outras).
  - A pergunta de guardar a foto vem antes do reconhecimento, não depois: é nele que a API guarda.
  - A escolha do agente segue na conversa nova, não na Config da IA.
  - A câmera do app não ganhou as abas Prato/Rótulo nem o "Tirar outra" depois do disparo: o rótulo continua no alimento próprio; o "Tirar outra" está no aviso do provedor.
  - O texto da permissão da câmera inclui os códigos de barras, que a prancha não cita.
  - O botão da IA no menu não gira com a resposta em segundo plano; fica o "Respondendo…" que já existia no PWA.
  - A revisão da foto (Al-M10) fica na tela da foto, e não no fio do chat com chips e campo de correção: no PWA, logo abaixo da foto; no app, na gaveta de revisão da #374. A conversa sobre a foto continua possível pelo chat.
  - A Config da IA não tem a escolha do agente ("Com quem você conversa"): ela fica na conversa nova, como já registrado acima.
  - Com a IA fora do ar o campo segue ligado (só o texto muda para "Indisponível"): a mensagem fica salva e "Tentar de novo" reenvia; a prancha apaga o campo.
  - "Continuar" da resposta interrompida fica dentro da própria barra "Resposta interrompida", e não num cartão "Está mais longo que o previsto" com "Parar aqui": parar já é o botão de parar do campo.
  - "Pensando…" antes do primeiro token é um cartão com o aviso de segundo plano; depois que o texto começa, fica só o indicador.
- **Foto do chat que vira refeição:** a #384 deixou o gancho `MediaService.promoteChatPhotoToMeal` (só com "guardar as fotos" ligado), mas a #385 ainda não o chama quando o chat grava uma refeição a partir da foto da mensagem. A foto do chat segue passageira (24 h, #384).
- **Passada visual (Al-M12, Al-M10, Al-M24, Al-M9, Al-M11):** web e app conferidos contra as pranchas; cota e fora do ar do app conferidos com estado forçado (a cota fica desligada no dev).

Sobras da conferência da etapa 6 (branch `fix/chat-etapa6-sobras`, sem migration nem env nova):

- **Cartão de barras:** até 7 barras, um rótulo por barra; acima disso, início, meio e fim, como a linha do tempo. "2026-10-19" e "19/10" saem como "19 out".
- **Teclado no Android:** o chat e o menu da IA sobem pelo quanto o teclado cobre (`useKeyboardOverlap`, sem módulo nativo). O iOS segue no `KeyboardAvoidingView`.
- **Parar antes do primeiro token:** mostra "Resposta interrompida" com Continuar, no web e no app.
- **Pendência:** essa linha não volta ao recarregar a conversa. A API não grava turno vazio (`completeTurn`), e as duas telas descartam linha vazia do histórico. Parar no meio da resposta volta normalmente.

## Etapa 7: Comunidade no app (`mergeado`, PRs #446, #447, #448 e #449)

| Issue | Título                                                                | Estado          | Superfícies                                              |
| ----- | --------------------------------------------------------------------- | --------------- | -------------------------------------------------------- |
| #393  | Comunidade: minhas comunidades, entrar com código, sobre e benefícios | mergeado (#446) | api, db, MCP (1 tool nova), api-client, web, app         |
| #394  | Mural: posts, comunicados, enquetes, denúncia, bloqueio e Para você   | mergeado (#447) | api, db, MCP, api-client, web, app, docs                 |
| #396  | Conteúdo da equipe no app: planos, dicas e guias de exercício         | mergeado (#448) | api, db, MCP (1 tool nova), agente, api-client, web, app |
| #395  | Desafios: tipos, check-in com foto, pontos, ranking e revisão         | mergeado (#449) | api, db, MCP (1 tool nova), api-client, web, app         |

#393 (branch `redesign/393-comunidades`, migration `20261118100000_community_entry_code_benefits`; nenhuma env nova):

- **Código de entrada (Cm-02):** é um `GroupInvite` com `code` legível (8 caracteres, sem 0/O/1/I/L), gerado em Convites ("Gerar código de entrada", web e app), só de membro, vale até 1 ano, revogável na lista. **Não é aprovação:** segue a `joinPolicy` (aberta entra, com aprovação vira pedido); comunidade só por convite não gera código (409) e o código dela dá 404. **O slug só vale como código em comunidade pública** (`visibility=PUBLIC`): ele não se revoga, então em comunidade privada só se entra por código gerado ou convite, e o cartão do código não devolve o slug. A Academia Demo (privada) ganhou o código `DEMO2026` no `seed-demo`. Cada entrada soma um uso no convite na mesma transação (o último uso disputado por dois só deixa um entrar; teste de corrida). Preview e join têm teto real por usuário (`UserThrottlerGuard`: 30 e 20 por minuto; o `@Throttle` sozinho era inerte, o `ThrottlerModule` não é `APP_GUARD`), e o `join_group` do MCP tem teto próprio (10 tentativas em 10 minutos). **Não é cupom:** não tem comissão (#287) nem indicação (#332). `previewBySlug` virou `previewByCode`; `join` recebe `{ code }` (aceita `slug` ainda).
- **QR:** o link do QR é `${WEB_ORIGIN}/community?join=1&code=X`; `parseCommunityEntry` lê código, esse link, o link de convite (`/c/<token>`, que entra pelo caminho do convite) e o token puro. No app a câmera (`expo-camera`, a mesma do onboarding) lê; na web não há leitura de QR, o link serve colado. Inválido, vencido, revogado e só-por-convite dão a mesma frase ("Código ou link inválido. Peça um novo à equipe."). O painel mostra o código e o link do QR em texto, sem desenhar o QR (não há biblioteca de QR no projeto).
- **Oferta de PRO no cartão (Cm-02):** `proOffer` é `ALL_MEMBERS` ("A academia libera o PRO para todos os membros."), `SEATS` com vaga ("A academia pode liberar o PRO: a equipe distribui os assentos.") ou `null`, pela regra do portão (`resolveAiEntitlement`). **"PRO pago pela academia" (Cm-01/Cm-04)** e o "se sair, volta ao Free" usam `proPaidByThisGroup`: a fonte do PRO valendo é `GROUP` e o pool é desta comunidade; assinatura própria valendo vence o assento.
- **Minhas comunidades (Cm-01):** `MyGroup` ganhou `visibility`, `timezone`, `memberCount`, `newPostCount`, `forYouCount` e `challenge { id, title, rank }`. "Posts novos" conta desde `GroupMembership.feedSeenAt`, gravado quando a pessoa abre o mural (o `markSeen` da #394, chamado pela web e pelo app; ler a lista não grava, porque o mural mostra a faixa de posts novos antes). "Para você" conta só as ofertas de plano pendentes da comunidade.
- **Sobre (Cm-04):** cada categoria grava na hora (chave), a obrigatória fica travada com cadeado; números da comunidade num checkbox. A equipe vem de `GET /groups/:id/team` (quem da equipe, o que vê de mim, último acesso em `ProfessionalAccessLog` não negado, só do próprio membro), em seções por papel, com busca, "viu hoje" e "Ver toda a equipe (N)". "Quem olhou seus dados" mostra os 5 últimos, inclusive o negado.
- **Benefícios (Cm-22, Pn-28):** `GroupPartnerBenefit` (parceiro, logo opcional pelo storage com propósito `benefit_logo`, desconto, cupom **ou** link https, validade em dia). O membro vê os ativos e os vencidos de ontem (sem cupom nem link), no fuso da comunidade; a entrada em Sobre só aparece com benefício ativo. Cupom copia (guardado como digitado, só sem espaço nas pontas), link abre fora; no vencido só logo e título ficam apagados. Editar manda a validade só quando ela muda, então dá para corrigir o texto de um vencido. **Só o dono cadastra** (`benefit.manage`; `benefit.read` para todos os papéis), no painel da web (tabela + painel lateral com prévia e logo) e no app (formulário com validade em escolhas prontas, sem logo). MCP: `list_group_benefits` (leitura, cartão lista) — 155 tools, `SHA_ENTIDADE` novo.
- **Ordem e corridas (revisão):** o Hoje (próximo da rotação) e a sugestão da semana seguem a ordem dos planos (`PLAN_ORDER`). `PUT …/plans/order` exige a lista inteira das ofertas da pessoa, sem repetir (400). Enviar e reordenar na ficha correm com `pg_advisory_xact_lock` por pessoa e comunidade; a cópia só muda de posição com `plansOrderedAt` vazio, lido com a linha da pessoa travada (e condicionado no aceite), então a ordem dela nunca é sobrescrita. Oferta apagada não recebe versão nova (404) nem aparece em Para você e Últimos envios; terminada responde 409 e, no app, acaba no dia em que terminou (`endedAt`). O `--purge` do `community:invite` apaga as notas e encerra as ofertas pendentes, como sair.
- **Isolamento:** benefício é sempre buscado por `{ id, groupId }` da URL; o logo passa por `media.resolveForGroup`. `user-isolation.spec.ts` cobre benefícios e a equipe vista pelo membro.
- **Desvios de propósito:**
  - Sem "Rever boas-vindas" em Sobre: depende da #410.
  - A posição no desafio diz "ontem"/"hoje" em vez do dia da semana.
  - O cartão do convite (link `/c/…`) não mostra a oferta do PRO: o preview do convite não traz o pool.
  - A tool `join_group` do MCP manteve a descrição, mas aceita código.
  - O consentimento de entrada segue o `ConsentForm` atual (#371 não mexeu nele).
  - Cm-02: o QR não abre dentro da folha (a prancha tem as abas QR Code/Código com o visor); no app é o botão "Ler QR Code", que abre a câmera em tela cheia, e o campo do código fica sempre à vista. Na web não há QR.
  - Cm-02: código de uma comunidade em que a pessoa já está (ou já pediu) mostra "você é membro"/"aguardando aprovação" e "Abrir a comunidade"/"Ver o pedido", em vez de pedir de novo (`alreadyInView`). A prancha não tem esse caso.
  - Cm-22: "Copiado" fica no contorno neutro com o check, não no verde suave da prancha (o verde sobre verde a 10% não passa contraste no tema claro). Os benefícios vêm por validade, o que vence antes primeiro.
  - Pn-28c: com o editor aberto a tabela fica só com parceiro, validade e "Editar" (a prancha espreme as seis colunas; em 1440 px o link quebrava letra a letra e o "Editar" saía da tela).
  - Pn-28/28b: a moldura do painel (barra lateral com grupos, busca, "Ver no app") é a do `/org` atual, que é de outra issue; o "Benefício" fica ao lado do título, não na barra do topo.
  - Capa do cartão patrocinado no app é a cor chapada, sem o degradê da web (sem `expo-linear-gradient` no projeto).
- **Passada visual (2026-11-18):** prints lado a lado em `~/.cache/fatia-vis/393/cmp-*.png` (escuro; Pn-28 só web: o app estava logado como membro). Corrigido nela: cor da comunidade nos botões dos benefícios e não no monograma do parceiro, título repetido em Benefícios, cupom em fonte fixa no app, link cortado e colunas do painel com o editor aberto, avatar da patrocinada na cor dela (o do app deixava a capa vazar), quem já é membro não refaz o pedido, erro e "Sair" em `text-danger` no app (o `text-destructive` escuro é #93000a), texto do checkbox de estatísticas em Sobre no app.
- **Falta:** prints no tema claro e do painel de benefícios no app (logado como dono); desenhar o QR no painel (#414/#416); abrir o link do QR direto no app (universal link, história de Produção). Fora da #393: `text-destructive` em texto continua em ~50 lugares do app (escuro ilegível) e o `Checkbox` do app não mostra o `label`.

#394 (branch `redesign/394-mural`, migrations `20261118100000_mural_polls_blocks` e `20261118100100_mural_review_fixes`; nenhuma env nova):

- **Bloqueio global (ADR 032, emenda):** `UserBlock`, nos dois sentidos e em todas as comunidades. Some post, comentário, reação (e a contagem), comunicado em nome da pessoa, Para você e os avisos de comentário, reação e comunicado entre os dois. O post em nome da comunidade continua visível, mas comentar ou reagir nele não avisa o autor bloqueado. Quem foi bloqueado não é avisado. O id que vem no corpo (`postId`, `commentId`) é amarrado à comunidade do pedido. Lista com Desbloquear em Você > Conta > Pessoas bloqueadas (web e app). O export LGPD leva os bloqueios feitos, não os recebidos. Coberto em `mural.integration.spec.ts` e `user-isolation.spec.ts`.
- **Ocultar post** (só para mim), **filtros** (Tudo, Equipe, Conteúdo novo, Membros) e **posts novos** desde a última visita (`feedSeenAt`; abrir o mural marca a visita).
- **Avisos fixados em carrossel:** `pinOrder` (o novo entra na frente) e prazo de 3 dias, 7 dias ou sem prazo (até 90). Teto de 3, garantido com `pg_advisory_xact_lock` por comunidade em tudo que fixa (fixar, post fixado, comunicado fixado, reordenar): pedidos ao mesmo tempo não furam o teto. O comunicado agendado com o carrossel cheio tira o último. A ordem e o desafixar ficam na Moderação; reordenar um topo com mais de 3 (de antes da trava) devolve o excesso ao mural.
- **Enquetes:** de 2 a 4 opções, prazo de 1 dia, 3 dias ou 1 semana (a API aceita até 30), voto anônimo, que troca de opção até o prazo mas não se apaga (sem rota de tirar o voto). **Nada de resultado com menos de 5 votos de outras pessoas, para ninguém, inclusive a equipe**: a API não manda nem o total nem as %. Quem votou só vê com 5 votos além do seu (senão, tirando o próprio voto, dava para deduzir o de alguém); com a enquete encerrada vale o mesmo teto. O painel vê desde o quinto voto, também sem contar o voto de quem olha. Quem fecha: o autor, quem modera e quem comunica.
- **Comunicados** (`announcement.publish`: dono e profissional, em `PERMISSIONS.md`): agora ou agendado em blocos de 15 minutos (até 365 dias à frente), repetir todo dia, toda semana ou todo mês, fixar com prazo e notificação (`ANNOUNCEMENTS`, que a pessoa desliga nas preferências de notificação). Job de minuto com reivindicação condicional, sem disparo duplo entre instâncias. Agendados com Cancelar.
  - A repetição conta do primeiro horário (`anchorAt`) no fuso da comunidade (`Group.timezone`): todo mês no dia 31 cai no último dia dos meses curtos e volta ao 31; 22h em São Paulo não escorrega de dia; diário e semanal seguem a hora local.
  - Depois de uma queda, os atrasados viram um disparo só e o próximo fica no futuro.
  - Erro passageiro volta o `nextRunAt` ao horário previsto e conta a tentativa (`attempts`, teto 5). Só cancela de vez quando quem agendou saiu ou perdeu o papel de comunicar, conferido no disparo. Mudar o papel para um sem `announcement.publish`, banir, remover ou sair cancela os agendados da pessoa.
- **Posts automáticos:** plano publicado, dica nova, exercício novo e desafio criado viram post `AUTO` com botão para o conteúdo, sem duplicar (unique `groupId`+`autoKind`+`autoRefId` no banco; a corrida cai no P2002). Ligam e desligam por tipo na Moderação (`Group.autoPosts`).
  - **Decisão:** as comunidades que já existiam antes da `20261118100100` começam com os automáticos **desligados** (opt-in: o dono liga na Moderação), para o mural delas não começar a postar sozinho sem aviso. As criadas depois começam ligadas.
- **Para você** (`GET groups/:id/for-you`): plano de treino e plano alimentar mandados só para a pessoa (para fazer e já resolvido, levando às telas que já existem), comunicados dos últimos 30 dias com "não lido" (o que a pessoa ocultou fica de fora, e o que ela mesma mandou não conta como novo), e o conteúdo publicado mais novo. A aba mostra o número do que falta.
- **Composer:** Post ou Enquete, Escrever ou Prévia, barra de formatação, e o markdown-lite ganhou título (`#`) e citação (`>`). A equipe escolhe publicar como ela ou como a comunidade e fixar como aviso (por 7 dias). Some quando a política é "só a equipe" e a pessoa não é da equipe.
- **Menu do post:** Copiar link, Ocultar, Bloquear (com o texto da prancha Cm-07) e Denunciar; os motivos seguem a prancha ("Desinformação de saúde"). A denúncia vai para a fila da equipe, como já era.
- **MCP:** `get_group_poll`, `vote_group_poll`, `list_blocked_users`, `block_user` e `unblock_user`, todas com cartão (lista com `artifact()` ou confirmação) e rótulo de prévia. `create_group_post` aceita enquete e `list_group_posts` aceita `filter`. Comunicar, criar enquete como equipe e moderar ficam só no painel. Números regenerados pelos specs depois do merge da #393 (160 tools, 149,1 k, 125,1 k, 8.821) e `SHA_ENTIDADE` novo.
- **Desvios de propósito:**
  - Comunicados e enquetes ganharam a seção **Comunicados e enquetes** no painel, para dono e profissional. A Moderação, que é só do dono, ficou com os avisos fixados, os posts automáticos, quem publica, as denúncias, os removidos e os banidos. A prancha Pn-14 junta tudo em "Mural e avisos", mas o profissional comunica e não modera.
  - A aba **Agenda** da Cm-03 não aparece até a #397. A aba "Planos e dicas" virou **Conteúdo**, como na prancha.
  - O painel "Recomendado para você" da Cm-20 mostra os dois modelos e a dica mais novos da comunidade, sem personalização ("combina com a sua meta").
  - Comentários abrem sob o post (web e app), em vez da tela Cm-05 separada.
  - No app, a barra de formatação acrescenta no fim do texto (como o script da prancha); na web, insere no cursor. O horário do comunicado no app é escolhido em chips de dia e de horário, sem seletor nativo.
  - Copiar link no app copia o link do app (`expo-linking`), que abre o mural.
  - O "Fixar como aviso" do composer fixa por 7 dias; outros prazos pelo menu do post ou pelo comunicado.
  - Na Enquete, o composer (web e app) tem um "Contexto da enquete" opcional com Escrever e Prévia, que a Cm-06b não tem.
  - Os avisos do carrossel levam reações e Comentar, como os posts; a Cm-03 empilha os avisos sem rodapé.
  - A Cm-07 é a denúncia em folha; no app, a denúncia abre sob o post, com os mesmos motivos. O menu e a confirmação de bloqueio são folhas que cobrem a barra de baixo.
- **Passada visual (web, 390 e 1440, e app no emulador, tema escuro):** prancha | web | app em `~/.cache/fatia-vis/394/cmp-*.png` (Cm-03, 05, 06, 06b, 07, 20, 21, 21b, 21c, 21d, Pn-01b, Pn-14, Pn-26, Pn-26b). Corrigido nela: o composer começa fechado na linha "Escreva para a comunidade…" (Cm-03); o aviso fixado sem título aparece na Moderação pela primeira linha sem marcação; `text-destructive` virou `text-danger` no composer e na Moderação do app; a enquete encerrada dizia "encerrada · Encerrada" (agora `pollFooter`); no app, as reações de um post quebravam linha sozinhas (a fileira não quebra mais; quem desce é o Comentar); o ciclo de import `feed-ui` ↔ `poll-block` saiu para `feed-keys.ts`. O menu nunca cobre botão de folha ou de formulário (Cancelar e Publicar ficam acima da barra ao rolar). A engrenagem dobrada no topo do app é o botão "Tools" do Expo Go, não do app. O aviso de ciclo `ai-menu` ↔ `food-search-drawer` no LogBox é anterior à #394.
- **Falta (fora do escopo, registrado):**
  - **E-mail do comunicado:** não há descadastro com link na comunidade. Só notificação e mural.
  - Partes da #315 sem prancha: segmentar o comunicado por grupo de membros, imagem e link interno no comunicado, limite semanal e métricas de abertura.
  - Para você: avaliação pedida (#383) e questionário (#391) entram quando essas issues criarem os dados. "Também aparece no Hoje" fica para a issue do Hoje.
  - Posts automáticos de resultado de desafio e de membro novo (prancha Pn-14) dependem de dado que ainda não existe (pódio fechado e consentimento do apelido).
  - Aba Agenda (#397).

#396 (branch `redesign/396-conteudo-equipe`, sobre a main com a #393 e a #394; migration `20261118200000_user_goals_history`; nenhuma env nova; nenhuma permissão nova):

- **Decisão: aplicar plano da equipe pede confirmação com o antes e o depois.** Na tela, a folha "O que entra na sua conta?" (Cm-14) mostra as metas de agora ao lado das do plano, e as metas só mudam se a pessoa marcar; marcando, e se já houver metas, avisa "Suas metas de agora ficam no histórico.". No chat, o cartão de confirmação do `adopt_group_plan` com `applyGoals` traz uma linha por faixa ("Calorias: 2500–2800 → 1800–2000", "(igual)", "sem meta → …"). O modo automático da ADR 039 ainda não existe no código, então a tool continua sempre confirmável.
- **Decisão: o histórico de metas é mantido.** Tabela nova `UserGoalsHistory` com a linha anterior inteira. Todo caminho que troca metas passa por `upsertWithHistory(tx, …)`: tela de metas e MCP (`manual`), onboarding refeito (`manual`), plano da comunidade (`group_plan`, com `templateId` em SetNull e o título) e plano alimentar aceito (`nutrition_plan`). Dentro de uma transação, a linha das metas é travada (`SELECT … FOR UPDATE`) antes de ler o "antes"; só grava histórico se algum campo enviado muda, e duas trocas iguais ao mesmo tempo deixam uma linha só. O `upsert` devolve `{ goals, previous, historyWritten }`; a adoção devolve `previousGoals` e `goalsHistoryWritten`, e a frase "As de antes ficaram no histórico." só sai quando o histórico foi gravado. Entra no export LGPD (`nutritionGoalsHistory`) e em `DATA_RETENTION.md`. Não há tela do histórico ainda. (`store-review-account.ts`, a conta de revisão das lojas, grava metas direto no seed e não passa pelo histórico.)
- **Aba Conteúdo (Cm-12):** "Planos e dicas" virou "Conteúdo" nas abas da comunidade, com título igual ao nome da comunidade e o (i) para Sobre. Plano: "treino · 4 exercícios · intermediário · Bruno". Dica: "Fixada · hábitos", título e o começo do texto; a dica inteira saiu da lista e abre na própria tela. Exercícios: guia com foto, "pernas · máquina · guia da academia", e embaixo "Equipamentos da academia" (só leitura).
- **Plano (Cm-13):** "Por Bruno (dono)" com o papel de hoje de quem fez (`authorRole`, `null` se saiu). Exercício com guia da mesma comunidade ganha o selo "guia", que abre o guia da academia (`exerciseId`/`hasGuide` em cada exercício do plano). Adotar treino não sai da tela: aparece "Em Meus planos" com "Abrir" (também no 409 de quem já tinha adotado).
- **Dica (Cm-15):** `GET /groups/:id/tips/:tipId` (só publicada, da comunidade da URL). Byline "Bruno · dono · 3 nov" no fuso do aparelho. Atalho pelo assunto (`tipShortcut`): água/hidratação abre o registro de água ali mesmo; dica de treino leva ao Treino; o resto não tem botão.
- **Guia da academia (Cm-16):** `GET /groups/:id/exercises/:exerciseId` e `GET /groups/:id/equipment` (`content.read`). Vídeo (no app, abre no navegador, como no resto do app: sem player nativo para não quebrar o Expo Go), fotos em miniatura (na web, com vídeo, a foto tocada abre embaixo dele), "Dica de Helena", "Como fazer" (o detalhe do Fatia) e "Pôr num treino".
- **MCP:** `list_group_exercise_guides` (leitura, cartão lista, nunca devolve URL de mídia) — 161 tools, `SHA_ENTIDADE` novo. O prompt do chat cita a tool; a descrição do `adopt_group_plan` diz que as partes são separadas e que as metas antigas ficam no histórico.
- **Isolamento:** tudo buscado pelo `groupId` da URL com membro ativo; id de dica, guia ou plano de outra comunidade dá 404 pela URL da sua. `user-isolation.spec.ts` cobre quem é de fora, ids cruzados e quem saiu (perde mídia e guia, fica com as cópias de plano e refeições e com o export).
- **Desvios de propósito:**
  - "Pôr num treino" abre um seletor dos meus planos (o que já tem o exercício aparece desligado com "já tem"), e não o fluxo Al-T8 da prancha: é um toque a menos e evita repetir o exercício.
  - O antes e depois mostra quatro faixas (com carboidrato); a prancha mostra três.
  - O botão Adotar continua logo depois da descrição (decisão anterior de usabilidade), e não preso ao pé da tela.
- **Conferência visual (2026-11-18):** prints lado a lado prancha | web | app de Cm-12 a Cm-16 e do "Pôr num treino", escuro e claro na web, em `~/.cache/fatia-vis/396/cmp-*.png`. Corrigido na passada: cabeçalho "Plano da academia" com os selos de tipo e nível e o nome grande (Cm-13); cabeçalho "Guia da academia", músculo e equipamento em selos e a dica com as iniciais de quem escreveu (Cm-16); avatar na assinatura da dica (Cm-15); "agora" e "plano" em colunas na folha do app (Cm-14). Menu escondido sob todas as folhas (adotar, água, Como fazer, Pôr num treino); sem texto escuro no escuro.
- **Desvios visuais de propósito:** o topo da comunidade segue o das outras abas (nome e o (i) de Sobre, e não avatar e botão "Sobre"); na web, as abas Planos/Dicas/Exercícios ficam compactas, como nas outras telas da web; o plano sem capa não tem o degradê da prancha; na web, "O que entra na sua conta?" é o diálogo central do projeto, e no app é folha; na web, "Registrar água" fica logo depois do texto (no app, preso ao pé); o vídeo toca na própria página na web e abre no navegador no app; a legenda do "Como fazer" embaixo dos botões saiu (o botão já diz o que faz).
- **Falta:** tela do histórico de metas; o e2e `content.spec.ts` foi ajustado à dica em tela própria e ao aviso "Em Meus planos", mas não rodou aqui.

#395 (branch `redesign/395-desafios`, parte da `redesign/393-comunidades`; migration `20261118300000_challenge_kinds_checkins_review` e `20261118300100_challenge_review_hardening`; nenhuma env nova):

- **Decisões (orquestrador, conciliadas com a ADR 044 que o dono já tinha aceitado):**
  - **ADR nova [047](./ADR/047-checkin-com-foto-aceite-e-fila.md)**, que complementa a 044. Foto de check-in é prova: só a pessoa e a equipe com `challenge.review` (mesmos papéis de `challenge.manage`) a veem; nada de "Também postar no mural".
  - **Consentimento próprio:** `photoConsentAt`/`photoConsentVersion` no participante, fora do `ShareScope`; desafio `PHOTO`/`POINTS` não entra sem `acceptPhotoTerms` (nem pelo MCP).
  - **Desfoque no servidor** virou regra: se um dia houver versão borrada, nasce no servidor. Hoje nenhuma foto é servida a outro participante ou visitante (ADR 044 §1).
  - **Membros sinalizam** "Não parece válido" sem ver a foto, com o desafio em andamento, até 3 a cada 24 h (429), sempre com a mesma resposta; **fila com teto** de 50 itens abertos de membros por desafio (cheia, a sinalização fica guardada e o check-in segue valendo). Sinais do servidor, que sempre entram: treino editado depois do check-in, água lançada de uma vez de madrugada em 3+ dias, salto de 10 mil passos em 15 min (motivo sem número).
  - **Passos fechados — libera junto com a sync de saúde:** enquanto o app não sincronizar Apple Saúde/Health Connect, a API recusa (400) criar desafio `STEPS` ou item de passos nos pontos, e os painéis web e do app não oferecem os dois (`STEPS_SYNC_AVAILABLE`). Os de passos que já existem continuam aparecendo e editáveis. ADR 047 §7.
  - **Revisão adversarial (depois do primeiro fechamento):** fonte dos passos sempre `MANUAL` na rota manual e no `log_steps` (o app ainda não sincroniza Saúde/Health Connect, então nenhum passo conta em desafio `STEPS` por enquanto); um treino vale um check-in por desafio, dia no fuso do desafio; duração e janela pelo relógio do servidor (`serverCompletedAt`); medalha só com o resultado fechado; quem revisa não decide o próprio check-in; "Vale" regrava o retrato do treino; água e passos editados depois do prazo não contam (`editedAt`); MCP sem a `activity`; fila paginada; horário só na própria linha; desafio antigo de ml/passos editável antes de começar; pódio da web e do app sem 0, com empate e troféu legível. Migration extra `20261118300100_challenge_review_hardening`.
- **Tipos (`ChallengeKind`):** `PHOTO`, `WATER`, `STEPS`, `NUTRITION`, `POINTS` e `METRIC` (o de antes). Água e passos contam **dias na meta** (com teto diário de ml; passos à mão nunca contam; leitura fora do prazo, dia + 3 h, ignorada). Pontos: tabela 0..5 por item (treino, água, passos, proteína, kcal) com máximo por dia. `METRIC` com `WATER_ML`/`STEPS` não se cria mais (os antigos seguem pontuando).
- **Check-in (Cm-18):** treino da própria pessoa concluído nas últimas 2 h, 20 min ou mais, gravado até 60 s depois do fim (`WorkoutSession.createdAt` novo), um por dia, foto da própria pessoa com propósito `challenge_checkin` e sem uso, mesma imagem (SHA-256) recusada no desafio, carimbo do servidor. Só pelo app (câmera, sem galeria); a web explica que é pelo app.
- **Ranking e resultado:** quem é da comunidade vê o ranking (apelido, dias/pontos, sequência), inclusive sem participar, menos nos `METRIC` antigos de ml/passos. Pódio e medalhas só depois da fila esvaziar ou 24 h após o fim (`resultPending`). Aviso "Me avise quando começar" (`GroupChallengeWatcher`) e aviso de começo a quem participa.
- **Retenção:** foto apagada ao anular, ao sair do desafio ou da comunidade, ao apagar a conta, e 30 dias depois de `finalizedAt`; a limpeza de órfãos da mídia não toca foto de check-in. Export LGPD leva tipo, aceite, check-ins (com link da foto no arquivo baixado), sinalizações feitas (sem quem foi sinalizado).
- **Permissão nova:** `challenge.review` (`permissions.ts` e `docs/PERMISSIONS.md`).
- **MCP:** `get_my_challenge_progress` nova (leitura, cartão lista) — 162 tools com as da #394 e a da #396, `SHA_ENTIDADE` novo; `list_group_challenges` e `get_challenge_leaderboard` falam de tipos e dias, cartão em dias/pts. Sem tool de check-in, sinalização ou revisão (ADR 044 §10).
- **Isolamento:** `user-isolation.spec.ts` (bloco #395) cobre foto de outra pessoa e de outra comunidade, treino alheio no corpo, fila para membro, sinalizar e decidir pela URL de outro desafio/comunidade, foto nunca vista pela colega e o export.
- **Desvios de propósito:**
  - "Anunciar no mural": o post automático de desafio criado veio com a #394. O "pódio no mural" segue fora (a #394 registrou que depende do pódio fechado e do consentimento do apelido).
  - Sem o selo "com relógio" nos passos.
  - A fila da equipe mostra foto, legenda e se o treino está ligado, não o nome e a duração do treino.
  - O motivo do item na fila nunca traz valor (ml, passos).
- **Passada visual (web 390 e 1440, escuro e claro; app no emulador, escuro):** prancha | web | app em `~/.cache/fatia-vis/395/cmp-*.png` (Cm-08, 09, 10, 11, 17, 17b, 17c, 18, Pn-13 e Pn-13 no celular). Corrigido nela:
  - o check-in do app subia 14 bytes no Expo Go (a pasta da câmera tem "%40" no nome e o `fetch(uri)` decodificava o caminho): a foto agora vai pelo base64 da câmera;
  - abrir outro desafio por link deixava a gaveta de entrar aberta (aparecia até em desafio encerrado): a tela tem a chave do desafio;
  - a fila da equipe e a atividade de quem não participa diziam "ontem" para o item de hoje depois das 21 h (o hoje vinha em UTC);
  - a nota de "Seus pontos de hoje" citava passos e nutrição mesmo fora da tabela;
  - no painel web a 1440, o campo de data esmagava o título e os rótulos dos tipos vazavam do cartão: título em linha própria e tipos em 3 colunas (a Pn-13 tem 4).
- **Desvios de propósito vistos na passada:**
  - A foto do check-in de outra pessoa não aparece na atividade (a Cm-17 mostra a foto): ADR 044 §1 e 047, foto é prova e só a pessoa e a equipe veem.
  - Na web, entrar no desafio é um diálogo no centro, não a folha da Cm-09; o check-in é só pelo app.
  - Empatados com 0 no ranking dividem a posição e o círculo da posição leva a cor dela; a medalha só sai com pontos.
  - A explicação geral do tipo Pontos ainda cita passos, que o tipo aceita quando a sync de saúde existir.
  - No emulador, a câmera virtual mostra a cena no visor, mas a foto sai preta (limite do emulador; o arquivo é um JPEG válido).

## Etapa 8: Painel base (`mergeado`, PRs #451, #452, #453, #455 e #456)

| Issue | Título                                            | Estado          | Superfícies                            |
| ----- | ------------------------------------------------- | --------------- | -------------------------------------- |
| #398  | Painel: layout novo, visão geral e busca ⌘K       | mergeado (#451) | api, db, api-client, web, docs         |
| #402  | Painel: ficha da pessoa (resumo, planos e agenda) | mergeado (#452) | api, db, api-client, web, mobile, docs |
| #401  | Painel: membros, convites e ativação pendente     | mergeado (#453) | api, db, api-client, web, mobile, docs |
| #399  | Painel: para revisar, em risco e sessão feita     | mergeado (#455) | api, db, api-client, web, mobile, docs |
| #400  | Painel: relatório do mês e origens dos convites   | mergeado (#456) | api, db, api-client, web, mobile, docs |

#398 (branch `redesign/398-painel-layout`; migrations `20261119100000_panel_overview_announcement_email` e `20261119100100_announcement_dispatch`; envs novas `EMAIL_UNSUBSCRIBE_SECRET` e `ANNOUNCEMENT_PUSH_WEEKLY_LIMIT`; nenhuma tool nova no MCP, o painel não entra no MCP):

- **Decisões (orquestrador):**
  - As regras do comunicado são as da #394. Aqui entram o editor no **painel lateral** (Pn-01b) e a prévia **No mural / Tela bloqueada**.
  - #311 (tarefas do profissional) fica fora.
  - **E-mail do comunicado** ("Também por e-mail · opcional"): vai para quem deixou "Comunicados da comunidade" (`ANNOUNCEMENTS`) ligado e não se descadastrou pelo link. Cada e-mail leva o link de descadastro da própria pessoa (`/descadastro?t=…`, token HMAC-SHA256 com `EMAIL_UNSUBSCRIBE_SECRET`, sem login e sem prazo). Abrir o link não descadastra (leitores de link dos provedores abrem sozinhos): a página pede o clique, que faz o POST. Só o e-mail muda; push segue a preferência. Sem SMTP ou com o segredo vazio ou curto (menos de 16 caracteres), o e-mail fica indisponível e o editor mostra a chave desligada. `User.announcementEmailOptOutAt` entra no export LGPD.
  - **Descadastro (revisão):** o teto das rotas públicas é **por link** (`UnsubscribeThrottlerGuard`, hash da pessoa do token; 20 leituras e 10 mudanças por minuto), não por IP: a web chama a API pelo servidor e todo mundo cairia no mesmo balde. Na página, 429 e 5xx dizem "Não deu agora, tente de novo"; só o 400 diz "Link inválido". O e-mail leva `List-Unsubscribe` e `List-Unsubscribe-Post` (RFC 8058): o provedor faz `POST /api/descadastro?t=…` na web com `List-Unsubscribe=One-Click`, que repassa a `POST email/announcements/one-click`. A marcação do texto sai só em pares e fora dos links (URLs com `_` e `*` ficam intactas); título, nome e corpo saem escapados no HTML.
  - **Segredo:** em produção a API não sobe com `EMAIL_UNSUBSCRIBE_SECRET` de exemplo ou fraco (menos de 32 bytes em hex/base64, ou pouca variedade); vazio continua valendo (sem e-mail). Os `.env*.example` vêm vazios, com `openssl rand -hex 32`.
  - **"Entraram e ainda não registraram"** é só número, sem nomes: membro (`role: MEMBER`) com `statsOptIn` que entrou entre 30 dias atrás e ontem e não registrou treino até o fim de ontem.
- **Agregados sem inferência individual (revisão):** "Ativos em 7 dias" e "Entraram e ainda não registraram" são indicadores de dois lados e só saem com **os dois lados com 5 ou mais** (`binarySplit`; 0 conta como pequeno, porque "0 treinaram" fala de cada pessoa). As janelas são de **dias inteiros que já acabaram, no fuso da comunidade** (últimos 7 dias até ontem; entrada de 30 dias atrás até ontem), então o número fica congelado o dia todo e ninguém sai da janela no meio do dia. Só membro entra (a equipe com opt-in não conta). O gráfico também termina ontem, e o cartão virou "Treinos ontem".
- **Menu lateral** (Pn-01, reaproveitável pelas #399–#402): grupos Acompanhar, Pessoas, Conteúdo, Comunidade e IA (`panelNav`, api-client), recolhíveis um a um; menu inteiro recolhe para 56 px só com ícones. O estado e as colunas da tabela ficam no `localStorage`, por `membershipId` (preferência de UI). Contadores por item (`GET groups/:id/panel/counts`: pedidos, convites sem aceite, denúncias abertas, desafios para revisar), cada um nulo quando o papel não tem a ação; grupo fechado mostra a soma. Rodapé com Configurações, Ver como membro (`/community/<id>`) e o menu do perfil (Meu perfil, Sair). **Só entram as telas que já existem**: Para revisar, Relatório, Ativação pendente, Agenda, Programas etc. entram com as issues delas, acrescentando em `NAV` (`panel-shell.ts`).
- **Topo:** recolher o menu, migalha (grupo › tela, e na subpágina a tela vira link e o título vem do `useTopBarTitle`), busca "Buscar membro ou tela ⌘K", **Comunicado** (para quem tem a seção de comunicados) e **Novo plano** (leva a Planos e dicas). No computador a barra do app some; no celular ficam a barra do app, a busca e as seções em fichas com os contadores, e a barra de abas.
- **Painel lateral** (`SidePanelProvider`/`useSidePanel`): no computador empurra a página (440 px, nada fica por baixo); no celular ocupa a tela acima da barra de abas, então os botões do pé nunca ficam cobertos. Fecha no botão ou com esc. A tela de Comunicados também abre o editor nele.
- **Busca ⌘K** (Pn2-00, 00b, 00c): `GET groups/:id/search?q=` com permissão nova `panel.search` (dono e profissional). Membros pelo nome (ativos e pedidos), telas que o papel abre e, com `content.publish`, planos da biblioteca. Nunca dado de saúde, nunca e-mail. Recentes no navegador (5, por pessoa e comunidade). ↑↓ e Enter, "Nada com “x”" no vazio. Ctrl+K também abre.
- **Visão geral** (`GET groups/:id/overview?days=7|30|90`, permissão nova `panel.overview`):
  - Membros ativos (entraram nos últimos 30 dias, pedidos aguardando), **Treinos ontem** e **Ativos em 7 dias** (só o dono, que tem `insights.read`), Assentos PRO (dono).
  - Cartões Ativação pendente (convites por e-mail sem aceite, não revogados e no prazo), Novos esta semana (por convite ou código / pela página, de `GroupMembership.joinVia`, gravado a partir de agora; quem entrou antes conta em `viaUnknown`, "sem origem", e a soma fecha) e Entraram e ainda não registraram.
  - Gráfico Atividade dos membros (dono): treinos registrados e pessoas que treinaram por dia no fuso da comunidade, os 7, 30 ou 90 dias até ontem, séries ligáveis; cada dia é de dois lados como os indicadores (quem treinou e quem não treinou entre os membros com opt-in): só sai com 5 ou mais de cada lado, senão fica em branco, e sem nenhum dia publicável o gráfico fica oculto.
  - Tabela com abas Precisa de você (pedidos, denúncias, check-ins para revisar), Desafios (em andamento e começando) e Últimos envios (planos que **eu** mandei), colunas escolhidas pela pessoa.
  - Retenção e Comportamento (os `InsightsCard` de antes) ficam embaixo, em "Relatório", até a #400.
- **Comunicado:** limite de avisos por semana por comunidade (`ANNOUNCEMENT_PUSH_WEEKLY_LIMIT`, padrão 3; vale para push e e-mail juntos, travado com `pg_advisory_xact_lock`). Cada disparo com aviso fica em `AnnouncementDispatch` (comunidade, comunicado em SetNull, hora real em que saiu, canais): apagar o post ou o comunicado não devolve a vaga. A vaga só é reivindicada depois de saber quem recebe, e só se houver alguém (quem desligou `ANNOUNCEMENTS` não conta). Passou do limite: sai no mural sem push nem e-mail, e a API devolve `pushSkipped` (o editor avisa antes, "Limite de 3 avisos por semana atingido"). Erro no aviso depois de o post sair vira log, não 500 (o cliente tentaria de novo e duplicaria o post). Contas de entrega por comunicado: notificações mandadas (`pushSent`, celular e navegador), entregues no celular pelo recibo do Expo (`pushDelivered`, via `PushTicket.announcementId`; o navegador não tem recibo) e e-mails (`emailSent`), na lista "Enviados" da tela de Comunicados. `GET …/announcements/settings` e `/recent`.
- **Isolamento:** tudo pelo `groupId` da URL com `requireContentRole`; a busca nunca devolve membro, tela ou plano de outra comunidade, e o membro comum recebe 403. O token de descadastro só muda a própria pessoa. Coberto em `panel.integration.spec.ts`, `announcement-delivery.integration.spec.ts` e no bloco #398 do `user-isolation.spec.ts`.
- **Desvios de propósito:**
  - **"Visitas hoje" e a série Visitas do gráfico** não existem: não há check-in da recepção ainda (#404). No lugar, "Treinos ontem" (o dia de hoje não sai enquanto anda) e a série "Pessoas que treinaram".
  - **"Ativos em 7 dias" conta só treino**, não "treino ou refeição" como na prancha: a `AGGREGATION_POLICY` §6 não agrega refeições. O percentual é sobre quem compartilha estatísticas (`statsOptIn`), não sobre todos os membros.
  - "Comunicados e enquetes" continua item próprio do menu (decisão da #394: o profissional comunica e não modera).
  - Sem métrica de abertura do comunicado (precisaria do app avisar; a prancha não mostra).
  - O subtítulo do membro na busca é o papel ("membro", "pedido para entrar"), não o plano dele.
  - "Enviar para alunos" (botão do topo do menu na prancha) depende da Pn-18; ficou fora.
  - Os cartões levam a telas que existem: "Entraram e ainda não registraram" e "Ativação pendente" abrem Convites até a tela de Ativação pendente existir.
- **Passada visual** (web 1440 e 390, escuro e claro, contra Pn-01, Pn-01b, Pn2-00b e Pn2-00c; prints em `~/.cache/fatia-vis/398/cmp-*.png`):
  - Corrigido: o gráfico mostrava dias com 0 ou poucas pessoas (inferência individual) e agora segue a regra de dois lados; com o painel lateral aberto o menu fica só nos ícones (sem mudar a preferência salva; "Abrir menu" fecha o painel), a busca do topo vira só o ícone e a tabela fica com Item, Tipo e Status (Pn-01b); "Buscar membro ou tela" não quebra linha; Tipo e Status em etiquetas; "Publicar como" e "Quando" com rótulo visível; data da prévia da tela bloqueada em minúsculas (pt-BR).
  - Conferido: o painel lateral empurra a página e não cobre botão; no celular ocupa a tela acima da barra de abas com Cancelar/Publicar visíveis; sem texto escuro no modo escuro; busca com resultados e "Nada com" iguais às pranchas; `/descadastro` com link inválido.
  - A comunidade demo tem 6 pessoas com opt-in, então os indicadores e o gráfico aparecem como "Oculto"/"—" no dev; é a regra, não defeito.
  - Nada foi publicado na passada (contagens do banco de dev iguais antes e depois); o e-mail ficou desligado no dev.
- **Falta:** o app (painel no celular é a #414).

#402 (branch `redesign/402-ficha-pessoa`; migrations `20261119300000_member_file` e `20261119300100_access_log_group`; nenhuma env nova; nenhuma tool nova no MCP: aceitar e recusar plano já existem no MCP (`list_plan_offers` e afins), e `list_workout_plans` não mudou):

- **Decisões (orquestrador):**
  - **Anotações da equipe** (`MemberNote`): a pessoa vê. A caixa diz "O aluno vê estas anotações"; `visibleToSubject = true` sempre; no app (Comunidade → Sobre, celular e PWA) é só leitura e só aparece com alguma anotação. Sem etiquetas. Editar e apagar: quem escreveu ou o dono. Saem quando a pessoa deixa a comunidade (na mesma transação de `encerrar`), entram no export LGPD (`memberNotes`) e na `DATA_RETENTION.md`.
  - **Ordem dos planos:** a equipe dá a ordem inicial na ficha (`PlanOffer.position`, copiada para `WorkoutPlan.position` no aceite); a pessoa reordena no app (Treino → Planos → Ordenar). Depois que ela reordena (`User.plansOrderedAt`), a ordem da ficha não mexe mais na lista dela, e a ficha avisa isso.
  - **Resumo por IA** é a #411.
  - **Agenda:** só treinos planejados (`PlannedSession` de plano mandado por esta comunidade). Eventos com "Vou" entram com o modelo novo da #397; sem grade de aulas.
  - **Visitas** são a #390.
- **Ficha** (`/org/<id>/members/<membershipId>`; Membros leva à ficha de todo membro ativo para dono e profissional):
  - `GET groups/:id/members/:membershipId/file` e `/agenda?from&to` (até 42 dias). Permissões novas `member.file`, `member.plans` e `member.note` (dono e profissional), em `permissions.ts` e `PERMISSIONS.md`.
  - Abas Resumo, Planos, Treino, Alimentação, Fotos das refeições, Corpo e avaliações, Hábitos e metas e Agenda. Aba de categoria que ela não compartilha tem cadeado e o estado "Ana não compartilha…". Planos e agenda planejada aparecem sempre (são da equipe); "feito/não feito" e pesagens só com Treino/Corpo liberados.
  - Resumo: o que ela compartilha com quem olha, planos ativos, a semana (treinos x meta, média de 7 dias e dias com proteína, peso em 60 dias; só das categorias liberadas), próximos 7 dias, anotações e os 10 últimos acessos à ficha (inclusive negados).
  - **Dado de saúde** só pelo `assertReadable` (uma leitura por categoria, ação `get_member_file`/`get_member_agenda`), então cada abertura entra em "Quem olhou seus dados".
  - **Tudo fica no histórico (revisão):** abrir a ficha grava uma linha `open_member_file` sem categoria ("Helena abriu sua ficha"), e cada categoria que a ficha tenta mostrar (Treino, Alimentação e Corpo no resumo; Treino e Corpo na agenda) passa pela porta única: a trancada vira tentativa negada. A trilha guarda a comunidade (`ProfessionalAccessLog.groupId`, da associação lida); o histórico da ficha lista só a comunidade dela, e linha antiga sem comunidade fica fora. Em Comunidade → Sobre, a linha antiga ainda entra pelo vínculo.
  - **Agenda sem Treino liberado:** título e dias da versão aceita que a equipe mandou, nunca o nome nem os dias remarcados da cópia dela.
  - **Planos:** mandar treino da biblioteca (Sem datas / Com calendário, recado), etiquetas "na comunidade" e "já com a Ana", subir/descer, apagar com "Avisar a Ana" e "Terminar hoje" (apaga as sessões futuras e deixa em Terminados). Apagar tira a cópia dela; o que ela registrou fica no histórico. Pedido pendente vira `SUPERSEDED`. Alimentação aparece só leitura.
- **Isolamento:** `membershipId` precisa ser da comunidade da URL e estar ativo (senão 404); oferta, modelo e anotação são amarrados à comunidade e à pessoa. Coberto em `member-file.integration.spec.ts` e no bloco #402 do `user-isolation.spec.ts`.
- **Desvios de propósito:**
  - A ordem da pessoa é `GET/PUT workout/plans/order`, não `users/me/plans/order`: fica junto das rotas de plano.
  - Não há tabela nova de "plano mandado" com `kind`: o treino reaproveita `PlanOffer`/`PlanOfferVersion` (#379), com campos novos (`position`, `sourceTemplateId`, `endedAt`, `removedAt`), e a alimentação continua no `NutritionPlan` (#376).
  - Sem rascunho, duplicar, editar a cópia, "Criar para a Ana" e mandar dieta: dependem dos editores.
- **Passada visual** (web 1440 e 390, escuro e claro, e app no emulador, contra Pn-05, Pn-05p, Pn-05q, Pn-05s, Pn-05d, Cm-04 e Al-T6; prints em `~/.cache/fatia-vis/402/cmp-*.png`):
  - Corrigido: no celular o nome da pessoa ficava espremido ao lado de "Adicionar plano" (o botão agora desce para a linha de baixo); a tabela de planos tinha 640 px fixos e escondia as ações em 390 (Quando e Andamento somem no celular, e Quando vai sob o nome); o formulário "Adicionar plano" no painel lateral não tinha respiro nem rolagem própria.
  - Acrescentado: "Ordenar" planos também no app web (o celular já tinha), mesma regra e a mesma chamada.
  - Conferido: o painel lateral empurra a página e não cobre "Adicionar plano"; o diálogo de apagar fica sobre a barra de abas no celular com os três botões visíveis; "Apagar" em `text-danger`; sem texto escuro no modo escuro; aba trancada com cadeado e o estado "Carla não compartilha Corpo".
  - Desvios de propósito: abas em fichas (o `Segmented` do produto) em vez da barra de abas lisa da prancha; o compartilhado no Resumo em etiquetas e não em lista; a semana da agenda sem altura mínima por dia; telefone, "Pedir avaliação", Visitas e "Criar para a Ana" ficam fora (ver Falta). O lado da pessoa foi conferido com o dono (nota de uma profissional sobre ele e os planos dele), porque a conta demo não é membro da Academia Demo.
  - Dados de demo criados para os prints (3 ofertas, 5 planos, 3 notas, linhas da trilha, ordem do Bruno) foram apagados; contagens iguais antes e depois.
- **Falta:**
  - #383: avaliações e "Pedir avaliação" (a aba Corpo mostra o espaço vazio).
  - #397: eventos com "Vou" na agenda.
  - #399: detalhe da sessão e recordes do mês na aba Treino.
  - #406/#407: editores, rascunho, duplicar, editar a cópia e mandar plano alimentar.
  - #404: equipe ("acompanhada por" vem só de quem tem acesso hoje).
  - #390: visitas.
  - #391: hábitos e os "Outros envios".
  - #411: resumo por IA.
  - O telefone para WhatsApp e "Substituir o atual" no envio.
  - Ordenar planos alimentares (`MealTemplate`).

#401 (branch `redesign/401-membros-convites`; migrations `20261119200000_invites_origin_activation` e `20261119200100_invite_link_issued_at`; env nova `INVITE_LINK_SECRET`; permissão nova `member.assign` (dono); nenhuma tool nova no MCP; dependência web nova `qrcode-generator`, JS puro):

- **Decisões (orquestrador):**
  - "Sem prazo" só vale para link e QR. O convite nominal por e-mail continua vencendo em 30 dias e vale uma vez; o texto de validade do `Ex-01` e as notas do painel mudam conforme o tipo (`inviteValidityText`, `inviteValidityNote`). A API recusa `noExpiry` com e-mail (400).
  - "Convites sem aceite": a lista nominal fica (quem foi convidado ainda não é membro); só os totais pequenos (menos de 5) somem.
  - Quem não aceitou em 2 dias entra em **Ativação pendente**; o convite por e-mail expira em 30 dias.
  - Importação de alunos por planilha ou sistema de gestão (#340, #322) fica fora do redesign.
- **Convite:** `GroupInvite` ganha nome (`label`, até 60 caracteres, só a equipe vê), origem (`InviteOrigin`: QR, Instagram, Site, Indicação, Lista de e-mails, Outra), `expiresAt` nulo (sem prazo), `sendCount`, `acceptedById`/`acceptedAt`, `declinedAt`, `accompaniedById` e `giveSeat`. Quem entra grava `GroupMembership.joinedViaInviteId` ("Entrou por") e, se o convite diz, `accompaniedById` (só se a pessoa ainda for profissional ou dono ativo) e o assento PRO (se houver vaga).
- **Link copiável depois:** o banco segue só com o hash do token. O token do link (sem e-mail) é `HMAC-SHA256(INVITE_LINK_SECRET, "invite-link:"+id)`, então a tela Convites mostra "Copiar" de novo. Sem o segredo, o link só aparece na criação, como antes. Em produção a API não sobe com segredo fraco.
- **Reenviar:** troca o token (o link do e-mail anterior deixa de valer), até 5 envios por convite e com intervalo de 10 min. Em lote: `POST groups/:id/invites/resend` (até 50). Renovar convite vencido: `POST …/invites/:id/renew` (409 se ainda vale). WhatsApp: `POST …/invites/:id/link` gera um link novo sem e-mail; a mensagem pronta abre num diálogo com Copiar e Abrir WhatsApp (copiar depois de um `await` é bloqueado pelo navegador). É a etapa 1 da #338: só mensagem, sem integração.
- **Recusa:** `POST invites/:token/decline`, só convite por e-mail e só pela conta daquele e-mail (os outros recebem 404). A tela de recusa é da #372/#416.
- **Ativação** (Convites e Ativação pendente) = 1º **treino** em até 48 h depois de entrar, só entre membros com `statsOptIn` e com a regra de dois lados (`binarySplit`) da #398. Refeição e peso não agregam (AGGREGATION_POLICY §6 e §7).
- **Telas:**
  - **Membros (Pn-04, 04b, 04c, 04d):** cartões; abas Todos, Aguardando, Sem acompanhamento e Saíram (`members?include=left`, só para a equipe), mais "Convite pendente", que leva à Ativação; filtro por nome e "Entrou por"; colunas escolhidas pela pessoa (no `localStorage`); 10 por página. O dono seleciona membros ativos e faz ações em massa (`POST groups/:id/members/bulk`: trocar responsável, dar e tirar assento; até 100 ids, tudo ou nada, com `GroupAuditLog`). A linha abre a pessoa no painel lateral: WhatsApp (só se ela autorizou, `whatsappOptIn`), "Acompanhada por" (`PUT …/members/:id/accompanied-by`), assento, papel, o que compartilha, "Ficha completa" e remover com confirmação. "Convidar" abre o painel de convite.
  - **Convites (Pn-06, 06b):** cartões (links ativos, sem aceite, entraram em 30 dias, ativaram em 48 h só em percentual), abas Todos, Links e E-mails, e tabela com origem, papel, usos, entraram ("menos de 5") e validade. Ações: Copiar, Reenviar e Revogar. O painel "Novo link"/"Convidar por e-mail" tem origem e nome, limite de usos, validade (7 dias, 30 dias ou sem prazo), papel, "Acompanhado por" (o profissional só pode pôr a si mesmo) e "Dar assento PRO" (só o dono). O link criado sai com QR (SVG, preto no branco, também no tema escuro), "Baixar QR" e WhatsApp. O código de entrada da recepção (#393) continua embaixo.
  - **Ativação pendente (Pn-22, 22b, 22c, 22d):** item novo em Pessoas no menu, que leva o contador de convites sem aceite. Mostra os cartões, filtro por origem com contagem, busca por e-mail, 10 por página no servidor e seleção com "Reenviar selecionados". Cada linha tem Reenviar ou Renovar, WhatsApp e Revogar. Sem nenhum pendente, aparece "Todos os convites foram aceitos"; com totais pequenos, o aviso de que eles ficam ocultos e a lista continua. Os cartões "Ativação pendente" e "Entraram e ainda não registraram" da visão geral passam a abrir esta tela.
- **LGPD:** o export ganha `invitesReceived` (aceitos pela pessoa ou ainda com o e-mail dela) e `panelActions` (o `GroupAuditLog` dela). Excluir a conta revoga os convites abertos que ela criou e apaga o e-mail dela de todos os convites. O expurgo de e-mail de 30 dias também conta do aceite e da recusa (DATA_RETENTION).
- **Isolamento:** todo id do corpo ou da query (convites do reenvio, membros do lote, acompanhante) fica amarrado ao `groupId` da URL. Um id de fora dá 404, e o lote inteiro é recusado. As rotas de lote, renovar, link e recusa usam `UserThrottlerGuard`. Coberto no bloco #401 do `user-isolation.spec.ts` e em `invite-activation.integration.spec.ts`.
- **Desvios de propósito:**
  - A lista de Ativação pendente mostra o **e-mail**, não o nome: o convite não tem nome.
  - "Última visita" (Membros) depende do check-in da recepção (#404); a coluna não existe.
  - "Administrador" e "Recepção" em "Entra como" dependem da #404.
  - "Enviar" em massa (Pn-18) e "Pedir avaliação" (#383/#402) ficaram fora.
  - As mudanças no painel da pessoa valem na hora, com aviso, sem "Salvar alterações": menos passos, e tudo se desfaz no mesmo lugar.
  - "Copiar link geral" copia o primeiro link ativo com origem. Sem nenhum, o botão não aparece e "Convidar" cria um.
- **Revisão adversarial (correções):**
  - **Reenviar, reenviar em lote e renovar** são um `updateMany` condicional (teto de 5 envios, 10 minutos desde o último, ainda válido; no renovar, `expiresAt <= agora`). O token é gerado antes, e o e-mail só sai se o update pegou o convite (`count === 1`). Reenvios ao mesmo tempo mandam um e-mail só. `POST …/invites/:id/resend` e `PUT …/accompanied-by` ganharam `UserThrottlerGuard`.
  - **"Ativaram em 48 h" sai só no cartão, só o percentual.** A linha de cada convite mostra só quantos entraram (mínimo de 5): com a ativação por convite, a diferença entre o cartão e as linhas isolava quem entrou por um convite pequeno. O cartão e o "Entraram e sem 1º registro" da Ativação pendente usam a mesma população: membros com opt-in que entraram entre 30 dias e 48 h atrás, por qualquer caminho.
  - **Convite de equipe** (papel diferente de membro) não fica sem prazo nem sem limite de usos e vale no máximo 30 dias. Na tela, as opções "Sem prazo" e "Sem limite" somem. **Convite por e-mail vale sempre 30 dias** (o prazo pedido é ignorado).
  - **Tetos por e-mail:** no máximo 5 envios para o mesmo e-mail na comunidade em 30 dias, somando convites revogados e recriados. Quem recusou não recebe convite novo por 30 dias. O convite individual recusa e-mail com convite aberto, como o lote. O lote ganhou os motivos "recusou há menos de 30 dias" e "já recebeu 5 convites em 30 dias". As mensagens não sugerem mais "revogue e convide de novo".
  - **Lote de membros e trilha no mesmo `$transaction`.** Os assentos (lote e aceite com "Dar assento") são dados sob uma trava por pool (`pg_advisory_xact_lock`), então lotes e aceites simultâneos não passam da conta. O `targetCount` da trilha é o que mudou de fato.
  - **Contador do menu** (`pendingInvites`) = o filtro da Ativação pendente sem os recusados: convidado há 2 dias ou mais, recortado pelo papel (`activationPendingWhere`).
  - **Código de entrada** recusa acompanhante, assento e "sem prazo" (400). **Acompanhante** só para quem é membro (sozinho ou em lote, 400).
  - **Aceite:** o update filtra `declinedAt: null` (recusa entre a leitura e a gravação não deixa entrar). O assento que falha vira log, e a pessoa entra mesmo assim.
  - **WhatsApp:** com o segredo, o link sem e-mail deriva do id e da hora em que saiu (`GroupInvite.linkIssuedAt`). Em 10 minutos, volta o mesmo link, sem invalidar o que a equipe acabou de mandar. O botão avisa que um link novo invalida o anterior, e o diálogo diz se o link é novo ou o mesmo. Reenviar e renovar zeram essa data.
  - **Exclusão de conta** também revoga os convites abertos que a pessoa criou.
  - **Segredos em produção:** um bloco repetido é recusado, e `INVITE_LINK_SECRET` igual a `EMAIL_UNSUBSCRIBE_SECRET` também.
  - **Recusados na Ativação pendente (decisão do orquestrador):** a lista continua mostrando quem recusou, com o status "recusou" e sem Reenviar nem WhatsApp, para a equipe saber e não insistir. Só o contador do menu deixa os recusados de fora.
  - **App:** no formulário do link, papel de equipe começa com 1 uso e 30 dias, sem "sem limite" (campo vazio volta para 1); membro segue com vazio = sem limite e 7 dias (`link-invite-form.ts`).
  - **Tipos:** `InvitePreview.expiresAt` passou a ser `string | null`.
  - **Testes novos:** concorrência no reenvio, na renovação e nos assentos (lote e aceite); `url` nulo para link revogado ou vencido; link HMAC revogado recusado no aceite e na prévia (`invite-review.integration.spec.ts`).
- **Passada visual** (web 1440 e 390, escuro e claro, contra Pn-04, 04b, 04c, 04d, Pn-06, 06b, Pn-22, 22b, 22c, 22d e Ex-01; app contra o formulário da Pn-04c; prints em `~/.cache/fatia-vis/401/cmp-*.png`):
  - Corrigido:
    - "Acompanha" (Membros) mostra o nome em etiqueta e "Ninguém" em destaque (`text-warning`) para membro sem acompanhamento, como na Pn-04. A equipe segue com "—".
    - Convites e Ativação pendente em 390 px: o título não espreme mais o subtítulo ao lado dos botões, as ações da linha empilham e o status da Ativação vai para baixo do e-mail. Nada sai da tela.
    - Ativação pendente vazia só diz "Todos os convites foram aceitos" quando não há convite sem aceite. Com convites de menos de 2 dias, diz "Nenhum convite parado há 2 dias".
    - App: o campo do link ganhou o rótulo "Limite de usos" (o "1" do convite de equipe ficava sem contexto).
  - Conferido:
    - O painel lateral (pessoa, convite, link com QR) empurra a página e não cobre botão. No celular ocupa a tela com Cancelar/Criar visíveis.
    - O lote aparece na barra verde.
    - Não há texto escuro no modo escuro: Revogar e "expirou" usam `text-danger`.
    - O e-mail Ex-01 sai igual à prancha, em fonte do sistema e com o topo sem degradê (cliente de e-mail).
  - Desvios que ficam:
    - A Ativação pendente lista do convite mais antigo para o mais novo (quem espera há mais tempo primeiro); a prancha vai do mais novo.
    - "Status" de Membros é texto, sem o ponto colorido da prancha.
    - "Copiar" na linha do link e "Copiar link geral" só aparecem com `INVITE_LINK_SECRET`, que o dev não tem.
- **Falta (dependências):** aceitar o convite na web redesenhada (#416) e a recusa no Onb-E1 (#372; a API já existe). Assentos em massa seguem a regra atual até a #403. Os papéis novos de equipe ficam para a #404.

#399 (branch `redesign/399-para-revisar`; migration `20261119400000_review_queue`; nenhuma env nova; nenhuma tool nova no MCP: `get_workout_session` passa a trazer `feedback`, o comentário da equipe, só leitura):

- **Decisões (orquestrador):**
  - **Sem chat no Fatia** (#306 e a etapa 2 da #338): a conversa é no WhatsApp, pelo link `wa.me` com texto pronto. [ADR 048](./ADR/048-sem-chat-entre-equipe-e-aluno.md), que entra nos não-objetivos do PRD e tira do THREAT_MODEL o vetor "mensagem entre contas" (vetor 22 descreve o que ficou). #306 já estava fechada como não planejada; ganhou o comentário com a ADR.
  - **Comentário por sessão** (#303): reação 💪🔥👏❤️ e/ou até 500 caracteres (`SessionFeedback`), um por pessoa da equipe, sessão e comunidade, editável por quem escreveu. Comentário **por exercício** fica como melhoria futura.
  - **O aluno não responde no app**: vê "Da sua equipe" no histórico do treino (web e app, só leitura) e recebe o aviso "Helena comentou seu treino"; a resposta vai pelo WhatsApp.
- **Para revisar** (`/org/<id>/review`, Pn-02; permissão nova `panel.review`, dono e profissional, em `permissions.ts` e `PERMISSIONS.md`; item "Para revisar" no grupo Acompanhar do menu):
  - `GET groups/:id/review`: os últimos 7 dias dos membros ativos **com vínculo com quem olha** — treino concluído e meta concluída (cada um pelo `assertReadable`, ação `list_review_queue`; só os escopos que o vínculo tem, para não encher a trilha de negadas) e plano mandado por esta comunidade que foi aceito ou recusado (sem escopo: é resposta à oferta).
  - Abas Para revisar · N e Revisados · N pelo "Visto" de cada um (`ReviewSeen`, `POST review/:kind/:refId/seen`); comentar a sessão também marca visto ("depois de comentar, sai da fila"). Filtros Tudo, Treinos, Respostas e planos; vazio "Nada aqui com este filtro.". Colunas Membro, Tipo, O que aconteceu, Compartilha, com "Ver sessão" (treino) ou "Abrir ficha" e o WhatsApp quando a pessoa autorizou.
  - Sem contador no menu: exigiria ler dado de saúde a cada tela.
- **Em risco** (aba da mesma tela, também em `/org/<id>/review/at-risk`; `GET groups/:id/at-risk`):
  - Só quem tem vínculo com quem olha. Para cada um, o último registro de Treino, Alimentação, Corpo e Hábitos que ele libera (`assertReadable`, `list_at_risk`), em dias no fuso da comunidade; sem registro nenhum, conta da entrada. Sinais: "parado" (nada há N dias), "sumiu" (2× o limite), "sem treino" (registra outras coisas, mas não treina) e "não começou". "Chamar no WhatsApp" com texto pronto.
  - O limite (3 a 60 dias, padrão 7, `Group.riskDays`) é do dono (`PATCH at-risk/settings` com `group.update`); o profissional vê "Entra na lista depois de N dias sem registrar.".
  - **Aviso diário** opcional, por pessoa (`PUT at-risk/digest`, `GroupMembership.riskDigest`): a partir das 9 h no fuso da comunidade, um push "N alunos precisam de atenção." contando as mesmas linhas que ela vê; uma vez por dia (`riskDigestOn` reivindicado com `updateMany`).
  - **Privacidade:** não há agregado novo. A lista nominal é o que o vínculo já libera (o vínculo é o consentimento, e toda leitura fica na trilha); por isso não depende do `statsOptIn`. Os números das abas e do aviso contam só linhas que a pessoa já vê pelo nome, então nada se infere por diferença e o `binarySplit` não se aplica.
- **Sessão feita** (`/org/<id>/review/sessions/<sessionId>`, Pn-35 e Pn-35b; `GET review/sessions/:id` e `POST …/feedback`): duração, séries, volume com a comparação, "Como foi" (check-in), exercícios com melhor série e recorde, nota da pessoa, reações e comentário com "Enviar ao aluno", "enviado à Ana", "Ficha da Ana" e WhatsApp. Sem Treino liberado: só "Ana não compartilha Treino" e o texto da prancha. Comentar exige `WORKOUT`.
- **Dados e LGPD:** `SessionFeedback` e `ReviewSeen` saem quando a pessoa deixa a comunidade (mesma transação de `endMembership`, ex-`encerrar`), com a sessão, a comunidade e a conta; autor apagado vira nulo. Entram no export (`sessionFeedback` recebido, `sessionFeedbackWritten`, `reviewSeen`) e na `DATA_RETENTION.md`.
- **Isolamento:** sessão, meta e oferta precisam ser de membro ativo do grupo da URL (senão 404, igual a inexistente); o "Visto" resolve o titular pelo id e confere a membership no mesmo grupo. Coberto em `review.integration.spec.ts` e no bloco #399 do `user-isolation.spec.ts`.
- **Correções da revisão adversarial:**
  - **Comentário por comunidade (F1):** a chave única é (sessão, autor, comunidade), na própria migration `20261119400000` (não tinha ido para produção). Reagir em B nunca move nem troca o comentário de A; "comentado" na fila e o anterior do envio são lidos só na comunidade da URL. O aluno pode ter um comentário de cada comunidade.
  - **Corrida e aviso (F2, F3):** ler o anterior e gravar correm numa transação sob `pg_advisory_xact_lock` por (sessão, autor, comunidade), sem `include` no upsert (o nome do autor vem numa leitura à parte); quatro envios simultâneos dão um comentário e um aviso. O aviso sai pelo resultado da transação, só no primeiro envio e quando o texto aparece pela primeira vez; editar o texto ou trocar a reação não avisa.
  - **O comentário é do aluno (F4):** fica mesmo depois que o autor sai da comunidade (sem nome se apagar a conta); sai quando o aluno sai.
  - **"Visto" órfão (F5):** apagar a sessão ou a meta (e o Desfazer da IA que as apaga) apaga o `ReviewSeen` delas na mesma transação.
  - **Toque no aviso diário (F6):** o aviso leva a `/org/<id>/review/at-risk`, caminho sem `?` que o `notificationTarget` e o service worker aceitam (o filtro não foi alargado). No app, que ainda não tem a tela (#414), o toque em `/org/<id>/review…` cai no painel da comunidade (`mobilePushTarget`).
  - **Aba sem tela no app (F7):** "Para revisar" sai das abas do painel no celular até a #414 (`mobilePanelSections`); um teste confere que toda aba exibida tem arquivo de rota.
  - **Limite do comentário (F8):** contado por code point na API, no DTO e na tela (contador `n/500`), como o `char_length` do CHECK.
  - **Limite do em risco (F9):** as opções vão de 3 a 60 e sempre incluem o valor atual.
  - **Tela (F10):** a fila e o Em risco carregam e erram cada um na sua aba; tocar na reação atual tira a reação; Pn-35b diz "Só a pessoa pode ligar".
  - **Em risco:** associação antiga sem `joinedAt` conta da criação dela ("não começou"); no aviso diário, a falha de uma pessoa vira log e não para as outras.
  - **Resposta a plano sem vínculo:** mantida, coerente com a ficha da #402 (a resposta é à oferta da comunidade, não dado de saúde); o `PERMISSIONS.md` explica.
  - Cobertas em `review-fixes.integration.spec.ts` (API), `review-queue-fixes.test.ts` (api-client), nos testes das telas (web) e em `panel-sections.test.ts` e `push-target.test.ts` (app). O teste antigo do aviso diário dependia da hora do dia e foi corrigido.
- **Passada visual** (web 1440 e 390, escuro e claro, e app no emulador, contra Pn-02, Pn-35, Pn-35b e Al-T11; prints em `~/.cache/fatia-vis/399/cmp-*.png`):
  - Corrigido com teste: a rota `/review/at-risk` aparecia na migalha como "Para revisar › Detalhe" e agora diz "Em risco" (e o título do mapa de rotas também); treino sem série dizia "0 séries" na fila.
  - Corrigido no visual: no celular a fila e o Em risco viraram cartões (nome e ações em cima, o que aconteceu embaixo, sem cabeçalho), em vez de quatro colunas espremidas com nome cortado; a sessão feita ficou em duas colunas no computador, com "Reação e comentário" ao lado, como na prancha, e "Enviar ao aluno" sempre à vista; o nome do exercício quebra linha em vez de cortar; a etiqueta "não começou" não quebra; "Visto" ficou discreto, como na prancha, e a ação principal da linha é a de abrir.
  - Conferido: abas e filtros, Revisados, filtro vazio "Nada aqui com este filtro.", Em risco pela aba e pela rota própria, comentário e reação enviados pela tela ("enviado à Carla", a sessão foi para Revisados), Pn-35b com o texto neutro, contador `n/500`; nada de texto escuro no modo escuro; nenhum menu cobre botão. No app, o cartão "Da sua equipe" no fim do histórico do treino, acima de "Repetir", e o painel da comunidade sem as abas "Para revisar" e "Ativação pendente".
  - Desvios de propósito: Pn-35b não mostra o nome do plano nem a data da sessão (a prancha mostra): sem Treino liberado, a equipe não vê dado do treino. Sem "+% vs sessão anterior" quando não há sessão anterior comparável. As abas da fila seguem o tamanho do resto do painel (#398), menores que as da prancha.
  - Dados de demo para os prints (uma sessão da Carla com séries e check-in, uma do Bruno com comentário para o app, os comentários e as linhas da trilha geradas) foram apagados; contagens iguais antes e depois (`demo-rows.txt`).
- **Desvios de propósito:**
  - Filtros Avaliações, Alimentação e Desafios da prancha não aparecem: ainda não há o que mostrar neles.
  - Check-ins sinalizados de desafio não entram na fila: já vivem em Desafios, com contador próprio.
- **Falta:**
  - #391: questionários na fila.
  - #383: avaliações.
  - #390: visitas.
  - "Saiu do desafio" (a linha do participante é apagada ao sair), sinais de alimentação e "programa terminando".
  - Comentário por exercício (#303) e resposta do aluno no app (fora pela ADR 048).
  - WhatsApp pela Cloud API (#338 etapa 2, fora pela ADR 048).
  - O app do painel (#414).

#400 (branch `redesign/400-relatorio`; migration `20261119500000_month_report`; nenhuma env nova (o e-mail usa `EMAIL_UNSUBSCRIBE_SECRET` e `WEB_ORIGIN`, que já existem); nenhuma permissão nova; nenhuma tool nova no MCP; nenhuma dependência nova; sem ADR):

- **Decisões (orquestrador):**
  - **A base de todo número é quem aceitou entrar nas estatísticas** (`statsOptIn`): "76 de 97 que aceitaram entrar nas estatísticas". Só treino agrega (AGGREGATION_POLICY §6), com o opt-in também no denominador (§7).
  - **Uma regra de risco só:** `Group.riskDays` (#399). O "sem treino há N+ dias" do relatório e do e-mail usa ela.
  - **Visitas (#390) e avaliações (#383) ficam fora por inteiro:** sem cartão vazio e sem "em breve". Entram com as issues delas.
  - **PDF no cliente:** "Baixar PDF" chama `window.print()`, e um `@media print` em `globals.css` deixa só o relatório no papel. Sem dependência e sem rota de PDF.
  - **Fora:** o campo de cancelamentos manuais (#316). O add-on de insights (#293) vai para a #403 ou para a história de produção.
  - **Meta da equipe:** `Group.weeklySessionsGoal` (opcional, de 1 a 100.000), que o dono edita na própria tela (`PATCH report/settings`, `group.update`).
  - **Mínimo de 5 em toda célula**, inclusive em origem e desafio. A taxa de ativação só aparece com 5 ou mais de cada lado (`binarySplit`). Nenhum nome, nenhum dado de saúde. O uso de IA não entrou.
  - **Só o dono** vê o relatório e as origens (`insights.read`). Os outros papéis ficam para a #404.
- **Relatório do mês** (`/org/<id>/report`, Pn-03; `GET groups/:id/report?month=YYYY-MM`; item "Relatório" no grupo Acompanhar do menu):
  - **Mês:** só mês fechado. O padrão é o mês anterior, e dá para escolher até 12 meses para trás; o mês corrente é 400. Os dias são contados no fuso da comunidade. O mês fechado é calculado uma vez e servido de um retrato (`MonthReportSnapshot`); nome, meta e a lista de meses são lidos na hora.
  - **Cartões:**
    - Membros ativos: % e quantos, "N de M que aceitaram…", com a variação em pontos.
    - Sessões de treino: total e por membro ativo, com a variação em %.
    - Dias com treino por membro ativo.
    - Voltaram após 14 dias.
    - Sem treino há N+ dias.
    - Planos enviados: aceitos, recusados e sem resposta.
    - Treinos revisados: em até 1 dia e a mediana em horas, pelo 1º comentário ou "Visto" da #399.
  - **Gráficos** (no padrão SVG da #398; `linePaths` saiu da visão geral para `components/org/chart-paths.ts`):
    - Sessões por semana: blocos que começam nos dias 1, 8, 15, 22 e 29, com a média, a linha da meta e "N de M semanas na meta".
    - Membros ativos ao longo do mês, acumulado por semana.
  - **Desafios:** a tabela "Desafios do mês · ninguém aparece com nome" (participantes, terminaram ou "em andamento", revisados e anulados) e a frase de quanto mais registra quem participa de algum desafio.
  - **Origem dos convites:** um bloco resumido de 30 dias, com "Abrir".
  - **E-mail mensal e meta:** fica fora da impressão.
  - **Na visão geral:** a seção de Retenção e Comportamento ganhou o atalho "Relatório do mês".
- **Origem dos convites** (`/org/<id>/origins`, Pn-25; `GET groups/:id/invites/origins?days=7|30`; item no grupo Pessoas, depois de Ativação pendente):
  - **Quem conta:** quem entrou por um convite desta comunidade que tem origem ou nome. A janela são os dias completos até ontem.
  - **Ativação:** o 1º treino em até 48 h. Só conta quando a janela de 48 h já fechou.
  - **Agrupamento:** as linhas são por origem, nome e tipo (QR, link, lista, e-mail, código).
  - **Supressão:**
    - Linhas com menos de 5 pessoas somam numa "Outras origens" sem rótulo; se a soma também tem menos de 5, saem de tudo, inclusive do total.
    - Nos 30 dias, número que isolaria alguém pela diferença com os 7 dias não sai.
    - A taxa total exige que o resto das linhas sem taxa tenha 5 ou mais de cada lado. Assim nada se descobre por diferença.
  - **Tela:** cartões, tabela, o rodapé da prancha e o vazio "Ainda sem dados".
  - "Criar link com nome" abre Convites com `?novo=link`, que já abre o painel do link novo.
- **E-mail mensal** (Ex-02, `ReportEmailService`, passe a cada 30 min):
  - **Quando:** no 1º dia útil do mês (segunda a sexta, fora feriado nacional e Sexta-feira Santa, em `business-day.ts`), a partir das 8 h no fuso da comunidade, sai o relatório do mês que acabou. Com o servidor fora, sai até o 3º dia útil; depois, o mês é pulado.
  - **No deploy:** a migration grava em todas as comunidades que já existem o mês anterior ao deploy, então o 1º e-mail é o do mês do deploy, no 1º dia útil seguinte (nada sai no meio do mês). `reportEmailEnabled` continua ligado por padrão (recomendação; o usuário pode pedir o contrário).
  - **Para quem:** sempre o dono, mais quem da equipe ele marcou (`GroupMembership.reportEmail`, `PUT report/recipients/:membershipId`, só profissional e criador da mesma comunidade).
  - **Liga e desliga:** `Group.reportEmailEnabled`.
  - **Uma vez por comunidade e mês, com lease:** o envio é reivindicado em `Group.reportEmailClaimedAt` (`updateMany` condicional, lease de 15 min) e `reportEmailMonth` só é gravado depois do envio. Três passes simultâneos mandam um só; se o envio falha, o lease é solto e o passe seguinte tenta. Se o processo cai no meio, o lease vence e pode haver um envio repetido (raro).
  - **Erro numa comunidade** (fuso inválido, banco) vira log e não para as outras.
  - **Comunidade criada no mês corrente:** não recebe.
  - **Sem SMTP ou sem segredo:** nada sai e nada é reivindicado.
  - **Descadastro:** o mesmo mecanismo da #398, com token HMAC de propósito `report` (`User.reportEmailOptOutAt`), `List-Unsubscribe` e um clique.
    - O token de comunicado não desliga o relatório, e o do relatório não desliga o comunicado.
    - A página `/descadastro` mostra o texto de cada um pelo `kind` que a API devolve.
    - Correção no caminho: o `kind` da resposta sobrescrevia o `kind: 'ok'` do resultado na web, e agora vira `topic`.
- **Dados e LGPD:** os campos novos entram no export (`reportEmailOptOutAt`, `membership.reportEmail`) e na `DATA_RETENTION.md`. O retrato do mês fechado (`MonthReportSnapshot`) é só agregado, sem id de pessoa, e sai com a comunidade (cascata). `reportEmail` e `riskDigest` (#399) recomeçam desligados quando a pessoa volta ou troca de papel.
- **Isolamento:** tudo pelo `groupId` da URL. O destinatário é amarrado à comunidade da URL (`updateMany` com `groupId`; id de fora dá 404). O token de descadastro só muda a própria pessoa. Coberto em `report.integration.spec.ts`, `report-email.integration.spec.ts` e no bloco #400 do `user-isolation.spec.ts`: o dono de A não lê o relatório, as origens nem as configurações de B (404); a profissional de B recebe 403 no relatório de B; a pessoa da equipe de B não é marcada pela URL de A. A mutação que tira o `groupId` do destinatário deixa o teste vermelho.
- **Celular:** o app não tem o painel (#414). `report` e `origins` saem das abas em `mobilePanelSections`.
- **Desvios de propósito:**
  - "Dias com o app aberto" (Pn-03) virou **"Dias com treino"**: o app não registra aberturas, e §6 só deixa agregar treino.
  - O "sem registro" do e-mail conta só treino.
  - Feriados são só os nacionais.
  - O e-mail usa a cor padrão da marca (#ff7a1a): a comunidade ainda não tem cor própria.
  - Só mês fechado: sai o "novembro (até ontem)" do seletor.
  - O primeiro cálculo de um mês antigo usa os membros ativos daquele momento (registrado em AGGREGATION_POLICY).
  - Pn-25c mostra cada origem pequena com o nome e "amostra pequena demais para mostrar"; aqui elas viram uma "Outras origens" sem rótulo (ou somem). A privacidade vence: a linha "Convite da Ana" com uma pessoa só diria que a Ana aceitou entrar nas estatísticas. O rodapé diz isso.
  - Nos 30 dias, um rótulo pode sair com "—" quando a diferença para os 7 dias isolaria alguém.
  - Origens têm só 7 e 30 dias (sem 90): a ativação em 48 h precisa da janela fechada.
- **Correções da revisão adversarial** (cobertas em `report-review.integration.spec.ts` e nos testes das telas):
  - **Semana por diferença (bloqueador):** total menos as semanas visíveis devolvia a semana de uma pessoa. Supressão complementar no eixo das semanas (a menor semana visível some junto; se não fecha, total, por ativo, variação e média não saem).
  - **Mês corrente (bloqueador):** o total de um dia menos o do anterior era o dia de uma pessoa. O relatório só abre mês fechado.
  - **Saída de membro:** recalcular o mês depois que alguém saía revelava os treinos dele. Retrato do mês fechado, gravado uma vez com segurança sob concorrência.
  - **Origens:** a linha de uma pessoa só revelava o opt-in dela ("Outras origens"); 30 − 7 dias isolava a ativação de uma pessoa (os 30 dias não saem nesse caso).
  - **E-mail:** no deploy, outubro sairia em 19/11 para todas as comunidades (migration grava o mês anterior; limite até o 3º dia útil); falha no envio perdia o mês (lease); erro de uma comunidade travava as outras (try por comunidade).
  - **Marca de destinatário** sobrevivia a sair, voltar ou trocar de papel; o aviso diário da #399 tinha o mesmo padrão. As duas zeram.
  - **Ativos por dia:** a diferença entre dois dias isolava a 1ª vez de alguém; agora é por semana. As diferenças que sobram (entre semanas, "sem treino" menos quem nunca treinou) são contagens de pessoas e estão em "O que não está protegido".
- **Passada visual (2026-11-19):** prints em `~/.cache/fatia-vis/400/cmp-<prancha>.<tema>.png` (prancha | web 1440 | web 390, escuro e claro) para Pn-03, Pn-25, Pn-25b, Pn-25c e Ex-02 (e-mail renderizado pelo `reportEmail`), e `cmp-PDF.png` com a impressão do "Baixar PDF". Dados mínimos por SQL no banco de dev, apagados no fim (contagens antes e depois em `demo-rows.txt`). Corrigido:
  - O "Baixar PDF" no tema escuro saía com texto claro no papel branco. A impressão usa os tokens do tema claro.
  - "Revisados" mostrava "0 · 0 anulados"; sem anulação sai só o número.
  - Origens no celular: a tabela de 5 colunas cortava a taxa em 390. Vira uma lista de cartões (nome, tipo, "N entraram · N ativaram", taxa); a tabela fica do `sm` para cima.
  - Origens: tipo em etiqueta contornada e a taxa com barra, como na Pn-25.
  - Pn-25b: o rodapé de privacidade só aparece com números (some no estado vazio).
  - Gráficos: média de sessões e membros ativos em número grande, "+12 no mês" em selo, área sob a linha e o eixo do tempo (começo, meio e fim). A nota da célula suprimida dizia "Dias"; a série é por semana.
  - Conferido: o menu não cobre botões (no 390 o fim da página passa da barra de baixo); nada de texto escuro no escuro; a impressão esconde menu, seletor e ajustes.
  - Desvios que ficam: 7 cartões em vez de 8 (visitas e avaliações, ver acima); selos de variação neutros como na #398; sem 90 dias nas origens; no e-mail, "sem treino há 7+ dias" no lugar de "sem registro".
- **Falta:**
  - Os cartões de visitas (#390) e avaliações (#383).
  - Os outros papéis vendo o relatório (#404).
  - O add-on de insights (#293 → #403).
  - Cancelamentos manuais (#316).

## Etapa 9: Painel: conta e conteúdo (`mergeado`, PRs #458, #460, #461, #462, #465 e #466)

| Issue | Título                                         | Estado          | Superfícies                            |
| ----- | ---------------------------------------------- | --------------- | -------------------------------------- |
| #404  | Painel: equipe, papéis e permissões            | mergeado (#458) | api, db, api-client, web, mobile, docs |
| #403  | Painel: assentos, faturas, programas e ofertas | mergeado (#460) | api, db, api-client, web, mobile, docs |
| #405  | Painel: biblioteca e enviar para alunos        | mergeado (#461) | api, db, api-client, web, mobile, docs |
| #406  | Painel: editor de plano de treino              | mergeado (#462) | api, db, api-client, web, docs         |
| #407  | Painel: editor de alimentação                  | mergeado (#465) | api, db, api-client, web, mobile, docs |
| #408  | Painel: dicas e catálogo de exercícios         | mergeado (#466) | api, db, api-client, web, mobile, docs |

#404 (branch `redesign/404-equipe-papeis`; migration `20261120100000_team_roles`; nenhuma env nova; nenhuma tool nova no MCP; sem ADR nova, segue a 043):

- **Decisões (orquestrador):**
  - A **recepção nunca vê dado de aluno**: só nome, situação e (com a #390) check-in. Barrado no servidor: a lista de membros devolve à recepção só `membershipId`, nome, papel, situação e entrada; ela não tem `member.file`, `member.plans`, `panel.review` nem recebe vínculo.
  - **Especialidade é campo do `PROFESSIONAL`** (`GroupMembership.specialty`: personal, nutricionista, fisioterapeuta, outra) e recorta as categorias do vínculo (ADR 043, #313): nutricionista só Alimentação, Metas, Corpo e Fotos das refeições.
  - **Admin convida, remove e troca papel**, mas não vê assentos nem faturas (#403), não passa a posse, não apaga e não dá `ADMIN`. Só o dono.
  - **Só o dono dá papel que recebe vínculo** (profissional e criador), por convite, link, aprovação ou troca de papel (`member.grant_reader`, ADR 043: quem define a equipe é o dono). O admin dá só membro e recepção. Sem isso, o admin criava um convite de profissional para uma conta dele e lia os alunos (revisão adversarial). O que é obrigatório compartilhar também é só do dono (`group.sharing`).
  - **A fila de check-ins dos desafios ignora "profissionais veem só quem acompanham"**: segue a ADR 044, e o desafio é da comunidade, não de um aluno acompanhado.
  - **"Distribuir alunos"** é a ação em massa "Trocar responsável" de Membros (#401). O botão Distribuir da Equipe abre Membros filtrado por quem a pessoa acompanha (`?responsavel=`).
  - A tabela de permissões segue a prancha; no ambíguo, o mais restritivo (abaixo).
  - A #403 depende desta: `billing.*` fica só com o dono, pronto para ela.
- **Ordem de autoridade:** ADR 043 > prancha Pn-19 > o mais restritivo. Desvios da tabela da prancha:
  - **Admin não vê dado de aluno** (a prancha marca ✓ em "Ver dados compartilhados"): ADR 043 diz que admin nunca recebe vínculo.
  - **Criador continua recebendo vínculo e cuidando de desafios** (prancha marca —): ADR 026/043 o mantêm na equipe que recebe.
  - **Criador deixa de moderar o mural** (antes `content.moderate` era dono e criador): a prancha tira, e é o mais restritivo.
  - Linhas **"Conversar com alunos"** e **"Pedir e registrar avaliações"** saem da tabela: não há chat entre equipe e aluno (ADR 048) e avaliação é a #383.
  - **Comunicado** (`announcement.publish`): dono, admin, profissional e recepção; o criador não (como na #394).
  - Mudar o relatório do mês (meta, e-mail, destinatário) exige `group.update` **e** `insights.read`: o admin não mexe num relatório que não vê.
  - **Histórico da equipe** (quem mudou papel, especialidade, responsável e "profissionais veem") só o dono vê.
  - A troca de papel continua em `PATCH /groups/:groupId/members/:membershipId` (rota existente).
- **API:** `GroupRole` ganhou `ADMIN` e `RECEPTION`; `Group.proSeeOnlyAssigned` ("Profissionais veem só quem acompanham"); `GroupMembership.panelSeenAt` ("último acesso", carimbado pelos contadores do menu, no máximo a cada 5 minutos). Matriz em `permissions.ts` com `STAFF_ROLES` (a equipe toda), `TEAM_ROLES` (quem recebe vínculo), `rolesGrantableBy` e `canManageMember` (admin não mexe em admin nem no dono, não dá admin). Rotas novas: `GET groups/:id/staff` (`member.role`), `GET groups/:id/permissions` (`group.read`, a tabela calculada da matriz) e `PATCH groups/:id/members/:membershipId/specialty` (`member.role`; recorta os vínculos na mesma transação). `GET /groups` devolve `actions`, `specialty` e `proSeeOnlyAssigned` de quem pergunta. Toda troca de papel zera `reportEmail` e `riskDigest` e grava `members.role` no `GroupAuditLog`; especialidade grava `members.specialty`, responsável `members.accompany`. A porta de leitura confere especialidade e "só quem acompanham" a cada leitura; lista, ficha, Para revisar e Em risco seguem o mesmo filtro. O export LGPD leva a especialidade e quem acompanha a pessoa.
- **Correções da revisão adversarial** (cobertas em `team-review.integration.spec.ts`, contra Postgres real):
  - **Vínculo ressuscitado (bloqueador):** trocar a especialidade lia os vínculos fora da transação e recriava sem condição; se o aluno revogasse no meio, o vínculo voltava. Agora cada vínculo é revogado e recriado num só comando (a linha nova só nasce se a revogação casou no commit). O leque inverso só cria vínculo se o membro continua ativo e com o mesmo consentimento lido; o consentimento da comunidade, só para quem ainda é da equipe que recebe e com a especialidade lida.
  - **Especialidade que sobrevivia:** zera ao sair, ao voltar e ao virar dono (com linha `members.specialty` na trilha), e o leque inverso de toda entrada na equipe passa a especialidade. `CHECK` no banco: só profissional tem especialidade (na própria migration `20261120100000`).
  - **Admin abrindo dado de aluno** por conta alternativa: ver decisão acima.
  - **Convite de equipe órfão:** quem sai, ou troca para um papel que não daria mais aquele, leva junto os convites e links de papel de equipe pendentes que criou; o de membro fica.
  - **Limite do em risco:** exige `panel.review` ou `insights.read` além de `group.update` (o admin não mexe).
  - **Trilha:** aprovar com papel de equipe (`members.approve`), os dois lados da posse (`members.role`) e o "só quem acompanham" na mesma transação da mudança. Passar a posse também desliga `reportEmail` e `riskDigest` dos dois lados.
  - **Desbanir** segue o limite do banir: o admin não desfaz o banimento de outro admin.
- **Cliente e telas:** `groupCan(grupo, ação)` (com `ROLE_ACTIONS`, espelho conferido contra `docs/PERMISSIONS.md`) troca os `role === 'OWNER'` do painel. Tela nova **Equipe e permissões** (web, em Pessoas): equipe por papel com busca ("Ninguém da equipe com esse nome."), pessoa escolhida com último acesso, papel (o dono: "O dono não muda de papel aqui..."), especialidade, quantos acompanha e Distribuir; tabela "O que cada papel pode fazer" vinda da API; "Profissionais veem"; "Convidar para a equipe" (Convites com papel de equipe, `?novo=equipe`); histórico só do dono. Membros, painel da pessoa, Convites, Configurações, Agente e Exercícios seguem a ação do papel. Admin e recepção abrem o painel; o menu de cada papel sai de `panelSections`. No app, a seção Equipe fica fora das abas (`mobilePanelSections`, entra com a #414); Membros e Convites seguem as mesmas ações.
- **Fora (vai para outras issues):**
  - Check-in e a tela da recepção (Pn-20, #390). Recusar pedido de entrada continua com dono e admin (`member.remove`); a recepção só aprova.
  - Consentimento por papel na entrada (#372) e o "Ver como membro" com faixa.
  - Atividade da equipe no painel (quem fez o quê por dia) e a seção Equipe no celular (#414).
- **Passada visual (2026-11-20, só web):** prints em `~/.cache/fatia-vis/404/cmp-<tela>.<tema>.png` (prancha | web 1440 | web 390, escuro e claro): Pn-19 com a pessoa escolhida (nutricionista e recepção), a tabela de permissões e o histórico vistos pelo dono; Pn-19 e Membros vistos por um admin e por uma recepção (a recepção vê o aviso "Só o dono e o admin cuidam da equipe" e Membros só com nome e situação); Configurações pelo admin (sem passar a posse, apagar nem o que é obrigatório compartilhar). Dados mínimos por SQL no banco de dev (admin, recepção e nutricionista na comunidade do Bruno; o usuário demo de observador), apagados no fim (contagens antes e depois em `demo-rows.txt`). Corrigido:
  - **Selo do papel** com a cor da prancha (dono, admin, profissional, criador, recepção), com os selos do DS.
  - **Celular:** tocar alguém da equipe rola até o painel da pessoa, que fica abaixo da lista (antes nada parecia mudar).
  - **Tabela no celular:** a coluna "Ação" fica fixa e quebra linha ao rolar de lado; antes só Dono e meia coluna de Admin apareciam, sem rótulo ao rolar.
  - **Histórico:** especialidade nova sai "pôs Renata como nutricionista", e a que some "tirou a especialidade de X (era personal)", em vez de "de — para".
  - Conferido: o menu de baixo e o treino em andamento não cobrem botões (o fim da página rola acima deles) e não há texto escuro no escuro. A prancha marca o "Convidar para a equipe" na barra do topo; na web ele fica no cabeçalho da página, porque a barra do topo é a do painel (#398). O "N" no canto é o indicador do Next em dev.

#403 (branch `redesign/403-assentos-faturas`; migration `20261120300000_programs_and_offers`; envs novas `OFFERS_SALES_ENABLED` e `OFFERS_PLATFORM_FEE_PERCENT`; nenhuma tool nova no MCP, o `get_me` ganha o campo `pro`; sem ADR nova, segue a 025):

- **Decisões (orquestrador):**
  - **Preço do assento R$ 14,90 por mês** (o do código, `BILLING_SEAT_MONTHLY_CENTS`); a prancha Ex-04 com R$ 9,90 estava desatualizada.
  - **A carência conta do `graceEndsAt`** (`pool.graceDaysLeft`, no fuso do provedor), não do número da prancha.
  - **Falta de pagamento só pausa a IA hospedada**; registro e histórico nunca somem. Nenhum membro é avisado da fatura da academia: o Ex-04 vai só ao dono.
  - **Nomes:** "Programa" para assentos com período (Pn-07) e para planos com datas por aluno (Pn-30, Conteúdo › Programas); "Ofertas" para o que se vende (Pn-37, Comunidade › Ofertas), que pode ligar um programa.
  - **`ALL_MEMBERS`, cobrança por aluno ativo e Lite ficam adiados** (#288, #289, #290); ADR 025 vale.
  - **Venda pelo Asaas desligada por flag** (`OFFERS_SALES_ENABLED=false`): o painel monta, publica e copia o link; o checkout público é da #421. Taxa da plataforma em `OFFERS_PLATFORM_FEE_PERCENT` (0 até decidir).
  - **Pagamento é o `paymentUrl` do Asaas**, sem guardar dado de cartão; o cartão "Pagamento" diz "pelo Asaas" (a prancha mostra "cartão final 4821", que o Fatia não guarda).
  - **O app nunca vende fora da loja:** Ofertas não existe no app; Programas (Pn-30) entra com o painel no celular (#414).
- **API:** `GroupProgram` (turma ou desafio, assentos, primeiro e último dia, valor = assentos × preço por mês começado de 31 dias, cobrança avulsa `group-program:<id>`); `GroupSeatAssignment.programId/startsAt/endsAt` (assentos de programa à parte do pool; os índices únicos parciais separam os dois). O direito lê a janela do programa sem job, independente do fim e do cancelamento do pool, e mostra `paidBy = PROGRAM` com o nome e o fim; cobrança estornada, contestada ou apagada encerra o PRO (programa "cancelado" no painel). Desafio: quem entra ganha o assento até acabarem, quem sai devolve (`syncChallenge`, com trava por programa). Overview dos assentos com `graceDaysLeft`, `nextInvoice`, `overdueInvoice` e `programs`; fatura com `seats` e `proRataDays`, e o tipo `PROGRAM`. E-mail Ex-04 no `BillingReminderJob` (só ao dono, uma vez por fatura, valor real). `GET groups/:id/plan-programs` (`member.file`, Pn-30): os planos com começo e fim por aluno; status e progresso **só pela porta de leitura** com Treino liberado para quem olha (cada leitura na trilha); sem isso, "enviado". Plano de calendário que termina entra em Para revisar (`PLAN_ENDED`, com o id da versão que terminou: o bloco seguinte na mesma oferta volta à fila). Ofertas: `groups/:id/offers` (listar `billing.read`; criar, editar, publicar, encerrar, duplicar e reenviar link `billing.manage`), slug único por comunidade, link `<WEB_ORIGIN>/<slug da comunidade>/<slug>`; compras (`GroupOfferPurchase`) ligadas ao webhook por `providerPaymentId` (pago, falhou, estornado; idempotente). Export LGPD leva as compras de oferta e o período e o programa de cada assento. `get_me` traz `pro` (origem e fim, sem fatura nem preço; a descrição da tool não mudou, para não mexer na linha de base da superfície).
- **Cliente e telas:** `seats-panel.ts` (cartões, faixa da vencida, linhas de fatura e programa, ajuste com o proporcional, preço do programa), `plan-programs.ts` (Pn-30) e `community-offers.ts` (Pn-37). Web: **Assentos** redesenhada (quatro cartões, faixa "Fatura de novembro vencida · faltam N dias" com "Pagar agora" no Asaas, faturas, Programas com "Novo programa" e "Ajustar assentos" no painel lateral, quem usa); **Programas** (abas com contagem, busca, tabela por aluno, fases do bloco, nota do Treino) e **Ofertas** (Ativas, Rascunhos, Encerradas; vendas e receita com a taxa, o que a pessoa recebe, página de venda com "Copiar link", pagamento que falhou com "Reenviar link de pagamento", nova oferta e editar no painel lateral, encerrar com confirmação, "Duplicar para janeiro"). Menu: Conteúdo › Programas (dono e profissional), Comunidade › Ofertas (dono); ⌘K acha as duas. No app, as duas ficam fora das abas e a fatura de programa aparece como "Programa".
- **Isolamento:** todo id do corpo amarrado à comunidade da URL: membros da turma (ativos, da comunidade), desafio, programa e modelo de plano da oferta, oferta e compra do reenvio (de outra comunidade dá 404). Coberto em `programs.integration.spec.ts`, `offers.integration.spec.ts` e `plan-programs.integration.spec.ts`; o webhook em `offer-purchase-webhook.integration.spec.ts`.
- **Fora (vai para outras issues):**
  - Checkout público da oferta, cupom, conta depois do pagamento, recebíveis, reembolso na tela, mensagem pós-compra e nota fiscal (#421).
  - Editar a turma de um programa depois de criado e cancelar um programa.
  - "Etiquetas" do Pn-30 vêm só do nível do modelo de onde o plano saiu; não há etiqueta livre.
  - "Cartão final 4821" e a forma de pagamento do Asaas no cartão "Pagamento".
  - **"Ativaram em 48 h" das Ofertas (Pn-37) fica para a #421**, diferença intencional: ler refeições e treinos de quem comprou pede o consentimento do comprador, que só a conta da compra traz. A tela mostra só vendas e receita.
  - **LGPD das compras de oferta (#421):** compra com `userId` nulo (quem pagou sem conta) e a anonimização de nome e e-mail do comprador quando a conta some ou ele pede ficam para a #421; hoje a compra sem conta só sai no export de quem tem a conta ligada.
  - `ALL_MEMBERS`, cobrança por aluno ativo e Lite (#288, #289, #290).
- **Revisão do PR #460 (corrigido, com teste vermelho antes):** programa pago perdia o PRO quando o pool cancelado acabava; criar programa com os assentos cancelados agora é 409; quem saía do desafio segurava o assento do programa; programa estornado continuava PRO; cobrança do programa ficava órfã no Asaas se gravar falhasse (`cancelCharge`); ofertas liam refeições e treinos do comprador; o "visto" do `PLAN_ENDED` grudava na oferta.
- **Passada visual (2026-11-20, só web):** prints em `~/.cache/fatia-vis/403/web/` (web 1440 e 390, escuro e claro) contra Pn-07, Pn-07v, Pn-30, Pn-37 e Pn-37b, com "Ajustar assentos", "Novo programa" e "Nova oferta" abertos no painel lateral. Dados mínimos por SQL no banco de dev (pool com 20 assentos e faturas, dois programas, seis planos com e sem datas, três ofertas com compras pagas e que falharam; a vencida trocando o status do pool), apagados no fim (contagens antes e depois em `demo-rows.txt`). Corrigido:
  - No celular o botão do cabeçalho espremia o título e a descrição numa coluna estreita: o cabeçalho das três telas empilha abaixo de `sm`.
  - A linha de baixo dos cartões de número cortava com reticências ("vence 5 d…", "depois da taxa…"): agora quebra a linha.
  - Com o painel lateral aberto, a receita da oferta virava "R$ 2.6…": os três números da oferta vão para a linha de baixo quando não cabem.
  - Linhas das tabelas e descrição da oferta mais compactas, como na prancha.
  - Fica como está, de propósito: "Novo programa" no lugar de "Ver programas" (criar fica na própria tela), "Quem usa" abaixo das faturas, a faixa "A venda ainda não está ligada" (flag) e a receita "depois da taxa" em vez de "repasse em 2 dias úteis".

#405 (branch `redesign/405-biblioteca-enviar`; migration `20261120400000_plan_library_send`; nenhuma env nova; nenhuma tool nova no MCP, `changeNote` aparece na saída das tools de oferta; sem ADR nova, segue a 014 e a 045):

- **Decisões (orquestrador, a recomendação da própria issue):**
  - **A oferta individual é o `PlanOffer` da #379** (com `PlanOfferVersion`): nada de tabela nova. Reenviar o mesmo modelo, do mesmo autor, a quem já tem vira versão nova com "o que mudou" (`changeNote`); a pendente vira `SUPERSEDED` e a aceita segue em uso até a pessoa aceitar a nova.
  - **Plano alimentar vai pelo `NutritionPlan`** (ADR 045, #376): o modelo da biblioteca vira um plano com uma opção por refeição; precisa de metas e de alimentos do catálogo (senão 400 com o motivo), refeição sem tipo vira lanche. `NutritionPlan.sourceTemplateId` e `changeNote` novos.
  - **Hábito, questionário e recomendação** ficam à vista e desligados ("Chega junto com..."): o modelo deles nasce com a #390/#391, reaproveitando o tipo da oferta.
  - **"Sem progresso" mostra só o estado**, nunca o motivo.
  - **Rotas em `groups/:groupId/sends`**: `groups/:id/offers` já é das Ofertas vendidas (#403).
  - **Rascunho** é `GroupPlanTemplate.draft` (`CHECK`: rascunho não está publicado); "Na comunidade" é o `publishedAt`. Rascunho não publica nem se envia. Plano novo não nasce rascunho: o botão virou "Criar plano" e o rascunho é um interruptor na página do plano.
  - **"Anunciar no mural"**: `announce` no publicar (true força o post, false não posta, ausente segue o `autoPosts` da comunidade).
  - **"Com quem"** conta pessoas distintas com cópia (adotou, recebeu oferta não removida, salvou a refeição ou recebeu plano alimentar não cancelado antes do aceite); abaixo de 5, "menos de 5" (`REACH_MIN_CELL`).
  - **"Enviados recentemente"** mostra só os envios de quem olha; aceito e recusado são de quem enviou. Progresso só pela porta de leitura (Treino, ação `sends.progress`, na trilha da pessoa). Enviar não lê dado de saúde, então não grava `ProfessionalAccessLog`.
  - **"Depois do plano atual"** começa no dia seguinte ao fim mais distante entre as ofertas vivas na comunidade (fim do calendário ou `endDate` do flexível); sem plano, hoje, no fuso da pessoa. Plano flexível ganhou fim opcional (`PlanOfferVersion.endDate`).
  - **Descrição das tools do MCP não mudou** (a linha de base da superfície quebraria): `changeNote` só na saída.
- **API:** `PlanSendService` e `PlanSendController` (`GET groups/:id/sends/recipients`, `GET` e `POST groups/:id/sends`, `POST groups/:id/sends/:id/revoke`; `member.plans`, dono e profissional). Quem pode receber: membro ativo desta comunidade, dentro de "profissionais veem só quem acompanham", com vínculo ativo com quem envia. Um id ruim no lote barra o lote inteiro (404, nada enviado); todas as datas são conferidas antes de enviar a qualquer um. Cancelar: só o autor ou o dono, só o que não foi respondido (409 depois). Publicar e tirar da comunidade não apagam cópia de ninguém; voltar a rascunho com o plano publicado é 409. O export LGPD leva o `changeNote` das versões.
- **Isolamento:** coberto em `plan-send.integration.spec.ts`, `plan-library.integration.spec.ts` e no bloco "enviar para alunos pela biblioteca (#405)" de `user-isolation.spec.ts` (lote com alguém de outra comunidade não envia nada; o aluno B não lê, não aceita nem cancela a oferta do A; o aluno não lista os envios da equipe).
- **Cliente e telas:** `plan-library.ts` (biblioteca, "Com quem", filtros, tipos do envio, validação, prévia "Como chega", toast, linhas dos enviados). Web: **Planos e dicas** vira a biblioteca (Pn-08 e Pn-08d): abas Treino, Alimentação e Dicas com contagem, filtros Todos, Na comunidade, Só da equipe e Rascunhos, busca, autor, "Com quem", interruptor "Na comunidade" (ligar abre "Publicar na comunidade" com "Anunciar no mural", Pn-08c; desligar confirma antes) e "Enviar para…" no painel lateral (Pn-08b, com "já tem" e "O que mudou" para quem já tem). Página nova **Enviar para alunos** (Pn-18, Conteúdo › Enviar para alunos, dono e profissional): tipo, plano, para quem ("Todos que eu acompanho"), como segue (calendário ou flexível com fim), começa (hoje, depois do plano atual, escolher data), nota, "Como chega para Ana" e "Enviados recentemente" com estado, progresso e "Cancelar envio". O aluno vê o "o que mudou" na oferta de treino e no plano alimentar novo, na web e no app. No app, a seção Enviar fica fora das abas (entra com a #414).
- **Fora (vai para outras issues):**
  - Hábito, questionário e recomendação (#390, #391).
  - Começo e fim no plano alimentar (vale no aceite, como na #376).
  - O painel no celular (#414) e o envio pela ficha do aluno no app.
  - O grupo "Bloco hipertrofia" do Pn-08b (não há grupos de alunos).
  - Progresso só de treino; o plano alimentar mostra só o estado.
- **Revisão do PR #461 (corrigido, com teste vermelho antes, em `plan-send-review.integration.spec.ts`):**
  - **Versão nova sem buraco (I1):** "depois do plano atual" não conta a própria oferta que o reenvio vai versionar (a versão nova a substitui e começa hoje). E, em geral, aceitar uma versão de calendário que começa no futuro mantém a que está em uso (exercícios e agenda) até a véspera: o aceite grava só a agenda nova, do início dela em diante, e `PlanOfferService.settleScheduledVersions` (de hora em hora) troca os exercícios e substitui a anterior quando o dia chega. Até lá a oferta tem duas versões aceitas; `offerState` mostra a que já começou. O teste da #379 que aceitava a versão de amanhã foi ajustado a essa decisão.
  - **"Já tem" igual ao envio (I2):** os dois leem `resendTargetWhere` (este modelo, deste autor, nem apagada nem terminada). O mesmo modelo mandado por outro profissional é envio novo, sem "o que mudou" (a pessoa aparece "com plano"). Oferta recusada conta como "já tem": vira versão nova e guarda o recado.
  - **Plano alimentar por modelo (M1):** pela biblioteca, versão anterior, "o que mudou" e a substituição do pendente contam só o mesmo modelo do mesmo autor; modelo diferente é plano novo, não tira o pendente do outro e o aviso diz "enviou". O editor (#407) segue por autor.
  - **Corrida no plano alimentar (M2):** trava por pessoa (`pg_advisory_xact_lock`) antes de ler a última versão.
  - **Flexível sem fim (M3):** decisão: "depois do plano atual" fica desligado na tela para quem segue um flexível sem fim (`openEnded` em quem pode receber, com o aviso do porquê e a escolha voltando para "Hoje"), e a API responde 400 em vez de começar hoje calada.
  - **Lote atômico (M4):** treino e plano alimentar gravam o lote numa transação só (travas por pessoa em ordem de `userId`); os avisos saem depois do commit. Uma falha no meio não deixa ninguém com o plano.
- **Passada visual (2026-11-20, só web):** prints em `~/.cache/fatia-vis/405/web/` (web 1440 e 390, escuro e claro) contra Pn-08, Pn-08b, Pn-08c, Pn-08d e Pn-18 (`board/`), com o painel "Enviar" aberto, o diálogo de publicar, a aba Alimentação, a página Enviar com treino e com plano alimentar, e um envio de verdade para o Diego seguido da versão nova com "o que mudou". A API e a web da branch rodaram na worktree (portas 3105 e 3135) contra o banco de dev, com a migration aplicada; o envio e o aviso criados foram apagados (contagens antes e depois em `demo-rows.txt` e `after.txt`). Corrigido:
  - **Painel lateral:** o formulário não rolava e o botão Enviar ficava cortado; agora rola e os botões ficam fixos embaixo.
  - A situação na comunidade ("membros podem adotar", "só a equipe envia") foi para baixo do nome do plano, como na prancha, e as colunas não quebram linha com o painel aberto.
  - Fica como está, de propósito: quem "já tem" continua marcável (vira versão nova com "o que mudou"; a prancha o apaga), o rascunho mostra "Enviar para…" desligado em vez de sumir, "Novo plano" e afins no cabeçalho da página (a barra do topo é a do painel) e o plano escolhido numa lista suspensa em vez de cartões.

#406 (branch `redesign/406-editor-plano`; migration `20261120500000_workout_plan_editor`; nenhuma env nova; MCP: campos novos na configuração do exercício (`warmupBefore`, `loadPercent`, `cardioCalories`, `cardioInclinePercent`, `cardioZone`, `cardioPaceSecondsPerKm`, `cardioRpe`), sem tool nova; sem ADR nova, segue a 010, a 014 e a 043):

- **O que entrou:** retrato v2 do plano (sessões com nome, dia e itens: exercício ou circuito), documento do editor na biblioteca (`document`, `tags`, `schedule`, `startDate`/`endDate`), editor web do modelo (Pn-09..09d) e a edição da cópia de um aluno pela ficha (Pn-09e, `GET/PUT groups/:g/members/:m/plan-offers/:o/copy`). O retrato v1 continua lido (`upgradeV1`, guardando a `order` do autor).
- **Decisões adotadas (as recomendações da issue):**
  - **Uma sessão = um `WorkoutPlan`** na conta da pessoa (`sessionIndex`). A sessão que é só um circuito vira plano CIRCUIT; circuito dentro de sessão de força vira `WorkoutPlanCircuit`, com `circuitId` nos exercícios.
  - **Desvio da recomendação 3:** `@@unique([planId, exerciseId])` fica; repetir o mesmo exercício numa sessão vai para a #418. O editor recusa com "X aparece duas vezes na sessão B" e a busca marca "já está na sessão".
  - **Bi/tri-set** = circuito Rounds com 2 ou 3 exercícios.
  - **% 1RM aparece em kg para o aluno:** `loadPercent` × o melhor 1RM estimado (Epley), arredondado a 0,5 kg; sem histórico, "sem 1RM".
  - **Mudar o modelo da biblioteca não mexe nas cópias** já enviadas.
  - **Editar a cópia** = versão nova pelo fluxo de versão (substitui a pendente; a aceita continua em uso até a pessoa aceitar), com `changeNote` e quem editou (`authorId`, fora do export). Exige vínculo ativo, papel com `member.plans` e a porta de leitura de Treino; ler e salvar gravam o acesso (`open_plan_copy`, `edit_plan_copy`). Qualquer pessoa da equipe com vínculo ativo edita; aviso "<nome> ajustou seu treino" opcional. Nada do que a pessoa registrou é apagado; sessão tirada do plano é apagada se não tem registro, ou desligada se tem.
  - **Agenda:** "Datas" = cada sessão no seu dia da semana; "Flexível" = rodízio (a próxima depois da última feita). Remarcar vale para qualquer sessão. Período em `startDate`/`endDate` (texto YYYY-MM-DD).
  - Regras novas da configuração: meta CALORIES exige `cardioCalories`; uma intensidade só (zona, ritmo ou esforço); `loadPercent` só com PERCENT_1RM; campos de cardio só em exercício de cardio.
- **Revisão do PR #462 (corrigido, cada um com teste vermelho antes):**
  - **D1:** trocar a carga de % de 1RM para outra só com o `loadMode` (o app e o `update_plan_exercise` do MCP) dava 400. Agora a % guardada vira nula quando a carga deixa de ser % de 1RM; só é 400 mandar a % junto com outra carga.
  - **D2:** a versão aceita para começar no futuro espalhava a agenda pelos planos das sessões que ela tirou, e o settle só refazia a agenda quando entrava sessão. Agora só os planos que a versão mantém recebem datas, e o settle refaz a agenda de hoje em diante sempre que o conjunto de planos muda.
  - **D3:** o documento do editor pulava as regras de cardio do REST. Agora o retrato v2 confere item por item: meta por tempo, distância ou calorias exige o número, e só uma intensidade (zona, ritmo ou esforço).
  - **D4:** a versão nova casava sessão com plano pela posição; tirar ou reordenar sessões na cópia punha o conteúdo de B no plano de A (com o histórico de A). Agora cada sessão tem uma chave estável (`key` no retrato e no documento, gerada ao salvar e devolvida na leitura; `WorkoutPlan.sessionKey`), e só o plano sem chave (retrato antigo, v1 de uma sessão) casa pela posição. Duplicar uma sessão no editor cria sessão nova, sem a chave da original.
  - **P1:** duas pessoas da equipe salvando a mesma cópia: a segunda sobrescrevia a versão pendente da primeira sem aviso. Agora o PUT aceita `baseVersionId` e responde 409 se outra versão foi salva depois; a página manda a versão que abriu e mostra "Outra pessoa salvou esta cópia; recarregue", com o botão Recarregar.
  - **P2:** a lista de modelos do membro apontava o plano adotado para uma sessão qualquer; agora é o da sessão A.
  - **Fica como está, de propósito:** editar a cópia vale para qualquer pessoa da equipe com `member.plans` e a porta de leitura de Treino (vínculo ativo); tirar o plano da pessoa continua só para quem enviou ou o dono.
- **Fica para depois:** relógio de circuito dentro de uma sessão de força (#380/#418), o mesmo exercício duas vezes numa sessão (#418), mudar período e semanas na cópia (segue a última versão; os dias da semana mudam pelas sessões).
- **Passada visual (2026-11-20, só web):** prints em `~/.cache/fatia-vis/406/web/` (web 1440 e 390, escuro e claro) contra Pn-09, 09b, 09c, 09d e 09e (`board/`): editor do modelo, opções do exercício, circuito AMRAP com Prancha, cardio na esteira, plano novo, a cópia da Carla (com opções) e a ficha. API e web da branch na worktree (portas 3106 e 3136) contra o banco de dev, com a migration aplicada; o envio para a Carla, o aviso e o histórico de acesso criados foram apagados (`demo-rows.txt` = `after-cleanup.txt`; só a tabela nova `WorkoutPlanCircuit` passou a existir, vazia). Corrigido:
  - A tabela ganhou as colunas Séries, Repetições, Carga e Descanso digitáveis (no celular, só séries × repetições; o resto nas opções), e a lista de sessões, a letra da sessão.
  - Segmentados do tamanho do texto e opções em duas colunas (antes ocupavam a largura toda).
  - "Comunidade" foi para a faixa de dados do plano, como na prancha; a agenda ficou só Datas/Flexível ("Sem agenda" quebrava linha; sem escolha nenhuma = quem envia decide).
  - Na cópia, "Voltar à ficha" e "Ver original" foram para dentro do aviso "Editando a cópia".
  - Fica como está, de propósito (usabilidade acima da prancha): números digitáveis em vez de "−/+", subir/descer ao lado do arrastar, nome da sessão num campo (em vez de "Renomear"), o "Salvar na cópia" embaixo, com o aviso e "O que mudou" junto, em vez de no topo, e descanso em segundos em vez de mm:ss.

#407 (branch `redesign/407-editor-alimentacao`; migration `20261120600000_nutrition_plan_editor`, só aditiva; nenhuma env nova; MCP: sem tool nova nem descrição nova, `get_nutrition_plan` traz a hora da refeição (`time`) e `log_plan_meal` responde 400 para opção sem item; sem ADR nova, segue a 010, a 027 e a 045):

- **O que entrou:** retrato v2 do plano alimentar na biblioteca (metas alvo, "ajustar às metas de cada aluno", refeições com hora e opções, itens com chave e grupo de equivalentes, grupos com macro-chave), editor web do modelo (Pn-24, 24b) no lugar do formulário de faixas + refeições salvas, e a edição da cópia de um aluno pela ficha (Pn-24c, `GET/PUT groups/:g/members/:m/nutrition-plans/:p/copy`, lápis na seção Alimentação). O retrato v1 continua lido (`upgradeNutritionV1`, guardando as faixas exatas) e o modelo antigo abre no editor novo.
- **Decisões adotadas:**
  - **Gerar com IA: fora.** A ADR 045 proíbe a IA de gerar qualquer parte do plano (desvio da recomendação da issue); o editor diz "Só alimentos da TACO, sem sugestão da IA".
  - **Sem tabelas de grupo de equivalentes** (desvio da proposta de schema da issue): o plano guarda os grupos do editor em `NutritionPlan.equivalenceGroups` (JSON) e cada item segue com os equivalentes calculados do modelo da #376. Colunas novas: `NutritionPlanMeal.time`/`key`, `NutritionPlanItem.key`/`groupKey`, `NutritionPlan.editedById` (fora do export).
  - **Só alimento da base (TACO)**, nunca o próprio de alguém: a busca filtra e o servidor responde 404 no salvar.
  - **Metas alvo viram faixas** no envio: kcal ±5%, macros ±10%; a cópia volta a alvo pelo meio da faixa. "Dentro da meta" no editor = total a ±5% das kcal.
  - **Equivalentes:** a mesma quantidade do macro-chave do grupo (carboidrato, proteína, gordura ou kcal), arredondada a medida caseira quando cabe em ±10%, senão a 5 g. O painel marca o alimento fora de ±10% do primeiro.
  - **Ajustar às metas de cada aluno:** fator = meio da faixa de kcal da pessoa ÷ kcal do plano, entre 0,5 e 2, e só com a porta de leitura de Alimentação aberta para quem envia (grava `nutrition_plan_adjust` no histórico de acesso); sem a porta, vai como está.
  - **Grupo com menos de 2 alimentos e refeição sem item só avisam;** o aluno não vê o Trocar e lê "sem sugestão" (web e app), sem "Comi isso".
  - **Editar a cópia** = versão nova pelo fluxo de versão (como a #406): `baseVersionId` → 409 "Outra pessoa salvou esta cópia; recarregue", `changeNote`, aviso opcional. No aceite, as trocas e os "comi isso" de hoje em diante passam para a versão nova pela chave do item e da refeição; nada do que a pessoa registrou é apagado. Qualquer pessoa da equipe com vínculo ativo, `member.plans` e a porta de Alimentação edita; abrir e salvar gravam `open_nutrition_copy`/`edit_nutrition_copy`.
  - Até 8 refeições, 4 opções por refeição, 20 grupos, 8 alimentos por grupo.
- **Fica para depois:** receitas (#334), "Preencher com as minhas metas" (o formulário antigo tinha; o editor novo começa vazio), mudar a cópia de várias pessoas de uma vez.
- **Passada visual (2026-11-20, só web):** prints em `~/.cache/fatia-vis/407/web/` (1440 e 390, escuro e claro) contra Pn-24, 24b e 24c (`board/`): editor do modelo, item aberto com medida e grupo, grupo vazio, plano novo, a cópia da Carla e a ficha. API e web da branch na worktree (portas 3107 e 3137) contra o banco de dev, com a migration aplicada; o plano foi montado pelo editor, mandado para a Carla pelo "Enviar para…" e a cópia salva como v2. Tudo o que foi criado (modelo, as duas versões do plano, o aviso e 24 linhas do histórico de acesso) foi apagado: `before.txt` = `after-cleanup.txt`. Corrigido: a linha do item quebra em duas no celular (selo e kcal embaixo), a medida caseira cabe inteira e o subtítulo não encosta nos botões. Fica como está, de propósito (usabilidade acima da prancha): números digitáveis, medida e quantidade num painel do item, subir/descer em vez de arrastar, nome e hora da refeição em campos, "Salvar na cópia" embaixo, com o aviso e "O que mudou", e "Enviar para…" abrindo o mesmo formulário da biblioteca.

#408 (branch `redesign/408-dicas-catalogo`; migration `20261120700000_exercise_catalog_tips`, só aditiva; nenhuma env nova; MCP: sem tool nova, `get_exercise_details` e `explain_form` trazem os passos, os erros comuns e o "dá para fazer em casa" da academia em `community` (o `explain_form` só manda `community` quando há guia); sem ADR nova, segue a 010 e a 028):

- **O que entrou:** catálogo da equipe (Pn-11) com o catálogo geral e os da comunidade, busca, abas de músculo com contagem, equipamento, "Da casa", "Favoritos", grade ou lista (coluna Guia) e o guia da casa no painel lateral; editar exercício (Pn-11b) para qualquer exercício (o do catálogo geral ganha o guia por cima; o da comunidade muda também nome, grupo e equipamento), com padrão ao entrar num plano, Como fazer, erros comuns, "Dá para fazer em casa", favorito, Duplicar e "em N planos"; editor de dica (Pn-10) com categoria em segmentado, capa, barra de negrito/itálico/lista/link, contador "N de 600", fixar, publicar e anunciar no mural num "Salvar" só, e a prévia de como o membro vê. A busca do editor de plano (#406) passa a ser o catálogo da equipe: favoritos primeiro e o padrão da academia na linha nova. O membro vê os passos e os erros da casa no "Como fazer" (web e app).
- **Decisões adotadas:**
  - **Campos novos por academia no `GroupExerciseGuide`**, não no `Exercise`: o exercício do catálogo geral é de todo mundo. `steps`, `commonMistakes`, `homeFriendly`, `defaultSets`, `defaultReps`, `defaultRestSeconds`, `defaultLoadMode` (o modo de carga do plano no lugar de "carga em kg": a carga é sempre kg).
  - **Favorito da equipe** em tabela própria, `GroupExerciseFavorite (groupId, exerciseId)`; só `content.publish` marca, e o exercício tem que ser visível à comunidade (geral ou dela), senão 404.
  - **"Da casa" = "Dá para fazer em casa"** (o selo e o filtro da prancha), não "criado pela comunidade".
  - **Vídeo do exercício: uma regra só** (guia e editor são o mesmo campo): MP4/MOV, até 200 MB e até 60 s. O navegador confere a duração antes de subir; o servidor lê o `mvhd` (e o `mvex/mehd` do MP4 fragmentado) no confirm e descarta o que passa de 60 s; duração ilegível é recusada (revisão da #466). `MediaFile.durationMs` guarda a duração. A #351 segue aberta (player nativo, câmera, PiP).
  - **"Editar muda só os planos novos" vale para o padrão:** `WorkoutPlanExercise` aponta para o `Exercise` vivo e o padrão é copiado ao montar o plano. Vídeo, passos, erros e dica são sobreposição lida na hora: mudam para todo mundo (o vídeo antigo sai do bucket).
  - **"Em N planos"** = modelos da biblioteca da comunidade que levam o exercício + alunos distintos (membros ativos) com um plano que veio desta comunidade, por modelo ou oferta. O plano pessoal e o de outra comunidade não contam (revisão da #466). Abaixo de 5 alunos diz "menos de 5", e o zero diz o mesmo.
  - **Duplicar** cria uma variação da comunidade "(cópia N)" com o guia, sem vídeo nem fotos, sem `clonedFromId` (não herda o histórico de carga do original) e com o nome cortado para caber em 200.
  - **Dica:** categoria `RECOVERY` nova; `GENERAL` segue válida e só aparece no editor da dica que já é geral. Texto até 600 caracteres; a dica antiga mais longa continua salvando enquanto o texto não muda. "Anunciar no mural" como na #405 e só na primeira publicação; a resposta diz se o post saiu (`announced`) e só então a tela fala em post no mural; tirar do ar pelo "Salvar" pede confirmação.
  - **Quem edita:** `content.publish` (dono, admin, profissional, criador). A listagem antiga da API (só os guias) virou o catálogo; o painel do app pede `team=true` (criados pela comunidade ou com guia), filtrado no servidor e paginado até o fim.
  - O guia no painel lateral manda só o que mudou: abrir e salvar sem mexer não cria guia vazio.
- **Ponto aberto (revisão da #466, fora do escopo):** a URL pré-assinada do PUT continua valendo depois do confirm até expirar; dá para trocar os bytes de um vídeo já conferido. Fica para uma issue de mídia.
- **Fica para depois:** vários equipamentos e músculos por exercício (o editor escolhe um grupo e um equipamento; os músculos principais do catálogo geral só aparecem), fotos com rótulo início/meio/fim, a imagem na barra da dica (a capa é o campo próprio) e a miniatura do vídeo no cartão do catálogo.
- **Passada visual (2026-11-20, só web):** prints em `~/.cache/fatia-vis/408/web/` (1440 e 390, escuro e claro) contra Pn-10, Pn-11 (fechado e com o painel) e Pn-11b (`board/`). API e web da branch na worktree (portas 3108 e 3138) contra o banco de dev, com a migration aplicada; a estrela foi marcada e desmarcada pela grade e o filtro Favoritos conferido (`before.txt` = `after-cleanup.txt`; só a tabela nova `GroupExerciseFavorite` passou a existir, vazia). Corrigido: quadro grande do vídeo vazio no painel e no editor, grade em 2 colunas no celular e as categorias da dica rolando dentro do segmentado em 390. Fica como está, de propósito: "Novo exercício" no cabeçalho da página (a barra de cima tem as ações globais), números digitáveis no padrão do plano, descanso aceitando "90" ou "2:00", e o equipamento da academia no fim da página.

## Etapa 10: Painel: IA, configuração e celular (`mergeado`, PRs #469, #498, #499, #500, #503, #506, #509, #511 e #513)

**Ordem (orquestrador):** #410 → #413 → #412 → #372; depois a #391 e a #397 são puxadas da etapa 11 e entram antes de #409, #411 e #414, que dependem delas.

| Issue | Título                                       | Estado             | Superfícies                                           |
| ----- | -------------------------------------------- | ------------------ | ----------------------------------------------------- |
| #410  | Painel: páginas de boas-vindas da comunidade | mergeado (PR #469) | api, db, api-client, web, mobile, docs                |
| #413  | Painel: configurações                        | mergeado (PR #498) | api, db, api-client, web, mobile, docs                |
| #412  | Painel: demo                                 | mergeado (PR #499) | api, db, api-client, web, mobile, docs                |
| #372  | Onboarding da equipe                         | mergeado (PR #500) | api, db, api-client, web, mobile, docs                |
| #391  | Questionários (puxada da etapa 11)           | mergeado (PR #503) | api, db, MCP (3 tools), api-client, web, mobile, docs |
| #397  | Agenda (puxada da etapa 11)                  | mergeado (PR #506) | api, db, MCP, agente, api-client, web, mobile, docs   |
| #409  | Painel: automações                           | mergeado (PR #509) | api, db, api-client, web, docs                        |
| #411  | Painel: assistente da equipe                 | mergeado (PR #513) | api, db, agente, api-client, web, docs                |
| #414  | Painel no celular                            | mergeado (PR #511) | api, db, MCP, api-client, mobile, docs                |

#410 (branch `redesign/410-boas-vindas`; migration `20261121100000_group_welcome_pages`, só aditiva; nenhuma env nova; MCP: nada muda, a administração da comunidade fica fora do MCP e o aluno não ganha tool; sem ADR nova, segue a 010 e a 026):

- **O que entrou:** tabela `GroupWelcomePage` (até 3 por comunidade, na ordem) e, em `Group`, `welcomePublishedAt` e `welcomeShowOnJoin`. Rotas `GET/PUT /groups/:groupId/welcome` (editor) e `GET /groups/:groupId/welcome/pages` (o membro, só o publicado, com os nomes da equipe); o `GET /groups/invites/:token` traz `welcome`. Editor no painel web (Pn-23, 23b, 23c) com abas das páginas, tipo, título, texto com contador, aviso de saúde, "Mostrar a equipe", "Mostrar ao entrar", prévia no celular, "Ver como aluno" e "Ver o padrão". Etapa nova `community` no onboarding do convite (web e app, Onb-02b), entre as boas-vindas do Fatia e o compartilhar, com "Pular". Rever em Comunidade → Sobre (web e app). Item "Boas-vindas" em Comunidade no menu e na busca ⌘K.
- **Decisões adotadas (recomendações da issue):**
  - **Texto até 300 caracteres por página** (mantido, como a issue recomenda), contados como o aluno vê (grafemas via `Intl.Segmenter`: emoji com tom de pele, família e bandeira contam 1, na API e no contador do cliente); título até 80. O CHECK do banco virou teto de segurança em pontos de código (texto 2000, título 600) e a API recusa acima dele com 400. Texto puro: só "- " no começo da linha vira item de lista, nada de HTML; o servidor normaliza `\r\n` e tira espaços das pontas.
  - **Tabela própria, não JSON em `Group`:** o limite de 3, a ordem e os tamanhos ficam no banco (CHECK) e no service. Apagar a comunidade apaga as páginas (cascade); o export LGPD do aluno não muda (a página é da comunidade e não coleta nada).
  - **Tipo capa ou simples** (`COVER | PLAIN`, como a issue). Os três tipos da prancha (Capa, Lista, Texto) viram: capa com a marca ou simples; "- " faz lista em qualquer tipo; e a chave "Mostrar a equipe nesta página" (`showTeam`) faz a página da equipe (Bruno, Helena e Marina). O ícone da página simples segue o conteúdo: equipe, lista ou texto.
  - **Publicar vale para o conjunto** (`Group.welcomePublishedAt`), não por página: "Publicar" e "Voltar para rascunho" no topo, como a prancha. Salvar com as páginas publicadas atualiza o que o aluno vê; republicar mantém a data da primeira publicação. Publicar sem página dá 400; apagar todas volta ao padrão do Fatia e despublica.
  - **"Mostrar ao entrar" desligado:** as páginas publicadas ficam só em Sobre; o convite não as traz.
  - **Quem edita:** `content.publish` (dono, admin, profissional, criador; "papéis que editam conteúdo", como a issue pede). Sem ação nova na matriz. A recepção e o membro recebem 403; quem é de fora, 404.
  - **Só pelo convite:** a etapa aparece no onboarding de quem chega por convite com páginas. Quem entra pelo código ou já tem conta relê em Sobre.
  - **A equipe da página** é a que recebe o consentimento (`TEAM_ROLES`: dono, profissional, criador), só nome e papel.
- **Verificado:** api 4275 testes (jest, banco descartável), web 1280, api-client 1312, mobile 614, lint e typecheck. Passada visual na web (1440 e 390, claro e escuro), lado a lado com Pn-23, 23b, 23c e Onb-02b: corrigidos o fundo do status (pílula com contorno, como a prancha) e o "Rever as boas-vindas" do Sobre, que no celular agora abre em tela cheia sem o menu aparecendo embaixo. Prints em `~/.cache/fatia-vis/410/`. App: não conferido em imagem (sem emulador na hora); coberto pelos testes de lógica e pelo typecheck. O onboarding web do convite também não foi capturado (exige conta nova pelo convite); coberto pelo teste do fluxo.
- **Revisão adversarial (PR #469):** salvamentos simultâneos davam 500 (P2002 no índice de posição), agora a transação trava a linha do grupo e o último vale; contagem por grafema (acima); a capa do onboarding mostra o avatar da comunidade (`avatarUrl` no preview do convite); NUL e controles C0 saem do título e do texto (o NUL dava 500); a etapa `community` sem páginas (despublicadas no meio do fluxo) avança em vez de ficar em branco, na web e no app.
- **Fica para depois:** o editor no app (entra com o painel no celular, #414; `welcome` está em `MOBILE_MISSING_SECTIONS`), cor da marca própria da comunidade (hoje vale a cor padrão de marca, como no Onb-02), imagem de capa.

#413 (branch `redesign/413-configuracoes`; migrations `20261123100000_group_settings_integrations`, só aditiva, e `20261125100000_meal_photos_never_required`, que tira Fotos das refeições do obrigatório das comunidades antigas; nenhuma env nova; MCP: nada muda, a administração da comunidade e as chaves de API ficam fora do MCP; sem ADR nova, segue a 010, a 014 e a 043):

- **O que entrou:** em `Group`, `brandColor` (hex minúsculo, CHECK no banco), `coverFileId` (`MediaFile` `group_cover`) e `hiddenSections` (`CommunitySection[]`); tabelas `GroupApiKey`, `GroupApiMonthUsage` e `GroupApiCall`; `FeedbackIdea.area`. Rotas `GET/POST/DELETE /groups/:groupId/api-keys` (com a cota e o uso por chave) e a API por chave `GET /integrations/v1/{me,members,invites,sends}` com `Authorization: Bearer fatia_live_…`; novidades do painel em `you` (lista, marcar lidas, ideia com área). Painel web: Configurações (Pn-15) com Perfil, marca com teste de contraste e prévia, Acesso, "O que o membro precisa compartilhar", "Seções da comunidade", "Mais da comunidade", Equipe e "Passar adiante ou apagar"; Integrações (Pn-38/38b); Novidades (Pn-27/27b) com o contador no menu. Comunidade do membro (web e app): Mural e Desafios somem das abas, planos alimentares e dicas de nutrição somem de Conteúdo; o convite sem conta sai na cor e com a capa da comunidade (web e app); e-mail do convite na cor.
- **Decisões:**
  - **Cor e capa no banco** (como a issue recomenda). A cor é testada contra branco e escuro (4,5:1); se nenhum passa, a API guarda o tom escurecido, como a Marca do onboarding do criador. Vazia volta à cor padrão.
  - **Seções (do script da Pn-15):** Dicas de nutrição, Planos alimentares, Desafios, Mural e Agenda. Só visual: o plano adotado, o registro e o histórico do aluno não mudam, e o servidor não bloqueia nada. A Agenda passa a valer quando a #397 entrar.
  - **Cota:** por comunidade e por mês (no fuso dela), somando as chamadas de todas as chaves. O teto vem do assento pago, não do tipo: com pacote de assentos ativo ou em atraso na tolerância (`ACTIVE`, `PAST_DUE`), 10.000; sem assento valendo (social, ou patrocinada sem pacote, pendente, cancelado ou vencido), 2.000. No limite a API responde 429 até o dia 1 e nada no app muda (Pn-38b). Além da cota, 60 chamadas por minuto por chave, num contador só para as quatro rotas.
  - **A chave nunca lê dado de saúde, nem com consentimento:** convites, membros (nome, papel, origem, data) e envios (só planos de treino e vendas de programa; plano alimentar fica de fora, encosta em dado de saúde). Pendente com `since` soma os dois filtros: só o que passou de 2 dias **e** é mais novo que `since`. O texto da prancha ("só com o consentimento") foi trocado por "Dados de saúde nunca saem pelas chaves".
  - **Chave:** `fatia_live_` + 32 base62; o banco guarda só o sha256 e os 4 últimos; o valor aparece uma vez. Revogar corta na hora; log por chamada fica 90 dias.
  - **Quem mexe:** integrações só o dono (`integration.manage`, o mais restritivo); mudar o tipo da comunidade só o dono, e não vira Social com assentos ativos; transferir e apagar só o dono, com confirmação.
  - **`requiredSharingScopes`** muda só para quem entra depois; quem está dentro não perde nem ganha acesso. Fotos das refeições nunca é obrigatória: a API recusa ao criar e ao editar, o campo de criação nem mostra, e em Configurações a comunidade antiga que já marcou consegue desmarcar (a trava vale só para marcar).
  - **Seções escondidas** saem também dos Recomendados de Para você; com o Mural escondido, os posts em cache não aparecem nem marcam como visto.
  - **Receita do convite sem aceite:** lembrete por e-mail (o convite não tem telefone), num cenário diário com `since` = última execução menos 2 dias, para cada convite sair uma vez só.
  - **Novidades do painel em código** (`you/panel-news-catalog.ts`, ids `painel-`), lidas em `UserNewsRead`, como as do aluno (#387). Novidade de antes da conta já nasce lida.
  - Webhooks (#324), Strava e Garmin (#339) e redes de unidades (#323) ficam fora, como a issue recomenda.
- **Verificado:** api 4379 testes (jest, banco descartável `fatia_t413`), web 1313, api-client 1377, mobile 724, lint e typecheck. Critério de pronto conferido de ponta a ponta no banco descartável: chave "Zapier" criada pelo painel, quatro chamadas por chave subiram a cota de 0 para 4, no teto a API respondeu 429 e a tela mostrou o aviso de Pn-38b; com o mural escondido, o membro vê o aviso e o resto das abas.
- **Passada visual (2026-11-24):** web 1440 e 390 (escuro, e claro no membro) e app (Expo Go, emulador), lado a lado com Pn-15, Pn-38, Pn-38b, Pn-27 e Pn-27b; prints em `~/.cache/fatia-vis/413/` (`board/`, `web/`, `app/`). Corrigidos: carregamento eterno com o mural escondido (web e app), tabela de chaves rolando de lado no celular (o "Revogar" sumia; a data desce para baixo do nome), o aviso de dado de saúde, e as abas, os avisos fixados e os filtros do mural no app indo até a borda (#477), com os três arquivos da comunidade fora do `ignores` da regra da barra de rolagem. Fica como está, de propósito: o "Salvar" no cabeçalho da página e não na barra de cima (a barra tem as ações globais, como no resto do painel), o título da página no tamanho do resto do painel.
- **Fica para depois:** "Comunidade de demonstração" em "Mais da comunidade" (#412); "Recepção" e o QR de check-in no cartão da Equipe (sem tela ainda; #390); as telas novas no app (configurações novas, Integrações e Novidades entram com o painel no celular, #414); a marca no topo da comunidade do membro, nos cards compartilháveis e na página pública (#416, #392); o convite de quem já tem conta segue sem a cor da comunidade, nas duas pontas.

#412 (branch `redesign/412-demo`; migration `20261126100000_demo_community`, só aditiva; nenhuma env nova; MCP: nada muda, a demo é do painel e não ganha tool; sem ADR nova, segue a 010 e a 043):

- **O que entrou:** em `Group`, `isDemo` e `demoOwnerId` (uma demo por dona, CHECK amarrando os dois ao `ownerId`); em `User`, `demoGroupId` (a aluna fictícia); tabela `DemoSession`. Rotas `GET/POST/DELETE /groups/demo` (o POST é idempotente), `POST /groups/demo/session` e `GET /groups/:groupId/first-steps`. Web: item "Demonstração" no rodapé do menu da dona (Pn-21), "Entrar na demo" com a faixa fixa "Demonstração · dados fictícios" e "Sair da demo" em toda tela da demo (Pn-21b), "Apagar demo" com confirmação e "Criar a demo de novo" (Pn-21c), "Primeiros passos" com "Abrir a demonstração" quando a comunidade fica ativa (Pn-21d), e o link em Configurações › Mais da comunidade (Pn-15). "Abrir no app como Ana Exemplo" abre um QR e um link `/demo/<token>`: Hoje da Ana só leitura na web (`(demo)/demo/[token]`, pelo proxy `/api/demo/*`) e no app (`app/demo/[token].tsx`, `pathPrefix: '/demo/'`).
- **Decisões:**
  - **Comunidade ativa = 5 membros ativos** (`community-active.ts`, `isCommunityActive`), isolado numa função só. **Depende da #372**, que troca o critério pelo checklist de 9 passos; a lista não foi construída aqui.
  - **A demo é uma comunidade de verdade marcada**, não um mock na tela: as telas reais ("Experimente": enviar para a Ana, a ficha dela, Para revisar, avisos) funcionam nela. Por isso a exclusão é na API: fora de `GET /groups` (a dona chega pelo item "Demonstração"), da prévia por código e por slug, de alunos e modelos do aluno, dos relatórios mensais, de push, e-mail e inbox de pessoa de verdade, e das telas pessoais da dona (agente no chat, exercícios e equipamento da biblioteca); 9 ações barradas dentro dela (convidar, aprovar, remover, papel, banir, liberar leitura, transferir, cobrança e integrações), no guarda e em toda porta de service que confere ação (`assertGroupAction`): na demo o tipo não muda e o lote não dá assento. Sem convite, chave de API nem assento, a demo não entra em assento, cota nem métrica.
  - **Ana Exemplo** é uma conta sem login (`logtoSub` `demo|…`, e-mail `.invalid`, que o `EmailService` nunca envia), com vínculo pela porta única (`ProfessionalLinkService.grant`), plano A/B aceito, 6 treinos feitos, peso de 72,7 a 70,2 kg em 30 dias, refeições e água de hoje e um desafio "Constância 30 dias". O seed usa o catálogo e cai em exercício próprio quando falta.
  - **Pn-21b:** o 4º cartão é Água, não Hábitos (sem modelo de hábitos, #390), e "Avaliação" mostra só o peso (sem avaliação física, #383). A regra dos 5 mostra "amostra pequena demais para mostrar" nos números da demo.
  - **Sessão "Abrir no app":** token `fatia_demo_…` de 30 min, só o hash no banco; vale só em rota `@DemoReadable` e só em `GET` (`/dashboard/today` e `/users/me`, as duas que a tela pede); o resto é 403. Sem push, sem cobrança, sem IA. Não usa a sessão de quem abre: o Expo Go pode estar logado em outra conta.
  - **Exclusão de conta:** a Ana sai antes da dona, na mesma transação. De quebra, conserta um bug anterior à #412: quem tinha exercício próprio usado no próprio plano ou treino não conseguia apagar a conta (FK `RESTRICT`); agora treinos e planos próprios saem antes do usuário.
- **Verificado:** api 4436 testes (jest, banco descartável `fatia_t412`), web 1323, api-client 1391, mobile 724, lint e typecheck. De ponta a ponta no banco descartável: criar pelo painel, entrar, abrir o Hoje da Ana pelo link na web e no app, apagar e criar de novo; com 5 membros ativos o item vira "Primeiros passos".
- **Passada visual (2026-11-25):** web 1440 e 390 no escuro e app (Expo Go, emulador), lado a lado com Pn-21, 21b, 21c, 21d e Pn-15; prints em `~/.cache/fatia-vis/412/` (`board/`, `web/`, `app/`). Corrigidos: a faixa no azul da prancha, a faixa e o cabeçalho da Visão geral da demo quebrando em coluna estreita no celular, e o "6 de 16 sessões" cortado com reticências no 1440.
- **Fica para depois:** o checklist de 9 passos dos Primeiros passos e os quatro números do Pn-21d (#372; hoje a tela aponta para a Visão geral, que já os mostra); criar, apagar e o QR da demo no app (painel no celular, #414); Hábitos e Avaliação nos cartões da demo (#390, #383).

#372 (branch `redesign/372-onboarding-equipe`; migration `20261127100000_community_setup`, aditiva, com o preenchimento das comunidades antigas; nenhuma env nova; MCP: nada muda, administrar a comunidade fica fora do MCP; sem ADR nova, segue a 010, a 041 e a 043):

- **O que entrou:** em `Group`, `kind` (`GroupKind` `GYM | COACH`, nulo na social), `setupSteps` (`SetupStep[]`), `setupHiddenAt` e `setupRepeatedAt`. Rotas `GET /groups/slug-check?name=`, `GET /groups/:groupId/setup`, `PUT .../setup/steps/:step` e `PUT .../setup/guide` (ação nova `group.setup`, só o dono, barrada na demo); `GET .../first-steps` mudou para o `SetupController`; `POST /groups` aceita `kind` e `slug`; `POST .../challenges` aceita `notify: false`; recusar convite avisa quem convidou e o dono. Web: criar em dois passos (`/community/new`, Onb-C1, e `/community/new/[groupId]`, Onb-C2), o guia no topo do Início (Onb-Criador-Web) com o cartão da demo e os 4 números, "Repetir o guia" no menu do perfil, os 4 números no Pn-21d, primeiro desafio com modelo (`/org/[id]/challenges/first`, Onb-C5), "Cartaz A4" no link criado (`/cartaz/<token>`), convite da equipe com "Recusar" (Onb-E1), "O que você vê" (`/org/[id]/review/what-you-see`, Onb-E2) e as 2 dicas de primeiro uso do Para revisar (Onb-E3). App: os mesmos passos de criar, o guia no Início do painel (Onb-C3), convidar alunos por link, QR com nome ou lista (Onb-C4), primeiro desafio, convite da equipe e "O que você vê".
- **Decisões adotadas (recomendações da issue):**
  - **Checklist segue o canvas:** 9 itens, e o 9º é "Entrada e quem posta" (a lista da issue dizia "Quem recebe o relatório"). Equipamentos só na academia; personal e social têm 8. #320 absorvida como a issue recomenda: sem "ligar o agente" (#411) e sem tour por seção.
  - **`GroupType` continua SPONSORED/SOCIAL; o subtipo é `Group.kind`.** As patrocinadas antigas viram `GYM` na migração. Virar social apaga o `kind`; na volta a patrocinada, as Configurações da web pedem "Academia ou personal" de novo e mandam `kind` junto com o tipo (`PATCH /groups/:id` aceita `kind`, só na patrocinada e só o dono). Sem `kind`, a patrocinada não ganha "Equipamentos" por padrão.
  - **Estado no `Group`:** os passos marcados à mão ou pela ação (salvar a marca, as categorias, o acesso) ficam em `setupSteps`; convite de equipe, convite de membro, desafio, plano ou dica publicados e equipamentos marcam sozinhos, pelo dado. Completo, o guia some; "Repetir o guia" volta com ele até fechar. As comunidades que já existiam nascem com o guia escondido e a marca contada como feita.
  - **Contraste: avisar e gravar o tom corrigido.** O editor da Marca mostra o aviso e manda o tom que passa 4,5:1; a API segue recusando abaixo disso (ADR 041), como na #413.
  - **Comunidade ativa = checklist completo ou guia fechado pelo dono** (`isCommunityActive`; fechar é "já sei usar", e assim nenhuma comunidade fica presa na "Demonstração"). Troca o critério provisório da #412, 5 membros; `community-active.ts` saiu. A migration dá todos os passos por feitos às que já cumpriam o critério antigo (5 ou mais membros ativos, fora da demo): "Repetir o guia" numa academia cheia não a devolve à demonstração.
  - **"Entrada e quem posta" também se marca pelo dado:** entrada, visibilidade ou quem posta diferentes do que a comunidade nasce (`APPROVAL`, `PRIVATE`, `ALL_MEMBERS`). Salvar sem mudar continua marcando pela ação. O app manda só o que mudou no perfil (`groupProfileChanges`), como a web: renomear não marca o passo.
  - **Convite conta como passo feito** ("Convidar a equipe", "Convidar alunos") só se ainda vale (não revogado, não recusado, não vencido) ou se já foi usado.
  - **Recusa:** "Recusar" só aparece no convite nominal (`emailBound`), web e app; o link da equipe não se recusa (a API responde 404). O aviso vai a quem convidou só se ele ainda é da equipe (associação ativa, papel de equipe), e sempre ao dono.
  - **Volta da Marca:** salvar grava o guia em cache com a marca feita (`withBrandSaved`), e o painel só manda para a Marca com o guia já buscado (não durante o refetch), web e app.
  - **"Fazer" leva à tela do passo** (o canvas só riscava); o ícone do item é o círculo para marcar à mão, e "Desfazer" desmarca o que foi marcado à mão. O que o dado fez fica "Feito".
  - **Passos 1 e 2 bloqueiam:** sem a marca salva, o painel do dono volta à Marca (web e app).
  - **Profissional:** aceitar leva ao "O que você vê" e daí ao Para revisar; os outros papéis da equipe vão ao painel. As dicas do Para revisar são só do profissional e, vistas, não voltam no navegador (preferência de tela, não dado).
  - **Cartaz A4** é uma página da web para imprimir, aberta pelo token como o próprio link; o nome do QR não sai nele e convite de equipe não vira cartaz (nem ganha o botão). O QR usa a origem configurada da web (`LOGTO_BASE_URL`, o mesmo endereço do `WEB_ORIGIN` da API), nunca o `Host` da requisição.
  - **"O que você vê"** mostra o erro com "Tentar de novo" quando a lista de alunos falha (web e app), em vez do estado vazio.
- **Passada visual (2026-11-26):** web 390 e 1440 no escuro e app (Expo Go, emulador), lado a lado com Onb-C1 a C5, Onb-Criador-Web, Onb-E1 a E3 e Pn-21d; prints em `~/.cache/fatia-vis/372/` (`board/`, `web/`, `app/`). API, web e Metro da branch contra o banco descartável `fatia_t372`, com o seed do demo; o fluxo foi feito de ponta a ponta (criar, marca, guia, convite com QR, cartaz, desafio, convite de profissional aceito, "O que você vê", Para revisar com a dica, comunidade ativa). Corrigidos:
  - web: o logo da Marca não subia sobre a capa; a barra dos passos crescia na coluna e abria um vão; dois "voltar" no celular (na Marca e no "O que você vê"); o QR do cartaz estourava a moldura; a grade do guia vazava à direita no 390 e o cartão da demo espremia o texto; a dica do Para revisar desce os botões para baixo do texto no celular;
  - app: os botões do rodapé (Criar, Salvar, Publicar, Entendi, Voltar ao checklist, Aceitar) ocupavam só a largura do texto; `bg-primary-soft` não existe no app (o fundo dos ícones sumia), virou `bg-primary/15`; no convite da equipe sem capa, o logo sumia na cor da capa (a capa agora escurece).
  - Fica como está, de propósito: a dica do Para revisar é um cartão no topo da lista, não um balão sobre a tela escurecida (não tira a pessoa do que está fazendo); a capa do app é a cor lisa (sem `expo-linear-gradient`, como no resto do app).
- **Verificado:** api 4477 testes (jest no banco descartável), web 1349, api-client 1401, mobile 724; lint e typecheck de api, web, mobile, api-client, db e design.
- **Revisão do PR (achados corrigidos, cada um com teste vermelho antes):** `community-setup-review.integration.spec.ts` (comunidade antiga ativa, rodando o SQL da migration; guia fechado; acesso pelo dado; convites recusado, revogado, vencido e usado; recusa sem aviso a quem saiu; `kind` na troca de tipo), `org-shell-brand-return.test.tsx` e os testes novos do convite, da Marca, do cartaz, do painel de convites, das Configurações e do "O que você vê". Depois: api 4491, web 1355, api-client 1405, mobile 724.
- **Dependências:** "Aberto para não membros" do desafio depende da página pública (#416) e ficou fora; "Plano pronto ou dica" leva à biblioteca de conteúdo (o plano de iniciante pronto não foi semeado, como a #320 já previa); o item da agenda que o Onb-Criador-Web liga (`Pn-39`) é da #397 e não entrou no checklist; as dicas de primeiro uso no app esperam o Para revisar no celular (#414).

#391 (branch `redesign/391-questionarios`, puxada da etapa 11 para a 10, antes da #409; migration `20261130100000_questionnaires`, só aditiva; nenhuma env nova; MCP: 3 tools do aluno, `list_pending_questionnaires`, `get_questionnaire` e `answer_questionnaire`, como a issue pede, e `finish_workout_session` já aceitava os campos do pós-treino desde a #377; montar e enviar ficam fora do MCP; sem ADR nova, segue a 010, a 014 e a 026):

- **O que entrou:** tabelas `Questionnaire`, `QuestionnaireQuestion`, `QuestionnaireDispatch` (com o retrato das perguntas, prazo e `nextAt`) e `QuestionnaireResponse` (pendente, rascunho, enviada ou pulada, `late`, `alert`), mais `ReviewKind.QUESTIONNAIRE`. Ação nova `questionnaire.manage` (dono e profissional). Rotas do painel em `groups/:groupId/questionnaires` (lista, modelos, quem pode receber, criar, editar, apagar, `send`, `responses`, uma resposta) e `groups/:groupId/members/:membershipId/questionnaires` (a ficha); do aluno em `/questionnaires` (`pending`, `PUT responses/:id` rascunho, `POST responses/:id/submit`, `POST sessions/:sessionId` pós-treino). Job a cada 30 min: recorrência e lembrete de 2 dias sem resposta, um aviso por pessoa juntando os pedidos. Web e app: Al-S7 (uma pergunta por vez, escala, escolha, número, sim/não e texto), Al-S7b (resumo com Editar), Al-S7c, Al-S7d e Al-S7e (rascunho no aparelho, envia ao reconectar). Painel web Pn-29 e Pn-29b (construtor, modelos, recorrência, ligar a plano, quem vê, prazo, prévia, envio e quem respondeu), a resposta na ficha (Pn-05) com a anterior ao lado, "Atenção" em Para revisar, "Questionário" em Pn-18 leva ao construtor. Pedido em "Para fazer" do Hoje e em Para você; o questionário ligado ao plano toma o lugar das perguntas fixas no fim do treino (Al-T5b). Export LGPD com pedidos, rascunhos e respostas; sair da comunidade e apagar o questionário apagam as respostas.
- **Decisões (recomendações da issue):**
  - **Responder é consentir**, sem categoria nova em `ShareScope`. A leitura tem porta própria (`assertResponseReader`) com as travas da porta única: quem pediu e a pessoa ativos, papel que recebe vínculo e `ProfessionalLink` vivo; cada leitura e cada negativa entram em `ProfessionalAccessLog` com `scope` nulo. O dono não lê o que o profissional pediu. Opção "também a equipe que acompanha" (`visibleToAuthorOnly = false`).
  - **Pós-treino:** modelo "Pós-treino" pronto (dificuldade, cansaço, dor com local, motivação) ligado ao plano da biblioteca; resposta em `QuestionnaireResponse` (envio `POST_WORKOUT`, um por treino). Sem questionário ligado, ficam as perguntas fixas da #377.
  - **Dor entra em "Para revisar"** (#399) com "Atenção": sim/não com `alertOnYes` respondido "Sim".
  - **"Todo mês" é o mesmo dia do mês seguinte** (7 nov → 7 dez, como a Al-S7c), não 30 dias fixos; a prancha diz "a cada 30 dias" e o rótulo virou "Todo mês".
  - **Nunca em agregado nem relatório:** as contagens de um envio são de quem pediu, nominais e sem conteúdo.
  - **#409:** `QuestionnaireService.dispatchTo` é a porta de envio (`trigger: 'automation'`), sem a automação.
  - Rascunho offline: app em JSON na pasta do app (`expo-file-system`); web em `sessionStorage` (dado de saúde, some ao fechar a aba).
  - Tipos da prancha "data" e "texto curto/longo" viraram texto (um tipo só); a usabilidade da data fica para depois.
- **Verificado:** api 4549 testes (jest, banco `fatia_t391`), web 1362, api-client 1418, mobile 724, lint e typecheck. Prova de vermelho: mutação em `assertResponseReader` derruba "só quem pediu lê" em `user-isolation.spec.ts`; tirar o envio ao reconectar derruba o teste do Al-S7e na web.
- **Passada visual (2026-11-30):** pranchas Al-S7 a S7e e Pn-29/29b renderizadas com o `dc-runtime` (`~/.cache/fatia-vis/391/board/`), web 390 e 1440, escuro e claro (`web/`). Corrigidos: topo do Al-S7 (fechar, título e "Helena · todo mês", sem a barra do app), rótulo "Escala · obrigatória", cor da comunidade nos botões, "Prazo encerrado" e "Enviado" com ícone no meio, faixa "Sem conexão", resumo "4 de 5" com "Editar" em texto; Pn-29 com a lista à esquerda (tocar abre a edição), chips de recorrência, "Ligar a um plano" com chave e "Usar modelo"; a página do construtor no celular rolava de lado (min-w-0).
- **Fica para depois:** prints do app no emulador (coberto por typecheck e testes); construtor no app (painel no celular, #414); tipo data; envio por segmento e "automático ao entrar" (#409); comentário de quem pediu na resposta.

#397 (branch `redesign/397-agenda`, puxada da etapa 11 para a 10 porque a #411 e a #414 dependem dela; migration `20261201110000_community_agenda`, só aditiva; nenhuma env nova; MCP: 4 tools novas do aluno; sem ADR nova, segue a 042):

- **O que entrou:** tabelas `GroupClass` (aula fixa: dias da semana, minuto do dia e período no fuso da comunidade), `GroupEvent` (evento único, presencial ou online, capa `agenda_cover`), `GroupAgendaException` (uma ocorrência cancelada ou editada) e `AgendaInterest` ("Vou", único por pessoa e ocorrência); em `GroupMembership`, `agendaShowPhoto` (desligado), `agendaRemind1h` (ligado) e `agendaSheetSeenAt`; em `WorkoutSession`, `agendaRef` (único por pessoa) e `groupClass`; `AutoPostKind.AGENDA`. App e web do membro: aba Agenda (Cm-23 a 23e, com a cópia sem conexão no app), detalhe (Cm-24 a 24g, `.ics`, mapa, reserva fora), folha "Você vai!", preferências em Sobre e o cartão do Hoje (Al-H1b). Painel web: mês, semana por hora, ocorrência no painel lateral (cancelar só hoje, editar esta, editar todas, duplicar, publicar no mural) e o formulário (Pn-39 a 39e). App da equipe: agenda de hoje com "Cancelar" (Pn-M5).
- **Contratos para a #411 e a #414:**
  - A ocorrência é endereçada pela chave `c.<classId>.<AAAA-MM-DD>` (aula fixa) ou `e.<eventId>` (evento), sempre sob `/groups/:groupId/agenda`; a de outra comunidade é 404.
  - Membro (`agenda.read`): `GET /groups/:groupId/agenda?from&to&modality`, `GET …/agenda/occurrences/:id`, `PUT|DELETE …/agenda/:id/interest`, `POST …/agenda/:id/register-session`, `GET|PUT …/agenda/preferences` e `GET /agenda/today` (o Hoje, de todas as comunidades).
  - Equipe (`agenda.manage`): `GET …/agenda/manage?from&to` (ocorrências com `going` nulo abaixo de 5, nunca nomes, mais as aulas e os eventos do período), CRUD em `…/agenda/classes` e `…/agenda/events` (com `/duplicate`), `PATCH …/agenda/:id` (editar esta), `POST …/agenda/:id/cancel` (`scope` `one`/`all`, `rescheduledTo` no evento) e `DELETE …/agenda/:id/cancel` (desfazer). `AgendaAdminService` e `CommunityAgendaService` são exportados pelo `AgendaModule` (via `SharingModule`) para o assistente da equipe.
  - Tipos espelhados em `apps/api/src/sharing/agenda/agenda.types.ts` e `packages/api-client/src/community-agenda.ts`.
- **Decisões (recomendações da issue):**
  - **Quem monta:** `agenda.manage` = dono, admin, profissional e recepção (sem moderar); o criador não. `agenda.read` é de todos. No `PERMISSIONS.md` e no resumo "Montar a agenda".
  - **Fuso:** tudo no fuso da comunidade (`Group.timezone`), inclusive troca de horário de verão; o horário do aparelho aparece embaixo quando difere.
  - **"N vão":** contagem e fotos só com 5 ou mais (`MIN_CELL`); fotos só de quem ligou "Mostrar minha foto", respeitando a visibilidade da foto do perfil e o bloqueio. A equipe vê só a contagem.
  - **Avisos:** `SCHEDULE` para cancelamento e mudança de horário (uma vez por mudança de fato: cancelar de novo não avisa de novo) e `SCHEDULE_REMINDER` 1 h antes (reservado por `updateMany` em `remindedAt`, sem duplicar entre instâncias; quem marca "Vou" já dentro da hora não recebe aviso atrasado). Os dois tipos já existiam com o rótulo da #397: não nasceu tipo `AGENDA`. Silêncio noturno e preferência do tipo seguem o `NotificationService`. A comunidade de demonstração (#412) não avisa nem lembra ninguém, no serviço e no job.
  - **Registrar a aula:** depois do fim e até 7 dias, uma vez por ocorrência; quem não marcou "Vou" também registra (autodeclaração, só o próprio treino). Vira `WorkoutSession` concluída com o nome, o horário e a duração da aula, sem séries.
  - **Cancelar todas:** a aula fica `CANCELED` a partir do dia (`canceledFrom`), aparece riscada por 14 dias e sai da agenda. Só rascunho se apaga.
  - **Evento online:** o link de acesso só para membro ativo; com 5 ou mais, o mesmo "N vão" do presencial.
  - **Mural:** "Publicar no mural também" cria um post `AGENDA` uma vez, só quando a equipe marca (fora das chaves de `Group.autoPosts`).
  - **Toque no aviso:** `notificationTarget` passou a aceitar ponto dentro de um segmento (a chave da ocorrência), nunca no começo (`..` e arquivo escondido seguem barrados).
- **LGPD:** o export leva os "Vou" e as preferências por comunidade; o treino registrado já sai com os treinos. Apagar a conta ou sair da comunidade leva os "Vou" (cascade). `DATA_RETENTION.md` ganhou a linha.
- **MCP:** `list_group_agenda`, `set_agenda_interest`, `clear_agenda_interest` e `register_agenda_session` (aluno; montar a agenda fica fora do MCP). O agente da comunidade (ADR 031) responde horários pela `list_group_agenda`, no fuso da comunidade, sem prometer vaga.
- **Verificado:** testes novos da API (regras puras, integração da agenda e isolamento #397) com prova de vermelho, MCP (catálogo, superfície e cartões), agente (pytest), api-client, web (páginas do membro e do painel) e mobile; lint e typecheck.
- **Passada visual (2026-11-30, web):** pranchas renderizadas com o `dc-runtime` (e vídeos das interações) em `~/.cache/fatia-vis/397/board/`; web 390 e 1440 no escuro em `~/.cache/fatia-vis/397/web/`, lado a lado em `cmp-cm23-cm24.png` e `cmp-pn39.png`. Ajustado às pranchas: o dia escolhido e o "VOU" na cor da comunidade, as aulas num cartão só com a barrinha da modalidade, os próximos eventos com capa, o detalhe com capa, mapa e "Vou" ao lado de "Adicionar ao calendário", o mês do painel resumindo "N aulas fixas" e "N cancelada hoje", a semana como régua por hora e o painel lateral com "O que mudar". Fica como está, de propósito: "Vou" também marca direto da lista (1 toque, a issue pede), e a faixa de dias começa hoje (a prancha mostra a semana de segunda a domingo).
- **Fica para depois:** a passada no app (o emulador estava em uso por outra sessão na hora; coberto pelo typecheck e pelos testes de lógica); arrastar aula no calendário; reabrir pelo app a edição completa da agenda (painel no celular, #414); o cartão `nextEvent` do `GET /dashboard/today` segue nulo, e o Hoje lê `GET /agenda/today`.

#409 (branch `redesign/409-automacoes`; migration `20261201120000_automations`, só aditiva; nenhuma env nova; MCP: nada muda, administrar a comunidade fica fora do MCP; sem ADR nova, segue a 010, a 025, a 026 e a 052):

- **O que entrou:** tabelas `Automation` (gatilho, ação, parâmetros fechados, `enabled`, `pausedById`, `pausedAt`, `activeSince`, `runCount`, `createdById`) e `AutomationRun` (pessoa, evento, estado, motivo da falha e o id do que criou), com o índice único (regra, pessoa, evento). Rotas `GET/POST /groups/:groupId/automations`, `GET .../options`, `PATCH/DELETE .../:id` e `POST .../:id/pause|resume`; ação nova `automation.manage` (dono e profissional). Motor em `AutomationService` (passada a cada minuto, sem `@nestjs/schedule`) e a porta `emit`, que o check-in pelo QR (#390, `CheckinService.checkin`) chama na hora. `ProgramService.grantSeat` dá o assento do programa sob a trava dele. Painel web: Automações (Pn-31) com o filtro Estado (Todas, Ativas, Pausadas), os cartões "quando / então / rodou N vezes" ou "pausada por {nome} em {data}", pausar e retomar pelo interruptor, apagar com confirmação, as falhas no pé do cartão, o estado vazio com o exemplo e o quadro "Gatilhos e ações disponíveis"; "Nova automação" escolhe gatilho, ação, parâmetros e nome, e cria ativa. Item "Automações" em Comunidade, no menu e na busca ⌘K. Export LGPD do aluno ganha `automationRuns`.
- **Decisões:**
  - **Gatilhos e ações do canvas** (como a issue recomenda): entrou na comunidade, entrou pelo link X (o rótulo do convite, `GroupInvite.label`, já existia desde a #401), programa terminou, comprou um programa; enviar plano, enviar questionário, dar assento. Mais o **check-in pelo QR da recepção** (#390), a pedido do orquestrador: roda na primeira leitura do QR depois da regra, uma vez por pessoa; o registro à mão da recepção não conta. Inatividade, "plano perto do fim", "desafio terminou", "avaliação vence", push, etiqueta, modelos prontos e teto de frequência ficam fora (#308).
  - **Nenhum gatilho usa dado de saúde, em código:** `automation-rules.ts` declara as tabelas de onde cada gatilho lê (`TRIGGER_SOURCES`) e a lista das de saúde (`HEALTH_DATA_MODELS`: respostas de questionário, peso, dor do pós-treino, refeição, água, passos, treino, meta, consentimento e trilha); o teste confronta as duas e confere que cada nome existe no schema. Os parâmetros são fechados (só ids de convite, programa ou oferta): "peso acima de X" ou "respondeu Y" é 400.
  - **Em nome de quem criou, pelas portas de sempre:** o plano sai por `PlanSendService.send` (agenda flexível, sem datas) e o questionário por `QuestionnaireService.dispatchTo` com `trigger: 'automation'`, que conferem papel, vínculo ativo, "só quem acompanha" e membro ativo. Sem vínculo, a execução falha com "a pessoa ainda não liberou o acompanhamento". O questionário de outra pessoa só entra numa regra do dono (como editar).
  - **Dar assento:** só o dono (`billing.manage`), só o assento de um programa (pelo período dele), com a confirmação do custo na criação (a API exige `confirmSeatCost`); sem vaga, a execução falha com "Sem assento livre no programa." e nada é cobrado a mais.
  - **Execução:** o claim é o INSERT do `AutomationRun` (índice único); duas instâncias juntas fazem uma execução só. Cada execução é isolada: a falha vira linha `FAILED` com o motivo e as outras seguem. Uma execução parada no meio (instância caiu, `PENDING` há 10 min) vira falha e não é repetida, para não mandar duas vezes. Regra pausada não roda, e o que aconteceu durante a pausa não roda ao retomar (`activeSince`). O contador conta as feitas. Eventos mais velhos que 7 dias não disparam.
  - **Isolamento:** todo id dos parâmetros é procurado na comunidade da URL, ao criar e ao rodar; o evento com a associação de outra comunidade nem vira linha (`user-isolation.spec.ts`).
  - **Demo (#412):** a regra pode ser criada na demonstração, mas o motor nunca roda nela.
  - **Exclusão de conta:** as execuções saem com a associação; o contador da regra fica.
  - **Quem mexe na regra (revisão do PR #509):** o profissional só nas que criou; o dono em todas. A regra roda sempre em nome de quem a criou: quando o dono edita a de outra pessoa, o questionário e o assento são conferidos contra esse autor, e o `dispatchTo` confere de novo (questionário do autor ou do dono) quando o envio vem de automação. Trocar o gatilho ou os parâmetros dele renova o `activeSince`: nada de antes da troca dispara.
  - **Reentrada:** sair não apaga a associação (vira `LEFT`), então o histórico de execuções fica, e quem volta não recebe de novo o envio de "entrou" (uma vez por pessoa, como o critério de pronto pede). Diferente das preferências da agenda, que recomeçam na volta: aqui é histórico de envio, não preferência. Só apagar a conta leva as execuções.
- **Verificado:** api (jest, banco descartável `fatia_t409`), web, api-client, lint e typecheck. Prova de vermelho: `automation-rules.spec.ts` (gatilho lendo `QuestionnaireResponse` e chave extra aceita: 3 falhas) e `automation.integration.spec.ts` por mutação (sem o claim único, regra pausada rodando, demo rodando, sem a execução interrompida, falha que derruba a passada, contador errado, check-in sem `emit`: cada uma derruba o teste do seu mecanismo), mais o `emit` com associação de fora no `user-isolation.spec.ts`. Critério de pronto conferido no teste: "entrou pelo link QR · recepção → enviar o plano Iniciante da Helena", a oferta sai uma vez com duas instâncias, e pausada mostra "pausada por Bruno".
- **Passada visual (2026-11-30):** web 1440 e 390 no escuro, lado a lado com Pn-31 (lista e vazio); prints em `~/.cache/fatia-vis/409/` (`board/`, `web/`). Diferenças de propósito: o filtro Estado tem Todas, Ativas e Pausadas (o "Ativa/Vazia" da prancha é o ajuste de demonstração); "Nova automação" fica no cabeçalho da página, como no resto do painel; a lixeira no cartão.
- **Fica para depois:** a tela no app (painel no celular, #414; `automations` está em `MOBILE_MISSING_SECTIONS`); editar a regra pela tela (a rota `PATCH` existe); "o próximo plano do bloco" como alvo (hoje é um plano escolhido); teto de frequência por aluno e silêncio noturno (#308); a lista completa de execuções por regra (o cartão mostra as 3 últimas falhas).
  #414 (branch `redesign/414-painel-celular`; migration `20261201300000_in_person_sessions`, só aditiva; nenhuma env nova; MCP: sem tool nova, `list_workout_sessions` e `get_workout_session` trazem `recordedBy.name` e `inPersonConfirmedAt`; sem tool de escrita para a equipe; ADR 026 ganhou a seção da sessão presencial):

- **O que entrou:** tabela `InPersonSession` (o rascunho da sessão presencial, com status `PENDING`, `ACCEPTED`, `DECLINED`, `SAVED` e `CANCELED`) e, em `WorkoutSession`, `recordedByUserId` (FK, vira nulo se quem registrou apagar a conta) e `inPersonConfirmedAt`. Rotas da equipe sob `professional/students/:membershipId`: `GET in-person/plans`, `POST sessions`, `GET sessions/:id`, `POST sessions/:id/remind`, `POST sessions/:id/sets`, `DELETE sessions/:id/sets/:key`, `POST sessions/:id/finish` e `DELETE sessions/:id`. Da aluna: `GET /in-person-sessions/pending`, `GET /in-person-sessions/:id`, `POST .../accept` e `POST .../decline`. App da equipe: "Sessão presencial" na ficha (com Treino liberado), escolher a sessão do plano, e a tela da sessão com aguardando aceite (Pn-32b), em andamento (Pn-32: relógio, exercício N de M, séries com kg × reps, descanso, próximo exercício), timer (Pn-32c: descanso, AMRAP, EMOM, Tabata e For Time, pausar e voltar à série), apresentação (Pn-32d) e fim (Pn-32e). App da aluna: o toque no aviso abre `/in-person/:id` (aceitar, recusar, desfazer o aceite); o histórico e o detalhe do treino mostram "Sessão presencial · registrada por Helena". Painel no celular: "Para revisar" e "Em risco" (Pn-M3, com Abrir, WhatsApp e Visto, e "Tudo visto"), "Avaliações" (#383: pedir, lembrar, cancelar e a tabela) e o cartão "Avaliações" na ficha com Corpo liberado; as duas seções saíram de `MOBILE_MISSING_SECTIONS`, e o aviso do Em risco abre a tela do app.
- **Decisões (recomendações da issue):**
  - **Aceite por sessão**, sem permissão permanente nova: as séries ficam no rascunho de `InPersonSession` e só "Salvar" com `ACCEPTED` vira a `WorkoutSession` da aluna, numa transação que reserva a sessão (dois "Salvar" não viram dois treinos).
  - **Porta única:** toda rota da equipe passa por `assertReadable` com `WORKOUT` (vínculo vivo, os dois lados ativos, especialidade, "vê só quem acompanha") e grava em `ProfessionalAccessLog` (`in_person_start`, `in_person_set`, `in_person_save` e afins). Vínculo revogado depois do aceite também corta o salvar. O plano vem do corpo e tem de ser da aluna da URL; a série só entra para exercício da sessão.
  - **Aviso:** `COMMUNITY` (sem tipo novo), "Helena quer registrar esta sessão na sua conta.", reenviar no máximo uma vez por minuto. O aceite vence em 2 h; o rascunho, em 24 h. Vencidos são cancelados e esvaziados na entrada de quem usa (sem job).
  - **Recusar ou desfazer o aceite** antes de salvar apaga o rascunho. Depois de salva, a sessão é da aluna como qualquer outra: ela apaga.
  - **A nota final** vira o comentário da equipe na sessão (`SessionFeedback`, Pn-35 da #399): a aluna vê, como a issue recomenda para a nota privada. A tela avisa "A nota fica visível para a Ana".
  - **Recorde:** a maior carga da sessão acima da maior que a aluna já tinha no exercício (o primeiro registro não conta como recorde).
  - **Apresentação:** só o exercício, a série, as repetições, a carga e a dica do plano ou do catálogo; nenhum dado de outra pessoa.
  - **"Sessão 2 de 16"** virou "sessão 2" (quantas vezes a aluna fez o plano, mais esta): o total depende do bloco, que não é lido aqui.
  - O "Simular aceite" da prancha é só da prancha; o app confere o aceite de 5 em 5 segundos enquanto espera.
- **LGPD:** a sessão salva é da aluna (export e exclusão como qualquer treino; o export leva `recordedBy.name`). O rascunho sai junto com a conta da aluna ou de quem registrou (cascade) e nunca entra no export, porque nunca vira dado dela sem o aceite.
- **Verificado:** `in-person-session.integration.spec.ts` (vínculo, especialidade, plano de outra aluna, exercício fora da sessão, aceite só da titular, salvar sem aceite, recusa, vencimento, vínculo revogado, trilha e apagar), o bloco #414 do `user-isolation.spec.ts`, `in-person.test.ts` no api-client (timer, relógio, exercício atual, rota do aviso) e os testes do painel no app; MCP (catálogo e superfície) regenerado. Prova de vermelho: trocar a reserva do salvar para aceitar `PENDING` derruba quatro testes ("nada entra no histórico da Ana sem ele": esperado 0, recebido 1).
- **Passada visual:** pranchas Pn-M1 a M4 e Pn-32 a 32e renderizadas com o `dc-runtime` em `~/.cache/fatia-vis/414/board/`. O app não foi conferido em imagem: o emulador estava preso por outra sessão do `agent-device` (`DEVICE_IN_USE`, mesmo com espera de 90 s); coberto por typecheck e testes. Telas desenhadas pela prancha com o `Screen` (topo abaixo da barra de status) e sem a barra de abas nas rotas da sessão.
- **Fica para depois:** prints do app no emulador; Pn-M4 "Enviar para alunos" no celular (a API já tem a nota e os tipos, #405); construtor de questionário, edição completa da agenda, hábitos da equipe e recepção no app (seguem em `MOBILE_MISSING_SECTIONS`); a sessão feita do Para revisar (Pn-35) no app (o aviso abre a fila); selo do plano pessoal na ficha; registrar falta (#310); o total "de 16" do bloco; guardar o rascunho no aparelho sem rede.

#411 (branch `t3/painel-assistente-agente-comunidade`; migration `20261201130000_staff_assistant`, só aditiva; env nova `STAFF_ASSISTANT_MONTHLY_MICROS`; MCP: nada muda, o assistente da equipe não é MCP e o MCP do aluno não ganha dado de equipe, #343 segue pedindo ADR; sem ADR nova, segue a 010, a 014, a 021, a 023 e a 031):

- **O que entrou:** menu IA com "Assistente da equipe" (`/org/:id/assistant`, Pn-36 a Pn-36d) e "Agente da comunidade" (Pn-12 e Pn-12b). API em `groups/:groupId/assistant` (estado, aceite, conversas com busca, renomear, apagar, turno, confirmar e recusar cartão, e `tools/:name`, a volta do agente). Agente Python: `POST /staff-chat` (`fatia_agent/staff`), um laço curto de modelo e tools, sem stream e sem checkpoint, que chama as tools na API com o Bearer de quem pergunta. Tools: em risco (`ReviewService.atRisk`), pessoas que você acompanha e envio (`PlanSendService`), biblioteca e convites sem aceite (`InviteService.pending`); todas leem pela porta de sempre, com vínculo e `ProfessionalAccessLog`. Banco: `Conversation.kind` (`MEMBER`/`STAFF`) e `staffGroupId` (CHECK amarrando os dois), `StaffAssistantConsent`, `StaffAssistantAction` e `GroupAgent.acceptedAt`/`acceptedById`.
- **Decisões:**
  - **Conversas da equipe reaproveitam `Conversation`/`Message`** com `kind=STAFF`; o chat do aluno filtra `kind=MEMBER` em toda porta (lista, abrir, histórico, renomear, apagar, gravação automática). Só de quem perguntou: nem o dono lê a conversa de outro. Faxina de 6 em 6 h apaga as paradas há 90 dias. Export LGPD leva `kind` e `staffGroupId`; a exclusão da conta leva tudo por cascata.
  - **Aceite do assistente por pessoa e comunidade, com o dono ligando antes** (recomendação da issue). `assistant.use` é `OWNER`, `ADMIN` e `PROFESSIONAL`; a recepção e o criador veem "sem acesso" com o link para Equipe. Cada tool ainda exige a ação própria (`panel.review`, `member.plans`, `content.read`, `invite.create`).
  - **Escrever não é tool:** `propose_send_plan` só grava o cartão (`StaffAssistantAction` PENDING); "Confirmar e enviar" troca PENDING por CONFIRMED num `updateMany` (uso único, vence em 24 h) e envia por `PlanSendService.send` com a identidade de quem confirma. O envio sai flexível, junto ao plano atual, e chega como pendente de aceite; data, semanas e dias ficam no "Editar" (tela de envio).
  - **Ids nunca do modelo:** a comunidade vem da URL que a API montou, a conversa do corpo que a API mandou; o agente tira `userId`/`groupId`/`conversationId` dos argumentos e a API descarta campo desconhecido (Zod `strip`). O cartão que volta do agente só entra se a ação for desta pessoa e desta conversa.
  - **Injeção:** nome, nota e e-mail de membro chegam ao modelo como resultado de tool, e o prompt diz que é dado; o que segura é a construção (catálogo fixo, escopo na API, cartão com confirmação). Testes em `test_staff_turn.py` (nome de membro mandando "mande para todos com outro groupId") e no spec de integração (cartão de ação alheio).
  - **Cota:** `STAFF_ASSISTANT_MONTHLY_MICROS` por comunidade e mês (padrão US$ 5), custo em `AiUsage` com `feature=staff_assistant` e `paidBy=GROUP`, mais as cotas do dia de sempre e o throttle de 20 turnos por minuto. A tela mostra % e "renova 1 dez"; perto do fim fica âmbar, como Pn-38b; esgotada, o campo trava com o aviso.
  - **Demo (#412) não usa IA:** `assistant.use` entrou em `DEMO_BLOCKED_ACTIONS`.
  - **Agente da comunidade:** o primeiro "Ligado" pede `accepted: true` (409 `AGENT_CONSENT_REQUIRED` sem ele) e grava quem e quando; desligar e religar não pede de novo. Agente que já estava ligado antes da #411 segue ligado. O provedor no aceite é o `AI_CONSENT_PROVIDER` (OpenRouter), com link para `/privacy` (decisão pendente da issue). A agenda já era fonte desde a #397 (`list_group_agenda`); a tela agora a lista.
  - **"Ficha de um membro" e o resumo do aluno (#342)** ficam como ferramenta futura, marcada "em breve" no painel Ferramentas.
- **Verificado:** jest `staff-assistant.integration` (15), `group-agent.integration`, `tool-user-scoping` e o caso novo de `user-isolation`; pytest `tests/staff` (7); vitest das duas telas e do api-client. Vermelho visto: sem o filtro `kind` o aluno via a conversa da equipe; sem `status: PENDING` no `updateMany` o cartão confirmava duas vezes; sem limpar ids o agente repassava `groupId`; sem o portão o agente ligava sem aceite. Ponta a ponta com IA de verdade (2 turnos no banco descartável): "Quem perdeu o ritmo?" listou só quem compartilha, e o envio para dois chegou como pendente depois do "Confirmar".
- **Passada visual:** prints em `~/.cache/fatia-vis/411/` (`board/` e `web/`, 1440 e 390, escuro). A tela vive dentro do conteúdo do painel (a prancha ocupa a área toda); no celular a lista de conversas abre pela seta e o campo fica acima do menu flutuante. Negrito do modelo vira `<b>`, sem HTML.
- **Fica para depois:** as tools que faltam de Pn-36d (check-ins da semana, planos que terminam, ficha, relatório do mês, rascunho de plano só do autor, pedir avaliação, hábito/questionário, rascunho de aviso); a oferta de WhatsApp depois do envio (Pn-36c); "@ Pessoa" ainda só cita o nome no texto; renomear pela tela; aviso na primeira conversa do membro com o agente e "voltar ao assistente do Fatia" no app; casos do benchmark de fronteira para o assistente da equipe (o runner hoje mede só o catálogo do aluno); o app (#414).

## Etapa 11: Aluno e equipe (`mergeado`, PRs #504, #505 e #510)

A #391 (questionários) e a #397 (agenda) foram puxadas para a etapa 10.

| Issue | Título                         | Estado             | Superfícies                                        |
| ----- | ------------------------------ | ------------------ | -------------------------------------------------- |
| #390  | Sua semana, hábitos e check-in | mergeado (PR #504) | api, db, MCP (6 tools), api-client, web, app, docs |
| #383  | Avaliação                      | mergeado (PR #505) | api, db, MCP (6 tools), api-client, web, app, docs |
| #392  | Cards para o Instagram         | mergeado (PR #510) | api, db, api-client, web, app, docs                |

#390 (branch `redesign/390-semana-habitos-qr`; migration `20261201100000_habits_gym_visits`, só aditiva; nenhuma env nova (o QR usa `WEB_ORIGIN`); MCP: `list_habits`, `create_habit`, `update_habit`, `log_habit`, `delete_habit` e `list_gym_visits`, e `get_week_summary` ganha dias, comparação e hábitos; ações novas `habit.send` (dono, profissional, criador) e `checkin.manage` (dono, admin, recepção); ADR nova 052):

- **O que entrou:** tabelas `HabitTemplate` (biblioteca da comunidade), `Habit`, `HabitLog`, `GymVisit` (uma por pessoa, comunidade e dia no fuso da comunidade) e `GroupCheckinKey` (o segredo do QR, fora de `Group`); `User.weekSummarySentFor`; `Reminder.habitId` com FK; métricas de desafio `HABIT_DAYS` e `GYM_VISITS`; aviso `WEEK_SUMMARY`. Rotas `GET/POST/PATCH/DELETE /habits`, `GET /habits/library`, `PUT /habits/:id/logs/:date`, `POST /habits/:id/accept|decline`; `GET/POST/PATCH/DELETE /groups/:groupId/habits`, `GET .../:id/recipients|status`, `POST .../:id/send`; `GET /groups/:groupId/checkin/qr|reception`, `POST .../checkin` (o membro, com o token) e `.../checkin/manual`; `GET /visits`; `GET /dashboard/week?date=`. Aluno (web e app): Sua semana (Al-S1) com a navegação de semanas, Hábitos (Al-S2), criar da biblioteca ou do zero (Al-S2b/S2c), o hábito da equipe com aceitar, ajustar e recusar (Al-S2d), check-in pela câmera no app e pelo link do QR na web (Al-S5); "Hábito" e "Check-in" voltaram ao menu "+"; o cartão "Hábitos" no Hoje e "ver semana" na sequência. Painel (web): Hábitos (Pn-34/34b) com a biblioteca, personalizar, enviar e a tabela do envio; Recepção e check-in (Pn-20) com o QR que renova, tela cheia, indicadores, últimas visitas, registro à mão e pedidos para entrar; Configurações liga "Recepção" e o QR à tela nova. Resumo de domingo às 19h no fuso da pessoa (`WeekSummaryJob`), sem número no texto. Export LGPD com hábitos e visitas; a exclusão leva tudo junto (cascade).
- **Decisões (recomendações da issue):**
  - **Visita é registro da academia** (ADR 052): a equipe vê dia e hora sem depender do compartilhamento, e o aluno é avisado na leitura. A recepção vê só nome, foto (se a pessoa mostra a foto à comunidade) e hora.
  - **"Agora na academia"** é estimativa: visitas das últimas 2 h, rotulado assim, nunca lista por pessoa.
  - **Recusar** hábito da equipe é simples, sem motivo; a equipe vê só "recusou".
  - **`HABIT_DAYS` e `GYM_VISITS`** entram como métricas do tipo `METRIC` dos desafios (#395): dias com ao menos um hábito feito e visitas à academia do desafio, frequência e nunca corpo.
  - **QR:** JWT HS256 de 30 s (+5 s de folga de leitura), assinado com o segredo da comunidade e com o id dela e a audiência `fatia-checkin`; vencido, forjado, de outra comunidade ou com validade longa dá a mesma mensagem. Ler de novo no mesmo dia devolve a visita do dia. 10 leituras por minuto por pessoa. A regra da Pn-20 "1 visita a cada 3 h" virou "1 por dia" (a issue), e "pedir localização" ficou de fora.
  - **Constância para a equipe** só com Hábitos liberado, pela porta de leitura (`habits.consistency` em `ProfessionalAccessLog`); a média só com 5 ou mais.
  - **Card do Instagram** (Al-S1 e o compartilhar do topo): botão desligado com "em breve", atrás de `WEEK_CARD_ENABLED` no api-client; a tela é da #392.
  - **Demo (#412):** o 4º cartão voltou a Hábitos, como a prancha. A Ana Exemplo ganhou dois hábitos (um mandado pela dona) e libera Hábitos.
  - **Resumo de domingo:** tipo próprio "Resumo da semana" num grupo novo "Você" em Notificações, ligado por padrão; só sai para quem teve dia ativo, uma vez por semana.
  - **Sua semana:** o 4º cartão da prancha ("2º semana ativa") não tem regra clara; no lugar vão os hábitos da semana. "Dias na meta" são os dias com as calorias na faixa da pessoa.
  - **Biblioteca padrão** com os nomes da prancha (água, sono, creatina, alongar, passos, refrigerante, leitura, fruta). O hábito de água ou passos é marcado à mão e não soma no registro do Hoje.
- **Verificado:** api 4569 testes (jest, banco descartável `fatia_t390`), web 1389, api-client 1407, mobile 774; lint e typecheck de api, web, mobile, api-client e db. De ponta a ponta no banco descartável, pela web da branch: a dona cria a comunidade, abre o QR, lê com o próprio token e vê "Visita registrada · 1ª no mês"; hábitos da biblioteca criados, marcados e com sequência.
- **Passada visual (2026-11-30):** pranchas renderizadas com o dc-runtime (Al-S1, S2, S2b, S2c, S2d, S5, S6, Pn-20, Pn-34, Pn-34b) e a web da branch em 390 (Sua semana, Hábitos, Novo hábito, Check-in) e 1440 (Recepção, Hábitos do painel), no escuro; prints em `~/.cache/fatia-vis/390/` (`board/`, `web/`). Corrigidos: as telas do aluno e do painel refeitas pelas pranchas, e o gráfico "Por hora" escondia a visita das 23h. O app não foi conferido em imagem nesta rodada (emulador): coberto pelos testes de lógica e pelo typecheck.
- **Fica para depois:** o card e o compartilhar da semana (#392); visitas e hábitos na ficha da pessoa (#402) e a frequência no relatório mensal (#400), que pedem leitura nova da API; o editor de hábitos e a recepção no painel do app (#414); o e-mail opcional do resumo de domingo (#389); a regra de localização da Pn-20.
  | Issue | Título           | Estado    | Superfícies                                 |
  | ----- | ---------------- | --------- | ------------------------------------------- |
  | #383  | Avaliação física | PR aberto | api, db, api-client, web, mobile, mcp, docs |

#383 (branch `redesign/383-avaliacao-fisica`; migration `20261130100000_body_assessments`, só aditiva; nenhuma env nova; MCP: `list_assessments`, `get_assessment`, `log_assessment`, `compare_assessments`, `list_assessment_requests`, `submit_assessment_request`; permissão nova `member.assessments` (dono e profissional); sem ADR nova, segue a 010, a 014 e a 026):

- **O que entrou:** tabelas `BodyAssessment`, `AssessmentCustomValue`, `AssessmentRequest`, `AssessmentCustomMetric` e `AssessmentPdfLink`. Aluno: `GET/POST /assessments`, `GET /assessments/:id`, confirmar e apagar, `GET /assessments/compare` e `compare/pdf`, `GET /assessments/requests[/:id]` e `POST .../submit`. Equipe: `POST/GET /groups/:groupId/assessments/requests`, `POST .../:id/remind`, `DELETE .../:id`, e `GET/POST /professional/students/:membershipId/assessments` (com `compare` e `compare/pdf`). Web e app: Avaliações (Al-G2), Nova avaliação (Al-G3), Avaliação pedida (Al-G3b), Comparar (Al-G4) e o detalhe; o cartão de gordura do Progresso (Al-G1) abre a lista e mostra os pedidos. Painel: Avaliações (Pn-17), Pedir avaliação no painel lateral (Pn-17c) e a aba Corpo e avaliações da ficha (Pn-05b, Pn-05c). "Para fazer" do Hoje traz o pedido (abre Al-G3b) e a avaliação registrada pela equipe que espera o aceite.
- **Decisões:**
  - **Avaliação é dado de Corpo** (`ShareScope.BODY` cobre peso, medidas, dobras, bioimpedância, pressão e testes, sem escopo novo). A equipe lê o resultado só com Corpo liberado, pela porta de leitura; cada leitura, comparação, link de PDF e baixa entra na trilha, inclusive a negada. O pedido e o prazo a equipe sempre vê ("feita em 11 nov"), sem número.
  - **Registrar junto nasce a confirmar** (recomendação da issue): exige Corpo liberado, avisa a pessoa e só entra no histórico, no peso e na comparação quando ela aceita no app. Descartar apaga. Sem Corpo, só o pedido.
  - **Seções como a prancha:** Básico, Circunferências, Dobras (Pollock 7, Jackson-Pollock e Siri, com sexo e idade do perfil), Bioimpedância e Pressão e FC (o contador N/5). Os testes (salto, flexões, prancha) ficam como sexta seção, fora do N/5, e entram em linha no bloco "Pedidas pela Helena" quando a equipe pede, como na Al-G3b. Campos digitáveis com a faixa conferida.
  - **Peso da avaliação grava `WeightLog`** (apagar a avaliação tira o peso dela); a meta `body_fat` lê o % da avaliação mais recente (dobras, senão bioimpedância), e cai no valor reportado sem avaliação.
  - **Comparar:** B é sempre a mais recente e a A sai dos chips (Al-G4); diferença com tom (verde na direção boa). PDF gerado na API sem dependência, a cada baixa, por um link de 10 minutos que guarda só o hash; o da equipe confere a porta de novo e cai na hora se o Corpo for revogado.
  - **Repetição:** um job de hora em hora cria o próximo pedido 7 dias antes do prazo (feito + N dias), uma vez só, e avisa. "Lembrar" uma vez por dia. Um pedido em aberto por pessoa na comunidade.
  - **Energia na ficha:** TMB pela Mifflin-St Jeor e gasto do dia pelo nível de atividade do perfil. A "meta de calorias" da prancha ficou de fora: é dado de Alimentação.
  - **Demo (#412):** a Ana Exemplo ganha duas avaliações (72,7 e 70,2 kg, cintura 82 e 78 cm), e o cartão do painel da demo mostra "70,2 kg · cintura 78 cm".
  - Nenhum agregado, ranking ou desafio lê medida corporal (`no-body-comparison`, `no-body-data` e um guarda novo dos agregados do painel). Fotos de progresso (#300) ficam fora, como a issue recomenda.
- **Verificado:** api (jest, banco descartável `fatia_t383`), api-client, web e mobile (vitest), lint e typecheck. Integração no Postgres com o critério de pronto: Helena pede com métrica própria, Ana envia peso, medidas e salto, com Corpo Helena compara e baixa o PDF e tudo fica na trilha; sem Corpo, só "feita em".
- **Passada visual (2026-11-30):** web 1440 e 390, escuro e claro, lado a lado com Al-G2, G3, G3b, G4, Pn-17, Pn-17c, Pn-05b e Pn-05c; prints em `~/.cache/fatia-vis/383/` (`board/`, `web/`). Corrigidos contra as pranchas recém-sincronizadas: seções e resumo da linha, bloco pedido em linhas, chips e barras da comparação, os quatro números e os status da tabela do painel, o painel lateral do pedido, a escala do gráfico de peso da ficha. App: não conferido em imagem (o emulador estava preso em outra sessão); coberto pelo typecheck e pelos testes de lógica do api-client.
- **Fica para depois:** prints do app; "alvo" no gráfico de peso da ficha e a meta de calorias na energia; a tabela e o pedido de avaliação no painel do celular (#414, `assessments` em `MOBILE_MISSING_SECTIONS`); escolher a data B na comparação.

#392 (branch `t3/instagram-cards`; migration `20261201120000_share_show_body`, só aditiva; nenhuma env nova; MCP: nada muda, sem tool de imagem, a IA lê os mesmos dados por `get_today_summary`, `get_week_summary` e `get_workout_session` (o `get_week_summary` ganha os campos novos da semana); ADR nova 053):

- **O que entrou:** tela "Criar card" (Al-S6) em `/share?card=&session=&date=` na web e no app, com os 5 modelos (Al-IG1 a IG5), as setas e os pontos, a chave "Mostrar peso e medidas", o nome no card (nenhum, apelido ou nome) e Stories, Salvar e Mais. O card é um SVG de 1080×1920 montado no api-client (`buildShareCardSvg`), o mesmo nas duas pontas: a web desenha num canvas (fontes Sora e Manrope embutidas) e o app exporta pelo `toDataURL` do `react-native-svg`. `GET /dashboard/week` ganhou, só de leitura, `nutrition.kcalRange`, `nutrition.byDay`, `nutrition.mealsLogged`, `nutrition.topFood`, `water.avgDailyMl` e `durationSeconds`/`cardioOnly` em cada sessão. `User.shareShowBody` (padrão desligado) lembra a última escolha, por `PATCH /users/me`, e entra no export. Entradas: "Criar card para o Instagram" em Sua semana (abre na semana da tela), "Compartilhar meu dia" na folha Metas de hoje (no lugar da folha de texto antiga) e o compartilhar do "Treino feito", na web e no app. A flag `WEEK_CARD_ENABLED` e o `weekCardAction` da #390 saíram.
- **Decisões (recomendações da issue):**
  - **Calorias liberadas, corpo escondido por padrão** (ADR 053): peso e variação de peso só no IG5 e só com a chave ligada; sem peso na semana, o quadro "Corpo" vira Hábitos ou Água. A chave começa desligada mesmo que a prancha mostre ligada.
  - **Imagem no aparelho**, sem `POST /share/cards`: nada vai ao servidor, nada fica guardado. Os dados vêm de rotas que já existem e só leem a conta logada; nenhum id de outra pessoa entra.
  - **Stories:** no Expo Go não há intent direto do Instagram; "Stories" e "Mais" abrem a folha do sistema com o PNG (o Instagram e o WhatsApp aparecem nela). "Salvar" grava na galeria (`expo-media-library`, só escrita); sem permissão, cai na folha. Na web, Web Share com o arquivo quando há; senão, baixa o PNG.
  - **Só 9:16 e só a marca do Fatia**; "fat.ia.br" também no card do treino (a prancha IG2 só tinha "feito no Fatia").
  - **Meta de peso do IG5** ("Meta: chegar a 68 kg") fica de fora: não há meta de peso no modelo.
  - "Mais repetida da semana" virou o alimento que mais apareceu em refeições (a refeição não tem nome).
  - **"Meu dia" é sempre de hoje** (review do PR #510): aberta de uma semana passada (`?date=`), a tela busca também a semana atual, só para o treino do dia no card "Meu dia"; os cards da semana seguem a semana pedida.
- **Verificado:** testes novos no api (semana, preferência), api-client (cards, privacidade, rota), web (tela) e app (exportar); suítes, lint e typecheck no fim. Na web da branch (API 3192, banco `fatia_t392`), logado como a demo, com dados de uma semana semeados.
- **Passada visual (2026-12-01):** pranchas renderizadas (Al-IG1 a IG5, Al-S1, Al-S6); os 5 cards gerados em 1080×1920 lado a lado com as pranchas e os casos de texto longo e número grande; a tela na web em 390 no escuro e no claro e em 1440. Prints em `~/.cache/fatia-vis/392/`. Corrigidos: a barra flutuante cobria os botões (a rota virou de foco) e o nome longo do treino passou a quebrar em duas linhas. No app (Expo Go, emulador): os 5 cards e a chave de peso em `app/`; corrigidos o "Nome no card", que saía da tela, e o nome do treino livre, que vinha vazio na semana (`planName` da sessão). "Salvar" no Expo Go: o Android não dá a galeria ao Expo Go, então a permissão volta negada e abre a folha do sistema (o caminho de reserva); a galeria de verdade só num build de desenvolvimento.
- **Fica para depois:** marca da comunidade e cards de desafio, conquista e marco (#395 ou issue futura); formato 1:1; atalho direto para os Stories num build nativo; a meta de peso no IG5 quando houver meta de peso; conferir "Salvar na galeria" num build de desenvolvimento.

## Etapa 12: Site e fora de tela (`mergeado`, PRs #507, #508, #512 e #514)

| Issue | Título                               | Estado                     | Superfícies               |
| ----- | ------------------------------------ | -------------------------- | ------------------------- |
| #415  | Site: home, públicos, planos e ajuda | mergeado (PRs #507 e #512) | site, api, db, docs       |
| #416  | Página pública e convite             | mergeado (PR #508)         | web, api, db, infra       |
| #417  | E-mail e lojas                       | mergeado (PR #514)         | api, scripts, infra, docs |

#415 (primeira versão, PR #507: branch `redesign/415-site`, migration `20261130100000_demo_requests`, só aditiva; envs na API `SITE_ORIGIN`, `DEMO_REQUEST_EMAIL_TO` e `DEMO_REQUEST_WEBHOOK_URL`, e no build do site `PUBLIC_SEAT_MONTHLY_CENTS`, `PUBLIC_PRO_TRIAL_DAYS`, `PUBLIC_APP_STORE_URL`, `PUBLIC_PLAY_STORE_URL`, `PUBLIC_SUPPORT_EMAIL`, `PUBLIC_SUPPORT_WHATSAPP_URL`, `PUBLIC_COMPANY_NAME` e `PUBLIC_COMPANY_CNPJ`. Refeito na branch `redesign/415-site-canvas`: nenhuma migration, env ou API nova; MCP: nada muda; sem ADR nova):

- **Agora o site segue o canvas.** A versão da taste skill (PR #507) saiu. Home, Academias, Personais, Criadores, Planos, Ajuda e 404 usam a marcação das pranchas Site-\* (o mesmo HTML no computador e no celular, como as pranchas `-m`) e a folha delas sem mudança de valor (`src/styles/board.css`, presa a `.w` com `:where()`, sem mudar a especificidade). Vêm das pranchas: layout, ordem das seções, textos, tipografia (Manrope e Sora, hospedadas no site), cores, espaçamentos e todas as animações, em CSS (palavras que sobem, fatia girando, anel, chips que flutuam, faixas que correm, revelar ao rolar, números que contam, texto que acende, rolagem lateral fixa, herói que sai, recorte que abre, cartões que inclinam e empilham, linha dos passos, interruptores, risco que corta, FAQ que abre, brilho dos botões). O script `x-dc` das pranchas virou script de página: a reserva por IntersectionObserver sem scroll-driven animations, as abas do antes e depois, a calculadora, o pedido de demonstração, a aba mensal/anual e a busca da ajuda. As regras de celular que cada prancha escreve depois do rodapé estão no `<style is:global>` da página. `prefers-reduced-motion` desliga tudo (regra da própria folha). Ícones: as máscaras do canvas não vêm na cópia local; são os equivalentes do Lucide (`src/styles/icons.css`).
- **Da versão anterior ficaram só o menu do cabeçalho e o rodapé**, com o estilo deles: as regras do kit que pintam os dois foram extraídas para `src/styles/chrome.css`, presas a `.kc`, e o kit (`public/assets/system.*`, `ui`, `motion`, `layout`, `moments`) saiu. Cabeçalho: "App" virou "Para você", o botão da direita é o da prancha em cada página ("Baixar grátis", "Agendar demonstração", "Criar comunidade") e ganhou a barra de progresso da página, a das pranchas; o menu do celular é um script próprio, com o mesmo comportamento. Rodapé: mesmo conteúdo (créditos da foto, contatos, CNPJ e lojas do env), sem o fechamento com a ação da página, porque cada página da prancha termina com o seu; ganhou uma entrada ao rolar, feita para ele na linguagem das pranchas (linha verde que enche, colunas que sobem com a curva `cubic-bezier(.2,.8,.2,1)` e um passo de atraso cada, ligado à rolagem e com reserva por IntersectionObserver).
- **Rotas:** iguais. A prancha Influencers é `/criadores` (o `og:url` dela e o mapa de rotas de Site-Referencias), então a rota antiga é a nova e não precisa de redirect. API `POST /api/public/demo-requests`, envs, sitemap, robots, OG, JSON-LD (Organization e FAQPage) e `lang` não mudaram. Créditos (`/creditos/`) foi para as peças das pranchas; Guia, Conectar no Claude, PRO e Apagar conta seguem no Tailwind, dentro da casca.
- **Divergências das pranchas:**
  - **Cabeçalho e rodapé** são os da versão anterior (decisão do dono), não os da prancha: menu opaco com "Equipes" em cartões, sem o menu de seis palavras; rodapé claro, sem o "fatia" gigante.
  - **Sem aviso de cookies:** o site não grava cookie nem mede visitas.
  - **Lojas e QR:** os botões das lojas vêm do env e somem sem link; sem nenhum, fica um botão do mesmo desenho que abre o Fatia na web. O QR para baixar saiu (apontava para `/baixar`, que não existe).
  - **Relógio:** o app ainda não lê Apple Saúde nem Health Connect (`health-steps.ts`). "Passos e treinos do relógio entram sozinhos" virou "Comida, treino, água e passos no mesmo lugar"; a pergunta "Funciona com o meu relógio?" responde que ainda não.
  - **"mais usado"** no PRO virou "IA no app" (não há número de uso).
  - **Academias:** "Sem cadastro" saiu da demo (ela abre depois de criar a conta); relatório "todo dia 1º, em PDF" virou "pronto no painel mês a mês"; "com nota fiscal" virou "numa fatura por mês"; o formulário ganhou o aceite que a API pede. Ficaram os números da ACAD Brasil com a fonte da prancha (Estado de Minas, jul/2026) e o QR que muda a cada 30 s (`CHECKIN_TOKEN_TTL_SECONDS`).
  - **Personais:** "312 exercícios" virou 873, o catálogo.
  - **Criadores:** sem contagem de membros ("3.420", "+38 hoje") e sem venda de programas (desligada, #421): o cartão "Programas pagos" virou "Agenda" (#397), o passo 04 virou "Publique um plano", a pergunta sobre receber pelos programas saiu, e "Pix" e "Programas" das faixas viraram "Convite por link" e "Agenda". "Veja de onde vieram" saiu. "Ver uma página pública" leva ao bloco da página pública, que é a da #416.
  - **Planos:** sem "Programas pagos por Pix", "Busca, automações e integrações", o jeito "Um programa" (são três jeitos de ter IA) e a pergunta da nota fiscal. Preços, desconto do anual (25%) e carência (7 dias, `CARENCIA_DIAS`) vêm da config.
  - **Ajuda:** contagens de artigos são as reais (`lib/help.ts`); os vídeos não existem e o bloco virou a lista das respostas, que a busca filtra; "convite expirado" virou "convite expirou", para achar a resposta; WhatsApp e e-mail vêm do env, sem horário de atendimento; o status "Tudo funcionando" saiu e o terceiro cartão é "Abrir uma issue".
- **Verificado:** site 21 testes (vitest; novos em `board-state.test.ts`: calculadora e preço do PRO), lint, typecheck e build do site. Teste vermelho antes do código em `~/.cache/fatia-vis/415/red/board-state.txt`.
- **Passada visual (2026-12-01):** pranchas e site em 1440 e 390, só no escuro (o tema das pranchas): página inteira e dobras em `~/.cache/fatia-vis/415/board/` e `web/`, lado a lado em `compare/`; vídeos de carga e rolagem de cada página, prancha e site, em `video/`.
- **Fica para depois:**
  - Preencher no deploy as envs de lojas, CNPJ e contatos; o QR para baixar quando houver a página das lojas.
  - Medição sem cookie, vídeos e telas de artigo da ajuda (#345), página de status.

#416 (branch `feat/416-pagina-publica-convite`; migration `20261201200000_community_page`, só aditiva: `GroupMembership.publicProfile` e a tabela `GroupPageVisitDay`; env nova na web `SITE_URL`; MCP: nada muda, como a issue pede; sem ADR nova):

- **O que entrou:** na web, `/<slug>` (Si-01) e `/c/<token>` (Si-02) num grupo `(site)`, fiéis às pranchas (tokens e classes do canvas em `app/(site)/community-page.css`, Manrope e Sora, o `pop` do x-dc), com só o estilo do cabeçalho e do rodapé do site (#415) em `components/site/site-shell.tsx` e prévia Open Graph 1200×630 (`opengraph-image.tsx`: capa, "<Nome> no Fatia", membros e endereço). API (`community-page/`): `GET /api/public/communities/:slug` (só campos públicos; privada, inexistente e demo dão o mesmo 404), `POST /api/public/communities/:slug/visits` (sempre 204), `GET /api/public/invites/:token` (`valid`, `invalid`, `expired`, `revoked`, `used` e o slug só se a comunidade for pública), `GET /api/community-pages/:slug/staff` (visitas em 30 dias, entradas pela página, checklist; 404 para quem não tem `panel.overview`) e `PUT /api/community-pages/by-group/:groupId/public-profile` (cada pessoa da equipe liga o próprio "aparecer na página"). Teto por IP nas rotas públicas com o `ClientIpThrottlerGuard`, que saiu do pedido de demo (#415) para `common/`. Slugs reservados (`RESERVED_SLUGS`: páginas do site, rotas da web e nomes futuros) na criação e na sugestão do slug. `infra/site.nginx.conf`: o que o site não tem e parece slug ou convite vai com 302 para `app.<domínio>`, no mesmo caminho.
- **Decisões:**
  - As páginas moram na web, e não no site estático: a prévia de compartilhamento precisa de servidor, e a faixa da equipe, da sessão. Por isso `fat.ia.br/<slug>` redireciona (302, porque um slug pode virar página do site) e o canonical é `app.<domínio>/<slug>`; o texto da página e a prévia mostram o endereço curto.
  - Slug na raiz, como recomenda a issue. O slug já existia e é escolhido na criação (Onb-C1); trocar depois fica fora (ele está em links distribuídos).
  - Visitas sem cookie: o navegador manda um beacon 1,5 s depois de abrir (robô sem JavaScript e a própria equipe não contam), e a API corta a repetição do mesmo visitante no dia com um hash em memória (IP, navegador, slug e dia UTC), que não é gravado. No banco fica só o número por dia. Não precisa de aviso de cookies (#415).
  - A origem da entrada já existia (`JoinVia.PAGE`, #398/#400): o botão leva à folha "Tenho código" do app (`/community?join=1&code=<slug>`), que pede o consentimento e grava a entrada. Quem está fora cria a conta (Onb-01b) e volta para ela.
  - Equipe na página só com consentimento (`publicProfile`, desligado por padrão); a pessoa liga na própria faixa da equipe.
  - "Pronta para publicar n/5": capa, descrição, visível ao público, entrada aberta ou com aprovação, 1 plano ou desafio (a recomendação da issue, com "slug" trocado por "visível ao público", porque o slug sempre existe). Leva a Configurações.
  - "Esconder" a faixa é preferência de tela por pessoa e por comunidade (`localStorage`).
  - Convite: cada estado tem título e texto próprios (a prancha usa "Código ou link inválido" em todos; a issue pede o motivo). Fora o válido, nenhum nome da comunidade sai; "Ver a página da comunidade" só quando ela é pública. Válido e sem sessão: o cartão da Si-02 com "Criar conta e entrar" (abre o cadastro do convite da #372, `?conta=criar`) e "Já tenho conta".
  - Comunidade pública só por convite ("Código sem acesso" da prancha): a página aparece sem botão, com "Esta comunidade só recebe por convite".
  - Desafio aberto a não membro (#318): fora, como recomenda a issue; a página mostra o desafio em andamento com "Só para membros", sem número de pessoas e nunca o de foto.
  - `Si-04-Assinar` fica na #386, como diz a issue; o menu leva a Planos do site. Nada de venda.
  - Teto do convite: o SSR da web chama a API do próprio servidor, então o teto por IP de `/c/` é dividido por todos os visitantes da web (60/min). O token tem 256 bits; o teto serve contra varredura direta na API.
- **Fiel às pranchas (orientação do dono, 2026-12-01):** a primeira versão seguia a taste skill; o dono não gostou do resultado no site e a página foi refeita como a Si-01 e a Si-02 (layout, textos, cores, tipografia e o `pop` do script). Divergências que ficam, todas por isolamento ou usabilidade:
  - Privada e slug inexistente mostram só o cartão "Código ou link inválido" da prancha, sem a capa e o nome que o estado "Privada" desenha: a issue pede não revelar que a comunidade existe.
  - O nome fica abaixo da capa (na prancha a capa cobre o nome; só o avatar sobe nela).
  - No convite que não vale, o título diz o motivo ("Este convite venceu", "…foi cancelado", "…já foi usado"; a prancha usa "Código ou link inválido" em todos, a issue pede o motivo), e a capa traz o nome só quando a comunidade é pública.
  - O desafio sai sem "38 participando": a issue proíbe número de pessoa para quem está fora.
  - A faixa da equipe ganha "Mostrar meu nome e papel em Equipe nesta página": é o consentimento para aparecer, que a prancha não desenha.
  - Os chips "Ver como" e "Estado do link" e o selo "dado novo" são do canvas.
  - Cabeçalho com os links da prancha (Para academias, PRO, Entrar) no estilo do site; PRO leva ao `/pro/` do site (Si-04 é da #386).
- **Verificado:** api 13 nos arquivos novos e no bloco #416 do `user-isolation.spec.ts` (vitrine, visitas, faixa, consentimento, estado do convite, reservados), web 13 (helpers, `/c/[token]` com os estados, faixa da equipe). Vermelhos antes do código em `~/.cache/fatia-vis/416/red-*.txt` (a faixa da equipe foi testada depois do código). Suíte, lint e typecheck dos pacotes no fim.
- **Taste skill:** abandonada por orientação do dono; as checagens da primeira versão ficam em `~/.cache/fatia-vis/416/taste/` só como histórico.
- **Passada visual (2026-11-30):** pranchas (dobras, estados e vídeo do Si-01) em `~/.cache/fatia-vis/416/board/`; web em 1440 e 390, escuro e claro, em `web/`; lado a lado Si-01 (aberta, só convite, privada) e Si-02 (válido, revogado) em `compare/`. A faixa da equipe não teve print: a sessão do e2e não vale na porta 3216 (o Logto só volta para as portas cadastradas); ela é coberta pelo teste de componente.
- **Fica para depois:**
  - Proxy em vez de redirect, para `fat.ia.br/<slug>` ficar na barra do navegador.
  - Fila de aprovação dos pedidos no painel (a página já manda o pedido; conferir com #400/#413).
  - Convite "sem prazo" e revogação com motivo visível (dado novo, junto com #401); código curto em `/c/<código>`.
  - Print da faixa da equipe logado.

#417 (branch `t3/email-codigo-capturas-lojas`; nenhuma migration, env nova ou API nova; MCP: nada muda, como a issue pede; sem ADR nova, segue a 050):

- **O que entrou:** o modelo do e-mail de código de senha no desenho Ex-05 (`apps/api/src/notifications/password-code-email.ts`): cabeçalho branco com a marca, "Seu código", o código, "Use no app para trocar a senha. Vale por 10 minutos.", "Não pediu? Ignore: sua senha continua a mesma." e o rodapé do motivo; preheader com o código e versão em texto puro. Os arquivos prontos para colar no Logto (`infra/logto/email/forgot-password.{html,txt}`, `pnpm logto:email` regrava) e o `logto:bootstrap` grava o modelo no conector SMTP. Como aplicar em `docs/LOCAL_AUTH.md`. As capturas das lojas (`scripts/store-screenshots.mjs`, que monta os prints reais com os títulos do Ex-07) e a ficha com tamanhos, roteiro para refazer e as conferências antes do envio em `docs/LOJAS.md`. As imagens ficam fora do git, em `~/Documentos/pessoal/fatia-loja/capturas/`.
- **Decisões:**
  - **O e-mail é do Logto, não da API** (ADR 050): o fluxo atual já é por código digitado no app (`forgot-password.tsx`), sem link. Fica assim, como a issue recomenda; a API não ganha envio próprio.
  - **Limites do Logto 1.36 aceitos e registrados:** o conector SMTP manda um corpo só (HTML, sem multipart; o texto puro fica no repo para quem trocar de conector) e troca `{{code}}` pelo código inteiro, então o código sai com espaço entre os dígitos e não em "482 913". As tentativas travam em 10, fixo no Logto (a issue sugeria 5).
  - **Sem imagem nem link no e-mail:** a marca é uma célula da tabela (um "F" verde no quadrado escuro), para não carregar imagem remota. O rodapé usa `#666` no lugar do `#777` da prancha, para passar 4,5:1 no branco.
  - **Capturas = print real + título da prancha.** O Ex-07 serviu de roteiro de ordem e texto, como a issue recomenda. Tamanhos: iPhone 6,9" e 6,5", Android telefone e tablets 7" e 10". Sem iPad (`supportsTablet: false`). Os números batem com o app, que mostra o restante ("1.066 restam" de 934 comidas) e a água em ml ("800 / 2,5 L"); o nome do treino aparece como "Legs".
- **Verificado:** o teste novo (`password-code-email.spec.ts`, 4 casos, vermelho antes por falta do módulo). Envio de verdade pelo Logto local e o Mailpit, com o modelo aplicado e depois restaurado: o e-mail chega igual ao Ex-05 (print em `~/.cache/fatia-vis/417/email/`, 640 e 375 de largura); o Mailpit dá 91,7% de suporte nos clientes (o que falta é `border-radius` no Outlook, que vira canto reto). Na Experience API: mesma resposta para e-mail com e sem conta; o código antigo dá `code_mismatch` depois de pedir outro; troca a senha e entra com a nova; o 11º erro dá `exceed_max_try` e o código certo não vale mais.
- **Passada visual:** prancha, e-mail e prints do app em `~/.cache/fatia-vis/417/` (`board/`, `email/`, `app/`); capturas finais em `~/Documentos/pessoal/fatia-loja/capturas/`.
- **Achados fora do escopo:** em Hoje, abaixo de água e passos, aparecem dois topos de cartão vazios atrás de Hábitos (a captura corta antes deles). Na primeira tentativa, "Sair da conta" no Expo Go ficou com a folha aberta e não saiu; na segunda saiu.
- **Fica para depois:** refazer as capturas de dia ("Boa madrugada" vem do relógio do aparelho); "Fale e a IA registra" mostra a conversa digitada (a voz cai no mesmo cartão); e-mail multipart e o código em dois grupos pedem o conector HTTP do Logto com a API mandando o e-mail; os outros modelos do Logto (cadastro, entrar, genérico) seguem no desenho escuro antigo; o envio às lojas e as conferências são da produção (#358, #354).

## Correções depois das etapas

| Issue | Título                                                                                                             | Estado          | Superfícies                     |
| ----- | ------------------------------------------------------------------------------------------------------------------ | --------------- | ------------------------------- |
| #519  | Ditado no chat: gravando e transcrevendo                                                                           | em revisão (PR) | mobile, docs                    |
| #520  | Bugs de layout no painel da comunidade (42 páginas conferidas, 14 corrigidas; prints em `~/.cache/fatia-vis/520/`) | em revisão (PR) | web, docs                       |
| #528  | Demo do painel: Cutting não enviava, faltavam questionário respondido e plano alimentar de membro                  | em revisão (PR) | db, docs                        |
| #526  | Contraste do `primary-text` sobre o verde translúcido no claro (4,2–4,4:1 → 4,6–5,3:1)                             | em revisão (PR) | design, web, mobile, site, docs |
| #527  | Aviso "Instale o Fatia" cobria o fim das páginas                                                                   | em revisão (PR) | web                             |
| #525  | Painel: Agenda de hoje no celular, tabela de enquetes e itens da Visão geral (sobras da #520)                      | em revisão (PR) | web, docs                       |
| #532  | Menu do painel: topo e rodapé fixos, um grupo aberto por vez, rolagem discreta                                     | em revisão (PR) | web, docs                       |
| #533  | Site: copy nova da home (tabela antes × depois no PR, para aprovação)                                              | em revisão (PR) | site, docs                      |
| #544  | Web igual ao app: ditado com estados (#519); Hoje e Sair da conta (#515)                                           | em revisão (PR) | web, docs                       |
| #543  | Nutrição na web igual ao app: chip no meio, faixas até a borda, semana arrastável e "Descartar alterações?"        | em revisão (PR) | web, docs                       |
| #536  | Painel: uma linha de botões só, com as ações da página na barra do topo (Pn-*)                                     | em revisão (PR) | web, docs                       |
| #542  | Treino na web igual ao app: toasts, menu ⋯, prévia do plano, "Descartar alterações?", semana e carrosséis          | em revisão (PR) | web, docs                       |
| #549  | Site: copy nova de Personais, Academias, Criadores e Planos, e alinhamento de /pro e /ajuda (tabela no PR)         | em revisão (PR) | site, docs                      |
| #535  | Painel: editores e estados abertos (formulários, diálogos, abas, painel lateral) com espaço e campos inteiros      | em revisão (PR) | web, docs                       |
| #564  | Login, cadastro, código e esqueci a senha da web com layout de desktop (duas colunas no `lg+`)                     | em revisão (PR) | web, docs                       |

#564 (branch `t3/login-layout-desktop`; nenhuma migration, env, API ou MCP nova; só web; sem ADR nova):

- **Causa:** `/login` e `/forgot-password` eram a coluna do celular (`max-w-lg`) no meio da tela. No 1440 sobrava ~950 px vazio, e o brilho verde da prancha saía cortado numa borda reta, porque a coluna tinha `overflow-hidden`.
- **O que entrou (`components/auth/auth-layout.tsx`):**
  - `AuthLayout`: do `lg` para cima, duas colunas. À esquerda fica o mesmo conteúdo do celular (marca, título, formulário, termos), numa coluna de 420 a 440 px centrada na vertical. À direita, um painel na cor `sunken` com a frase e o texto do site ("Seu dia, uma fatia de cada vez."; "Registre a comida, o treino e a água…"). Embaixo, uma miniatura do Hoje com os números de exemplo do site, `aria-hidden` e sem nada clicável.
  - `AuthColumn`: no `md` (768–1023) é uma coluna única centrada, sem o brilho. Abaixo do `md` nada muda.
  - `AuthGlow`: o brilho só aparece no celular.
- **Decisões:**
  - `AccountForm` e `ForgotPasswordForm` não mudam: a moldura só posiciona. O login do conector (#565) pode usar o mesmo `AuthLayout`/`AuthColumn` em volta do formulário.
  - "Trocar senha" (logado) não mostra o painel de apresentação.
  - Painel sem aviso de privacidade e sem promessa nova, só a copy que já está no site.
- **Verificado:** web lint, typecheck e vitest (1654). Vermelho antes do código: os 3 testes novos do painel (login e esqueci a senha) falharam por `Unable to find an accessible element with the role "complementary" and name "O Fatia"`.
- **Passada visual (2026-12-15):** 9 estados (criar vazio e preenchido, entrar vazio, erro de senha, carregando, código, volta do Logto com erro, esqueci vazio e com código) em 390, 1024, 1280 e 1440, nos temas escuro e claro. O `/api/auth/*` foi simulado no Playwright. Prints em `~/.cache/fatia-vis/564/{before,after,compare}/`. No 390, os 18 prints de depois são iguais aos de antes pixel a pixel (`magick compare -metric AE` = 0, fora o indicador do `next dev`).
- **Fica para depois:** no tema claro, o botão da Apple (#e5e2e1) quase some ao lado do Google branco, no celular também (já era assim). No `md` não há painel.

#535 (branch `fix/535-estados-painel`; nenhuma migration, env, API ou MCP nova; só web; sem ADR nova):

- **Causa principal:** nos editores de plano de treino e alimentar, os campos ficavam num `<fieldset className="contents">`. Com `display: contents`, o `space-y-4` do `<form>` não chegava aos filhos, e tudo ficava colado. A grade "Dados do plano" do treino tinha `xl:grid-cols-5`, então as duas datas do Período não cabiam em 1/5 e a segunda ficava sob o select de Nível. O Nível usava `<Label>` (`leading-none`, 12 px) e os outros rótulos usavam `<span>` (16 px).
- **O que entrou:**
  - fieldset `min-w-0 space-y-4` nos dois editores;
  - grade do treino com 1 coluna (`grid-cols-1`, que no 390 também tira o vazamento de 14 px), 2 no `md`, 3 no `xl` e 5 a partir de 1400 px, com o Período em 19 rem no mínimo e as datas `min-w-0 flex-1`;
  - rótulos `<Label>` dos editores como `block text-xs leading-4`;
  - `NumField` sem `space-y-1` quando o rótulo é só para leitor de tela, o que alinha Séries, Carga e Descanso com Repetições;
  - linha de exercício numa linha só do `md` em diante, alinhada aos títulos das colunas, e sessões ao lado do editor só no `xl`;
  - no editor de dieta, refeições e equivalentes lado a lado só no `xl`;
  - questionário com as duas colunas só no `xl` e o texto "Obrigatória" ao lado do interruptor;
  - desafio com as duas colunas só no `xl`;
  - números dos convites, dos assentos, dos membros e das avaliações em `auto-fit` de 9,5 rem, porque, com o painel lateral aberto no 1024, as 4 colunas cortavam "R$ 14,90" e "Em dia";
  - com o painel lateral aberto abaixo do `xl`, as ações da página saem da barra do topo (`org-shell.tsx`, no `<header>`, não no menu). No 1024, "Novo comunicado" passava 44 px da borda. Fechando o painel, as ações voltam;
  - formulário de aula ou evento da Agenda com margem e rolagem próprias no painel lateral. Antes, os campos encostavam nas bordas.
- **Decisão:** a grade "Dados do plano" só tem 5 colunas a partir de 1400 px. As datas nativas precisam de ~300 px, e a prancha (com "10 nov" em chip) não cabe em 1280 com o menu aberto.
- **Verificado:** web lint, typecheck e vitest. Os testes de espaçamento dos dois editores ficaram vermelhos antes do código, por `expected fieldset not to have class "contents"`.
- **Passada visual (2026-12-09):** 41 estados abertos por clique no Playwright, em 1440, 1280, 1024 e 390, escuro e claro. Prints e `checks.json` em `~/.cache/fatia-vis/535/<estado>/{antes,depois}/`, pranchas Pn-09, Pn-09b e Pn-24 em `board/`. `textOverlap`, `cut`, `hscroll` e `covered` deram zero, com uma exceção: o `textOverlap` em 390 de "Enviar para…" e do painel do membro, porque o painel cobre a tela inteira e a tabela fica por baixo dele.
- **Fica para depois:** o texto `faint` das Ferramentas do assistente mede 3,9:1 no escuro (token do DS). As edições de desafio, hábito, comunicado, oferta, benefício e automação usam o mesmo formulário da criação, e o seed não traz oferta, benefício nem automação para abrir.

#532 (branch `fix/532-menu-painel`; nenhuma migration, env ou API nova; MCP: nada muda; sem ADR nova):

- **Causa:** o `<aside>` inteiro rolava (`overflow-y-auto`): com os cinco grupos abertos (~30 itens), o nome da comunidade, o rodapé e o menu da pessoa saíam da tela, com a barra de 15 px do navegador. Medido na main em 1440×900, 1280×800 e 1024×768, nos dois temas, aberto e recolhido: rodapé fora da tela e barra nativa nos 12 casos.
- **O que entrou (`org-shell.tsx`, `panel-prefs.ts`):** o topo (avatar e nome) e o rodapé (Primeiros passos, Novidades, Integrações, Configurações, "Ver como membro", menu da pessoa) ficam fixos; só a lista de seções rola entre eles, sem a barra do navegador (`scrollbar-width:none`, como o `.sh-body` da prancha), com degradê na cor do fundo em cima e embaixo só quando há mais itens daquele lado (`useScrollEdges`, rolagem e `ResizeObserver`). O recolhido (`w-14`) segue igual, só os ícones rolando. A seção da página fica à vista na lista ao navegar. Itens com 30 px, como a Pn-01.
- **Decisões:**
  - Acordeão: abrir um grupo fecha os outros; clicar no aberto o fecha (pode ficar nenhum). O grupo fechado mostra a soma dos contadores, como antes.
  - Ao navegar, o grupo da seção ativa abre e fecha os outros. Isso muda só a tela: a preferência salva muda quando a pessoa mexe no menu. Nas seções do rodapé (sem grupo) vale o grupo salvo.
  - Preferência: `openGroup` no lugar de `closedGroups`, na mesma chave. A antiga migra para o primeiro grupo que estava aberto; campo estragado volta ao padrão e grupo que o papel não vê vira nenhum.
  - A prancha Pn-01 deixa vários grupos abertos e tem altura fixa de 900 px (no 1024×768 o rodapé dela também sai): o acordeão e a rolagem vêm da issue.
- **Verificado:** web 1468 testes (vitest), lint e typecheck. Vermelho antes do código: 7 testes de `org-shell.test.tsx` (abrir um grupo fecha os outros; o grupo da seção ativa abre ao navegar; contador no grupo fechado; preferência antiga com `closedGroups`; preferência estragada; e os dois testes antigos que esperavam todos abertos e `closedGroups`), todos por `aria-expanded` ou pela preferência salva.
- **Passada visual (2026-12-09):** prancha (aberta, grupos, recolhida e vídeo) em `~/.cache/fatia-vis/532/board/`; antes e depois em `~/.cache/fatia-vis/532/{antes,depois}/` nos 3 tamanhos, 2 temas, aberto e recolhido, com `checks.json` (barra nativa, rodapé e topo na tela, e a checagem da taste skill só no menu: sem `textOverlap`, `cut`, `covered` nem `offViewport`).
- **Fica para depois:** nada da issue.

#526 e #527 (um PR; branch `fix/526-contraste-aviso-pwa`; nenhuma migration, env ou API nova; MCP: nada muda; sem ADR nova, a 041 ganha uma nota):

- **#526, causa:** `text-primary` (`--primary-text`, #1a7f00 no claro) sobre `bg-primary-soft` (16%) e `bg-primary/10`, `/15` e `/20` media 4,41, 4,31, 4,26 e 4,18:1 no fundo #f4f5f2. O app (`bg-primary/15`) e o site (`claude-connect.astro`, `bg-primary/10`) usam o mesmo par.
- **#526, o que entrou:** o token claro vai para #187700 (HSL 107.7/100%/24.9% → 107.9/100%/23.3%) em `tokens.ts` e nos três CSS (na web, os blocos `data-theme`, mídia e impressão). Fica 4,90/4,78/4,72/4,64:1 no fundo e 5,32 a 5,00:1 no cartão. `ring`, `ok` e `carbs` seguem #1a7f00: são texto sobre fundo e cartão e já passam (4,7:1). `composite()` em `@fatia/design/contrast` mede o translúcido sobre a superfície. No guia do painel, o subtítulo dos passos feitos deixa de herdar o `opacity-60` (2,80:1); só o título riscado fica apagado.
- **#527, o que entrou:** o aviso sai de `fixed bottom-20 z-[60]` e entra no fluxo, no topo do `<main>` do `(app)`: empurra a tela, não cobre o fim, a barra de baixo, a barra do treino nem o botão preso. Os botões vão para a largura do cartão (cabem lado a lado em 320 px; antes "Agora não" saía da tela). Fechar remove o bloco inteiro.
- **Decisões:**
  - No fluxo, e não fixo com espaço reservado: o fixo disputaria a altura com a barra do treino, o cartão "esperando você" e o `DockedAction`.
  - O aviso só aparece com a barra de baixo visível (`useBottomChrome`). Na conversa, que tem altura fixa em 100dvh, ele empurraria o campo para fora da tela.
  - O painel (`/org/...`) não monta o aviso. Isso não mudou.
- **Verificado:** design 245 testes (novos: 8 casos de selos e chips em `tokens-contrast.test.ts` e o de `composite`), mobile `src/theme` 189, web `pwa-install-prompt.test.tsx` (3). Vermelho antes: 4 casos de selo no claro (4,41 a 4,18:1); no aviso, "aparece no fluxo da página" (ancestral `fixed`) e "não aparece nas tarefas de foco".
- **Passada visual (2026-12-09):** visão geral e membros do painel, Hoje (`/`) e Nutrição, em 390 e 1440, escuro e claro, com o aviso visível (`antes/`, `depois/`) e fechado (`fechado/`), em `~/.cache/fatia-vis/526/`. Checagem da taste skill: `covered` caiu de 6 a 9 por tela (Hoje e Nutrição) para 0, e `contrast` caiu de 6 (painel no claro) para 0, nas 16 combinações.
- **Fica para depois:** `bg-primary-soft` não existe no Tailwind do app (dois usos em `agenda/[occurrenceId].tsx` e `in-person/index.tsx` ficam sem fundo). O botão de fechar do aviso tem 26 px de alvo.

#519 (branch `fix/519-ditado-chat`; nenhuma migration, env ou API nova; MCP: nada muda; sem ADR nova, segue a 020):

- **Causa (reproduzida no emulador com o código da main):** o começo do ditado é assíncrono (permissão, modo de áudio, preparar o gravador) e o botão seguia "Ditar mensagem" nesse meio-tempo. Um segundo toque preparava o gravador de novo, que rejeita ("AudioRecorder has already been prepared"); sem `try`, a promessa sumia calada (no dev, LogBox). Do mesmo jeito sumiam a falha ao parar (o estado ficava em `recording` e o campo travado) e a transcrição vazia (silêncio: nada acontecia). O caminho feliz funcionava. Sem o agente no ar, o microfone nem aparece, por desenho.
- **O que entrou:** `src/chat/dictation-machine.ts`, a máquina dos estados fora do React (`idle`, `starting`, `recording`, `transcribing`): só o `idle` começa, toda falha vira mensagem e volta a `idle`, Cancelar para o gravador e apaga o arquivo sem transcrever, e o áudio é apagado em toda saída. O `useDictation` só entrega o `expo-audio` e o upload. No composer (Al-M17), a barra do ditado fica no lugar do campo: gravando com o ponto pulsando, o tempo `m:ss`, a onda de dez barras, Cancelar e Parar; transcrevendo com o spinner e "Transcrevendo…"; acima das duas, "O áudio vira texto e é descartado.". Com o texto no campo, "Confira e envie", a borda verde acesa e "Gravar de novo" no lugar da câmera. Animações em Reanimated, paradas com "reduzir movimento". O aviso de erro ganhou fundo e botão de fechar.
- **Decisões:**
  - O texto vai para o campo e não é enviado (ADR 020, #141).
  - As palavras aparecendo enquanto a pessoa fala (a prancha) pedem transcrição em streaming: ficam de fora. O servidor transcreve o arquivo inteiro.
  - "Gravar de novo" troca o texto ditado se ele não foi editado; editado, o novo ditado entra no fim.
  - A barra aparece já no `starting`, com Parar e Cancelar esperando o gravador.
  - O menu da IA (Al-H6c7) usa o mesmo hook e ganha as correções de estado e de erro, mas não a barra.
- **Verificado:** mobile 810 testes (vitest; novos `dictation-machine.test.ts`, 13 casos, e `dictation-races.test.ts`, 6), lint e typecheck. Vermelho antes do código: a lógica da main copiada para a máquina deu 8 de 12 vermelhos (`~/.cache/fatia-vis/519/red.txt`; o `formatElapsed` foi testado junto com o código). No emulador: toque duplo grava sem erro, Cancelar não chama o `/chat/transcribe`, agente fora do ar mostra "Não deu para transcrever agora".
- **Revisão adversarial (corrigido no PR):** 6 testes vermelhos em `dictation-races.test.ts`.
  - Cancelar e logo Parar transcrevia o áudio cancelado, e o Parar que sobrava derrubava a gravação seguinte. Agora uma trava (`closing`) impede os dois juntos.
  - Gravador que falha ao parar deixava o áudio no aparelho. Agora o arquivo é lido e apagado assim mesmo.
  - Sair da tela gravando não parava o gravador nem apagava o arquivo. Agora o `dispose` faz um Cancelar.
  - Sair durante o começo armava o teto de 2 min e transcrevia depois. Agora o `start` confere `disposed`.
  - Na tela, o "Gravar de novo" entra ao lado da câmera, sem tirá-la: a foto com o texto ditado como legenda continua possível.
  - A barra não é mais live region: o TalkBack lia o tempo a cada segundo, e a fala entrava na gravação. A entrada no estado é anunciada uma vez.
- **Passada visual (2026-12-09):** prancha (estados e vídeo) em `~/.cache/fatia-vis/519/board/`; app no escuro e no claro (parado, gravando, transcrevendo, confira, cancelado, erro) e o vídeo do fluxo em `app/`; lado a lado em `side-*.png`.
- **Fica para depois:** a barra no menu da IA; transcrição ao vivo; com silêncio, o modelo às vezes devolve frase inventada ou "Não consigo entender o que você falou." (o `clean_transcription` do agente não pega todas).

#528 (branch `t3/painel-academia-demo-erros`; nenhuma migration, env, API ou MCP nova; só o seed do demo):

- **Cutting não enviava (causa: dado do seed).** O modelo tinha `foodId: null` e nomes fora da TACO ("Ovo cozido"). O envio recusa de propósito com 400 ("não é um alimento da base: troque por um da TACO") e a tela mostra a mensagem. Reproduzido na página Enviar; o seed agora monta o Cutting com os alimentos da TACO, e o envio dá 201.
- **Seed ganhou:** o "Check-in mensal" da Helena, enviado há 5 dias aos 6 membros que ela acompanha (Carla respondeu com dor, que acende "Atenção"; Diego respondeu atrasado; Fábio em rascunho; o resto sem abrir), visível à equipe que acompanha. E o plano alimentar da Helena em uso pela Carla, que a ficha mostra com o lápis da cópia.
- **Num banco novo o painel nem abria:** a Academia Demo nascia sem marca e toda página ia para a Marca (`/community/new/<id>`, #372). O seed grava `kind: GYM` e a cor laranja. A dona que entrou antes do seed ficava sem `onboardedAt` e caía no `/onboarding`: o seed preenche.
- **Não eram bugs:** o `nutrition-plans/00000000-…` foi escrito à mão na lista de páginas da #520, porque não havia plano de membro; a ficha usa o id real e, sem plano, mostra "Nenhum plano alimentar mandado". O `questionnaires/new` também: "Novo questionário" abre o diálogo, faz `POST questionnaires` e vai para `/questionnaires/<uuid>`; o 400 era de abrir `/questionnaires/new` à mão. Sem teste vermelho, porque não há código a corrigir.
- **Verificado:** as 42 páginas do painel no `fatia_t528` recém-semeado, 1440 e 390, escuro e claro, sem nenhuma resposta 4xx/5xx da API (`checks.json` de cada página); prints em `~/.cache/fatia-vis/528/<página>/depois/`, o envio antes e depois em `send-cutting-{antes,depois}.png`.

#525 (branch `fix/525-painel-agenda-enquetes`; nenhuma migration, env, API ou MCP nova; só web):

- **Agenda de hoje no celular (Pn-M5):** abaixo do `md`, a Agenda mostra a lista de hoje no lugar do mês e da semana (`components/org/agenda/today-agenda.tsx`). Cada linha tem a hora, a aula, professor · sala e "N vou", ou "—" com menos de 5. Cancelar abre um cartão de confirmação logo abaixo da lista, com o motivo, quantos recebem o aviso, Voltar e Cancelar aula. Usa o `manage` de hoje e o `cancel` com `scope: 'one'`, que já existiam. Do tablet para cima nada muda.
- **Enquetes (Pn-26):** a lista virou a tabela da prancha, com Pergunta e autor, Opções, Votos, Mais votada com barra, Prazo e Status. O resultado da enquete escolhida fica ao lado, em %, sem nomes. Com o painel lateral aberto ou no celular, a tabela vira lista e o resultado desce para baixo dela.
- **Nova enquete (Pn-26b):** abre no painel lateral, com as opções numeradas e o botão de remover (de 2 a 4), "+ Opção", o Prazo (1 dia, 3 dias, 1 semana) e o cartão "Como o resultado aparece". Sai no mural em nome da comunidade (`feedApi.create`).
- **Visão geral, "Precisa de você":** Quando e Responsável só entram no `xl`; em 1024, o item quebra a linha e o status fica inteiro, sem reticências. No celular, a tabela vira lista (forma das Pn-M1 e Pn-M3), com o item, "tipo · pessoa · data" e o selo de status.
- **Decisões:**
  - Na Pn-M5, Cancelar só aparece para aula que ainda não acabou, no fuso da comunidade. Aula cancelada mostra o motivo.
  - O "Prazo" da nova enquete ganhou o rótulo visível da prancha.
  - A tabela de enquetes não tem endpoint novo: lê o `moderationApi.polls`.
- **Verificado:** web lint, typecheck e vitest (191 arquivos, 1470 testes). Vermelho antes do código: 6 testes, em `~/.cache/fatia-vis/525/red.txt`. Entre eles, "no celular a Agenda de hoje (Pn-M5) entra no lugar do calendário" (sem a região "Agenda de hoje"), "enquetes em tabela (Pn-26)" (sem a tabela "Enquetes do mural"), "nova enquete: opções numeradas…" (sem o botão "Opção") e "na tabela, o status não corta…" (`truncate` no status).
- **Passada visual (2026-12-09):** Visão geral, Agenda (também com o cartão de cancelar) e Comunicados e enquetes (também com a nova enquete aberta), em 1440, 1024 e 390, no escuro e no claro, com os scripts da #520 (`checks.js` e o `consistency.mjs` da taste skill). `textOverlap`, `cut`, `hscroll` e `covered` deram zero, com uma exceção: o `textOverlap` em 390 com a nova enquete aberta. O painel cobre a tela inteira (opaco, z-50) e os textos da página ficam por baixo dele. Pelo `elementFromPoint`, 19 de 19 caem no painel. Prints e `checks.json` em `~/.cache/fatia-vis/525/<página>/depois/`, pranchas em `board/`, taste skill em `taste/`.
- **Fica para depois:** com o painel aberto em 1024, o fio de Ariadne corta "Comunicados e enquetes" com reticências. O cabeçalho é do painel todo. Os dias fora do mês na grade da Agenda (desktop) têm contraste de 3,06:1 no escuro e 2,14:1 no claro. Os dois vêm de antes desta issue.

#533 (branch `t3/site-landing-copy-533`; nenhuma migration, env, API ou MCP nova; sem ADR nova):

- **O que mudou:** o texto da home (`apps/site/src/pages/index.astro`) e o botão de loja sem loja (`Stores.astro`, também usado em Planos). Layout, classes e animações da prancha Site-Home ficam, com uma exceção: a seção "Privacidade" (três cards de regras) saiu, a pedido do dono do produto. A lista de perguntas passou a sair do mesmo array do JSON-LD.
- **Decisões:** o público é quem treina em academia, então a página não fala de nada técnico (TACO, MCP, Health Connect) nem de regras de privacidade. O slogan "Seu dia, uma fatia de cada vez." fica. Sem loja publicada, a ação principal vira "Criar conta grátis" (no menu, no botão de loja, no card Free e no fechamento) e entra a pergunta "O app já está na App Store e no Google Play?"; as duas voltam sozinhas quando `PUBLIC_*_STORE_URL` vier no build. O card PRO troca "Assinar o PRO" por "Ver o PRO", e a copy separa o que é grátis do que é do PRO (foto, ditado e chat). Saíram "sugere ajustes no plano" e "sugestão para amanhã", que o produto não faz.
- **Verificado:** `pnpm --filter @fatia/site build`, lint, typecheck e testes; copy-lint da skill sem FAIL (antes, 3 títulos em duas frases curtas). Prints antes e depois, 1440 e 390, escuro e claro, em `~/.cache/fatia-vis/533/` (`board/`, `before/`, `after/`). O site só tem tema escuro (`color-scheme: dark`), então o "claro" sai igual.
- **Fica para depois:** as outras páginas do site (Personais, Academias, Criadores, Planos) seguem com títulos em duas frases curtas e com "Baixar grátis" no menu.

#544 (branch `fix/544-web-ditado-hoje-sair`; nenhuma migration, env, API ou MCP nova; só web; sem ADR nova, segue a 020):

- **Ditado (espelho da #519):** `components/chat/dictation-machine.ts` traz para a web a máquina do app (`idle`, `starting`, `recording`, `transcribing`). Só o `idle` começa: o toque duplo enquanto o navegador pedia o microfone abria dois `getUserMedia` e dois gravadores, e o primeiro ficava com o microfone aceso. Toda falha (microfone negado, gravador que não começa, transcrição, silêncio) vira aviso com botão de fechar e devolve o campo; os erros nomeados da IA (cota, plano) usam o texto do chat. Cancelar solta o microfone sem transcrever; sair da tela gravando encerra como Cancelar. No composer (Al-M17), a barra fica no lugar do campo pelo novo `takeover` do `MobileComposer`: gravando com ponto pulsando, tempo `m:ss`, onda de dez barras, Cancelar e Parar; transcrevendo com spinner. Animações em CSS (`anim-pulse-danger`, `anim-wave`), paradas com "reduzir movimento". O menu da IA usa o mesmo hook, sem a barra (como no app). `useDitado` virou `useDictation` (`use-dictation.ts`).
- **Hoje (#515):** os "topos vazios" do app eram do React Native (`basis-0` dentro do `Animated.View`); na web os quadrinhos são filhos diretos de uma grade e não encolhem. Conferido no Hoje vazio e parcial, 390 e 1440, escuro e claro: nenhum cabeçalho solto. Achado na passada: no claro, "Primeiros passos" começava o gradiente no verde-escuro fixo (`#1c2a18`) e os subtítulos sumiam; agora começa em `primary/0.14`.
- **Sair da conta (#515): não se aplica.** A corrida do app era do `SessionManager` (renovação que voltava depois do `clear()` e regravava a sessão no cofre), disparada pelo `qc.clear()` antes do sair. A web não guarda sessão no cliente: o token vive no cookie do Logto, renovado só no servidor (`/api/proxy`), e o sair é uma navegação ao `/api/logto/sign-out`, sem `qc.clear()` antes. Resta uma janela teórica: um pedido ao proxy que renova o token e responde depois do sair regravaria o cookie. Não foi reproduzida e não entrou.
- **Decisões:**
  - Sem o aviso de descarte da voz na barra (#522); a prancha ainda o mostra.
  - "Confira e envie" e "Gravar de novo" (Al-M17) ficam de fora: a issue pede os estados, o erro e a trava.
  - A onda tem até 240 px; no computador ela não estica as barras pela largura do campo.
- **Verificado:** web lint, typecheck e vitest. Vermelho antes do código: a lógica da main portada para os nomes novos deu 6 de 17 vermelhos em `use-dictation.test.ts` (`~/.cache/fatia-vis/544/red-dictation.txt`): "starting" (`idle`), toque duplo (`getUserMedia` 2 vezes), gravador que não começa (`NotSupportedError` sem tratar), erro nomeado (texto genérico), Cancelar e Parar juntos (`InvalidStateError`) e sair durante o pedido do microfone (gravador aceso). O cartão "Primeiros passos" deu vermelho pela cor fixa (`red-first-steps.txt`).
- **Passada visual (2026-12-09):** app (Expo Go, emulador) e web (Playwright, microfone falso do Chromium), com um agente falso só para anunciar o ditado e falhar a transcrição. Ditado em campo, iniciando, gravando, transcrevendo e erro; web em 390 e 1440; tudo no escuro e no claro. Hoje vazio e parcial. Lado a lado em `~/.cache/fatia-vis/544/side/`, web em `web/`, app em `app/`, prancha em `board/`.
- **Fica para depois:** em 390, o placeholder "Responda ou peça outra coisa" corta em "outra" na web, porque a câmera e o microfone ficam dentro do campo (vem de antes desta issue).

#543 (branch `fix/543-web-correcoes-nutricao`; nenhuma migration, env, API ou MCP nova; só web):

- **O que entrou:** o que a #489 (#477–#479), a #495 (#483) e a #459 fizeram só no app chega à Nutrição da web.
  - **#478:** o chip escolhido no filtro de nutrientes rola para o meio da faixa (`centeredScrollX`, cópia de `apps/mobile`); sem animação na primeira vez e com "reduzir movimento".
  - **#477:** a faixa de chips, a de "Para qual refeição" e os atalhos da busca saem do padding até a borda e não mostram barra de rolagem.
  - **#479:** a faixa de dias virou o `WeekPager` (`components/ui/week-pager.tsx`, com `week-pager-math.ts` copiado do app). As semanas vizinhas já estão montadas ao lado (só a mostrada fica fora do `inert`), a faixa assenta com `scroll-snap` e leva o dia junto (quarta para quarta). No mouse, arrastar acompanha o ponteiro e 48 px já trocam de semana.
  - **#483:** `useDiscardGuard`/`DiscardGuard` (`components/ui/discard-guard.tsx`) e o contexto em `drawer-guard.ts`. Com rascunho mexido, Esc, clique fora, o X, o "Cancelar" e o arrasto para fechar perguntam "Descartar alterações?" ("Continuar editando" ou "Descartar"). Entra no editar item da refeição, no novo alimento, na troca do plano e na busca (item escolhido ou modo manual preenchido).
  - **#459:** com a Nutrição aberta na virada do dia, ela passa para o novo hoje (`lib/use-today.ts`); um dia escolhido à mão fica onde está.
- **Decisões:**
  - A guarda fica no `Drawer` da web (`components/ui/drawer.tsx`), genérica, para os outros drawers reaproveitarem; a #542 (treino) usa a mesma.
  - Na web a guarda vai além do app: lá os editores de nutrição fecham sem perguntar (conferido no emulador), mas a #483 pede o mesmo para todos os drawers.
  - O ConfirmSheet do "Descartar alterações?" é o mesmo de sempre; no desktop ele vem como painel lateral sobre o editor.
  - `scroll-into-view.ts` e `week-pager-math.ts` são cópias do app (o pacote compartilhado não tem DOM nem RN); o cabeçalho diz de onde vieram.
- **Verificado:** web vitest (197 arquivos, 1510 testes), lint e typecheck. Vermelhos antes do código em `~/.cache/fatia-vis/543/`: `red-discard-guard.txt` (8, mais o clique fora), `red-discard-nutrition.txt` (5, "Unable to find … Descartar alterações?"), `red-strips.txt` (chip sem `scrollTo`, classes da faixa, semanas vizinhas, assentar), `red-strips-drag.txt` (arrasto de 100 px voltava para a mesma semana) e `red-rollover.txt` (2, resumo e URL sem o novo dia).
- **Passada visual (2026-12-09):** web em 390 e 1440, escuro e claro: dia, filtro com micro escolhido, semana arrastando e anterior, busca, manual (com o "Descartar alterações?" e o Continuar editando), editar item, novo alimento e troca do plano, todos com o diálogo aberto (`web/`). App no emulador: dia, filtro, semana (claro e escuro), editar item, manual, novo alimento, plano e troca (escuro) em `app/`; lado a lado em `side/`.
- **Fica para depois:** os editores de nutrição do app seguem sem a guarda; `meal-photo-screen` e as metas de nutrientes são páginas, não drawers, e ficaram sem ela; o arrasto por toque na web foi conferido só pelo `scroll-snap` nativo; as cópias de `week-pager-math` e `scroll-into-view` não são compartilhadas; na troca do plano a web não tem o cartão em volta das opções, como o app (vem de antes).

#549 (branch `t3/site-copy-nova-paginas-549`; nenhuma migration, env, API ou MCP nova; sem ADR nova):

- **O que mudou:** o texto de `personais`, `academias`, `criadores` e `planos`, os ajustes de `/pro` e `/ajuda` (com `lib/help.ts`) e a ação principal do menu. Layout, classes e animações das pranchas Site-Personais, Site-Academias, Site-Influencers, Site-Planos e Site-Ajuda ficam. As perguntas das quatro páginas passaram a sair do mesmo array do JSON-LD, como na Home.
- **Ação principal:** `lib/site.ts` ganhou `hasStore`, `mainActionLabel` e `mainActionHref`, que a Home já tinha dentro da página (#533). Planos, Ajuda, 404 e Créditos mostram "Criar conta grátis" no menu enquanto o build não tiver `PUBLIC_*_STORE_URL`. Fora da Home e de Planos, o botão leva direto ao cadastro. Com loja, volta a "Baixar grátis" e ao bloco das lojas. Personais e Criadores seguem com "Criar comunidade" e Academias com "Agendar demonstração", como nas pranchas.
- **Decisões:**
  - Mesmas regras da #533: títulos de uma frase e sem ponto final, nada técnico (TACO, MCP, CSV, JSON, "IA hospedada") e IA dita como ChatGPT e Claude. Nas páginas de equipe saíram as regras de privacidade ("só com o que cada um compartilha", "grupos de 5 ou mais", "dado de saúde com nome, nunca"); a pergunta de privacidade de cada página foi trocada por outra (quem paga, demonstração).
  - O card PRO de Planos diz "Ver o PRO". O botão "Assinar PRO" da `/pro` fica, porque é o próprio checkout.
  - O que o produto não faz saiu, conferido no código:
    - O assistente da equipe não monta rascunho de plano (`staff-tools.service.ts`). Agora ele "envia, você confirma", e a conversa desenhada mostra um envio.
    - A ficha do aluno não tem visitas, e o "Para revisar" não recebe avaliações.
    - O QR da recepção é só de check-in: o convite usa link ou código.
    - O relatório do mês traz ativos, quem voltou e quem está em risco. Não traz visitas nem quem saiu.
    - O PRO não "sugere ajustes no plano".
    - A compra pelas lojas está desligada (`EXPO_PUBLIC_IAP_ENABLED=false`). A nota das lojas na `/pro` só aparece com loja no build, e a Ajuda e Planos não falam mais em cancelar na loja.
    - O login é só por e-mail: saiu "Google ou Apple" da Ajuda.
    - O prazo de "em risco" é configurável, com padrão de 7 dias. O texto parou de dizer "10 dias".
    - A enquete mostra o resultado só a partir de 5 votos, então saiu "ao vivo".
    - A agenda registra interesse, não presença.
  - A frase do formulário de demonstração ("Usamos seus dados só para falar com você sobre a demonstração.") ficou; está na tabela do PR para o dono decidir.
- **Verificado:** `pnpm --filter @fatia/site build`, lint, typecheck e os 21 testes. Prints antes e depois de cada página, 1440 e 390, em `~/.cache/fatia-vis/549/` (`before/`, `after/`, página inteira e por dobra).

#536 (branch `fix/536-acoes-barra-topo`; nenhuma migration, env, API ou MCP nova; só web; sem ADR nova):

- **Causa:** a barra do topo do painel (`org-shell.tsx`) mostrava sempre "Comunicado" e "Novo plano", e cada página tinha a sua própria linha de botões logo abaixo: duas linhas em Planos e dicas, Membros, Agenda e nas outras. Nas pranchas `Pn-*` a barra é contextual: busca (⌘K) e as ações da página, numa linha só.
- **O que entrou:** `PanelActions` (`components/org/panel-actions.tsx`) leva as ações da página, por portal, para uma área do `<header>` do painel (md+). No celular, o botão-ícone verde vai para o topo do app (`mobile`, como nas Pn-M*) e as secundárias ficam numa linha que não quebra (`mobileRow`); sem `mobile`, a linha fica na página. `PanelPageHead` ganhou `mobileAction`, `mobileRow` e `aside` (o que fica na faixa do título e não é ação, como o filtro das Automações). "Comunicado" e "Novo plano" saem do shell e ficam só na Visão geral (`OverviewActions`, Pn-01). Todas as páginas com ações seguem o mapa das pranchas: rótulo, ícone, ordem (primário verde à direita) e o tamanho novo `bar` do `Button` (34 px, cantos 9). Editores (plano de treino, plano alimentar, dica, exercício e as cópias do membro) mandam o Salvar para a barra pelo atributo `form`. No 1024 o nome da comunidade sai do fio de Ariadne para caber a página e as ações.
- **Decisões:**
  - Pn-09: o editor de treino ganhou "Enviar para…" (o mesmo `SendPlanForm` do alimentar), só para quem envia planos e travado com mudança não salva ou rascunho.
  - Pn-08 e Pn-39 (`.sh.pan .hx`): com o painel lateral aberto, só a ação principal fica na barra.
  - Celular: o primário vira o verde do topo do app em Planos e dicas, Comunicados e enquetes, Moderação, Membros e Visão geral; em Para revisar, "Enviar plano" (Pn-M3). Na Agenda o "+" é só o da Agenda de hoje (Pn-M5), sem repetir no topo.
  - O diálogo "Enviar para…" dos dois editores rola por dentro (`max-h-[90dvh]`): passava da altura da tela (no alimentar já era assim).
  - Comunicados e enquetes mantém "Novo comunicado" ao lado de "Ver no mural" e "Nova enquete" (a Pn-26 só tem enquete; a web junta os dois). Questionário mantém "Salvar" e a Sessão mantém "WhatsApp": sem eles, não haveria onde salvar nem como chamar o aluno.
- **Verificado:** web lint, typecheck e vitest (198 arquivos, 1569 testes). Vermelho antes do código, com o código da main: `org-shell-page-actions.test.tsx` (Planos e dicas e Para revisar dentro do shell de verdade: "Nova dica" fora do topo e "Comunicado" no topo), em `~/.cache/fatia-vis/536/red-main-page-actions.txt`; depois, os do celular (Planos e dicas, Comunicados e Moderação em duas linhas; Agenda com dois "+"), o `.hx` com o painel aberto e o "Enviar para…" do editor de treino, cada um pelo seu motivo. `org-shell-actions.test.tsx` cobre o `PanelActions` (portal, celular, troca de página).
- **Passada visual (2026-12-09):** as 41 rotas do painel em 1440, 1024 e 390, escuro e claro, mais painel lateral e diálogos abertos, com o `checks.js` da #520. Prints, `checks.json` e folhas por página em `~/.cache/fatia-vis/536/<página>/final/`; pranchas em `board/`; a tabela página × ações (prancha × antes × depois) está no PR.
- **Fica para depois:** Pn-05 (ficha) tem WhatsApp e "Pedir avaliação" na barra, e a Pn-M2 o verde de WhatsApp: a ficha não tem o telefone do aluno (pede API). Pn-24 "Gerar com IA" no editor de dieta: o recurso não existe.

#542 (branch `fix/542-web-correcoes-treino`; nenhuma migration, env, API ou MCP nova; só web; sem ADR nova):

- **O que entrou:** o que a #491 (bda5a065), a #495 (#483/#484) e a parte de treino da #489 (#475–#480) fizeram só no app chega ao Treino da web.
  - **#491, toasts:** um por vez (`toast-queue.ts`). O mais novo fica, e o anterior sai subindo, em vez de empilhar em cima do cabeçalho.
  - **#491, menu ⋯ da sessão:** "Encerrar exercício" (ou "Pular exercício" sem série feita) usa o estado compartilhado de encerrados, e o "pulado" local saiu. O encerrado ganha "Retomar" no menu e na lista. "Sair sem salvar" abre o `CancelSessionModal` de sempre.
  - **#491, figura:** a figura do exercício mostra o lado e o recorte dos músculos que ele trabalha (`figureSideFor`, `muscleFocusViewBox`, `view="auto"`), sempre com o `MuscleDiagram` completo.
  - **#491, número:** carga e reps valem a cada tecla, sem precisar sair do campo, e o palpite que chega depois não troca o número que a pessoa está editando.
  - **#483/#484, prévia:** `PlanPreviewSheet` (`components/workout/plan-preview-sheet.tsx`) com os músculos, o equipamento, os exercícios (cada um abre o "Como fazer") e "Começar". Abre nos cards (Seus músculos hoje, Último treino), no "Começar" dos planos e do bloco e no "Abrir" da agenda. `useStartSession` saiu dos cards para `use-start-session.ts`.
  - **#483, descarte:** as folhas do plano (editar exercício, adicionar exercícios) perguntam "Descartar alterações?" com o `useDiscardGuard` da #543.
  - **#475/#476, cards:** o nome do plano com 22 px, até duas linhas. "Séries por músculo na semana" virou o `MuscleDiagram` com intensidade (os três mais treinados e os esquecidos). "Ver números" troca para os medidores.
  - **#479/#480, semana e carrosséis:** a faixa da semana usa o `WeekPager` da #543 com `GET /workout/week?date=`, as setas "Semana anterior" e "Próxima semana" e o hoje do servidor; ela segue a virada do dia (`training-week.ts`). Os carrosséis (cards, planos, treinos rápidos) vão até a borda (`Carousel` ganhou `bleed`) e não selecionam texto ao arrastar com o mouse (`select-none`). O "+" do topo e o card "Novo plano" vão para `/workout/plans/new`.
- **Decisões:**
  - A prévia fica montada em cada tela que a abre. O "Iniciar" da página do plano segue começando direto, como no app.
  - As setas da faixa da semana são só da web: sem toque, o arrasto não é óbvio.
  - O título do exercício hifeniza (`hyphens-auto`). "Desenvolvimento" passava por baixo da figura em 390.
  - A folha da prévia usa `bg-background`, como o app, para os cartões se destacarem.
- **Verificado:** web vitest (211 arquivos, 1646 testes), lint e typecheck. Vermelhos antes do código, em `~/.cache/fatia-vis/542/red/`: `01-toaster` (dois toasts juntos), `02-menu-ended` (encerrar, pular e o que fica de fora do plano), `03-figura-foco`, `04-numero` (o valor só valia ao sair do campo e o palpite o trocava), `05-descartar` (Esc e "Fechar" com mudança fechavam sem perguntar), `06-previa-cards` e `07-previa-planos-agenda` (começava sem prévia), `08-inicio` ("+" e "Novo plano", carrosséis até a borda, semana seguinte e anterior), `09-carrossel` (sem `select-none`) e `10-titulo-quebra`.
- **Passada visual (2026-12-09):** web em 390 e 1440, escuro e claro: início (cards, séries e números, semana anterior, planos arrastados, treinos rápidos, página inteira), prévia (cards, "Como fazer" e volta, planos), sessão (menu, encerrado com toast, retomar, dois toasts, sair sem salvar, número digitando e Esc, fim da página) e editor (folha, adicionar e os dois "Descartar alterações?"), em `web/`. App no emulador (claro) em `app/`, lado a lado em `side/`.
- **Fica para depois:** os pontinhos de página do carrossel de cards (o app tem, a web não, vem de antes). No celular, o toast cobre o cabeçalho da sessão por alguns segundos (posição de toast que já existia). O "Descartar alterações?" da #543 deixa passar um Esc que chega antes do efeito que arma a guarda (menos de 50 ms depois da mudança); a correção é o `setGuard` num `useLayoutEffect`. Na 1440, o ConfirmSheet vira painel lateral de altura inteira, com muito espaço vazio (vem de antes). Nutrição (#543) e #492 (nativo) ficam fora.

## Etapas seguintes

| Etapa                                   | Issues                                                                                                                                     | Estado   |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | -------- |
| 3 · Nutrição                            | #374 o dia, a refeição e a foto · #375 adicionar comida · #376 metas, nutrientes e plano alimentar                                         | mergeado |
| 4 · Treino A                            | #377 início, sessão e treino feito · #378 planos e exercício · #379 plano recebido, modelos, bloco e agenda                                | mergeado |
| 5 · Treino B e Progresso                | #380 circuitos · #381 treino livre e histórico · #382 progresso                                                                            | mergeado |
| 6 · IA, plano e MCP                     | #384 chat · #385 foto do prato, configurações e memórias · #386 plano e assinatura · #388 conectar sua IA                                  | mergeado |
| 7 · Comunidade no app                   | #393 comunidades e código · #394 mural · #395 desafios · #396 conteúdo da equipe                                                           | mergeado |
| 8 · Painel base                         | #398 layout e ⌘K · #399 para revisar · #400 relatório · #401 membros · #402 ficha                                                          | mergeado |
| 9 · Painel: conta e conteúdo            | #403 assentos e faturas · #404 equipe · #405 biblioteca · #406 editor de treino · #407 editor de alimentação · #408 dicas e catálogo       | mergeado |
| 10 · Painel: IA, configuração e celular | #409 automações · #410 boas-vindas · #411 assistente · #412 demo · #413 configurações · #414 painel no celular · #372 onboarding da equipe | mergeado |
| 11 · Aluno e equipe                     | #383 avaliação · #390 semana, hábitos e QR · #391 questionários · #392 cards · #397 agenda                                                 | mergeado |
| 12 · Site e fora de tela                | #415 site · #416 página pública e convite · #417 e-mail e lojas                                                                            | mergeado |

A #418 ("Sobras das issues absorvidas") é revisada no fim da história.

## Regras de usabilidade e reaproveitamento

- **O canvas é base de design, não a fonte de verdade.** Interação, formulários e botões seguem a usabilidade. Por exemplo, altura e peso são digitáveis, além do − e do +.
- **A figura humana com músculos usa sempre o SVG anatômico completo:** o `MuscleDiagram` da explicação do exercício, em web e app. A silhueta simplificada (`cards/body-silhouette.tsx`) foi apagada na #377: "Seus músculos hoje", "Músculos de hoje" e a aba Músculos do exercício usam o `MuscleDiagram`, que ganhou cores por músculo.

- **Toda tela só fica pronta depois do print lado a lado com a prancha** (web e app), como manda `docs/VISUAL_CHECK.md`. As ferramentas são `scripts/render-board.mjs`, `scripts/shot-web.mjs` e `scripts/emu-shot.sh`. Em toda tela, confira:
  - a estrutura: header, botões do topo, cards e ordem;
  - que o menu e o botão da IA nunca ficam sobre botões de modal;
  - que não há texto preto no tema escuro.

Pendências da #379 (branch `redesign/379-plano-recebido-agenda`, migration `20261116020000_plan_offers_and_agenda`):

- **Plano recebido:** `PlanOffer` com versões (`PlanOfferVersion`). A equipe manda e atualiza por `POST /professional/students/:membershipId/plan-offers[/:offerId/versions]`, só com `ProfessionalLink` ativo. O aluno aceita, recusa e desfaz em `/plan-offers`. Recusar não mexe no vínculo nem nos consentimentos. O aceite copia pelo `PlanMaterializerService` (ADR 014); a atualização aceita reescreve os exercícios do mesmo plano.
- **Avisos:** envio e atualização vão ao aluno (`PLAN_RECEIVED`); aceite, recusa e "manteve a versão atual" vão a quem mandou (`COMMUNITY`).
- **Agenda:** `PlannedSession` nasce só do aceite de plano de calendário. "Feito" e "não feito" são lidos do treino concluído, nunca gravados.
- **Modelos:** `GET /groups/templates` agrupa por comunidade os planos publicados; adotar segue o fluxo da comunidade.
- **MCP:** `list_plan_offers`, `accept_plan_offer`, `decline_plan_offer`, `list_planned_sessions`, `reschedule_planned_session`; `create_training_block` aceita `weeks` 3–6. A administração da equipe fica fora do MCP.
- **Ainda não conferido:** capturas contra as pranchas (o dono faz a passada visual); a tela da equipe para mandar o plano (só o endpoint mínimo).

## Decisões do dono

- **Etapa 1:**
  - O canvas vence `docs/DESIGN.md`: Sora/Manrope e proteína `#6EA3FF`.
  - Tema claro só como tokens.
  - 5 abas, com a ADR 040 emendada.
- **Etapa 2:**
  - O preço do PRO vem do plano real (loja ou banco), nunca fixo.
  - Login com Google e Apple juntos.
  - Onde a issue diverge da prancha, **segue o canvas**.
  - Apagar conta pela web: página simples no estilo Al-V8.
- **Etapa 4 (#379):**
  - Calendário × flexível: a oferta tem `schedule`. Aceitar plano de calendário gera as sessões da agenda; o flexível não gera linha, e o app só calcula a próxima sessão.
  - "O que mudou": diff por exercício entre o snapshot aceito e o novo (novo, removido, alterado em séries, repetições e descanso). A pessoa aceita a atualização ou mantém a versão atual; nada muda sem aceite.
  - Bloco de semanas: de 3 a 6, com os focos de hoje. A última é deload; o meio é acúmulo e depois pico (3: acúmulo, pico, deload; 6: acúmulo ×3, pico ×2, deload). Os blocos de 4 semanas não mudam; seguem as regras da ADR 019, inclusive o deload por sinal.
  - "Remarcar" na agenda: qualquer dia de hoje até o fim do plano, nunca depois. Só informativo, sem presença nem reserva.
- **Etapa 5 (#381):**
  - Cardio é o exercício com `muscleGroup` cardio (a regra que já existia), sem campo novo. Cardio é exercício, não tipo de treino.
  - "Salvar como plano" de uma sessão com cardio grava a distância e o tempo feitos como a meta de cardio do exercício do plano (a configuração da #378).
- **Etapa 5 (#380):**
  - Só AMRAP, EMOM, Tabata e For Time. Superset e giant set, e carga em % de 1RM, ficam para depois; a faixa de repetições (mín–máx) já existe desde a #378.
  - EMOM e Tabata dividem a mesma tela de intervalos (Al-T4b e Al-T4d).
  - O Al-T4e é um estado da tela do For Time (Al-T4c), não uma tela à parte.
  - Na web, manter a tela acesa não é confiável (Wake Lock negado, iOS antigo, aba no fundo): o relógio segue certo pelos horários, e a tela avisa quando o navegador não tem a API. No app, `expo-keep-awake`, háptico, som por `expo-audio` e avisos do sistema com o app no fundo, tudo com fallback no Expo Go.
- **Etapa 5 (#382):**
  - Sequência = dia ativo em todo lugar. Um dia é ativo com ao menos uma área cumprida: refeição, treino, água na meta ou passos na meta. Um cálculo só, sem dois números de sequência.
  - Conquistas: catálogo fechado em 10, com "100 treinos". O contador é N/10, e quem já tem 100 treinos ganha a conquista pela migration.
- **Etapa 6 (#388):**
  - Sem revogação no Fatia: o texto manda remover o conector no app da IA.
  - O endereço do servidor vem da configuração (o `resource` do metadata, com path), nunca escrito no código.
  - Os passos do ChatGPT seguem a prancha; falta o teste com conta real antes do lançamento.
  - "Último acesso" com a autorização ligada à pessoa; a rota lista só as conexões de quem pede.
  - Entrada por Você › IA › Conectar sua IA, no app e na web.
- **Sempre:**
  - O app não vende fora da loja.
  - A foto só é guardada quando vira refeição, com consentimento (ADR 038).
  - Nada de módulo nativo que quebre o Expo Go sem fallback.

## Como retomar

1. Abrir este arquivo e achar a primeira issue em `a fazer` ou `em andamento`.
2. Criar a branch `redesign/<issue>-<slug>` a partir do `main` e baixar as pranchas da issue (`gh issue view <n>`) para `.canvas/project/`.
3. Implementar, validar, abrir a PR (`Closes #n`) e fazer o merge com CI verde. Atualizar este arquivo na mesma PR.
4. No fim da etapa: roteiro de teste para o dono e parada.
