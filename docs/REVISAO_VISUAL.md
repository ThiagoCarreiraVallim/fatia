# Revisão visual do Fatia

Comparei as pranchas de marketing com o Expo Go no Android e o Chromium a 390 e 1440 px, em contas de demonstração. Registrei os dois temas na web e testei fonte a 200% em dez telas nativas. Os registros estão em `~/.cache/fatia-vis/astra/`, fora do Git. Cada número da tabela identifica os arquivos em `antes/app`, `antes/web` e `comparacoes`. A gravação da web usa movimento normal. Os prints estáticos usam movimento reduzido.

## Decisões

| Prioridade | Área e problema observado                                                                                                                                    | Adotar                                                                                                                             | Evitar e motivo                                                                         |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Alta       | Base. A folha deixa o leitor alcançar o fundo. Botões pequenos, iniciais e números cortam a 200%.                                                            | Contorno de luz, superfícies sólidas, controles redondos, toque de pelo menos 44, foco visível, movimento e háptico configuráveis. | Desfoque contínuo custa quadros. Ocultar navegação com leitor de tela dificulta voltar. |
| Alta       | Hoje e Nutrição. O anel anuncia consumido como restante. Ao excluir água falta desfazer. A 200%, a meta aperta os valores e os botões dos hábitos se cortam. | Dias redondos, progresso antes dos pedidos, ícones neutros, separar data e ação do evento, corrigir e desfazer sem sair.           | Texto a 60% e campos só de incremento dificultam ler e digitar.                         |
| Alta       | Treino. A 200% o carrossel corta “Outro plano”. A sessão e a edição competem por espaço com ações fixas.                                                     | Comandos de série e descanso ao alcance, aviso de plano com destaque breve, conclusão legível.                                     | Manter o MuscleDiagram completo. Não usar vídeo fictício para preencher o espaço.       |
| Alta       | IA. A oferta e o consentimento mudam a área útil. Os títulos de conversa truncam.                                                                            | Manter o recuo até 160 px, separar ações rápidas, busca e histórico, preservar foco do teclado.                                    | Evitar sobrepor mensagens e não substituir o menu por gaveta.                           |
| Média      | Progresso e Você. Falta título na visão geral. Sem medidas, os gráficos ficam vazios.                                                                        | Explicitar período, unidades, ação no vazio e seleção de conquista.                                                                | Não tratar toda queda de medida como vitória.                                           |
| Alta       | Comunidade e entrada. O horário quebra na agenda. O feed perde contexto e as etapas ficam pouco distinguíveis.                                               | Dar hierarquia a data, local, participação e etapa. Manter entrada por e-mail.                                                     | Descartar login social e perguntas novas sem suporte no produto.                        |
| Alta       | Equipe. Em 390 px, tabelas, abas e formulários disputam a largura. Em 1440 px, faltam distinções entre categorias e ações.                                   | Resumo antes da lista, filtros acessíveis, estados vazios úteis, navegação e foco previsíveis.                                     | Não reduzir a tabela de desktop inteira até caber no celular, nem inventar métricas.    |

## Referências aplicadas à revisão

