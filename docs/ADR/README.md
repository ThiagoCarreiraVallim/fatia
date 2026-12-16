# Architecture Decision Records

Decisões arquiteturais relevantes do projeto. Cada ADR é imutável depois de aceito — para mudar, cria-se um novo que supersede o anterior.

## Index

| #                                                                      | Título                                                                | Status                                 |
| ---------------------------------------------------------------------- | --------------------------------------------------------------------- | -------------------------------------- |
| [001](./001-monorepo-pnpm-turborepo.md)                                | Monorepo com pnpm + Turborepo                                         | Accepted                               |
| [002](./002-mcp-no-mesmo-processo.md)                                  | MCP server no mesmo processo da API                                   | Accepted                               |
| [003](./003-auth-dupla-jwt-bearer.md)                                  | Auth dupla: JWT (web) + Bearer (MCP)                                  | ⚠️ Superseded by 008                   |
| [004](./004-sem-armazenamento-fotos.md)                                | Sem armazenamento de fotos de refeição                                | ⚠️ Superseded by 038                   |
| [005](./005-taco-sem-usda-v1.md)                                       | TACO como única base nutricional na v1                                | Accepted                               |
| [006](./006-mcp-first.md)                                              | MCP como interface primária e completa                                | Accepted                               |
| [007](./007-passos-manuais-com-schema-preparado.md)                    | Passos manuais na v1, integrações preparadas mas adiadas              | Accepted                               |
| [008](./008-logto-oidc-provider.md)                                    | Logto como provider OIDC, substituindo auth manual                    | Accepted                               |
| [009](./009-metas-nutricionais-personalizadas.md)                      | Metas de nutrição personalizadas (nutrientes via Json)                | Accepted                               |
| [010](./010-row-level-security.md)                                     | Row-Level Security no Postgres: não agora                             | Accepted                               |
| [011](./011-dcr-vs-cimd.md)                                            | DCR com poda de clientes abandonados, em vez de CIMD                  | Accepted                               |
| [012](./012-graficos-no-mobile.md)                                     | Gráficos do app nativo com react-native-svg, sem Skia                 | Accepted                               |
| [013](./013-roadmap-supera-escopo-negativo-v1.md)                      | O roadmap pós-MVP supera o escopo negativo da v1                      | ⚠️ Superseded by 037                   |
| [014](./014-compartilhamento-b2b-copia-e-vinculo.md)                   | B2B: cópia na ida, vínculo consentido na volta                        | Accepted                               |
| [015](./015-agente-python-langgraph-cliente-mcp.md)                    | Agente de IA em Python/LangGraph, cliente do MCP                      | Accepted                               |
| [016](./016-sem-expansao-internacional-da-base-nutricional.md)         | Sem expansão internacional da base nutricional                        | Accepted                               |
| [017](./017-open-food-facts-para-industrializado.md)                   | Open Food Facts sob demanda para produto industrializado              | Accepted                               |
| [018](./018-inferencia-hospedada-fora-do-mcp.md)                       | Inferência paga pela Fatia não se expõe pelo MCP                      | Accepted                               |
| [019](./019-periodizacao-intencao-materializada-andamento-derivado.md) | Periodização: intenção materializada, andamento derivado              | Accepted                               |
| [020](./020-foto-e-audio-trafegam-sem-persistencia.md)                 | Foto e áudio trafegam para a IA, sem persistência                     | Accepted (foto da refeição: ver 038)   |
| [021](./021-agente-recebe-o-bearer-do-usuario.md)                      | O agente recebe o Bearer do usuário, só para o `/mcp`                 | Accepted (checkpointer: ver 023)       |
| [022](./022-classificacao-3-camadas-do-chat.md)                        | Chat em 3 camadas: leitura, confirmável, restrita                     | Accepted (pausa: 023; automático: 039) |
| [023](./023-checkpointer-no-postgres-da-fatia.md)                      | Estado da conversa num checkpointer, no Postgres da Fatia             | Accepted                               |
| [024](./024-plano-free-e-pago-do-usuario.md)                           | Plano Free e Pago: a IA hospedada passa a ser vendida                 | Accepted                               |
| [025](./025-assentos-de-ia-por-comunidade.md)                          | Comunidades pagam a IA por assentos escolhidos                        | Accepted                               |
| [026](./026-consentimento-ao-entrar-na-comunidade.md)                  | Consentimento por escopo ao entrar na comunidade                      | Accepted (por papel: 043)              |
| [027](./027-desafios-por-aderencia-a-propria-meta.md)                  | Desafios de nutrição medem aderência, nunca o valor                   | Accepted (foto de check-in: 044)       |
| [028](./028-imagens-de-posts-da-comunidade.md)                         | Imagens de posts da comunidade são armazenadas                        | Proposed                               |
| [029](./029-playwright-com-logto-real.md)                              | Testes de interface com Playwright e login real no Logto              | Accepted                               |
| [030](./030-catalogo-de-exercicios-da-comunidade.md)                   | Catálogo de exercícios da comunidade: tutorial por cima               | Accepted                               |
| [031](./031-agente-da-comunidade.md)                                   | Agente da comunidade: persona por cima do mesmo assistente            | Accepted                               |
| [032](./032-mural-da-comunidade-e-moderacao.md)                        | Mural da comunidade com moderação pela equipe                         | Accepted                               |
| [033](./033-avisos-no-celular.md)                                      | Avisos no celular pela Expo, sem dado de saúde                        | Accepted                               |
| [034](./034-langfuse-cloud-com-mascara.md)                             | Langfuse Cloud para o chat, com máscara                               | Accepted                               |
| [035](./035-chat-desacoplado-da-requisicao.md)                         | A resposta do chat corre no servidor, desacoplada da requisição       | Accepted                               |
| [036](./036-push-na-web.md)                                            | Avisos também no navegador (Web Push), recibos e agrupamento          | Accepted                               |
| [037](./037-prd-descreve-o-produto-atual.md)                           | O PRD descreve o produto atual; só ADR muda o escopo negativo         | Accepted                               |
| [038](./038-foto-da-refeicao-guardada.md)                              | A foto da refeição passa a ser guardada, com consentimento            | Accepted                               |
| [039](./039-ia-grava-no-modo-automatico.md)                            | Modo automático: a IA grava sem pedir OK, quando a pessoa escolhe     | Accepted                               |
| [040](./040-navegacao-com-aba-hoje-e-botao-da-ia.md)                   | Navegação com aba Hoje, aba Você e o botão da IA à direita            | Accepted (revisada em 2026-11-14)      |
| [041](./041-tema-claro.md)                                             | Tema claro (Sistema, Escuro, Claro) e contraste da cor da comunidade  | Accepted                               |
| [042](./042-agenda-da-comunidade.md)                                   | Agenda da comunidade: informativa, sem reserva, vaga ou presença      | Accepted                               |
| [043](./043-papeis-da-equipe.md)                                       | Papéis da equipe e consentimento por papel                            | Accepted                               |
| [044](./044-desafios-com-revisao.md)                                   | Desafios com pontos e check-in por foto, revisado só pela equipe      | Accepted (implementação: 047)          |
| [045](./045-plano-alimentar-autoral.md)                                | Plano alimentar e receitas autorais, nunca sugeridos pela IA          | Accepted                               |
| [046](./046-foto-do-chat-guardada.md)                                  | A foto do chat é guardada, enquanto a conversa existir                | Accepted                               |
| [047](./047-checkin-com-foto-aceite-e-fila.md)                         | Check-in com foto: aceite próprio, sinais do servidor e fila          | Accepted (complementa 044)             |
| [048](./048-sem-chat-entre-equipe-e-aluno.md)                          | Sem chat entre equipe e aluno: a conversa é no WhatsApp               | Accepted                               |
| [050](./050-login-e-cadastro-dentro-do-app.md)                         | Login, cadastro e "esqueci a senha" dentro do app (Experience API)    | Accepted (revê parte da 008)           |
| [051](./051-ia-apaga-nutricao-e-treino-com-cartao.md)                  | A IA apaga nutrição e treino com cartão; o dano fica no app           | Accepted (altera 022)                  |
| [052](./052-visita-a-academia-e-registro-da-academia.md)               | Visita à academia é registro da academia (check-in por QR)            | Accepted (complementa 014 e 026)       |
| [053](./053-cards-do-instagram-feitos-no-aparelho.md)                  | Cards do Instagram feitos no aparelho, com corpo escondido por padrão | Accepted (muda a regra da #326)        |
| [054](./054-login-da-web-pela-experience-api-no-servidor.md)           | Login e cadastro na tela da web (Experience API no Next)              | Accepted (revê parte da 050)           |
| [055](./055-langfuse-completo.md)                                      | Langfuse completo: tools com entrada e saída, prompts, scores, evals  | Accepted (amplia a 034)                |
| [056](./056-login-do-conector-mcp-na-tela-do-fatia.md)                 | Login do conector MCP na tela do Fatia e sessão do conector que dura  | Accepted (complementa 008 e 054)       |

## Template

Use `_template.md` ao criar uma nova ADR.
