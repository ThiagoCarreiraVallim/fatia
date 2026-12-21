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
| Alta       | Comunidade e entrada. O horário quebra na agenda. O feed perde contexto e as etapas ficam pouco distinguíveis.                                               | Dar hierarquia a data, local, participação e etapa. Preservar o e-mail e os provedores Google e Apple onde oferecidos.             | Não acrescentar provedores, botões fictícios ou perguntas sem suporte no produto.       |
| Alta       | Equipe. Em 390 px, tabelas, abas e formulários disputam a largura. Em 1440 px, faltam distinções entre categorias e ações.                                   | Resumo antes da lista, filtros acessíveis, estados vazios úteis, navegação e foco previsíveis.                                     | Não reduzir a tabela de desktop inteira até caber no celular, nem inventar métricas.    |

## Referências aplicadas à revisão

- [HIG de hápticos](https://developer.apple.com/design/human-interface-guidelines/playing-haptics) e [Android](https://developer.android.com/develop/ui/compose/accessibility/api-defaults) orientam a distinguir eventos ao toque e reservar espaço suficiente entre alvos.
- [Material 3](https://developer.android.com/develop/ui/compose/components/bottom-sheets) e [WAI-ARIA](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) orientam a saída da folha e o isolamento do fundo. [WCAG 2.2](https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html) exige preservar o conteúdo a 200% e [o foco precisa continuar visível](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html).
- Cronometer documenta [água por recipiente](https://support.cronometer.com/hc/en-us/articles/18020279636628-Water-Tracking) e [cópia entre dias](https://support.cronometer.com/hc/en-us/articles/360018695932-Mobile-Copy-Paste). Deixar quantidade e data à vista antes de registrar. [Habitify](https://habitify.me/de/onboarding-instruction/log-check-in) aproxima a marcação do hábito na lista.
- [Hevy](https://www.hevyapp.com/features/workout-rest-timer/) associa descanso à série. [Strava](https://support.strava.com/en-us/articles/15401916-strava-challenges) separa participação, regras e progresso dos desafios.
- [HIG de entrada](https://developer.apple.com/design/human-interface-guidelines/onboarding) recomenda ensinar na ação. [ChatGPT](https://help.openai.com/en/articles/10056348-finding-your-chats-projects-and-files-in-chatgpt) facilita retomar uma conversa por palavras lembradas. [Power BI](https://learn.microsoft.com/en-us/power-bi/create-reports/service-dashboards-design-tips) prioriza os indicadores necessários para decidir.

## Plano de layout

A ordem atual vem dos prints reais em `antes`, identificados pelo número ou nome da captura. As setas indicam leitura de cima para baixo. A coluna final separa a referência do marketing da decisão de projeto. Nenhuma função sai do produto. Permissões e disponibilidade continuam valendo.

Em 390 px, usar margens de 20 px, intervalos de 16 entre blocos e 8–12 dentro deles. Título de 28 px, seção de 17, corpo de 15. Ações de pelo menos 44 px, principal de 52. Na fonte ampliada, trocar colunas por linhas antes de cortar conteúdo. A primeira dobra considera a área ocupada pela navegação e pelo teclado.

<!-- prettier-ignore -->
| Tela e primeira tarefa | Ordem observada | Ordem proposta e ação | Referência e decisão de uso |
| --- | --- | --- | --- |
| Hoje 001 · conferir o saldo e registrar | Saudação → pendências → evento → anel → treino → água e peso → hábitos | Saudação e avisos → resumo nutricional → água e peso → treino e hábitos → fila de pendências e eventos → metas. Manter aviso urgente ou treino ativo acima do resumo. | Al-H1 traz cartões e contador. Proponho resumir a fila na dobra com acesso à lista completa, para registrar **+250 mL** sem rolar pelos pedidos. |
| Dia 042 · escolher o dia e a refeição | Título → semana → filtros horizontais → faixas → refeições | Título e 3 atalhos → semana de 7 alvos → filtros em linhas → saldo e macros → refeições → demais nutrientes também acessíveis pelo filtro. **Adicionar** junto da refeição. | Al-N1 inspira círculos e agrupamento. Proponho duas colunas a 200% ou uma se necessário, para manter nome e unidade juntos. |
| Busca 001-refeicao · encontrar o alimento | Refeição → busca e leitor → IA → abas → resultados → criar e concluir | Refeição → campo de 52 e leitor → abas → resultados de pelo menos 56 → criar e **Concluir** sobre o teclado. IA continua como atalho junto da busca. | Al-N15 orienta o vazio. Proponho dispensar o teclado após incluir um item e reter a consulta ao cancelar a quantidade. |
| Quantidade 001-quantidade · conferir a porção | Nome → quantidade → medidas → nutrientes → voltar e adicionar | Nome e destino → campo numérico de 40 com controles de 44 → medidas → resumo → **Adicionar à refeição** de 52. Rolar o miolo com teclado. | Al-N3 traz a unidade junto do valor. Proponho manter digitação e ajuste incremental para não exigir dezenas de toques. |
| Treino 121 · decidir como começar | Semana → músculos e opções → planos → outros modos | Aviso se houver → semana → músculo e **Iniciar** → planos → modos. Empilhar os dois comandos de 44 quando faltar largura. | Al-T1 e Al-T1b orientam a entrada. Proponho preservar o desenho anatômico real e garantir acesso a Outro plano. |
| Plano 133 · conferir antes de começar | Nome → resumo muscular → exercícios → início fixo | Nome e editar → série, volume e músculos → exercícios de 60 ou mais → **Iniciar** de 52 acima da barra. Configuração fica na edição. | Al-T7 inspira a lista. Proponho reservar a altura real do rodapé para ler o último exercício. |
| Sessão 136-ativa · registrar a série | Tempo → exercício e músculo → série → carga e repetições → esforço → concluir | Tempo e pausa → exercício → carga e repetições em 2 colunas → esforço → **Concluir série**. Ajuda e demonstração abrem sob demanda. | Al-T3 orienta o alcance manual. Proponho manter o descanso visível na troca de tela e empilhar campos grandes. |
| Fim 136-fim · entender o resultado | Confirmação → tempo e voltas → repetições → voltas detalhadas → exercícios e músculos | Confirmação → até 3 resultados de destaque → próximo passo disponível → detalhes de voltas ou séries → músculos → **Histórico**. | Al-T5 traz resumo de força. Proponho manter métricas de circuito próprias, sem fabricar recorde ou comparação. |
| Menu IA 001-menu · escolher o registro | Recuo → título → 7 atalhos em linha → sugestões → oferta | Recuo de até 160 → título → **registro manual** em 4 + 3 → sugestões → oferta ou conversa recente. Com teclado, encurtar o recuo. | Al-H6c5–9 inspira a composição. Proponho quebrar a linha de atalhos antes que um rótulo suma. |
| Chat 009 · ler e confirmar | Título truncado → conversa ou plano → consentimento ou compositor | Título e ações → histórico → cartão com dado e destino → **confirmar** ou escrever. Consentimento e plano ocupam o próprio espaço, sem encobrir o histórico. | Al-M20 e Al-M1 orientam cartão e bloqueio. Proponho rolar só as mensagens e preservar rascunho e teclado. |
| Progresso 105 · entender o período | Voltar e período → peso e gráficos → constância → indicadores | Título e período → medida mais recente → **abrir gráficos** → constância → avaliações e marcos. Dar 96 px ao gráfico principal. | Al-G1 traz o título. Proponho manter os períodos existentes e trocar gráficos sem dados por acesso ao registro. |
| Você 139 · localizar uma opção | Identidade → peso e altura → progresso → nutrição → treino → conta | Identidade e **editar perfil** → medidas → seções atuais em listas de 52 ou mais → ações de conta no fim. Detalhe longo passa para a linha de baixo. | Al-V1 orienta agrupamento. Proponho manter a posição da linha ao voltar e resguardar ações sensíveis. |
| Mural 015 · ler o aviso e participar | Título e abas → fixado → escrever → filtros → feed | Identidade compacta → abas → aviso fixado → **escrever** → filtros → publicações. Limitar a prévia extensa com acesso ao post. | Cm-03 inspira destaque do fixado. Proponho uma prévia curta para o primeiro post aparecer mais cedo. |
| Desafio 020 · saber o que conta | Prazo → progresso → aviso → abas → vazio → sair | Prazo e placar → regra de hoje → **check-in** quando permitido → registros, ranking e regras → sair. Reservar 52 para a ação. | Cm-17 orienta o placar. Proponho manter a instrução de câmera na web e distinguir pendente de aprovado. |
| Agenda 016 · achar a próxima aula | Abas → semana → filtros → horários → eventos | Semana → filtros → próximo horário e **participação** → demais aulas → eventos. Coluna de hora de pelo menos 56, local sob o nome. | Cm-23 inspira a linha temporal. Proponho levar o estado para baixo quando a hora quebrar. |
| Entrada 041 e 050 · entrar e avançar | Provedores e formulário → etapas com progresso → opções → continuar | Google, Apple e e-mail preservados onde disponíveis → progresso → pergunta → opções de 64 ou mais → **Continuar** sobre a área segura. Permissões nas respectivas etapas. | Onb-01b e Onb-04–11 orientam o passo único. Proponho manter respostas e convite ao voltar, sem acrescentar perguntas. |

### Painel da equipe

Em 390 px, margem de 16 px e ações de 44 ou mais. Em 1440 px, manter navegação lateral, intervalos de 24 e conteúdo em colunas. Cada alternativa conserva os mesmos dados e permissões.

<!-- prettier-ignore -->
| Tela e primeira tarefa | Ordem observada | Ordem proposta e ação | Referência e decisão de uso |
| --- | --- | --- | --- |
| Visão 051 · 390 · localizar pendências | Título → busca → abas → indicadores → resumos | Título e busca → abas → **abrir pendências** → indicadores em 2 × 2 → retenção e atividade | Pn-01 orienta o resumo. Proponho trazer a fila à dobra para evitar percorrer gráficos antes de agir. |
| Visão 051 · 1440 · priorizar revisão | Lateral → busca → 4 indicadores → atalhos → atividade → listas | Busca e ação → 4 indicadores → **revisão** ao lado da atividade em colunas 1:2 → listas completas | Pn-01 orienta os indicadores. Proponho separar fila acionável de tendência. |
| Membros 073 · 390 · encontrar uma pessoa | Busca global → abas → contagens → filtros → busca por nome → lista | Título e **adicionar** → busca por nome → estado → lista de 64 ou mais. Agrupar contagens com filtros e manter os avançados expansíveis. | Pn-M1 traz a lista compacta. Proponho reduzir a distância até a primeira pessoa. |
| Membros 073 · 1440 · comparar e abrir a ficha | Resumo → estado → filtros → tabela | Resumo → busca, estado e filtros juntos → tabela com linhas de 52 → **abrir ficha** | Pn-04 inspira a hierarquia. Proponho voltar à linha com os filtros preservados. |
| Ficha 074 · 390 · conferir o plano | Busca → nome → adicionar plano → abas → compartilhamento → planos | Identidade e **adicionar plano** → resumo das permissões → plano ativo → abas e detalhes. Recolher a explicação longa nas permissões. | Pn-M2 inspira o cabeçalho. Proponho deixar o acesso autorizado e o plano na mesma dobra. |
| Ficha 074 · 1440 · escolher a próxima ação | Identidade → abas → compartilhamento → planos e resumo | Identidade e **adicionar plano** → abas → permissões → planos e sessões à esquerda, resumo e avaliações à direita, proporção 2:1 | Pn-05 traz os blocos simultâneos. Proponho manter contexto ao abrir e voltar de um plano. |

## Cobertura inicial

A tabela distingue captura da rota, destino de redirecionamento e estado condicionado por dados ou permissão. “—” indica ausência de página nesse cliente ou de prancha específica. Ver a tela não comprova todas as variações, vibração física, câmera real ou execução no iOS. As pranchas são referências visuais, inclusive quando o conteúdo diverge.

<!-- prettier-ignore -->
| Nº | Rota | App | Web | Prancha de referência | Observação |
| --- | ---------------------------------------------------------------- | ------- | ------- | -------------------------------- | ---------------------------------- |
| 001 | `/` | vista | vista | Al-H1-Hoje | Pedidos e evento empurram os números para baixo. O anel anuncia o consumido como restante. De Al-H1 entram o contorno, o sino redondo e os ícones neutros, sem tingir todos os itens. O resumo agora antecede os registros e o atalho Para fazer chega à fila completa. No menu de IA os sete rótulos ficam espremidos. Adotar as duas linhas de Al-H6c6 e o recuo de até 160 de Al-H6c5, sem os controles da demonstração. |
| 002 | `/[slug]` | — | vista | — |  |
| 003 | `/apagar-conta` | — | vista | Al-V8-Apagar-conta | A página pública explica o que será apagado e leva ao login. De Al-V8 manter o alerta e o passo de confirmação dentro da conta. Ok, sem mudança. Não expor o formulário de exclusão fora da sessão. |
| 004 | `/assinar` | — | destino | Al-M2-Meu-plano | A oferta pública redireciona para Meu plano. Al-M2 ajuda a distinguir o que está incluído. Ok, sem mudança de destino e sem preço fixo. |
| 005 | `/auth/callback` | destino | — | — | retorno para Hoje |
| 006 | `/c/[token]` | vista | vista | Onb-01a-Conta-Convite |  |
| 007 | `/cartaz/[token]` | — | vista | — |  |
| 008 | `/chat` | vista | destino | Al-M6-Conversas | A oferta gratuita vem antes da busca, e o título corta no meio. De Al-M6 trazer a busca para junto do cabeçalho e agrupar as conversas por data, sem exigir assinatura para localizar o histórico. Na web a rota abre o chat e a lista fica na folha. |
| 009 | `/chat/[id]` | vista | vista | Al-M20-Chat-pilha | Na web a oferta ocupa o lugar do histórico. No app a barra de consentimento disputa espaço com a conversa e o título some. De Al-M20 manter a pilha de mensagens e o cartão que leva ao registro, sem criar uma resposta, aceitar termos ou confirmar em nome da pessoa. |
| 010 | `/chat/memories` | vista | — | Al-M9-Memorias | Na lista vazia é difícil distinguir a cota da memória ativa. De Al-M9 manter a barra, o contador e a ação por item, sem preencher o vazio com lembranças inventadas. A web usa uma folha. |
| 011 | `/chat/settings` | vista | — | Al-M24-Config-IA | As permissões e seus valores competem pela largura. De Al-M24 manter os grupos e o que exige confirmação, deixando o valor quebrar abaixo em telas estreitas. Sem acrescentar um agente quando a conta só tem um. A web usa uma folha. |
| 012 | `/checkin` | vista | vista | Al-S5-Checkin | câmera virtual no app |
| 013 | `/checkin/[id]` | vista | vista | Al-S5-Checkin | QR ausente ou expirado |
| 014 | `/community` | vista | vista | Cm-01-Comunidades |  |
| 015 | `/community/[groupId]` | vista | vista | Cm-03-Mural |  |
| 016 | `/community/[groupId]/agenda` | vista | vista | Cm-23-Agenda |  |
| 017 | `/community/[groupId]/agenda/[occurrenceId]` | vista | vista | Cm-24-Evento |  |
| 018 | `/community/[groupId]/benefits` | vista | vista | Cm-22-Beneficios |  |
| 019 | `/community/[groupId]/challenges` | vista | vista | Cm-08-Desafios |  |
| 020 | `/community/[groupId]/challenges/[challengeId]` | vista | vista | Cm-17-Desafio |  |
| 021 | `/community/[groupId]/challenges/[challengeId]/checkin` | vista | — | Cm-18-Checkin | câmera virtual |
| 022 | `/community/[groupId]/content` | vista | vista | Cm-12-Planos-dicas |  |
| 023 | `/community/[groupId]/content/[templateId]` | vista | vista | Cm-13-Plano-treino |  |
| 024 | `/community/[groupId]/content/exercises/[exerciseId]` | vista | vista | Cm-16-Exercicio |  |
| 025 | `/community/[groupId]/content/tips/[tipId]` | vista | vista | Cm-15-Dica |  |
| 026 | `/community/[groupId]/feed` | destino | destino | Cm-03-Mural | abre mural |
| 027 | `/community/[groupId]/for-you` | vista | vista | Cm-20-Para-voce |  |
| 028 | `/community/[groupId]/settings` | vista | vista | Cm-04-Sobre |  |
| 029 | `/community/new` | vista | vista | Onb-C1-Criar |  |
| 030 | `/community/new/[groupId]` | vista | vista | Onb-C2-Marca |  |
| 031 | `/connect` | — | vista | — | O link expirado informa como obter outro e conserva o aviso de saúde quando aplicável. Sem prancha própria. Ok, sem mudança. Não reutilizar instruções de instalação em uma autorização expirada. |
| 032 | `/demo/[token]` | vista | vista | Al-H1-Hoje | demonstração |
| 033 | `/descadastro` | — | vista | — | link inválido |
| 034 | `/design-system` | vista | vista | — | Amostras de botões e chaves com alturas inconsistentes. Uniformizar toque, borda e foco nos dois temas, sem imitar a baixa opacidade do vidro. |
| 035 | `/forgot-password` | vista | vista | — |  |
| 036 | `/goals` | vista | vista | Al-G9-Metas-pessoais | As abas e o estado competem com a barra de meta. De Al-G9 manter número, progresso e ações em linhas distintas, sem esconder Arquivar atrás de gesto. |
| 037 | `/habits` | vista | vista | Al-S2-Habitos | A 200% Recusar fica sem espaço, e a sugestão afasta o progresso. De Al-S2 adotar contador e linhas altas, sem omitir a proposta da equipe. |
| 038 | `/habits/[id]` | vista | vista | Al-S2d-Habito-da-Helena | Aceitar e recusar ficam perto da barra flutuante. De Al-S2d manter ações juntas e livres no fim, sem retirar o ajuste da meta. |
| 039 | `/habits/new` | vista | vista | Al-S2b-Criar-habito | Criar hábito disputa o rodapé com o menu. De Al-S2b manter a biblioteca antes dos campos e a ação ao alcance. Não impor valor só pelo incremento. |
| 040 | `/in-person/[id]` | vista | — | — |  |
| 041 | `/login` | vista | vista | Onb-01b-Conta-Direta |  |
| 042 | `/nutrition` | vista | vista | Al-N1-Dia | O calendário ocupa sete blocos densos. “Carboidrato” corta a 200%. Usar o título com ícone e dias em círculo de Al-N1, mantendo as letras e o dia selecionado bem legíveis. Dispensar o texto miúdo em caixa alta. |
| 043 | `/nutrition/foods` | vista | vista | Al-N12-Meus-alimentos | Cadastro vazio e busca têm o mesmo peso. Usar o agrupamento de Al-N12 e manter a criação visível. Não preencher a lista com alimentos fictícios. |
| 044 | `/nutrition/goals` | vista | vista | Al-N6-Metas-do-dia | A faixa, mínimo e máximo se comprimem com a fonte maior. De Al-N6 manter a leitura conjunta, sem retirar a digitação nem esconder o recálculo. |
| 045 | `/nutrition/meals/[id]` | vista | vista | Al-N8-Acoes-refeicao | Horário e nome da refeição perdem espaço antes do total. De Al-N8 adotar separação entre alimentos e ações. Não reduzir Copiar e Salvar a ícones sem nome. |
| 046 | `/nutrition/nutrient-targets` | vista | vista | Al-N7-Nutrientes | Alvos e opções de unidade disputam a área acima da ação fixa. Usar o agrupamento por nutriente de Al-N7 e liberar rolagem. Não fixar todos os controles. |
| 047 | `/nutrition/photo` | vista | vista | Al-M12-Camera | Prévia da câmera virtual diferente da escolha de arquivo no navegador. Al-M12 orienta enquadramento e captura central. Manter ambas as entradas reais e não simular foto. |
| 048 | `/nutrition/plan` | vista | vista | Al-N5-Plano-alimentar | O aviso de plano recebido compete com o plano ativo. Preservar versão e autoria de Al-N5 e distinguir a ação de aceitar. Não trocar o plano exibido antes da confirmação. |
| 049 | `/nutrition/scan` | vista | — | Al-N4-Leitor | Leitor em câmera virtual. Manter moldura, guia central e retorno de Al-N4. Não adotar a simulação de leitura da prancha. Sem rota web independente. |
| 050 | `/onboarding` | vista | vista | Onb-04-Objetivo | refazer |
| 051 | `/org/[groupId]` | vista | vista | Pn-01-Visao |  |
| 052 | `/org/[groupId]/activation` | — | vista | Pn-22-Ativacao |  |
| 053 | `/org/[groupId]/agenda` | vista | vista | Pn-39-Agenda |  |
| 054 | `/org/[groupId]/agent` | vista | vista | Pn-12-Agente |  |
| 055 | `/org/[groupId]/announcements` | vista | vista | Pn-01b-Visao-comunicado |  |
| 056 | `/org/[groupId]/assessments` | vista | vista | Pn-17-Avaliacoes |  |
| 057 | `/org/[groupId]/assistant` | — | vista | Pn-36-Assistente |  |
| 058 | `/org/[groupId]/automations` | — | vista | Pn-31-Automacoes |  |
| 059 | `/org/[groupId]/benefits` | vista | vista | Pn-28-Parceiros |  |
| 060 | `/org/[groupId]/challenges` | vista | vista | Pn-13-Desafios |  |
| 061 | `/org/[groupId]/challenges/first` | — | vista | Onb-C5-Desafio |  |
| 062 | `/org/[groupId]/content` | vista | vista | Pn-08-Conteudo |  |
| 063 | `/org/[groupId]/content/plans/[templateId]` | vista | vista | Pn-09-Editor-plano |  |
| 064 | `/org/[groupId]/content/tips/[tipId]` | vista | vista | Pn-10-Dica |  |
| 065 | `/org/[groupId]/demo` | — | vista | Pn-21-Demo |  |
| 066 | `/org/[groupId]/exercises` | vista | vista | Pn-11-Exercicios |  |
| 067 | `/org/[groupId]/exercises/[exerciseId]` | vista | vista | Pn-11b-Exercicio-editar |  |
| 068 | `/org/[groupId]/first-challenge` | vista | — | Onb-C5-Desafio |  |
| 069 | `/org/[groupId]/habits` | — | vista | Pn-34-Habitos |  |
| 070 | `/org/[groupId]/integrations` | — | vista | Pn-38-Integracoes |  |
| 071 | `/org/[groupId]/invite-members` | vista | — | Onb-C4-Convidar |  |
| 072 | `/org/[groupId]/invites` | vista | vista | Pn-06-Convites |  |
| 073 | `/org/[groupId]/members` | vista | vista | Pn-04-Membros |  |
| 074 | `/org/[groupId]/members/[membershipId]` | vista | vista | Pn-05-Ficha |  |
| 075 | `/org/[groupId]/members/[membershipId]/in-person` | vista | — | Pn-32b-Presencial-aceite |  |
| 076 | `/org/[groupId]/members/[membershipId]/in-person/[sessionId]` | vista | — | Pn-32-Presencial |  |
| 077 | `/org/[groupId]/members/[membershipId]/nutrition-plans/[planId]` | — | vista | Pn-24c-Editor-dieta-copia-da-Ana |  |
| 078 | `/org/[groupId]/members/[membershipId]/plans/[offerId]` | — | vista | Pn-09e-Editor-copia-da-Ana |  |
| 079 | `/org/[groupId]/moderation` | vista | vista | Pn-14-Moderacao |  |
| 080 | `/org/[groupId]/offers` | — | vista | Pn-37-Ofertas |  |
| 081 | `/org/[groupId]/origins` | — | vista | Pn-25-Origens |  |
| 082 | `/org/[groupId]/programs` | — | vista | Pn-30-Programas |  |
| 083 | `/org/[groupId]/questionnaires` | — | vista | Pn-29-Questionarios |  |
| 084 | `/org/[groupId]/questionnaires/[id]` | — | vista | Pn-29-Questionarios |  |
| 085 | `/org/[groupId]/reception` | — | vista | Pn-20-Recepcao |  |
| 086 | `/org/[groupId]/report` | — | vista | Pn-03-Relatorio |  |
| 087 | `/org/[groupId]/review` | vista | vista | Pn-02-Revisar |  |
| 088 | `/org/[groupId]/review/at-risk` | vista | vista | Pn-02-Revisar |  |
| 089 | `/org/[groupId]/review/sessions/[sessionId]` | — | vista | Pn-35-Sessao |  |
| 090 | `/org/[groupId]/review/what-you-see` | — | vista | Onb-E2-O-que-ve |  |
| 091 | `/org/[groupId]/seats` | vista | vista | Pn-07-Assentos |  |
| 092 | `/org/[groupId]/send` | — | vista | Pn-18-Enviar |  |
| 093 | `/org/[groupId]/settings` | vista | vista | Pn-15-Configuracoes |  |
| 094 | `/org/[groupId]/team` | — | vista | Pn-19-Equipe |  |
| 095 | `/org/[groupId]/updates` | — | vista | Pn-27-Novidades |  |
| 096 | `/org/[groupId]/welcome` | — | vista | Pn-23-Boas-vindas |  |
| 097 | `/org/[groupId]/what-you-see` | vista | — | Onb-E2-O-que-ve |  |
| 098 | `/plan` | vista | vista | Al-M13-Assinatura | A tela gratuita separa pouco plano atual, recursos e condição para assinar. De Al-M13 aproximar situação e origem do acesso, mantendo as condições reais da loja e da comunidade. Sem abas artificiais de status. |
| 099 | `/privacy` | — | vista | — |  |
| 100 | `/profile` | destino | destino | Al-V1-Voce | Os dois atalhos de perfil chegam a Você. De Al-V1 usar a mesma lista de conta no destino. Ok, sem mudança do redirecionamento. |
| 101 | `/profile/appearance` | vista | vista | — | Só o tema é ajustável. Incluir preferência de vibração no app com a chave existente. Sem prancha direta nem controle inoperante na web. |
| 102 | `/profile/connect` | vista | vista | Al-V6-Conectar-IA | O título e o primeiro botão estão visíveis, mas as opções se apertam quando cresce a fonte. De Al-V6 preservar a escolha do cliente antes da instrução e a ajuda recolhida. Não copiar uma URL estática nem sair do app automaticamente. |
| 103 | `/profile/notifications` | vista | vista | Al-V4-Notificacoes | Várias cores competem com as chaves e as explicações ocupam duas linhas. De Al-V4 adotar base neutra por linha e seções legíveis. Manter os canais e grupos de cada cliente. |
| 104 | `/profile/tokens` | — | destino | Al-V6-Conectar-IA | A rota antiga abre a mesma integração de 102. De Al-V6 aproveitar a mesma seleção por cliente no destino. Ok, sem mudança no redirecionamento e sem segunda página de tokens. |
| 105 | `/progress` | vista | vista | Al-G1-Progresso | Falta título. No vídeo selecionar Passos em 90d abriu Peso em 30d e a web perdeu o período ao voltar. De Al-G1 trazer título, gráfico maior e atalhos ligados ao que mostram. Sem segundo calendário ou selo verde para qualquer variação de peso. |
| 106 | `/progress/achievements` | vista | vista | Al-G11-Conquistas | A escolha entre conquistas depende da borda e o detalhe fica longe na fonte ampliada. De Al-G11 manter total e grade, reforçar a seleção e dar espaço aos nomes. Sem apagar marcos bloqueados. |
| 107 | `/progress/assessments` | vista | vista | Al-G2-Avaliacoes | O pedido se confunde com o histórico e muitos registros afastam a comparação. De Al-G2 manter linha do tempo e origem, aproximar o acesso a comparar da lista. Não inventar data nem pedido. |
| 108 | `/progress/assessments/[id]` | vista | vista | Al-G2-Avaliacoes | Na ficha a data identifica a avaliação, mas a origem e os valores têm pouco destaque. De Al-G2 conservar o vínculo com as unidades da lista e separar as medidas por grupo. Sem repetir a lista inteira na ficha. |
| 109 | `/progress/assessments/compare` | vista | vista | Al-G4-Comparar | A tabela tem duas colunas de valores e a variação sem cabeçalho com as datas. Uma queda aparece verde mesmo sem meta. De Al-G4 adotar datas junto aos números e curva por medida. Não classificar saúde por cor. |
| 110 | `/progress/assessments/new` | vista | vista | Al-G3-Registrar-avaliacao | No Android Salvar avaliação disputava espaço com a última seção e a barra de abas. De Al-G3 trazer o rodapé de largura inteira e o resumo de preenchimento, mantendo seções opcionais e data editável. Nada preenchido por suposição. |
| 111 | `/progress/assessments/requests/[id]` | vista | vista | Al-G3b-Avaliacao-pedida | O botão de envio corta a área de edição e o nome emprestado da equipe recebe artigo incorreto. De Al-G3b manter pedido antes dos extras e ação acima do teclado. Não enviar em nome da pessoa nem trocar o texto sem aprovação. |
| 112 | `/progress/charts` | vista | vista | Al-G6-Graficos | Os clientes abriam Peso para todos os atalhos. A ausência de dados deixa um retângulo alto e vazio. De Al-G6 trazer o gráfico preenchido quando houver histórico e a ação de registro no vazio, sem simular série nem tendência. |
| 113 | `/progress/consistency` | vista | vista | Al-G12-Constancia | Os dias ativos se distinguem principalmente pela cor. De Al-G12 manter o calendário e o detalhamento por área, com indicação acessível de dia e registros. Não exibir calendário interativo sem destino. |
| 114 | `/progress/records` | vista | vista | Al-G5-Recordes | A lista tem carga e exercício, mas filtros apertados e pouca diferença entre nome e detalhe. De Al-G5 separar valores e permitir percorrer os grupos. Não inventar evolução mensal nem trocar o MuscleDiagram por silhueta. |
| 115 | `/questionnaires/[id]` | vista | vista | Al-S7-Responder-questionario |  |
| 116 | `/share` | vista | vista | Al-S6-Compartilhar | A prévia, opções de privacidade e ações já aparecem em sequência. De Al-S6 manter a representação fiel ao cartão e o controle de medidas. Ok, sem mudança. Não abrir aplicativo externo automaticamente. |
| 117 | `/students` | — | vista | — |  |
| 118 | `/students/[membershipId]` | — | vista | Pn-05-Ficha |  |
| 119 | `/terms` | — | vista | — |  |
| 120 | `/week` | vista | vista | Al-S1-Semana | Dias pequenos e ação de criar cartão em posições diferentes. De Al-S1 manter leitura da semana antes da ação e dias em círculo. Não interpretar falta de registro como piora. |
| 121 | `/workout` | vista | vista | Al-T1-Treino | Em 200% o carrossel comprime Outro plano e o nome do próximo treino. De Al-T1 vêm a semana e os atalhos leves. Colocar as duas opções em linhas próprias quando não couberem, sem trocar o mapa muscular real. |
| 122 | `/workout/agenda` | vista | vista | Al-T24-Agenda | As datas e a informação da semana disputam largura. Manter os pontos de Al-T24, a alternância mês e semana e o acesso ao histórico. Não simular uma aula marcada. |
| 123 | `/workout/block` | vista | vista | Al-T12-Periodizacao | O gráfico ocupa a largura toda e os controles precisam caber antes dele. Preservar a comparação semanal de Al-T12 com a lista de valores e os dois tipos de bloco, sem depender só das cores. |
| 124 | `/workout/circuit/[id]` | vista | vista | Al-T4-Circuito | A pessoa confere tempo e exercício à distância. Manter o relógio, o exercício central e a pausa de Al-T4, sem copiar o anel regressivo em uma contagem crescente. |
| 125 | `/workout/circuits/[id]` | vista | vista | Al-T22-Criar-circuito | Os botões de incremento e de remoção ficam colados no editor. De Al-T22 usar linhas distintas de parâmetro e exercício, sem perder a escolha de duração ou repetições. |
| 126 | `/workout/circuits/new` | vista | vista | Al-T22-Criar-circuito | Vazio no primeiro exercício com espaço livre, ações Salvar e Começar no rodapé. Manter a estrutura de Al-T22 sem inventar exercícios preenchidos. |
| 127 | `/workout/exercise/[id]` | vista | — | Al-T9-Como-fazer | Instruções e diagrama competem com o título longo. Preservar as etapas numeradas e as abas de Al-T9, sem prometer o vídeo ausente. Na web o detalhe abre em folha. |
| 128 | `/workout/free` | vista | vista | Al-T17b-Treino-livre | O bloco vazio repete o convite para incluir o primeiro exercício. Conservar busca e sugestões de Al-T17b com um alvo claro para buscar. Manter o botão de início inativo até haver exercício. |
| 129 | `/workout/history` | vista | vista | Al-T10-Historico | Ao voltar de For Time 3 na web, Circuitos volta a Tudo e o total muda de 2 para 23. De Al-T10 adotar filtros alcançáveis e linhas de datas, sem perder a escolha ao abrir um treino e voltar. |
| 130 | `/workout/history/[id]` | vista | vista | Al-T11-Sessao-detalhe | A faixa do resultado resume o circuito e o botão Repetir precisa de reserva sobre o menu. De Al-T11 manter o resumo e detalhes por exercício. Evitar a cor verde de treino convencional em todos os circuitos. |
| 131 | `/workout/offers/[id]` | vista | vista | Al-T2-Plano-recebido | A oferta do exemplo já tem a opção de começar. Manter autoria, contagem e exercícios de Al-T2. Mostrar aceitar e recusar só no estado pendente real. |
| 132 | `/workout/plans` | vista | vista | Al-T6-Planos | Ordenar e os botões secundários são pequenos. Preservar cartões resumidos, alternância plano e circuito e criação de Al-T6, sem impor gesto para reordenar. |
| 133 | `/workout/plans/[id]` | vista | vista | Al-T7-Plano | Títulos longos perdem detalhes na mesma linha das séries. De Al-T7 manter o resumo muscular e Iniciar ao alcance. Não trocar exercícios reais pela ilustração da prancha. |
| 134 | `/workout/plans/new` | vista | vista | Al-T19-Criar-plano | A tela começa vazia com nome, adicionar exercício e modelo. Preservar a ordem de Al-T19 e proteger mudanças antes de sair, sem preencher o nome por conta própria. |
| 135 | `/workout/quick/[templateId]` | vista | vista | — | Sem prancha própria. A capa ocupa espaço antes da lista de séries. Manter nome, duração e volume antes dos parâmetros, sem aplicar a capa genérica de outro plano. |
| 136 | `/workout/session/[id]` | vista | vista | Al-T3-Sessao | A 200% o nome e a ação disputam altura. No descanso o app exibe a próxima série enquanto a web pode pedir o esforço. De Al-T3 manter carga, repetições e ação da série em destaque, sem reservar espaço para vídeo ausente. Manter os tempos e as voltas de Al-T5 para o fim de circuito. |
| 137 | `/workout/session/[id]/edit` | vista | — | Al-T17-Editar-sessao | Exercícios e séries se estendem por baixo da barra de ações durante a edição. De Al-T17 reter a ação de voltar ao treino e o contexto do exercício, sem encerrar ao sair do editor. A web edita na própria sessão. |
| 138 | `/workout/templates` | vista | vista | Al-T23-Modelos | O app estava vazio e a web já tinha dois modelos da equipe. De Al-T23 trazer agrupamento por comunidade e estado vazio útil. Não preencher com modelos das pranchas. |
| 139 | `/you` | vista | vista | Al-V1-Voce | A volta a Aparência perdia a posição na web e os detalhes longos se comprimem. De Al-V1 trazer identificação e edição juntas, medidas com unidade, ícones neutros e listas agrupadas. Não remover opções ou atalhos da conta. |
| 140 | `/you/blocked` | vista | vista | — | O vazio informa como bloquear e mantém o caminho de volta. Sem prancha equivalente. Ok, sem mudança e sem criar perfis de exemplo. |
| 141 | `/you/delete` | vista | vista | Al-V8-Apagar-conta | O alerta e a confirmação explícita estão visíveis, mas o teclado pode competir com a ação. De Al-V8 manter a exportação antes do risco e Cancelar acessível. Não reduzir as proteções ou confirmar nos testes. |
| 142 | `/you/edit` | vista | vista | Al-V9-Editar-perfil | O formulário repete parte da identificação e mostra a prévia apenas depois dos campos. De Al-V9 preservar imagem, nome, biografia e visibilidade, com Salvar de fácil alcance. Sem incluir botões de redes indisponíveis. |
| 143 | `/you/email` | vista | — | — | O título para trocar e-mail se repete junto ao cabeçalho no app. Sem prancha própria, manter instruções, e-mail atual e validação. Não disparar códigos nem mudar a conta nos testes. |
| 144 | `/you/help` | vista | vista | Al-V12-Ajuda | A busca e o passo inicial já vêm primeiro. De Al-V12 preservar a divisão por assunto e o acesso a tutoriais específicos. Ok, sem mudança. Não rotular como vídeo tutoriais de texto. |
| 145 | `/you/news` | vista | vista | Al-V11-Novidades | A contagem e a ação de marcar tudo disputam a linha. De Al-V11 manter o destaque do que é novo e liberar quebra da ação. Sem resumir ou substituir as notas. |
| 146 | `/you/reminders` | vista | vista | Al-V2-Lembretes | No vazio a permissão parece um lembrete. De Al-V2 e Al-V3 separar estado do sistema, lembretes e silêncio noturno, com alvos de 44. Não conceder permissão ou criar alarmes automaticamente. |
| 147 | `/you/units` | vista | vista | Al-V10-Unidades | A prévia ajuda a conferir a unidade antes de sair, mas os valores compridos disputam espaço com os nomes. De Al-V10 permitir quebra sem esconder a unidade. Não converter o histórico gravado. |

## Navegação entre páginas

Vídeos locais em `~/.cache/fatia-vis/astra/{antes,onda1,onda2}/{app,web}/video`. O antes de cada área é o estado em que ela foi testada. A rodada de navegação começou após os ajustes de cor e vibração. Os rastros `.trace.json` ao lado da pasta de vídeo da web anotam elemento focado, rolagem, número de entradas e diálogos. O estado do dia e os registros de demonstração mudam entre as capturas.

### Base comum

| Passo                                | Problema observado                                                                                  | Correção e verificação                                                                                                                                                                                                                                                  |
| ------------------------------------ | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Você → Aparência → seta ou navegador | A seta web subia de 1.323 px para o topo. O navegador recuperava só 1.147 px. Ambos perdiam o foco. | A seta reaproveita a entrada conhecida do pai. Com o novo contorno, a posição mudou para 1.337 px. Nos dois retornos a posição e o link de origem foram os mesmos. Pela URL direta, a seta vai para Você. No app, seta e Android mantiveram a lista. Vídeo `navegacao`. |
| Dia 18 → Plano alimentar → voltar    | No segundo toque o título web perdia o foco. No app o fundo da folha entrava na leitura.            | Um só destino, título em foco mesmo com clique duplo, retorno ao link Plano alimentar e ao dia escolhido. Gesto de borda no Android voltou às 934 kcal. Vídeos `plano` e `abas`.                                                                                        |
| Abrir e fechar uma folha             | Rótulos em inglês no app. Na web o foco acabava no corpo da página.                                 | Nome Fechar e camada ativa no app. A captura automatizada ainda enumera controles de fundo. Confirmar com TalkBack. Água e Peso na web recebem foco no título e devolvem ao botão. Vídeo `folhas`.                                                                      |

Os atalhos de 44 px são redondos. A borda de cima usa o tom mais forte da paleta sobre uma superfície sólida. A semana dá 44 × 60 px por dia na web de 320 px e 50 × 60 px em 390 px. Não há rolagem lateral da página nas cinco rotas de controle (001, 034, 042, 101 e 121) em 320, 390, 1440 ou a 200% em 390. Isso não garante que o texto dentro de cada cartão caiba. Conferir na onda da área.

### Hoje → água, peso, refeição → Hoje

| Passo                                    | Problema observado                                                                            | Correção e verificação                                                                                                                                                                                                                                                                                                                                                   |
| ---------------------------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Abrir Hoje → Para fazer                  | A fila ocupava o espaço de registrar água e peso.                                             | Contagem no topo e atalho que leva à lista completa. No Android o vídeo mostra a chegada aos dois pedidos. Na web o teste verifica o foco na região.                                                                                                                                                                                                                     |
| Água → +250 → apagar → Desfazer → Pronto | A lista removia o copo sem chance de recuperar. A página fora da folha fica inerte na web.    | A ação fica dentro da folha web e no aviso acima da folha no app. Os vídeos mostram o copo de volta. A web devolve o foco a Abrir água. A API recria com a data, quantidade e nota anteriores, mas atribui outra hora e outro identificador.                                                                                                                             |
| Peso → +0,1 → Salvar                     | O foco sumia na volta. Ao arrastar para fechar, o ajuste se perdia.                           | A web volta ao botão atualizado. O Android exibiu 70,6 kg em Hoje. Esc pede confirmação se houve mudança. O teste da web conferiu Continuar editando com o valor ajustado.                                                                                                                                                                                               |
| Peso → digitar, apagar, voltar e salvar  | Só era possível ajustar de 0,1 em 0,1. Ao introduzir o campo no app, o teclado cobriu Salvar. | O teclado decimal aceita ponto e vírgula. Vazio, texto e zero impedem salvar. A web gravou 68,6 e focou o botão atualizado. No Android, a tecla de voltar dispensou o teclado, a segunda pediu confirmação e Continuar editando manteve o valor. Salvar 70,6 ficou visível com o teclado aberto em 100% e 200%. Evidências em `onda3`, vídeos `peso-digitavel` e `peso`. |
| Nutrição → registrar → Hoje              | O anel expunha o consumido com o nome de saldo, além do link correto.                         | Mantido o traço de consumo, com um só anúncio do saldo. Após as duas gravações de 110 g em sequência na mesma conta local, a árvore do Android mostrou 1.460 kcal restantes para 540 consumidas. Os vídeos são `hoje-dia`, `hoje` e `nutricao`.                                                                                                                          |

### Nutrição → busca → quantidade → dia

| Passo                                          | Problema observado                                                                             | Correção e verificação                                                                                                                                                                             |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Buscar banana → quantidade → +10 g → adicionar | A quantidade e o resumo coincidem, mas o teclado reabria no app e cobria Concluir.             | A busca reabre sem teclado e a web põe foco em Concluir. O diário recebe 110 g e 108 kcal sem recarregar. Vídeos `hoje-dia` e `nutricao`.                                                          |
| Favoritos → quantidade → Voltar                | Remontar a lista descartava a aba.                                                             | A folha mantém a aba até o fechamento. O teste web reencontra o mesmo alimento em Favoritos.                                                                                                       |
| Selecionar Proteína → Plano alimentar → voltar | A data ficava na URL da web, mas o filtro era local à página.                                  | A URL mantém ambos. No vídeo `filtro` do Android o botão Voltar manteve sábado 19 e Proteína. Na web o navegador também retornou ao link Plano alimentar.                                          |
| Conferir as metas → abrir Hábitos              | A 200% o nome Carboidrato cortava e Aceitar e Recusar cobriam a frequência no meio da rolagem. | O resumo distribui os nutrientes de acordo com o espaço. Ações de Hábitos passam ao fim do conteúdo em fonte ampliada e em telas baixas. Conferido em `onda2/app/042.200.png` e `038-end.200.png`. |

### Treino → plano → sessão → fim → histórico

| Passo                                        | Problema observado                                                                                                        | Correção e verificação                                                                                                                                                                                                                                                                                  |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Treino → cartão → plano                      | A 200%, Outro plano cortava. O cartão Push mostrava 26 min e a ficha mostrava 22.                                         | Botões empilhados no app ampliado. A prévia, ficha e cartão agora usam a mesma estimativa com pausas e cardio. O vídeo do Android mostra 22 min, 3 exercícios e 10 séries nas duas telas.                                                                                                               |
| Planos → editar exercício                    | As setas pequenas e a lixeira comprimiam o nome. As etiquetas perdiam a linha de baixo.                                   | Ações de 44 em linha própria. Na ficha a 200%, séries ficam abaixo do nome. No fim da rolagem a instrução inteira aparece acima de Iniciar.                                                                                                                                                             |
| Novo plano → nome → voltar                   | Na web o nome desaparecia ao voltar. No Android, a troca de abas desmontava o formulário sem acionar a proteção da pilha. | Confirmar o descarte pela seta, pelo botão do Android e no histórico do Chromium. Continuar editando conservou “Exemplo”. Em navegadores sem Navigation API, a confirmação cobre links e saída do documento, sem garantia no histórico interno. Vídeos `novo-plano`, `rascunho` e `rascunho-lista`.     |
| Iniciar → concluir série → descanso          | Os comandos de tempo eram baixos. No tema claro, o texto escuro sobre azul perdia contraste.                              | Controles de 44 e cor de texto do fundo. No Android e na web foi possível pausar, somar 15 s, retomar e pular o descanso. A web também abriu a pergunta de esforço. O Android anuncia o fim e identifica o valor do anel em segundos.                                                                   |
| Todas → editor → voltar → finalizar          | Em fonte ampliada, o total de carga e o nome do recorde perdiam espaço.                                                   | O Android voltou do editor à mesma série. Com fonte a 200%, o resumo passou a dois resultados por linha e mostrou o nome completo do exercício. A ação Salvar ficou abaixo das perguntas e da observação. O acesso ao histórico continua no topo de Treino após Salvar, preservando o destino anterior. |
| Salvar → histórico → abrir a sessão → voltar | O filtro Circuitos da web voltava para Tudo ao sair de For Time 3.                                                        | A URL guarda o filtro. O histórico mostrou as séries novas de 575 kg no app e 540 kg na web. O navegador devolveu o foco ao link Push e manteve Circuitos ao voltar do detalhe do circuito. Gravações `treino`, `treino-200` e `historico` em `onda3`.                                                  |

### Menu da IA → conversa → cartão → registro

| Passo                                                      | Problema observado                                                                                        | Correção e verificação                                                                                                                                                                                                                                                                                                      |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hoje → menu → Peso → voltar                                | Os sete nomes disputavam uma linha. Na web o foco ia para o corpo da página.                              | O recuo de até 160 px leva a duas linhas de atalhos, com quebra adicional em fonte ampliada. Em 320 e 390, Esc no menu e na folha de Peso devolveu o foco ao botão de registro. Vídeos `menu-free` da conta gratuita.                                                                                                       |
| Escrever → recolher o teclado → abrir conversa             | No Android, ao voltar, os atalhos sumiam. Sair do menu perdia o texto.                                    | Com o teclado real, o campo permaneceu acessível. Ao recolher, os atalhos voltaram. O rascunho “Ola” continuou no menu ao retornar de Hábitos, sem ser enviado. A lista passa o título da conversa ao cabeçalho enquanto ela abre.                                                                                          |
| Conversa → cartão → Hábitos → voltar                       | O cabeçalho truncava o assunto e o consentimento competia com o cartão.                                   | Duas linhas para o título, aceite com rolagem própria e cartão com destino. No app e na web, Hábitos abriu e Voltar recuperou o histórico. Na web, o foco voltou ao link Abrir Hábitos. A segunda volta chegou a Hoje. Vídeos `antes/{app,web}/video/ia`, `onda4/app/video/ia-final`, `ia-titulo` e `onda4/web/video/ia.m`. |
| Conversas → renomear → cancelar → configurações → memórias | Ao pressionar Esc na web, o texto podia ser perdido. A capacidade das memórias se confundia com conteúdo. | Com edição pendente, Esc agora abre a confirmação. Continuar editando devolveu o foco ao campo com o rascunho. Só após descartar, a lista voltou. Configurações e memórias receberam foco no título. Vídeo web `ia-lista`.                                                                                                  |

O histórico e o cartão foram preparados no banco local de teste. O cartão abria a tela onde a pessoa pode agir. Nenhum hábito foi removido, nenhum termo foi aceito e não houve geração pelo provedor. Os testes de foco web verificam o elemento ativo. A árvore de acessibilidade do Android não substitui uma sessão de TalkBack nem permite avaliar a intensidade física da vibração.

### Teclado Android, conferência da onda 4

| Passo                               | Problema observado                                                                        | Correção e verificação                                                                                                                                     |
| ----------------------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Novo circuito → nome e busca        | Salvar e Começar agora ficavam sob o teclado ao editar o nome.                            | O rodapé sobe o necessário para liberar as duas ações, descontando a barra inferior. A busca manteve o topo abaixo do relógio.                             |
| Plano → editar exercício → descanso | O botão Salvar estava visível, porém cobria o campo ativo.                                | A lista revela o campo quando a folha encolhe, sem animar a cada quadro. O cursor e Salvar ficaram visíveis juntos.                                        |
| Gráficos → peso e Avaliações → nova | O histórico deslocava o botão Salvar da medida. Salvar avaliação ficava atrás do teclado. | Uma única área de rolagem até o rodapé da folha e ajuste da altura ocupada na tela de avaliação. O teclado decimal deixou as duas ações e o topo visíveis. |

Comparar `teclado-treino`, `teclado-medida` e `teclado-avaliacao` com `teclado-final` em `onda4/app/video`. Todos com Gboard no Expo Go e sem teclado de teste.

### Você → itens de perfil e conta

| Passo                         | Problema observado                                               | Correção e verificação                                                                                                                 |
| ----------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Abrir cada link e usar Voltar | Nos 23 destinos percorridos na web, o foco de retorno se perdia. | Vídeo `voce`. Foco e rolagem corrigidos no percurso de Aparência. Repetir a lista na onda 5, sem confirmar exclusão nem enviar e-mail. |

### Textos para aprovação

| Onde               | Situação                                                                                     | Proposta                                                                                                                                                      |
| ------------------ | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Aparência no app   | Preferência nova de retorno tátil                                                            | “Vibração ao interagir”                                                                                                                                       |
| Folhas no app      | Acessibilidade do fundo tocável                                                              | “Fechar” e “Fecha a folha e volta à tela anterior.”                                                                                                           |
| Hoje e água        | Atalhos novos reaproveitam os nomes existentes                                               | “Para fazer” com quantidade e “Desfazer”                                                                                                                      |
| Peso em Hoje       | Campo e validação reutilizados de Progresso                                                  | “Peso (kg)”, “Peso inválido” e “Salvar” enquanto o valor está inválido                                                                                        |
| Treino             | Alternativa ao gesto nos carrosséis e identificação da duração do descanso                   | “Anterior”, “Próximo”, “{posição} de {total}” e “Descanso”, com valor em segundos                                                                             |
| Novo plano         | Confirmação reutilizada da folha                                                             | “Descartar alterações?”, “O que você mudou aqui ainda não foi salvo.”, “Continuar editando” e “Descartar”                                                     |
| Conversas          | A edição reaproveita rótulos existentes da web e a confirmação de descarte nos dois clientes | “Novo nome da conversa”, “Salvar nome”, “Cancelar”, “Descartar alterações?”, “O que você mudou aqui ainda não foi salvo.”, “Continuar editando” e “Descartar” |
| Treino concluído   | A contração resultou em “Perguntas da Bruno” e “Só a Bruno vê as respostas”                  | “Perguntas de {nome}” e “Só {nome} vê as respostas”                                                                                                           |
| Leitura do resumo  | O leitor anuncia “1 séries” no total por músculo                                             | “1 série” quando o total for um                                                                                                                               |
| Pedidos da equipe  | A contração atual presume gênero e resultou em “pedida pela Bruno”                           | “Solicitação de {nome}”                                                                                                                                       |
| Sugestão de hábito | A contração resultou em “Da Bruno”                                                           | “De {nome}”                                                                                                                                                   |

Os sete primeiros itens identificam componentes novos ou reutilizados. As propostas de revisão de texto das últimas quatro linhas aguardam aprovação e não foram aplicadas.