- [HIG de hápticos](https://developer.apple.com/design/human-interface-guidelines/playing-haptics) e [Android](https://developer.android.com/develop/ui/compose/accessibility/api-defaults) orientam a distinguir eventos ao toque e reservar espaço suficiente entre alvos.
- [Material 3](https://developer.android.com/develop/ui/compose/components/bottom-sheets) e [WAI-ARIA](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) orientam a saída da folha e o isolamento do fundo. [WCAG 2.2](https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html) exige preservar o conteúdo a 200% e [o foco precisa continuar visível](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html).
- Cronometer documenta [água por recipiente](https://support.cronometer.com/hc/en-us/articles/18020279636628-Water-Tracking) e [cópia entre dias](https://support.cronometer.com/hc/en-us/articles/360018695932-Mobile-Copy-Paste). Deixar quantidade e data à vista antes de registrar. [Habitify](https://habitify.me/de/onboarding-instruction/log-check-in) aproxima a marcação do hábito na lista.
- [Hevy](https://www.hevyapp.com/features/workout-rest-timer/) associa descanso à série. [Strava](https://support.strava.com/en-us/articles/15401916-strava-challenges) separa participação, regras e progresso dos desafios.
- [HIG de entrada](https://developer.apple.com/design/human-interface-guidelines/onboarding) recomenda ensinar na ação. [ChatGPT](https://help.openai.com/en/articles/10056348-finding-your-chats-projects-and-files-in-chatgpt) facilita retomar uma conversa por palavras lembradas. [Power BI](https://learn.microsoft.com/en-us/power-bi/create-reports/service-dashboards-design-tips) prioriza os indicadores necessários para decidir.

## Cobertura inicial

A tabela distingue captura da rota, destino de redirecionamento e estado condicionado por dados ou permissão. “—” indica ausência de página nesse cliente ou de prancha específica. Ver a tela não comprova todas as variações, vibração física, câmera real ou execução no iOS. As pranchas são referências visuais, inclusive quando o conteúdo diverge.

| Nº  | Rota                                                             | App     | Web     | Prancha de referência            | Observação                         |
| --- | ---------------------------------------------------------------- | ------- | ------- | -------------------------------- | ---------------------------------- |
| 001 | `/`                                                              | vista   | vista   | Al-H1-Hoje                       |                                    |
| 002 | `/[slug]`                                                        | —       | vista   | —                                |                                    |
| 003 | `/apagar-conta`                                                  | —       | vista   | Al-V8-Apagar-conta               |                                    |
| 004 | `/assinar`                                                       | —       | destino | Al-M2-Meu-plano                  | redireciona ao plano               |
| 005 | `/auth/callback`                                                 | destino | —       | —                                | retorno para Hoje                  |
| 006 | `/c/[token]`                                                     | vista   | vista   | Onb-01a-Conta-Convite            |                                    |
| 007 | `/cartaz/[token]`                                                | —       | vista   | —                                |                                    |
| 008 | `/chat`                                                          | vista   | destino | Al-M6-Conversas                  | lista no app, nova conversa na web |
| 009 | `/chat/[id]`                                                     | vista   | vista   | Al-M20-Chat-pilha                | conversa e acesso limitado         |
| 010 | `/chat/memories`                                                 | vista   | —       | Al-M9-Memorias                   |                                    |
| 011 | `/chat/settings`                                                 | vista   | —       | Al-M24-Config-IA                 |                                    |
| 012 | `/checkin`                                                       | vista   | vista   | Al-S5-Checkin                    | câmera virtual no app              |
| 013 | `/checkin/[id]`                                                  | vista   | vista   | Al-S5-Checkin                    | QR ausente ou expirado             |
| 014 | `/community`                                                     | vista   | vista   | Cm-01-Comunidades                |                                    |
| 015 | `/community/[groupId]`                                           | vista   | vista   | Cm-03-Mural                      |                                    |
| 016 | `/community/[groupId]/agenda`                                    | vista   | vista   | Cm-23-Agenda                     |                                    |
| 017 | `/community/[groupId]/agenda/[occurrenceId]`                     | vista   | vista   | Cm-24-Evento                     |                                    |
| 018 | `/community/[groupId]/benefits`                                  | vista   | vista   | Cm-22-Beneficios                 |                                    |
| 019 | `/community/[groupId]/challenges`                                | vista   | vista   | Cm-08-Desafios                   |                                    |
| 020 | `/community/[groupId]/challenges/[challengeId]`                  | vista   | vista   | Cm-17-Desafio                    |                                    |
| 021 | `/community/[groupId]/challenges/[challengeId]/checkin`          | vista   | —       | Cm-18-Checkin                    | câmera virtual                     |
| 022 | `/community/[groupId]/content`                                   | vista   | vista   | Cm-12-Planos-dicas               |                                    |
| 023 | `/community/[groupId]/content/[templateId]`                      | vista   | vista   | Cm-13-Plano-treino               |                                    |
| 024 | `/community/[groupId]/content/exercises/[exerciseId]`            | vista   | vista   | Cm-16-Exercicio                  |                                    |
| 025 | `/community/[groupId]/content/tips/[tipId]`                      | vista   | vista   | Cm-15-Dica                       |                                    |
| 026 | `/community/[groupId]/feed`                                      | destino | destino | Cm-03-Mural                      | abre mural                         |
| 027 | `/community/[groupId]/for-you`                                   | vista   | vista   | Cm-20-Para-voce                  |                                    |
| 028 | `/community/[groupId]/settings`                                  | vista   | vista   | Cm-04-Sobre                      |                                    |
| 029 | `/community/new`                                                 | vista   | vista   | Onb-C1-Criar                     |                                    |
| 030 | `/community/new/[groupId]`                                       | vista   | vista   | Onb-C2-Marca                     |                                    |
| 031 | `/connect`                                                       | —       | vista   | —                                | link inválido                      |
| 032 | `/demo/[token]`                                                  | vista   | vista   | Al-H1-Hoje                       | demonstração                       |
| 033 | `/descadastro`                                                   | —       | vista   | —                                | link inválido                      |
| 034 | `/design-system`                                                 | vista   | vista   | —                                | amostras                           |
| 035 | `/forgot-password`                                               | vista   | vista   | —                                |                                    |
| 036 | `/goals`                                                         | vista   | vista   | Al-G9-Metas-pessoais             |                                    |
| 037 | `/habits`                                                        | vista   | vista   | Al-S2-Habitos                    |                                    |
| 038 | `/habits/[id]`                                                   | vista   | vista   | Al-S2d-Habito-da-Helena          |                                    |
| 039 | `/habits/new`                                                    | vista   | vista   | Al-S2b-Criar-habito              |                                    |
| 040 | `/in-person/[id]`                                                | vista   | —       | —                                |                                    |
| 041 | `/login`                                                         | vista   | vista   | Onb-01b-Conta-Direta             |                                    |
| 042 | `/nutrition`                                                     | vista   | vista   | Al-N1-Dia                        |                                    |
| 043 | `/nutrition/foods`                                               | vista   | vista   | Al-N12-Meus-alimentos            |                                    |
| 044 | `/nutrition/goals`                                               | vista   | vista   | Al-N6-Metas-do-dia               |                                    |
| 045 | `/nutrition/meals/[id]`                                          | vista   | vista   | Al-N8-Acoes-refeicao             |                                    |
| 046 | `/nutrition/nutrient-targets`                                    | vista   | vista   | Al-N7-Nutrientes                 |                                    |
| 047 | `/nutrition/photo`                                               | vista   | vista   | Al-M12-Camera                    | câmera virtual no app              |
| 048 | `/nutrition/plan`                                                | vista   | vista   | Al-N5-Plano-alimentar            |                                    |
| 049 | `/nutrition/scan`                                                | vista   | —       | Al-N4-Leitor                     | câmera virtual                     |
| 050 | `/onboarding`                                                    | vista   | vista   | Onb-04-Objetivo                  | refazer                            |
| 051 | `/org/[groupId]`                                                 | vista   | vista   | Pn-01-Visao                      |                                    |
| 052 | `/org/[groupId]/activation`                                      | —       | vista   | Pn-22-Ativacao                   |                                    |
| 053 | `/org/[groupId]/agenda`                                          | vista   | vista   | Pn-39-Agenda                     |                                    |
| 054 | `/org/[groupId]/agent`                                           | vista   | vista   | Pn-12-Agente                     |                                    |
| 055 | `/org/[groupId]/announcements`                                   | vista   | vista   | Pn-01b-Visao-comunicado          |                                    |
| 056 | `/org/[groupId]/assessments`                                     | vista   | vista   | Pn-17-Avaliacoes                 |                                    |
| 057 | `/org/[groupId]/assistant`                                       | —       | vista   | Pn-36-Assistente                 |                                    |
| 058 | `/org/[groupId]/automations`                                     | —       | vista   | Pn-31-Automacoes                 |                                    |
| 059 | `/org/[groupId]/benefits`                                        | vista   | vista   | Pn-28-Parceiros                  |                                    |
| 060 | `/org/[groupId]/challenges`                                      | vista   | vista   | Pn-13-Desafios                   |                                    |
| 061 | `/org/[groupId]/challenges/first`                                | —       | vista   | Onb-C5-Desafio                   |                                    |
| 062 | `/org/[groupId]/content`                                         | vista   | vista   | Pn-08-Conteudo                   |                                    |
| 063 | `/org/[groupId]/content/plans/[templateId]`                      | vista   | vista   | Pn-09-Editor-plano               |                                    |
| 064 | `/org/[groupId]/content/tips/[tipId]`                            | vista   | vista   | Pn-10-Dica                       |                                    |
| 065 | `/org/[groupId]/demo`                                            | —       | vista   | Pn-21-Demo                       |                                    |
| 066 | `/org/[groupId]/exercises`                                       | vista   | vista   | Pn-11-Exercicios                 |                                    |
| 067 | `/org/[groupId]/exercises/[exerciseId]`                          | vista   | vista   | Pn-11b-Exercicio-editar          |                                    |
| 068 | `/org/[groupId]/first-challenge`                                 | vista   | —       | Onb-C5-Desafio                   |                                    |
| 069 | `/org/[groupId]/habits`                                          | —       | vista   | Pn-34-Habitos                    |                                    |
| 070 | `/org/[groupId]/integrations`                                    | —       | vista   | Pn-38-Integracoes                |                                    |
| 071 | `/org/[groupId]/invite-members`                                  | vista   | —       | Onb-C4-Convidar                  |                                    |
| 072 | `/org/[groupId]/invites`                                         | vista   | vista   | Pn-06-Convites                   |                                    |
| 073 | `/org/[groupId]/members`                                         | vista   | vista   | Pn-04-Membros                    |                                    |
| 074 | `/org/[groupId]/members/[membershipId]`                          | vista   | vista   | Pn-05-Ficha                      |                                    |
| 075 | `/org/[groupId]/members/[membershipId]/in-person`                | vista   | —       | Pn-32b-Presencial-aceite         |                                    |
| 076 | `/org/[groupId]/members/[membershipId]/in-person/[sessionId]`    | vista   | —       | Pn-32-Presencial                 |                                    |
| 077 | `/org/[groupId]/members/[membershipId]/nutrition-plans/[planId]` | —       | vista   | Pn-24c-Editor-dieta-copia-da-Ana |                                    |
| 078 | `/org/[groupId]/members/[membershipId]/plans/[offerId]`          | —       | vista   | Pn-09e-Editor-copia-da-Ana       |                                    |
| 079 | `/org/[groupId]/moderation`                                      | vista   | vista   | Pn-14-Moderacao                  |                                    |
| 080 | `/org/[groupId]/offers`                                          | —       | vista   | Pn-37-Ofertas                    |                                    |
| 081 | `/org/[groupId]/origins`                                         | —       | vista   | Pn-25-Origens                    |                                    |
| 082 | `/org/[groupId]/programs`                                        | —       | vista   | Pn-30-Programas                  |                                    |
| 083 | `/org/[groupId]/questionnaires`                                  | —       | vista   | Pn-29-Questionarios              |                                    |
| 084 | `/org/[groupId]/questionnaires/[id]`                             | —       | vista   | Pn-29-Questionarios              |                                    |
| 085 | `/org/[groupId]/reception`                                       | —       | vista   | Pn-20-Recepcao                   |                                    |
| 086 | `/org/[groupId]/report`                                          | —       | vista   | Pn-03-Relatorio                  |                                    |
| 087 | `/org/[groupId]/review`                                          | vista   | vista   | Pn-02-Revisar                    |                                    |
| 088 | `/org/[groupId]/review/at-risk`                                  | vista   | vista   | Pn-02-Revisar                    |                                    |
| 089 | `/org/[groupId]/review/sessions/[sessionId]`                     | —       | vista   | Pn-35-Sessao                     |                                    |
| 090 | `/org/[groupId]/review/what-you-see`                             | —       | vista   | Onb-E2-O-que-ve                  |                                    |
| 091 | `/org/[groupId]/seats`                                           | vista   | vista   | Pn-07-Assentos                   |                                    |
| 092 | `/org/[groupId]/send`                                            | —       | vista   | Pn-18-Enviar                     |                                    |
| 093 | `/org/[groupId]/settings`                                        | vista   | vista   | Pn-15-Configuracoes              |                                    |
| 094 | `/org/[groupId]/team`                                            | —       | vista   | Pn-19-Equipe                     |                                    |
| 095 | `/org/[groupId]/updates`                                         | —       | vista   | Pn-27-Novidades                  |                                    |
| 096 | `/org/[groupId]/welcome`                                         | —       | vista   | Pn-23-Boas-vindas                |                                    |
| 097 | `/org/[groupId]/what-you-see`                                    | vista   | —       | Onb-E2-O-que-ve                  |                                    |
| 098 | `/plan`                                                          | vista   | vista   | Al-M13-Assinatura                |                                    |
| 099 | `/privacy`                                                       | —       | vista   | —                                |                                    |
| 100 | `/profile`                                                       | destino | destino | Al-V1-Voce                       | abre Você                          |
| 101 | `/profile/appearance`                                            | vista   | vista   | —                                |                                    |
| 102 | `/profile/connect`                                               | vista   | vista   | Al-V6-Conectar-IA                |                                    |
| 103 | `/profile/notifications`                                         | vista   | vista   | Al-V4-Notificacoes               |                                    |
| 104 | `/profile/tokens`                                                | —       | destino | Al-V6-Conectar-IA                | abre conexão                       |
| 105 | `/progress`                                                      | vista   | vista   | Al-G1-Progresso                  |                                    |
| 106 | `/progress/achievements`                                         | vista   | vista   | Al-G11-Conquistas                |                                    |
| 107 | `/progress/assessments`                                          | vista   | vista   | Al-G2-Avaliacoes                 |                                    |
| 108 | `/progress/assessments/[id]`                                     | vista   | vista   | Al-G2-Avaliacoes                 |                                    |
| 109 | `/progress/assessments/compare`                                  | vista   | vista   | Al-G4-Comparar                   |                                    |
| 110 | `/progress/assessments/new`                                      | vista   | vista   | Al-G3-Registrar-avaliacao        |                                    |
| 111 | `/progress/assessments/requests/[id]`                            | vista   | vista   | Al-G3b-Avaliacao-pedida          |                                    |
| 112 | `/progress/charts`                                               | vista   | vista   | Al-G6-Graficos                   |                                    |
| 113 | `/progress/consistency`                                          | vista   | vista   | Al-G12-Constancia                |                                    |
| 114 | `/progress/records`                                              | vista   | vista   | Al-G5-Recordes                   |                                    |
| 115 | `/questionnaires/[id]`                                           | vista   | vista   | Al-S7-Responder-questionario     |                                    |
| 116 | `/share`                                                         | vista   | vista   | Al-S6-Compartilhar               |                                    |
| 117 | `/students`                                                      | —       | vista   | —                                |                                    |
| 118 | `/students/[membershipId]`                                       | —       | vista   | Pn-05-Ficha                      |                                    |
| 119 | `/terms`                                                         | —       | vista   | —                                |                                    |
| 120 | `/week`                                                          | vista   | vista   | Al-S1-Semana                     |                                    |
| 121 | `/workout`                                                       | vista   | vista   | Al-T1-Treino                     |                                    |
| 122 | `/workout/agenda`                                                | vista   | vista   | Al-T24-Agenda                    |                                    |
| 123 | `/workout/block`                                                 | vista   | vista   | Al-T12-Periodizacao              |                                    |
| 124 | `/workout/circuit/[id]`                                          | vista   | vista   | Al-T4-Circuito                   | circuito ativo                     |
| 125 | `/workout/circuits/[id]`                                         | vista   | vista   | Al-T22-Criar-circuito            |                                    |
| 126 | `/workout/circuits/new`                                          | vista   | vista   | Al-T22-Criar-circuito            |                                    |
| 127 | `/workout/exercise/[id]`                                         | vista   | —       | Al-T9-Como-fazer                 |                                    |
| 128 | `/workout/free`                                                  | vista   | vista   | Al-T17b-Treino-livre             |                                    |
| 129 | `/workout/history`                                               | vista   | vista   | Al-T10-Historico                 |                                    |
| 130 | `/workout/history/[id]`                                          | vista   | vista   | Al-T11-Sessao-detalhe            |                                    |
| 131 | `/workout/offers/[id]`                                           | vista   | vista   | Al-T2-Plano-recebido             |                                    |
| 132 | `/workout/plans`                                                 | vista   | vista   | Al-T6-Planos                     |                                    |
| 133 | `/workout/plans/[id]`                                            | vista   | vista   | Al-T7-Plano                      |                                    |
| 134 | `/workout/plans/new`                                             | vista   | vista   | Al-T19-Criar-plano               |                                    |
| 135 | `/workout/quick/[templateId]`                                    | vista   | vista   | —                                |                                    |
| 136 | `/workout/session/[id]`                                          | vista   | vista   | Al-T3-Sessao                     | ativa e concluída                  |
| 137 | `/workout/session/[id]/edit`                                     | vista   | —       | Al-T17-Editar-sessao             |                                    |
| 138 | `/workout/templates`                                             | vista   | vista   | Al-T23-Modelos                   |                                    |
| 139 | `/you`                                                           | vista   | vista   | Al-V1-Voce                       |                                    |
| 140 | `/you/blocked`                                                   | vista   | vista   | —                                |                                    |
| 141 | `/you/delete`                                                    | vista   | vista   | Al-V8-Apagar-conta               |                                    |
| 142 | `/you/edit`                                                      | vista   | vista   | Al-V9-Editar-perfil              |                                    |
| 143 | `/you/email`                                                     | vista   | —       | —                                |                                    |
| 144 | `/you/help`                                                      | vista   | vista   | Al-V12-Ajuda                     |                                    |
| 145 | `/you/news`                                                      | vista   | vista   | Al-V11-Novidades                 |                                    |
| 146 | `/you/reminders`                                                 | vista   | vista   | Al-V2-Lembretes                  |                                    |
| 147 | `/you/units`                                                     | vista   | vista   | Al-V10-Unidades                  |                                    |
