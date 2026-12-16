# Retenção de dados e logging

> Entregável da issue #95 (frente 5 da épica #38). Documenta o que o Fatia guarda, por quanto
> tempo, e — igualmente importante — **o que não guarda**. A Política de Privacidade, servida em
> `/privacy`, aponta para cá para os detalhes técnicos.

## Dados do usuário

| Dado                                                                                                                                                                                  | Onde     | Retenção                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Perfil (`User`)                                                                                                                                                                       | Postgres | Enquanto a conta existir                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Metas de macros (`UserGoals`)                                                                                                                                                         | Postgres | Enquanto a conta existir                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Histórico das metas (`UserGoalsHistory`, #396): o "antes" de cada troca                                                                                                               | Postgres | Enquanto a conta existir; sai na exclusão da conta e entra no export. Apagar o plano da comunidade só tira o vínculo (fica o título)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Metas de nutrientes (`NutrientTarget`)                                                                                                                                                | Postgres | Enquanto a conta existir                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Plano alimentar recebido e trocas (`NutritionPlan` e filhos, `NutritionSwap`, `NutritionPlanLog`)                                                                                     | Postgres | É do aluno: enquanto a conta dele existir, entra no export e sai com a exclusão. Se quem escreveu apaga a conta, o plano fica sem autor (`authorId` nulo). Ver ADR 045                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Plano de treino recebido e agenda (`PlanOffer`, `PlanOfferVersion`, `PlannedSession`)                                                                                                 | Postgres | É do aluno: a oferta, cada versão (retrato, agenda, recado e resposta) e as sessões da agenda entram no export e saem com a exclusão. Recusar não apaga nada. A equipe pode terminar (as sessões futuras saem) ou apagar (a cópia sai da conta dela; o treino registrado fica, e a oferta fica com `removedAt` para o export) (#402). Se quem enviou apaga a conta, a oferta fica sem autor (`authorId` nulo). Ver ADR 014 e ADR 042                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Anotações da equipe (`MemberNote`)                                                                                                                                                    | Postgres | Sobre a pessoa, numa comunidade, e visíveis a ela (só leitura). Entram no export dela; saem quando ela sai ou é removida da comunidade, com a comunidade e com a conta dela. Se quem escreveu apaga a conta, a nota fica sem autor (`authorId` nulo). Ver #402                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Comentário da equipe no treino feito (`SessionFeedback`)                                                                                                                              | Postgres | Reação e/ou até 500 caracteres (code points) de quem da equipe tem `WORKOUT` liberado, um por pessoa da equipe, sessão e comunidade; o aluno lê (só leitura, ADR 048). É do aluno: **fica mesmo depois que o autor sai da comunidade**. Sai no export de quem recebeu e de quem escreveu. Sai quando o aluno sai ou é removido da comunidade, com a sessão, com a comunidade e com a conta dele. Se quem escreveu apaga a conta, fica sem autor (`authorId` nulo). Ver #399                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Questionários da equipe e respostas (`Questionnaire`, `QuestionnaireQuestion`, `QuestionnaireDispatch`, `QuestionnaireResponse`, #391)                                                | Postgres | O questionário, as perguntas e cada envio (com o retrato das perguntas e o prazo) são da comunidade: saem com ela, e apagar o questionário leva os envios e as respostas. Se quem montou ou enviou apaga a conta, fica sem autor, e a resposta daquele envio não é mais lida por ninguém. A **resposta** (pedido em aberto, rascunho, enviada ou pulada, com as respostas e o "atrasado") é dado de saúde da pessoa: só quem pediu lê, com linha em `ProfessionalAccessLog`; nunca entra em agregado nem relatório. Entra no export dela com as perguntas que ela viu e o nome de quem pediu; sai quando ela sai ou é removida da comunidade, com a comunidade, com o questionário e com a conta dela. O rascunho sem conexão fica no aparelho até subir: no app, um JSON na pasta do app; na web, `sessionStorage` (some ao fechar a aba). O aviso (push e sino) leva só o título do questionário e quem pediu, nunca a resposta |
| Automações da equipe (`Automation`, `AutomationRun`, #409)                                                                                                                            | Postgres | A regra (gatilho, ação, os ids que ela aponta, quem criou, quem pausou e o contador) é da comunidade e sai com ela; apagar a regra leva as execuções. Cada execução guarda a pessoa (associação), o evento, o estado, o motivo da falha em frase e o id do que criou (oferta, envio de questionário ou assento), nunca dado de saúde. Entra no export da pessoa (`automationRuns`); sai quando ela sai ou é removida da comunidade e com a conta dela, e o contador da regra fica (só o agregado). Se quem criou ou pausou apaga a conta, o campo fica vazio e a regra para de rodar (falha visível)                                                                                                                                                                                                                                                                                                                              |
| "Visto" do Para revisar (`ReviewSeen`) e o aviso diário de em risco (`riskDigest`)                                                                                                    | Postgres | Marca de quem da equipe já viu um treino, meta, resposta de plano ou resposta de questionário (#391). Sai quando qualquer um dos dois sai da comunidade, com a comunidade e com a conta de qualquer um. Sai no export de quem marcou. O limite de dias (`Group.riskDays`) é configuração da comunidade. Ver #399                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Relatório mensal por e-mail (`Group.weeklySessionsGoal`, `reportEmailEnabled`, `reportEmailMonth`, `reportEmailClaimedAt`, `GroupMembership.reportEmail`, `User.reportEmailOptOutAt`) | Postgres | Configuração da comunidade (meta da equipe, e-mail ligado, último mês mandado), a marca de quem da equipe recebe (sai com a associação) e o descadastro da pessoa (sai com a conta e entra no export). O relatório em si não é guardado: é calculado na hora, só agregado. Ver #400                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Retrato do relatório do mês fechado (`MonthReportSnapshot`)                                                                                                                           | Postgres | Os números agregados de um mês fechado, já suprimidos (mínimo de 5), sem nenhum id ou nome de pessoa: calculado uma vez para que a saída de alguém não mude nem revele o mês que passou. Sai com a comunidade (cascata na exclusão). Não entra no export de ninguém: não é dado de uma pessoa. Ver #400                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Metas pessoais (`Goal`)                                                                                                                                                               | Postgres | Enquanto a conta existir                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Refeições e itens (`Meal`, `MealItem`)                                                                                                                                                | Postgres | Enquanto a conta existir                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Alimentos custom (`Food` com `createdByUserId`), com micronutrientes e o código de barras que a pessoa vinculou (#375)                                                                | Postgres | Enquanto a conta existir; saem no export (todas as colunas) e vão com a conta. O código é da pessoa, não é cache do Open Food Facts (ADR 017)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Exercícios custom (`Exercise` com `createdByUserId`)                                                                                                                                  | Postgres | Enquanto a conta existir                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Planos (com a configuração de cada exercício e a série por série, #378), sessões e séries de treino                                                                                   | Postgres | Enquanto a conta existir; saem no export com todas as colunas e vão com a conta                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Favoritos de exercício (`FavoriteExercise`, #378)                                                                                                                                     | Postgres | Enquanto a conta existir; saem no export (com o nome do exercício) e vão com a conta                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Sensação do treino (`WorkoutSession.feeling`) e respostas pós-treino (`WorkoutCheckin`, #377)                                                                                         | Postgres | Enquanto a conta existir; saem no export dentro de cada sessão e vão com a conta (`Cascade`). A equipe lê as respostas só com Treino liberado, com linha em `ProfessionalAccessLog`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Peso, passos, hidratação                                                                                                                                                              | Postgres | Enquanto a conta existir                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Assinatura do plano (`UserSubscription`)                                                                                                                                              | Postgres | Enquanto a conta existir                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

**Não há expiração automática.** O histórico é o produto: um registro de peso de dois anos atrás
é exatamente o que dá valor ao gráfico de progresso. Apagar por idade seria destruir a
funcionalidade.

Ao apagar a conta, tudo acima vai embora imediatamente, pelos `onDelete: Cascade` a partir de
`User` em `packages/db/prisma/schema.prisma`. Não há soft delete, não há lixeira, não há período
de carência.

### Plano PRO e pagamento (ADR 024)

- **`UserSubscription`** guarda origem, status, intervalo, datas e o id da assinatura no provedor.
  Vai embora com a conta (`Cascade`) e sai no `export_my_data` (sem o link de pagamento, que é do
  provedor). Antes de apagar, a recorrência do Asaas é cancelada; a de loja a pessoa cancela na
  loja.
- **`User.asaasCustomerId`** é o único elo com o cliente no Asaas. O **CPF** vai ao Asaas no
  checkout (exigência para emitir cobrança) e **não é gravado** no Fatia; cartão nunca passa por
  nós. Nome, e-mail e CPF ficam no Asaas sob a retenção fiscal dele.
- **`BillingWebhookEvent`** guarda o id do evento, o tipo e um payload **mínimo** (id da
  assinatura, status, data de vencimento) — nada de nome, e-mail ou CPF. Não tem `userId`, então
  não vai embora com a conta e não entra no export: é a trilha de idempotência e de auditoria do
  que o provedor disse. Sem expiração automática hoje; uma rotina de expurgo por idade é dívida
  aberta, sem urgência porque a linha não identifica ninguém sem a assinatura apagada.
- **`AiUsage.paidBy`** registra quem bancou a chamada (`USER`, `GROUP`, `INSTANCE`), sem nada do
  conteúdo.

## Compartilhamento com profissional (B2B)

Quem entra numa academia dentro do Fatia gera três coisas novas, e nenhuma delas é dado de saúde:
a associação ao grupo, o **consentimento** que o titular concede a um profissional, e a **trilha**
de quem leu o dado dele. Desenho em [ADR 014](./ADR/014-compartilhamento-b2b-copia-e-vinculo.md);
quem pode o quê, em [PERMISSIONS.md](./PERMISSIONS.md).

| Dado                                                                                       | Onde               | Retenção                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------------------------------------------------------ | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Associação ao grupo (`GroupMembership`)                                                    | Postgres           | Enquanto a conta existir. Sair marca `status` e `leftAt`                                                                                                                                                                                                                                                                                                                                                                                          |
| Consentimento (`ProfessionalLink`)                                                         | Postgres           | Enquanto a conta existir — **revogar não apaga a linha**                                                                                                                                                                                                                                                                                                                                                                                          |
| Trilha de acesso (`ProfessionalAccessLog`)                                                 | Postgres           | Enquanto a conta existir                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Consentimento à equipe (`consentScopes`)                                                   | Postgres           | Na associação; reescrito quando a pessoa muda                                                                                                                                                                                                                                                                                                                                                                                                     |
| Convite (`GroupInvite`)                                                                    | Postgres           | Enquanto a comunidade existir; só o hash do token                                                                                                                                                                                                                                                                                                                                                                                                 |
| Ações em massa do painel (`GroupAuditLog`)                                                 | Postgres           | Enquanto a comunidade existir; só ação, ids e contagem. Quem fez vira nulo ao excluir a conta                                                                                                                                                                                                                                                                                                                                                     |
| E-mail de quem foi convidado                                                               | Postgres           | **30 dias** depois do uso, do vencimento ou da revogação                                                                                                                                                                                                                                                                                                                                                                                          |
| Assentos (`GroupSeatPool`, `…Assignment`)                                                  | Postgres           | Enquanto a comunidade existir; atribuição tem `revokedAt`                                                                                                                                                                                                                                                                                                                                                                                         |
| Faturas dos assentos (`GroupSeatInvoice`)                                                  | Postgres           | Enquanto a comunidade existir; valor, vencimento, status e o link do Asaas, sem dado de pessoa                                                                                                                                                                                                                                                                                                                                                    |
| Planos prontos e dicas (`GroupPlanTemplate`, `GroupTip`)                                   | Postgres           | Enquanto a comunidade existir. São da comunidade: quem publicou e apaga a conta vira "Equipe" (`authorId` nulo)                                                                                                                                                                                                                                                                                                                                   |
| Cópia adotada (`WorkoutPlan`, `MealTemplate` com `fromTemplateId`)                         | Postgres           | É da pessoa, como qualquer plano dela; apagar o modelo só tira a proveniência                                                                                                                                                                                                                                                                                                                                                                     |
| Mídia publicada (`MediaFile` + objeto no bucket)                                           | Postgres + R2      | Enquanto o item que a usa existir. Sem EXIF/GPS. Pendente ou sem uso: 24 h. Apagar a comunidade ou a conta da dona apaga os objetos                                                                                                                                                                                                                                                                                                               |
| Catálogo da comunidade (`GroupExerciseGuide`, exercício da casa)                           | Postgres + R2      | Enquanto a comunidade existir. Exercício da casa que alguém usa fica, sem comunidade, no plano e no histórico dessa pessoa                                                                                                                                                                                                                                                                                                                        |
| Agente da comunidade (`GroupAgent`)                                                        | Postgres + R2      | Enquanto a comunidade existir. A conversa guarda só qual comunidade (`agentGroupId`), que fica nula quando ela é apagada                                                                                                                                                                                                                                                                                                                          |
| Desafios (`GroupChallenge`, participações, apelido)                                        | Postgres           | Enquanto a comunidade existir. Sair da comunidade tira a pessoa do ranking; apagar a conta apaga as participações e o apelido                                                                                                                                                                                                                                                                                                                     |
| Foto do chat (`MediaFile` com `chatMessageId` + objeto no bucket)                          | Postgres + R2      | **Passageira: 24 h** depois de enviada, presa à mensagem ou não ([ADR 046](./ADR/046-foto-do-chat-guardada.md), que cede à [038](./ADR/038-foto-da-refeicao-guardada.md)). Só fica a que virou foto de refeição (`promoteChatPhotoToMeal`, com "guardar as fotos" ligado), e aí vale a regra da foto do prato. JPEG de até 1280 px, sem metadado. Apagar a conversa apaga as fotos dela; apagar a conta apaga todas. Entra no export, na mensagem |
| Mural (`GroupPost`, imagens, reações, comentários, denúncias)                              | Postgres + bucket  | Enquanto a comunidade existir. O autor apaga o post (e as imagens); removido pela equipe fica visível só ao autor. Apagar a conta apaga tudo o que a pessoa publicou, reagiu e denunciou, com as imagens                                                                                                                                                                                                                                          |
| Sessão presencial (`InPersonSession`, #414)                                                | Postgres           | Rascunho da equipe até o aceite: vence em 2 h sem aceite e em 24 h sem salvar, e é esvaziado ao recusar. Sai com a conta do aluno ou de quem registrou. Salva, vira treino do aluno (`recordedByUserId` vira nulo se quem registrou apagar a conta) e segue a regra dos treinos                                                                                                                                                                   |
| Agenda (`GroupClass`, `GroupEvent`, `AgendaInterest` "Vou", #397)                          | Postgres           | Enquanto a comunidade existir. O "Vou" é da pessoa: sai no export, deixa de contar ao sair da comunidade e é apagado com a conta. O treino de "Registrar a aula" é treino da pessoa e segue a regra dos treinos                                                                                                                                                                                                                                   |
| Avisos no celular (`UserDevice`, `NotificationPreference`)                                 | Postgres           | O aparelho fica até a pessoa sair da conta no app, tirá-lo pela web, a Expo dizer que o token morreu, ou passar de 10 (sai o mais antigo). Apagar a conta apaga aparelhos e preferências. O export leva a plataforma e as datas, sem o token. O texto do aviso não é guardado                                                                                                                                                                     |
| Navegadores com avisos (`WebPushSubscription`, ADR 036)                                    | Postgres           | Até a pessoa desligar, o serviço dizer que acabou (404/410), passar de 10 por conta ou a conta ser apagada. O export leva só as datas                                                                                                                                                                                                                                                                                                             |
| Tickets da Expo (`PushTicket`) e janelas de agrupamento (`PendingNotice`)                  | Postgres           | No máximo 24 h e 10 min; sem conteúdo (a janela de reações guarda só o nome de quem reagiu por último), apagados com a conta                                                                                                                                                                                                                                                                                                                      |
| Lembretes pessoais (`Reminder`, #389) e silêncio noturno (`User.quiet*`)                   | Postgres           | Até a pessoa apagar o lembrete ou a conta (cascata). O export leva a regra (tipo, modo, horários, dias, ligado) e o último envio, sem os contadores do dia. O texto do aviso não tem número nem dado de saúde e não é guardado além da central do sino                                                                                                                                                                                            |
| Central de avisos do sino (`InboxNotice`, #373)                                            | Postgres           | 90 dias: o que passou disso sai na próxima gravação para a pessoa. Título e texto são os do push, sem dado de saúde. Vai no export e é apagada com a conta                                                                                                                                                                                                                                                                                        |
| Marca e seções da comunidade (`Group.brandColor`, `coverFileId`, `hiddenSections`)         | Postgres + R2      | Enquanto a comunidade existir. A capa é `MediaFile` `group_cover`: trocar ou remover apaga o arquivo, e apagar a comunidade apaga tudo. Esconder uma seção é só visual: nada do aluno é apagado nem desligado (#413)                                                                                                                                                                                                                              |
| Tipo e guia da comunidade (`Group.kind`, `setupSteps`, `setupHiddenAt`, `setupRepeatedAt`) | Postgres           | Enquanto a comunidade existir. Academia ou personal (só na patrocinada) e os passos do guia de primeiros passos marcados pelo dono, mais quando ele escondeu ou repetiu o guia. Configuração da comunidade, sem dado de aluno; os passos feitos pela ação são calculados na hora. A recusa de convite (`GroupInvite.declinedAt`, #401) avisa quem convidou e o dono (#372)                                                                        |
| Chaves de API da comunidade (`GroupApiKey`, #413)                                          | Postgres           | Enquanto a comunidade existir. Só o sha256 e os 4 últimos caracteres; o valor aparece uma vez, na criação. Revogar preenche `revokedAt` e corta na hora. Apagar a conta de quem criou só zera o autor; apagar a comunidade apaga as chaves                                                                                                                                                                                                        |
| Uso das chaves (`GroupApiCall`) e cota do mês (`GroupApiMonthUsage`)                       | Postgres           | **90 dias** para o log por chamada (chave, rota e hora, sem dado de pessoa), apagado a cada 6 h (`ApiCallRetention`). O contador é por comunidade e por mês e fica enquanto a comunidade existir. A chave nunca lê dado de saúde, nem com consentimento                                                                                                                                                                                           |
| O que o profissional leu                                                                   | **Não armazenado** | —                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

**Revogar preenche `revokedAt`, nunca apaga.** É a linha revogada que responde "quem teve acesso a
quê, e quando" — apagá-la destruiria exatamente a prova que o titular pode querer depois. O mesmo
vale para conceder de novo: nasce uma linha nova, e a antiga fica com a sua janela de vigência.

**O e-mail do convidado é dado de terceiro**, e por isso tem prazo: o expurgo apaga o endereço 30
dias depois de o convite ser usado, aceito, recusado, vencer ou ser revogado (o convite sem prazo, só de link, não tem e-mail) — ao subir a API, a cada 6 horas e a cada
convite novo (`InviteService.purgeOldEmails`). O convite fica, sem o e-mail, porque responde quem
convidou e quando. O consentimento dado ao entrar fica na associação (`consentScopes`, `consentAt`) e
sai no `export_my_data` junto com os assentos da própria pessoa; os convites que ela criou saem sem o
e-mail de quem foi convidado, e saem também os convites que ela recebeu (`invitesReceived`) e as ações em massa que ela fez no painel (`panelActions`, `GroupAuditLog`: só ids e contagem). Excluir a conta revoga os convites abertos que ela criou e apaga o e-mail dela de todos os convites.

**A trilha registra que houve leitura, nunca o conteúdo lido.** Guardar o que foi lido criaria uma
segunda cópia do dado de saúde dentro da tabela cujo propósito é protegê-lo. Ficam a data, a
categoria, a operação, quem tentou e se foi barrado.

`ProfessionalAccessLog.professionalId` é string **sem FK**, de propósito: se o profissional apagar a
conta dele, o titular continua conseguindo responder "quem olhou meu dado" — o que se perde é só o
nome, que passa a sair nulo. Na outra ponta, `subjectUserId` é FK com `onDelete: Cascade`: a trilha
é do titular e some com ele no `delete_my_account`, como todo o resto. Não há retenção residual.

Os dois — consentimento e trilha — saem no `export_my_data`, porque são dado do titular (LGPD art.
18 V). O que **não** sai é a lista de pessoas que o titular atende, quando ele é o profissional:
essa é a clientela dele, e é dado de terceiro.

### O que o redesign acrescenta (planejado)

Dado novo das telas do redesign, com a issue que o cria ([`DADOS_REDESIGN.md`](./DADOS_REDESIGN.md)).
Cada linha entra nesta página, no export e na exclusão no PR da issue dona.

| Dado                                                                                                                                               | Retenção                                                                                                                                                             | Issue / ADR                                                                                            |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Telefone para WhatsApp e a permissão "equipe pode me chamar"                                                                                       | Enquanto a conta existir; desligar a permissão esconde o número da equipe. **A conversa não é guardada**: o painel só abre o link `wa.me` com o número               | #387, #401, #402                                                                                       |
| Foto da refeição                                                                                                                                   | Enquanto a refeição existir; apagar a foto, a refeição ou a conta apaga o arquivo; só com a escolha "guardar fotos"                                                  | #374, [ADR 038](./ADR/038-foto-da-refeicao-guardada.md)                                                |
| Foto de check-in de desafio                                                                                                                        | Até 30 dias depois do fim do desafio; anulada, apagada na decisão; sair da comunidade, sair do desafio ou apagar a conta apaga na hora                               | #395, [ADR 044](./ADR/044-desafios-com-revisao.md), [047](./ADR/047-checkin-com-foto-aceite-e-fila.md) |
| Preferência de tema (Sistema/Escuro/Claro)                                                                                                         | Só no aparelho (`localStorage`, armazenamento local do app); não vai à API                                                                                           | #368, [ADR 041](./ADR/041-tema-claro.md)                                                               |
| Foto de perfil (`MediaFile` `user_avatar`) e quem vê (`avatarVisibility`)                                                                          | Até a pessoa trocar ou remover a foto, ou apagar a conta: o arquivo sai do bucket na hora. EXIF removido no aparelho e no servidor. Sai no export (`mediaUploaded`)  | #387                                                                                                   |
| Apelido, bio (até 140), "Guardar fotos das refeições" e unidades de exibição (carga, distância)                                                    | Colunas de `User`: vão embora com a conta e saem no export. As unidades mudam só a tela; nada registrado é convertido                                                | #387, [ADR 038](./ADR/038-foto-da-refeicao-guardada.md)                                                |
| Novidades lidas (`UserNewsRead`; as do painel com id `painel-`, #413) e tutoriais vistos (`UserTutorialSeen`)                                      | Enquanto a conta existir (cascade); saem no export. O conteúdo das novidades e dos tutoriais vive em código, não é dado da pessoa                                    | #387                                                                                                   |
| Ideias enviadas (`FeedbackIdea`), com a área do painel (`area`, #413)                                                                              | Enquanto a conta existir (cascade); saem no export                                                                                                                   | #387                                                                                                   |
| Onboarding salvo a cada passo (`onboardingStep`, rascunho `onboardingDraft`) e o cartão "Primeiros passos" (`firstStepsSince`, `firstStepsDoneAt`) | Colunas de `User`: o rascunho (metas ainda não aceitas) é apagado ao concluir as metas ou o onboarding; tudo vai embora com a conta e sai no export                  | #371                                                                                                   |
| Link de exportação (`DataExport`)                                                                                                                  | Só o hash do token, com validade de 24 h; os vencidos da pessoa saem no pedido seguinte e todos vão com a conta. O arquivo é montado no download e não fica guardado | #387                                                                                                   |

### Avaliação física (#383)

- **Avaliação (`BodyAssessment`, com as métricas próprias em `AssessmentCustomValue`):** peso,
  altura, circunferências, dobras (com o % do Pollock 7 calculado), bioimpedância, testes, PA e FC
  de repouso e observações. É dado de Corpo da pessoa, guardado enquanto ela não apagar a
  avaliação ou a conta (cascata). Quem registrou fica como `authorId` e vira nulo se essa conta
  sumir. O peso da avaliação também grava um `WeightLog`, que sai junto quando a avaliação é
  apagada. A que a equipe registra junto nasce **a confirmar**: fica fora do histórico, da
  comparação e do peso até a pessoa aceitar, e descartar a apaga de vez.
- **Pedido da equipe (`AssessmentRequest`, `AssessmentCustomMetric`):** seções, métricas
  próprias, prazo, repetição, quem faz e status, sem medida nenhuma. Some com a comunidade
  (cascata) ou com a conta da pessoa; quem pediu vira nulo se a conta dele sumir. A repetição cria
  o próximo pedido 7 dias antes do prazo, só enquanto a pessoa continua na comunidade.
- **PDF da comparação:** montado a cada baixa e nunca guardado. O link (`AssessmentPdfLink`)
  guarda só o sha256 do token e os ids das duas avaliações, vale 10 minutos, e os vencidos da
  pessoa saem no link seguinte e com a conta. O link gerado pela equipe confere de novo a porta
  de leitura na baixa: revogar Corpo corta o link na hora, e a baixa entra na trilha.
- **Export LGPD:** `bodyAssessments` (medidas, quem registrou pelo nome, métricas próprias, a
  confirmar ou não) e `assessmentRequests` (comunidade, quem pediu, prazo, repetição, status). O
  que a pessoa registrou ou pediu **como equipe** é dado do aluno e sai no export dele.
- **Leitura pela equipe:** só com Corpo liberado, e cada leitura, comparação, link de PDF e baixa
  entra em `ProfessionalAccessLog`, inclusive a negada. Nenhum agregado, ranking ou desafio usa
  medida corporal.

### Comunidade de demonstração (#412)

A demo é da dona e de mais ninguém. A comunidade (`Group.isDemo`, `demoOwnerId`) e a aluna fictícia
Ana Exemplo (`User.demoGroupId`, e-mail em `.invalid`, sem login no Logto) carregam só dado inventado
pelo seed: metas, plano, treinos feitos, refeições, peso, água e um desafio.

- **Retenção:** enquanto a dona quiser. "Apagar demo" apaga a comunidade e a Ana na hora, com tudo
  dela; excluir a conta da dona faz o mesmo (a Ana sai antes da conta, na mesma transação).
- **Sessão "Abrir no app como Ana Exemplo" (`DemoSession`):** só o hash do token, 30 minutos. As
  vencidas da mesma demo saem quando a dona abre outra; todas saem com a demo ou com a conta.
- **Export:** a dona leva `demoCommunity` (nome, data e o nome da aluna fictícia, sem os registros
  inventados). A Ana não aparece no export, na lista de alunos, nos relatórios, nos assentos, nas
  métricas, na cota da API nem em nenhuma outra conta; não recebe e-mail, push nem WhatsApp, e
  nenhum aviso da demo chega a pessoa de verdade.

O compartilhamento passa a ter **6 categorias**: as 5 de hoje (`WORKOUT`, `NUTRITION`, `BODY`,
`HABITS`, `GOALS`) e "Fotos das refeições" (ADR 038). A equipe só vê o que o membro liberou, por
papel ([ADR 043](./ADR/043-papeis-da-equipe.md)), e toda leitura — inclusive a negada — fica em
`ProfessionalAccessLog`, com a retenção da tabela acima.

## Dados que NÃO são armazenados

- **Fotos de refeição que não viraram refeição.** Com "Guardar as fotos das refeições" desligado
  (ou ainda sem resposta), a imagem **transita**, é analisada e é descartada, como na
  [ADR 004](./ADR/004-sem-armazenamento-fotos.md) e na
  [ADR 020](./ADR/020-foto-e-audio-trafegam-sem-persistencia.md). Ligada, a foto é guardada no
  reconhecimento e espera a refeição; se a pessoa desistir, a faxina a apaga em até 2 h. Uma foto
  guardada fica no bucket privado (`users/{userId}/…webp`, sem EXIF, lida só por URL assinada de
  minutos) enquanto a refeição existir — ver a tabela acima e a
  [ADR 038](./ADR/038-foto-da-refeicao-guardada.md). Backup do bucket segue o do armazenamento de
  mídia; apagar a foto, a refeição ou a conta tira o arquivo do bucket na hora. No export, a refeição
  leva os metadados da foto e, pelo link de baixar, uma URL assinada que vale 24 h.
- **Áudio do chat.** O áudio do ditado vai ao provedor naquele turno e some com a requisição; do
  banco, só sai quanto a transcrição custou, em tokens. A **foto** do chat deixou de estar nesta lista: desde a
  [ADR 046](./ADR/046-foto-do-chat-guardada.md) ela é guardada por 24 h, ou com a refeição que
  virou (ver a tabela acima e "Foto no chat", abaixo).
- **Senhas.** Removidas na [ADR 008](./ADR/008-logto-oidc-provider.md) — a migration
  `20260510190000_logto_auth_adr008` dropou a coluna `passwordHash`. A credencial vive no Logto.
- **Meios de pagamento.** A instância pública é gratuita.
- **Localização, contatos, agenda** ou qualquer dado do dispositivo.

## O que sai para provedor de IA

> Entregável da issue #136. Desenho na
> [ADR 020](./ADR/020-foto-e-audio-trafegam-sem-persistencia.md), que complementa a
> [ADR 004](./ADR/004-sem-armazenamento-fotos.md) e a
> [ADR 015](./ADR/015-agente-python-langgraph-cliente-mcp.md).
>
> **Pendente de revisão jurídica (#112).** O mecanismo descrito abaixo é o que o código faz — isso é
> verificável hoje, e há teste para as partes que dão para testar. A redação definitiva de
> `/privacy` e `/terms`, a identificação nominal do subprocessador de modelo e a forma do
> consentimento específico dependem do dono e da #112. Enquanto ela não fecha, **nenhuma
> funcionalidade de IA hospedada vai a produção** — é o portão que a épica #133 descreve.

Existem **dois caminhos de IA**, e eles coexistem no mesmo usuário, no mesmo dia
([ADR 018](./ADR/018-inferencia-hospedada-fora-do-mcp.md)). Eles tratam o dado de formas
diferentes, e confundi-los é o que tornava a descrição anterior desta seção falsa.

**Caminho 1 — a IA do próprio usuário, pelo MCP.** É como o produto funciona hoje. O usuário
conecta a IA dele (o Claude, o ChatGPT ou outro app com MCP) ao `/mcp` e conversa. Se fotografa um
prato, quem olha a imagem é a IA **dele**, na assinatura **dele**; o Fatia recebe só a chamada de
tool com o resultado já estruturado. A imagem nunca chega aqui. O tratamento dessa conversa é regido
pela política do fornecedor do app (a da Anthropic, no Claude; a da OpenAI, no ChatGPT), não por
esta (#571). Custo de inferência para a Fatia: zero, por construção.

**Caminho 2 — a IA hospedada pela Fatia.** O código existe — reconhecimento por foto (#139), chat
hospedado e ditado (#141). O destino revisado é o **OpenRouter** (host `openrouter.ai`), servindo o
modelo **GLM 5.3 Flash** (`z-ai/glm-5.3-flash`, da Z.ai) para texto e visão e o **Gemini 3.5 Flash
Lite** (`google/gemini-3.5-flash-lite`, do Google) para o áudio do ditado (#488), e só em endpoint de
retenção zero (ver adiante). Ligar isso na instância oficial continua dependendo da #112 e do
consentimento específico. Aqui o conteúdo sai do dispositivo, atravessa o `apps/api`, vai ao
`apps/agent` e de lá ao provedor, pelo OpenRouter. É este caminho que a tabela abaixo descreve.

| Capacidade                  | O que vai ao provedor                                                                                                                                                                                 | Persistido?                                                                                                                                                 |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Visão — registro por foto   | a imagem do prato, reencodada em JPEG **sem EXIF**, e o prompt                                                                                                                                        | **não**                                                                                                                                                     |
| Texto — chat                | a mensagem, as últimas falas da conversa, os resultados das tools lidas, as memórias, o fuso                                                                                                          | a conversa, sim — em `Message`; ver adiante                                                                                                                 |
| Visão — rótulo (#375)       | a foto da tabela nutricional, reencodada em JPEG **sem EXIF**, e o prompt                                                                                                                             | **não** — só o custo em `AiUsage` (`label_photo`)                                                                                                           |
| Visão — foto no chat        | tudo o que o texto leva, mais até três fotos da mensagem, recodificadas **sem EXIF**                                                                                                                  | **sim**, no bucket, por 24 h (ADR 046), salvo a que virou refeição                                                                                          |
| Transcrição — ditado (#141) | o áudio gravado (até 150 s) e o formato dele, ao Gemini 3.5 Flash Lite                                                                                                                                | **não** — só o custo em tokens, em `AiUsage` (`transcription`)                                                                                              |
| Busca na web (chat, #384)   | só a pergunta da busca, escrita por uma chamada à parte que vê só a última mensagem da pessoa (sem perfil, memórias, dados da conta nem o resto da conversa), depois sem e-mail, telefone e documento | fora da retenção zero: a Exa, via OpenRouter, segue a política dela; aqui, só a contagem. A chamada que escreve a pergunta vai ao modelo, com retenção zero |

A linha do chat é diferente das outras, e é por isso que ela está escrita por extenso: para
responder "o que eu comi ontem", o modelo **precisa ver** o que a pessoa comeu ontem. O resultado
das tools que o agente chama pelo `/mcp` — refeições, peso, treinos — entra no prompt daquela
chamada, junto com o que a pessoa escreveu. Não há como ter o chat sem isso; o que há é não mandar
mais do que isso (o prompt usa as últimas 40 falas, não a conversa inteira) e não mandar quem é.

**Nenhum identificador do usuário acompanha o conteúdo.** Não vai `userId`, e-mail, nome, nem o
Bearer do usuário — o Bearer autentica o `apps/api` e o `/mcp`, e não é repassado ao gateway
(`apps/agent/tests/chat/test_sem_vazamento.py` confere o corpo mandado ao provedor). Do
lado do provedor, nenhuma chamada carrega quem a fez, como já acontece com o Open Food Facts — num
chat, os turnos da mesma conversa se parecem pelo conteúdo, e é só isso que os liga.

**O EXIF é removido no aparelho, antes do envio.** É o único ponto onde isso tem efeito: uma vez
enviada, a localização já vazou. Sem essa remoção, a afirmação de que o Fatia não coleta localização
ficaria falsa por um metadado que ninguém vê olhando o backend.

**Nenhuma imagem nem áudio é armazenado em ponto nenhum do caminho que este repositório opera.**
Não há bucket, não há disco, não há coluna, nem no `apps/api` nem no `apps/agent` — nem no
checkpoint do agente. Os bytes vivem em memória durante a requisição. O texto do chat é a exceção
declarada: ele é o histórico que a pessoa vê, e tem seção própria. O que está fora do repositório — o gateway e o provedor de modelo — é tratado
nos dois parágrafos seguintes, e é tratado à parte de propósito: uma promessa em nome de terceiro
que ninguém consegue conferir é o defeito que a #136 existe para eliminar, não algo a repetir aqui.

**Retenção zero é exigida em cada chamada.** O OpenRouter é um roteador: o mesmo nome de modelo é
servido por dezenas de empresas, cada uma com a sua política, e sem nada no pedido a chamada cai em
qualquer uma delas — inclusive nas que guardam o prompt ou treinam com ele. Toda requisição do
`apps/agent` ao OpenRouter leva no corpo `provider: {"zdr": true, "data_collection": "deny"}`, que
restringe a rota aos endpoints de retenção zero e aos que não usam o dado para treinar; se nenhum
endpoint do modelo cumprir as duas, o OpenRouter recusa a chamada. A exigência mora em
`ZERO_RETENTION_ROUTING` (`apps/agent/src/fatia_agent/allowed_models.py`), só vai para o host que a
tem — a OpenAI recusa campo desconhecido com 400 —, e um host não entra em `ALLOWED_HOSTS` sem ela
(`apps/agent/tests/test_allowed_models.py`). Coberto por
`apps/agent/tests/providers/test_openai_compat.py`.

**O log do Cloudflare AI Gateway é desligado em cada chamada**, para quem opera uma instância
atrás dele. O Cloudflare AI Gateway grava corpo de requisição
e corpo de resposta **por padrão** — registrar é o produto dele. Sem nada no caminho, a foto do
prato e a resposta do modelo ficariam retidas e legíveis no painel da Cloudflare, e o parágrafo
acima seria verdadeiro só dentro deste repositório. Toda requisição do `apps/agent` leva
`cf-aig-collect-log: false`, que desliga o registro daquela chamada
(`apps/agent/src/fatia_agent/providers/openai_compat.py`). O header vai **sempre**, e não só quando
o endpoint parece remoto: a derivação de "isto é local?" é justamente o que um proxy reverso em
`localhost` engana. Para quem não é o gateway, é um header desconhecido e ignorado. Coberto por
`apps/agent/tests/providers/test_openai_compat.py`.

Desligar pela chave do painel do gateway resolveria igual — e é uma promessa que depende de alguém
lembrar de uma configuração, que é a classe de defeito que a #136 existe para eliminar. Quem opera
uma instância própria deve fazer **as duas coisas**: o header cobre o caminho do código, a opção do
painel cobre qualquer chamada que não venha daqui.

**Dentro do fornecedor, quem responde é a política dele.** Este documento afirma o que o
repositório sustenta e o que cada pedido exige. O que o OpenRouter e a empresa que atende a chamada
fazem por dentro não é executável a partir daqui: vale a política de retenção zero do OpenRouter e
a declaração de cada endpoint aceito por ela. A redação jurídica definitiva segue com a #112.

**O destino e o modelo são duas listas fechadas no código**, não variáveis de ambiente
(`apps/agent/src/fatia_agent/allowed_models.py`). O AI Gateway permite trocar de modelo por
configuração, sem deploy — e trocar o modelo troca **o subprocessador que esta seção nomeia**. Sem
a lista, alterar `AI_MODEL_VISION` no painel tornaria este documento falso sem que nenhuma linha do
repositório mudasse, sem erro e sem sintoma.

São **duas** listas porque uma não implica a outra: `ALLOWED_MODELS` diz o que roda, `ALLOWED_HOSTS`
diz para qual máquina os bytes saem. `AI_BASE_URL` mora no mesmo painel do Dokploy e é editável do
mesmo jeito — com um modelo já revisado configurado, bastaria apontá-la para outro proxy compatível
com o protocolo da OpenAI que sirva aquele nome, e a foto sairia para um terceiro não declarado. Com
as duas, a capacidade recusa a chamada **antes de qualquer byte sair**, com `code` próprio para cada
caso, e autorizar um destino ou um modelo novo exige um PR — que é onde a revisão deste texto
acontece. Coberto por `apps/agent/tests/test_allowed_models.py`.

A regra vale para **endpoint remoto**. Uma instância auto-hospedada apontada para um modelo local
(LM Studio) não tem subprocessador nenhum: o dado não sai da máquina, e não há terceiro a declarar.
Quem responde "isto é local?" para fins de privacidade é `PRIVACY_LOCAL_HOSTS`, uma lista separada
da homônima de `settings.py` — aquela decide se `AI_API_KEY` vazia é descuido, e uma conveniência de
credencial não pode mover a fronteira de privacidade. **Escape conhecido e aceito:** um proxy
reverso em `localhost` encaminhando para um gateway remoto passa pelas duas listas; quem opera
instância própria responde pela política dela.

### Registro de uso da IA

Para conter custo (issue #135), cada chamada de IA hospedada gera um registro de **uso**, nunca de
conteúdo: capacidade, provedor, modelo, unidades consumidas, custo estimado, latência, sucesso ou
falha, e a categoria do erro. **Sem prompt, sem resposta, sem nome de alimento, sem os bytes da
imagem.** Um registro de uso com o prompt dentro tornaria falsas, de uma vez, a §"O que é registrado
em log" deste documento e a §Observabilidade de `docs/MCP.md`.

Chamada do caminho 1 não gera registro nenhum aqui — ela não passa por este módulo, por construção.

O registro é `AiUsage`: a funcionalidade (`chat`, `chat_title`, `transcription`), o modelo, o custo
em micro-unidades e se o custo foi de fato medido. **É a única tabela ligada a `User` que não vai
embora com a conta**, e é de propósito: `onDelete: SetNull`. O teto global do dia mede dinheiro que
já saiu do caixa, e apagar a conta não desfaz a fatura — com `Cascade`, quem gastasse o orçamento da
instância e apagasse a conta em seguida devolveria a cota global ao zero. A linha órfã não guarda
nada pessoal: sem o `userId`, sobra um custo e um nome de modelo. Pelo mesmo motivo ela não entra no
`export_my_data` — não há ali nada do titular.

> **Pendência conhecida:** a tabela que guarda o consentimento específico de IA **ainda não existe**
> no `schema.prisma`. Ela depende da #112 e de aprovação do dono, junto da migration. Enquanto não
> existir, não há IA hospedada em produção.

## Consulta ao Open Food Facts (scanner de código de barras)

O scanner (do app nativo e do PWA) procura o código primeiro nos alimentos da própria pessoa (o
vínculo que ela fez, #375); só se não achar consulta o [Open Food Facts](https://world.openfoodfacts.org) para descobrir
o produto embalado a partir do código lido. É a **única transferência de dado para terceiro** no
fluxo de nutrição, e por isso está descrita aqui item a item. Decisão em
[ADR 017](./ADR/017-open-food-facts-para-industrializado.md).

**O que sai daqui:** o número do código de barras, e nada mais.

**O que explicitamente não sai:**

- token, cookie ou cabeçalho `Authorization` — a requisição é anônima do lado do OFF;
- `userId`, e-mail, nome ou qualquer identificador da pessoa;
- corpo de requisição (é um `GET`);
- o que foi comido, a refeição, o horário ou a quantidade — a consulta acontece **antes** de
  qualquer registro, e o registro não é comunicado ao OFF.

O único cabeçalho que identifica algo é o `User-Agent`, que identifica **o aplicativo** (exigido
pelo OFF) e não a pessoa. A lista de cabeçalhos é fechada por teste
(`apps/api/src/nutrition/__tests__/off-food.service.spec.ts`).

| Dado                                | Onde                       | Retenção                             |
| ----------------------------------- | -------------------------- | ------------------------------------ |
| Ficha do produto consultada         | Memória do processo da API | 6 h, ou até o processo reiniciar     |
| Código de barras escaneado          | **Não armazenado**         | —                                    |
| Vínculo entre usuário e código lido | **Não existe**             | —                                    |
| Produto guardado em Meus alimentos  | `Food` `CUSTOM` da pessoa  | até ela apagar o alimento ou a conta |

O cache é do produto, não da pessoa: é chaveado só pelo código de barras, não guarda quem consultou
e some no primeiro deploy.

**Nem a consulta nem o código escaneado aparecem em log.** Isso não é consequência automática de
não escrever `logger.info`: o access log do `pino-http` serializa `url` e `headers` no mesmo objeto,
então a configuração padrão gravaria o código lido **na mesma linha** que o cookie de sessão de quem
leu — exatamente o vínculo que a tabela acima diz não existir. Duas regras em
`apps/api/src/common/logging.ts` fecham isso, e as duas têm teste
(`apps/api/src/common/__tests__/logging.spec.ts`, que sobe um servidor e confere a linha que sai):

1. a rota `GET /api/nutrition/foods/barcode/:code` fica fora do access log;
2. o serializer de requisição troca o `:code` por `***` em qualquer linha, o que cobre também o
   caminho de erro de socket, que o `pino-http` registra mesmo em rota ignorada.

A segunda regra continua necessária mesmo com a lista de permissão do access log geral (ver
"Access log", mais abaixo): aquela descarta a query string inteira, mas preserva o caminho — e o
código escaneado é um **segmento do caminho**, não um parâmetro de query.

A mensagem de aviso de falha do OFF (`off-food.service.ts`) também não inclui o código.

**No scanner, a imagem da câmera não sai do aparelho e não é gravada.** No app, o `expo-camera` faz a
decodificação localmente; no PWA, o `BarcodeDetector` do navegador ou o `@zxing/browser`, que roda
na própria página. O que chega à API é o número já lido (ou digitado). Não há foto, não há upload.

**"Guardar em Meus alimentos" é opcional e é da pessoa.** Desmarcado por padrão, cria um alimento
próprio com o nome e os valores por 100 g do rótulo. Fica sob o isolamento por usuário como qualquer
alimento cadastrado à mão, sai no export e é apagado com a conta. Não guarda o código de barras.
(O registro **por foto** é outro fluxo, descrito na seção seguinte — lá a imagem transita, e é por
isso que ela tem uma seção só dela.)

## Reconhecimento de refeição por foto (app nativo)

O registro por foto (issue #139) manda a imagem do prato para um modelo de visão. **Foto de
refeição é dado sensível** — ela mostra o que a pessoa come e pode capturar o ambiente, outras
pessoas e, pelo EXIF, a coordenada exata de onde ela estava. Por isso esta seção descreve o
trânsito item a item, como a do Open Food Facts.

A funcionalidade é **opcional e desligada por padrão**: sem `AGENT_BASE_URL` configurada, a entrada
por foto não aparece na interface e nada disto acontece. O registro manual nunca depende dela.

### O caminho da imagem

```
app nativo ──JPEG base64──► apps/api ──JPEG sem metadados──► apps/agent ──data URI──► provedor
   câmera/galeria             remove EXIF                      em memória            de visão
   reduz e recomprime         valida e limita
```

**O que sai do aparelho:** a foto, reduzida e recomprimida para JPEG. Nada mais — nem o dia
selecionado, nem a refeição, nem o horário.

**O que sai do `apps/api` para o agente e daí para o provedor:** os **pixels**, e só. A remoção de
metadados acontece aqui, e não no aplicativo, porque uma garantia que depende do cliente não é
garantia: versão antiga do app, PWA que ainda vai existir, um `curl` de quem tem token. Removidos:

- **EXIF (APP1)** — GPS, marca, modelo, número de série, data e hora exata do disparo;
- **XMP, IPTC e perfil ICC** (APP1, APP13, APP2) — autor, software, localização textual;
- **JFIF (APP0)**, inclusive a miniatura embutida, que é uma segunda cópia da imagem e
  sobreviveria a um recorte feito justamente para esconder algo;
- **comentários (COM)**.

Isso é `apps/api/src/nutrition/helpers/strip-exif.ts`, com teste sobre um JPEG real com EXIF real
(`strip-exif.spec.ts`).

**O que explicitamente não sai:**

- `userId`, e-mail, nome ou qualquer identificador da pessoa — o corpo mandado ao agente tem
  exatamente dois campos, `image_base64` e `media_type`, e o schema do agente **recusa** qualquer
  outro (`extra: "forbid"`);
- o `Authorization` do usuário. O `apps/api` autentica-se no agente com um segredo **de serviço**
  (`AGENT_API_KEY`), que identifica o processo e não a pessoa;
- o que foi comido, a refeição, o horário ou a quantidade — o reconhecimento acontece **antes** de
  qualquer registro, e o registro não é comunicado ao agente nem ao provedor.

A lista de cabeçalhos e de campos do corpo é fechada por teste
(`apps/api/src/nutrition/__tests__/meal-recognition.service.spec.ts`).

### Retenção

| Dado                          | Onde                                     | Retenção                            |
| ----------------------------- | ---------------------------------------- | ----------------------------------- |
| Foto do prato                 | Memória dos processos, durante a chamada | Nenhuma: sem bucket, disco ou cache |
| Resultado do reconhecimento   | **Não armazenado**                       | É sugestão até a pessoa confirmar   |
| Itens confirmados pela pessoa | Postgres (`Meal`, `MealItem`)            | Enquanto a conta existir            |
| Vínculo entre usuário e foto  | **Não existe**                           | —                                   |

**Onde a foto pode ficar, e que não é conosco:** o provedor de inferência. Em desenvolvimento é o
LM Studio na própria máquina, e a imagem não sai dela. Fora dela é o OpenRouter e o endpoint de
retenção zero para o qual ele encaminhar — a política de retenção deles vale para essa cópia, e é
por isso que a escolha do provedor é decisão de privacidade, não só de custo.

**Nada da foto aparece em log.** As mensagens de aviso do `MealRecognitionService` trazem o nome
do erro e o status, nunca a imagem nem o nome dos alimentos reconhecidos. Do lado do agente, a
mensagem de erro de validação conta **quantos** campos falharam e não quais, justamente porque o
dump do pydantic traria a lista de alimentos de volta para o log — e alimento é dado de saúde.

### O que o usuário vê antes

O texto da permissão de câmera do app diz que a foto é analisada e descartada, e a tela de captura
repete isso. A confirmação é obrigatória por construção: o reconhecimento **não grava nada**, e a
única forma de a refeição entrar no banco é a pessoa revisar a lista e tocar em registrar.

## Chat com a IA hospedada

A conversa com o assistente da Fatia (`/chat` no PWA) é o único lugar em que o produto guarda o que
a pessoa **escreveu** sobre a própria saúde, em prosa — e não um número. Por isso ela é descrita
aqui item a item. O fluxo está em [`ARCHITECTURE.md`](./ARCHITECTURE.md) §"Chat hospedado"; o estado
do agente, na [ADR 023](./ADR/023-checkpointer-no-postgres-da-fatia.md).

| Dado                                              | Onde                                                 | Retenção                                                                                                                                                                                                                                                                                |
| ------------------------------------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Conversas e mensagens (`Conversation`, `Message`) | Postgres                                             | Enquanto a pessoa não apagar a conversa, e enquanto a conta existir                                                                                                                                                                                                                     |
| Voto na resposta e motivos (`Message.review*`)    | Postgres, na própria mensagem                        | Igual à mensagem                                                                                                                                                                                                                                                                        |
| Pausa aberta — a escrita ou a pergunta à espera   | Postgres, `Message.metadata.interrupt`               | **Até o turno seguinte**, qualquer que seja a resposta                                                                                                                                                                                                                                  |
| Tools do turno e o desfecho de cada uma           | Postgres, `Message.metadata.toolCalls`/`toolResults` | Igual à mensagem. Nome, id e deu certo ou não — **nunca** o resultado                                                                                                                                                                                                                   |
| Cartão da tool (número, série, tabela)            | Postgres, `Message.metadata.artifacts`               | Igual à mensagem. Descartado acima de 32 mil caracteres                                                                                                                                                                                                                                 |
| Tempo e consumo do turno                          | Postgres, `Message.metadata`                         | Igual à mensagem                                                                                                                                                                                                                                                                        |
| Estado do grafo da conversa                       | Postgres, schema `agent_checkpoint`                  | Igual à conversa; apagado com ela e com a conta                                                                                                                                                                                                                                         |
| Trace do turno no Langfuse (ADR 034)              | Langfuse Cloud (EUA), só com as chaves configuradas  | A do projeto no Langfuse (30 dias no Hobby). Texto mascarado, inclusive entrada e saída das tools (ADR 055, cortadas); sem foto, áudio nem id da conta                                                                                                                                  |
| Memórias (`UserMemory`)                           | Postgres                                             | Até a pessoa esquecer, ou apagar a conta                                                                                                                                                                                                                                                |
| Modo da IA por categoria (`AiWriteModeSetting`)   | Postgres                                             | Até a pessoa mudar, ou apagar a conta. Entra no export                                                                                                                                                                                                                                  |
| Gravação automática (`AiAutoWrite`, ADR 039)      | Postgres                                             | O pedido, os retratos de antes e depois, o resultado e o cartão: **24 h** (a janela do Desfazer), menos se o registro for apagado na tela dele ou a gravação for desfeita. Depois fica só tool, categoria, horários e se foi desfeita, até a conversa ou a conta sumir. Entra no export |
| Foto anexada a uma mensagem                       | Memória dos processos, durante o turno               | Nenhuma. Fica só **quantas** foram (`Message.metadata.photos`)                                                                                                                                                                                                                          |
| Áudio do ditado                                   | Memória da aba e dos processos, durante a chamada    | Nenhuma. Fica só o **custo em tokens** da transcrição, em `AiUsage`                                                                                                                                                                                                                     |
| Uso da inferência (`AiUsage`)                     | Postgres                                             | Sobrevive à conta **sem** o `userId` — ver "Registro de uso da IA", acima                                                                                                                                                                                                               |

### As cópias da gravação automática

Cada gravação automática guarda uma cópia do que foi pedido e do registro antes e depois, para o
Desfazer conferir que nada mudou e voltar atrás. São dados de saúde, e a cópia não pode durar mais
que o registro. Por isso o `AutoWriteService` roda uma limpeza a cada 10 minutos e zera `input`,
`result`, `before`, `after` e `card`, marcando `clearedAt`, em três casos:

- passaram as 24 h do Desfazer;
- o registro já não existe, porque foi apagado na tela dele;
- a gravação foi desfeita (aqui a limpeza é imediata, no próprio Desfazer).

Fica a linha com tool, categoria, horários e `undoneAt`, que some com a conversa ou com a conta.
O export LGPD devolve a linha como está: com as cópias enquanto elas existem, sem elas depois.

### O checkpoint do agente

O agente guarda o estado de trabalho de cada conversa num checkpointer do LangGraph, para poder
**pausar** — pedir confirmação de uma escrita, fazer uma pergunta, pedir licença para continuar — e
retomar em outra requisição, depois de um F5 ou de um deploy. Isso é um segundo formato do mesmo
diálogo, e as regras abaixo são o que impede que ele vire um segundo depósito que nenhum documento
descreve:

- **Mesmo banco, schema próprio.** `agent_checkpoint`, no Postgres da Fatia. Nenhum outro serviço,
  nenhum outro banco. A thread é `{userId}:{conversationId}`.
- **O que ele guarda:** as falas da conversa, as chamadas de tool com os resultados que o `/mcp`
  devolveu, as decisões da pessoa sobre cada escrita e os contadores do turno. É dado de saúde, com
  a mesma sensibilidade de `Message`.
- **O que ele nunca guarda:** o Bearer do usuário, que viaja no runtime context e não no estado
  (`apps/agent/tests/chat/test_sem_vazamento.py` lê o checkpoint gravado e procura o token), e os
  bytes de foto ou de áudio — a mensagem com foto é gravada com uma marca no lugar da imagem
  (`apps/agent/tests/chat/test_fotos.py`).
- **Apagar a conversa apaga a thread; apagar a conta apaga todas.** O `onDelete: Cascade` do Prisma
  não alcança um schema que o Prisma não conhece, então a purga é explícita:
  `apps/api/src/chat/checkpoint-purge.service.ts`, por SQL direto no schema e chamada **antes** do
  `delete` da conta — se ela falhar, a conta continua inteira e o erro sobe, em vez de sobrar um
  checkpoint sem dono que a pessoa não teria como apagar. É por SQL daqui, e não por uma chamada ao
  agente, porque a eliminação não pode depender de outro serviço estar no ar.
- **O export não duplica.** A fonte de verdade da conversa é `Conversation`/`Message`, que o
  `export_my_data` já inclui. O checkpoint é descartável: uma thread apagada é reidratada a partir de
  `Message` no turno seguinte.
- **Sem expiração automática**, pelo mesmo motivo do resto deste documento: a conversa é o produto
  enquanto a pessoa a quiser.

### A pausa aberta em `Message`

Uma pausa aberta é gravada na mensagem do assistente (`metadata.interrupt`) para que o cartão de
confirmação volte depois de um F5. Numa confirmação, isso inclui os **argumentos da escrita
proposta** — o alimento, a quantidade. Por isso ela sai da linha no turno seguinte, seja qual for a
resposta: aprovada, virou dado no domínio de destino, onde já tem retenção própria; recusada, não é
dado de ninguém. Guardar a proposta depois disso seria uma segunda cópia com retenção inventada.
O `metadata` não entra no export: é estado de tela, e o que ele descreve já está nas falas.

### Tools e cartões em `Message`

Para a conversa voltar igual depois de um F5, a resposta do assistente guarda, em `metadata`, as
tools que o turno chamou (nome e id), o **desfecho** de cada uma — deu certo, falhou, foi recusada,
com o motivo curto (até 300 caracteres) quando falhou — e o **cartão** que a tela desenhou.

- **O resultado bruto da tool não é gravado.** Ele carrega o dado de saúde que já está no domínio
  de destino (a refeição, o peso); gravá-lo de novo seria uma segunda cópia com retenção inventada.
- **O cartão é gravado.** É o número, a série ou a tabela que a pessoa viu — "1.832 kcal de 1.800 a
  2.200", o peso das últimas semanas —, já agregado pelo `/mcp`. É dado de saúde, com a mesma
  sensibilidade do texto da resposta, que já diz o mesmo em prosa; some com a mensagem, com a
  conversa e com a conta. Um cartão acima de 32 mil caracteres (uma tabela de meses) não é gravado:
  a tela volta sem ele, com o texto intacto.

### Memórias

`UserMemory` guarda o que a pessoa **pediu** para o assistente lembrar ("sou vegetariana"). Não é
inferência do agente sobre ela: guardar passa pela confirmação da tool `save_memory`, em que a
pessoa aprova o texto exato. Os tetos — 50 memórias, 500 caracteres cada — existem porque toda
memória entra em todo prompt do chat, cercada como dado; acima disso a lista deixa de ser "o que
importa lembrar" e vira um segundo histórico pago a cada mensagem.

A pessoa apaga uma memória na tela do chat ou pedindo ao assistente (`forget_memory`, também
confirmável), ou todas de uma vez na tela ("Apagar todas", `DELETE /chat/memories`, sem tool no MCP).
Cada memória pode ter uma categoria (preferência, rotina, treino, hábito) e nunca é lida pela equipe. As memórias saem no `export_my_data` e vão embora com a conta pelo cascade.

### Foto no chat

Desde a [ADR 046](./ADR/046-foto-do-chat-guardada.md), a foto que acompanha uma mensagem é
**guardada por 24 horas** (#384, que fez a 046 ceder à
[ADR 038](./ADR/038-foto-da-refeicao-guardada.md)): a faxina (`MediaService.purgeOrphans`) a apaga
depois disso mesmo presa à mensagem, e o histórico mostra a mensagem sem a foto. Só fica a que virou
foto de uma refeição (`MediaService.promoteChatPhotoToMeal`, chamado pela #385 quando a IA registra
a refeição, e só com "guardar as fotos das refeições" ligado): ela passa a `meal_photo` e segue a
regra da 038. No caminho:

- **no aparelho**, o PWA recodifica a imagem num canvas (`apps/web/src/components/chat/foto.ts`) —
  o JPEG que sai dali só tem pixels, sem GPS, aparelho nem horário — e a sobe direto ao bucket por
  URL assinada (`POST /api/media/chat-photos`). O app sobe o JPEG do seletor, já sem EXIF;
- **na API**, o `confirm` reprocessa no servidor (`MediaService.confirm`): gira, reduz a 1280 px e
  regrava em JPEG sem metadado nenhum, porque a garantia não pode depender do cliente. Até três por
  mensagem, 10 MB cada antes do reprocessamento;
- **no banco**, `MediaFile` guarda a chave, o tamanho e a mensagem (`chatMessageId`, `chatPosition`).
  O turno manda só os ids; a API confere que cada um é da pessoa, pronto e ainda não usado, e lê os
  bytes do bucket;
- **no agente**, nada muda: os bytes chegam em base64 e entram só no prompt daquele turno. O
  checkpoint grava a fala com uma marca no lugar, e o turno seguinte não vê mais a foto;
- **na tela**, `GET /api/chat/conversations/:id` devolve cada foto com uma URL assinada de 10 minutos.

Apagar a conversa apaga as fotos dela (objeto e linha, antes das mensagens), menos a que virou
refeição; apagar a conta apaga todas. O export (LGPD) leva cada foto que ainda existe na mensagem
dela, com link assinado; pelo MCP, sem o link. Instância sem bucket (`MEDIA_S3_*` vazias) continua no caminho da
[ADR 020](./ADR/020-foto-e-audio-trafegam-sem-persistencia.md): a foto vai em base64 no turno, não é
guardada, e `Message.metadata.photos` registra só quantas foram.

### Ditado

O áudio do ditado vive na memória da aba enquanto grava, vai cru à API (`POST /api/chat/transcribe`)
e dela ao agente, que o manda ao provedor de transcrição e devolve o texto. Desde a #488 o provedor é
o **Gemini 3.5 Flash Lite** (`google/gemini-3.5-flash-lite`), pelo OpenRouter, com a mesma exigência
de retenção zero e de não-treinamento do resto: o áudio vai numa chamada de chat (`input_audio`), que
é o caminho em que o OpenRouter aplica o `provider.zdr`. Nada do áudio é gravado ou logado em ponto
nenhum; quando o agente não consegue ler a duração do contêiner, o log diz só o formato e o tamanho
em bytes. O texto volta para o campo de mensagem e **não** é enviado sozinho: transcrição erra nome
de alimento e número, e mandar sem a pessoa ler faria o erro virar registro. Do áudio, o que fica é o
custo da transcrição em tokens de entrada e de saída, em `AiUsage`; o áudio passa de 150 s e o agente
o recusa antes do provedor, porque o preço acompanha a duração.

A própria voz pode identificar quem fala. O áudio não vai junto de nome, e-mail ou id de conta, mas
isso não o torna anônimo, e por isso ele segue as mesmas regras de retenção zero do resto.

## Autenticação e OAuth

| Dado                                                           | Onde                                                                           | Retenção                                                                                                                 |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| Identidade, senha, sessões                                     | Logto (self-hosted)                                                            | Regido pelo Logto; apagada junto da conta quando a Management API está configurada                                       |
| `McpOAuthClient` — clientes registrados via DCR                | Postgres                                                                       | Enquanto o cliente existir. Sem expiração automática hoje                                                                |
| `McpOAuthAuthorization` — códigos de autorização em trânsito   | Postgres                                                                       | **Efêmero.** Tem `expiresAt` e `consumedAt`; o código é de uso único                                                     |
| `McpOAuthConnection` — qual app de IA a pessoa conectou (#388) | Postgres: pessoa, cliente e datas                                              | Apagada com a conta (cascade) ou com o cliente; vai no export de dados                                                   |
| `McpOAuthConnectionToken` — tokens de cada conexão (#388)      | Postgres: só o **SHA-256** dos access e refresh tokens entregues, com validade | **Efêmero.** Apagado ao vencer (access: `expires_in`; refresh: na rotação ou em 90 dias) e com a conexão; fora do export |
| Access/refresh tokens                                          | **Não armazenados.** Emitidos pelo Logto, guardados pelo cliente MCP           | —                                                                                                                        |

> **Pendência conhecida:** não há job de limpeza que apague fisicamente as linhas de
> `McpOAuthAuthorization` já expiradas ou consumidas. Elas não dão acesso a nada — a validação
> checa `expiresAt` e `consumedAt` — mas acumulam. Rastreado na issue #91.

## O que é registrado em log

Logs de aplicação, no stdout do container (coletados pelo Docker/Dokploy).

**Registrado a cada chamada de tool MCP** (`apps/api/src/mcp/mcp-tool.registry.ts`):

- nome da tool
- `userId` (UUID interno, não o e-mail)
- duração em ms
- sucesso ou falha
- categoria do erro (`NOT_FOUND`, `CONFLICT`, …)

**Não registrado:**

- o input da tool — ou seja, **nada do que o usuário comeu, pesou ou treinou aparece em log**
- o output da tool
- e-mail, nome ou qualquer identificador direto
- tokens, secrets ou headers de autorização

A mensagem de erro original é logada (`error: err.message`), o que exige cuidado ao escrever
exceptions: **mensagem de exception não deve embutir dado do usuário**. As mensagens atuais são
genéricas (`"Meal not found"`, `"Session not found"`) por essa razão.

No log de deleção de conta (`account.service.ts`) só vão `userId` e se a identidade do Logto foi
apagada — deliberadamente sem e-mail nem nome, porque um log não deve sobreviver ao dado que
acabou de ser eliminado.

**Access log** (`nestjs-pino`, configurado em `apps/api/src/common/logging.ts`). É outra coisa que a
lista acima, que vale para o log de tool MCP: o `pino-http` registra método, caminho, status e
duração. O que **não** entra na linha é o mais importante, e vale a pena dizer por quê — o
comportamento pronto de fábrica era o oposto:

- **cabeçalhos por lista de permissão** (`apps/api/src/common/log-serializers.ts`): saem apenas
  `user-agent`, `content-type`, `content-length` e `referer`. `Authorization` e `Cookie` não saem, e
  header novo também não — lista de bloqueio precisaria crescer sozinha a cada header inventado, e
  não cresce. O serializer padrão do `pino-http` gravava `headers` inteiro, ou seja, o **Bearer do
  usuário em texto puro**;
- **query string descartada inteira**: só o caminho vai para o log, porque é na query que vivem os
  termos de busca (`?search=whey`) e os filtros — dado de saúde;
- **cabeçalhos de resposta**: também fora, que é por onde sairia o `set-cookie`;
- **`/health` e a consulta por código de barras** não geram linha nenhuma, e o `:code` ainda é
  trocado por `***` porque ele está no **caminho**, que o item anterior preserva (ver a seção do
  Open Food Facts).

Nenhum corpo de requisição ou resposta é registrado, então continua valendo que nada do que a pessoa
comeu, pesou ou treinou vai para log.

> **Pendência conhecida:** o stdout do container não tem rotação, então essas linhas vivem para
> sempre — issue #39.

### Retenção dos logs

Resolvido na issue #39, em duas frentes:

- **No host.** O `infra/docker-compose.prod.yml` define `max-size: 10m` e `max-file: "3"` em
  todos os serviços — teto de 30 MB por container. O default do driver `json-file` é sem rotação
  nenhuma, ou seja, crescimento indefinido até o disco acabar. Com Prometheus, Loki e Tempo
  dividindo o mesmo VPS, encher o disco derruba o Postgres **e** o `backup.sh` junto.
- **No coletor.** O log também é enviado por OTLP ao Loki, com retenção de **7 dias**, aplicada
  pelo compactor (`infra/observability/loki.yml`). Trace: 3 dias no Tempo. Métrica: 15 dias no
  Prometheus, com teto adicional de 2 GB.

O conteúdo do log foi reduzido junto: cabeçalhos e query string deixaram de ser gravados — ver
`docs/THREAT_MODEL.md` §"Vazamento por log".

## Backups

`infra/backup.sh` faz `pg_dumpall` diário (cron `0 4 * * *`) com retenção de **7 dias**.

Consequência a registrar com honestidade: **um dado apagado pode sobreviver até 7 dias nos
backups.** Isso é aceitável e usual — a LGPD admite retenção em backup por período razoável — mas
significa que "eliminação imediata" vale para o banco em produção, não para as cópias de
segurança, que rotacionam.

Os dumps vão também para storage offsite cifrado, com retenção de **30 dias** lá.

**A mídia da comunidade** (imagens e vídeos publicados, `MediaFile`) é copiada para o mesmo
offsite, cifrada, mas não por data: a cópia **espelha o bucket de produção** a cada execução, e o
que foi apagado em produção — pela pessoa, pela comunidade, pela exclusão da conta ou pela faxina de
24 h — **some da cópia no backup seguinte, em até 24 horas**. O bucket de produção tem
versionamento, com as versões antigas expiradas em 7 dias: um arquivo apagado pode sobreviver até 7
dias como versão antiga, o mesmo prazo dos dumps locais.

## Como o usuário exerce os direitos

| Direito (LGPD art. 18)     | Como                                                                                                                                                                                     |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Acesso e portabilidade     | Você › Exportar meus dados (`POST /users/me/exports`) ou a tool MCP `export_my_data`: link para o arquivo JSON, válido por 24 h                                                          |
| Correção                   | Qualquer tool de `update_*`, ou a própria UI                                                                                                                                             |
| Eliminação                 | Você › Apagar minha conta (digitando APAGAR), `fat.ia.br/apagar-conta` sem o app, ou a tool `delete_my_account`, com confirmação explícita; uma conversa ou uma memória, na tela do chat |
| Revogação do consentimento | `revoke_data_sharing` / `DELETE /sharing/consents/:linkId` para cortar o acesso de um profissional; apagar a conta para o resto                                                          |
| Saber quem acessou         | `list_data_sharing` (quem pode ver) e `list_data_access_log` (quem viu, e quem tentou)                                                                                                   |

Nenhum deles depende de abrir um pedido ou esperar resposta humana — é o que a instrumentação
via MCP permite: o usuário pede ao Claude e acontece.
