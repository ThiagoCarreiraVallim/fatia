# Architecture

## Visão de alto nível

> **Princípio fundamental: MCP-first.** O MCP é a interface primária e completa. O PWA é uma camada de visualização e logging manual ocasional. Toda funcionalidade do sistema é expressável via tool MCP — não há operação que o PWA faça e o MCP não faça (com exceção de gestão de credenciais sensíveis: criar usuário, criar token, mudar senha).
>
> Isso tem três consequências práticas:
>
> 1. Services do NestJS são chamados pelas duas camadas. Lógica de negócio NUNCA fica no controller REST nem na tool MCP — fica no service.
> 2. Quando uma feature nova é planejada, a tool MCP é desenhada **junto** com a tela do PWA, não depois.
> 3. O PWA pode ser implementado parcialmente (ex: sem CRUD de planos no v1) sem comprometer a funcionalidade — o usuário pode usar Claude pra fazer o que falta.

```
┌─────────────────┐      ┌──────────────────┐
│  Claude (app)   │      │   PWA (Next.js)  │
│   via MCP       │      │   navegador      │
│   181 tools      │      │  visualização    │└────────┬────────┘      └─────────┬────────┘
         │                         │
         │ OAuth 2.1 + DCR + PKCE  │ OAuth code flow + PKCE
         │ (JWT do Logto)          │ (cookie de sessão)
         │                         │
         │              ┌──────────▼────────┐
         │              │      Logto        │
         │◄─────────────┤  Identity         │
         │   redirect   │  Provider         │
         │   + JWT      │  (auth.fatia...)  │
         │              └──────────┬────────┘
         │                         │ valida JWT
         │                         │ via JWKS
         └────────────┬────────────┘
                      │
              ┌───────▼────────┐
              │  NestJS API    │  Resource server
              │ ┌────────────┐ │  (só valida JWT, não emite)
              │ │ Controllers│ │  REST endpoints (PWA)
              │ │ MCP Tools  │ │  Tool handlers  (Claude)
              │ └─────┬──────┘ │
              │ ┌─────▼──────┐ │
              │ │  Services  │ │  ← Lógica única, compartilhada
              │ └─────┬──────┘ │
              │ ┌─────▼──────┐ │
              │ │  Prisma    │ │
              │ └─────┬──────┘ │
              └───────┼────────┘
                      │
              ┌───────▼────────┐
              │  Postgres 16   │  Database "fatia" (app)
              │                │  Database "logto" (auth)
              └────────────────┘
```

**Regra de ouro:** se uma tool MCP e um endpoint REST fazem a mesma coisa, eles delegam para o **mesmo método de service**. Se você está duplicando lógica entre os dois, está errado.

**Auth (ADR 008):** o NestJS é apenas **resource server**. Não emite credenciais, não armazena senhas, não gera tokens. Toda autenticação é delegada ao Logto. PWA e Claude usam o mesmo flow OAuth, terminando com um JWT que a API valida via JWKS do Logto.

Tudo roda no servidor próprio. Em produção, Dokploy (Traefik) faz roteamento e SSL automático nos subdomínios:

- `app.fatia.dominio` → PWA
- `api.fatia.dominio` → NestJS (REST + MCP)
- `auth.fatia.dominio` → Logto

## Stack

### Backend (`apps/api`)

- **NestJS 11** — modularidade, DI, decorators, ecossistema maduro
- **Prisma** — type-safe, migrations, ergonomia
- **Postgres 16** — relacional simples e suficiente
- **`jose`** — validação de JWT (assinatura via JWKS do Logto, audience, issuer, expiração)
- **`@modelcontextprotocol/sdk`** — MCP server oficial em TypeScript
- **Zod** — validação de input nas tools MCP e DTOs

> **Não há mais** `@nestjs/jwt`, `argon2`, signup/login/password-reset. Tudo isso é responsabilidade do Logto (ADR 008). A API é puramente um resource server.

### Frontend (`apps/web`)

- **Next.js 15 (App Router)** — SSR para auth, RSC para listas, client para forms
- **`@logto/next`** — SDK oficial do Logto para Next.js (cookie de sessão, callback, refresh)
- **Tailwind CSS** — styling
- **shadcn/ui** — componentes base
- **Recharts** — gráficos de progresso
- **next-pwa** — service worker e manifest
- **TanStack Query** — fetching/cache no client
- **assistant-ui** (`@assistant-ui/react` + `useLangGraphRuntime`) — a tela do chat, que consome o protocolo nativo do LangGraph sem tradutor

### Agente de IA (`apps/agent`)

> O repositório **deixa de ser 100% TypeScript** a partir daqui. Ver [ADR 015](ADR/015-agente-python-langgraph-cliente-mcp.md).

- **Python** com toolchain própria (`uv`, `ruff`, `mypy`, `pytest`), **fora do workspace pnpm** — `pnpm-workspace.yaml` exclui `apps/agent` explicitamente
- **FastAPI** — superfície HTTP do serviço
- **httpx** — cliente OpenAI-compatível único: LM Studio local em desenvolvimento, Cloudflare AI Gateway em produção. Trocar de provedor ou de modelo é trocar variável de ambiente, sem `if ambiente == 'prod'` no caminho de inferência
- **LangGraph** entrou com o chat (#248), e não com o reconhecimento por foto: aquele é uma chamada e uma validação em linha reta, e um grafo de um nó só seria cerimônia. O chat **volta** — o modelo pede tool, a tool responde, ele decide de novo — e **pausa** para ouvir a pessoa, que é o que só existe com checkpointer
- **`langgraph-checkpoint-postgres` + `psycopg`** — o estado das conversas no schema `agent_checkpoint` do mesmo Postgres da Fatia ([ADR 023](ADR/023-checkpointer-no-postgres-da-fatia.md)). Sem `AGENT_CHECKPOINT_DATABASE_URL`, o saver é em memória: aceitável em desenvolvimento, e o `/health` diz qual dos dois vale

Três propriedades que valem por si:

- **Sem credencial de dado de domínio e sem rota privilegiada.** O acesso a dado do usuário é pelo `/mcp`, com o Bearer do próprio usuário — o filtro por `userId` continua tendo um dono só, o NestJS. A única credencial de Postgres do agente é a do checkpointer, e ela serve ao schema `agent_checkpoint` e a mais nada.
- **O Bearer do usuário só existe no `/chat`, e só sai para o `/mcp`.** É a inversão registrada na [ADR 021](ADR/021-agente-recebe-o-bearer-do-usuario.md): `/recognize-meal`, `/title` e `/transcribe` continuam sem identidade nenhuma. O token viaja no runtime context do LangGraph, que o checkpointer não serializa, e não entra em log, span, estado do grafo, checkpoint nem histórico — ver o vetor 10 do [`THREAT_MODEL.md`](THREAT_MODEL.md).
- **Degrada explicitamente.** Sem `AI_BASE_URL`, o serviço sobe, `/health` responde 200 e as capacidades respondem `AI_PROVIDER_NOT_CONFIGURED`. Sem `MCP_BASE_URL`, é o `/chat` que responde `MCP_NOT_CONFIGURED`. O produto inteiro continua funcionando sem IA hospedada.

### Chat hospedado (`apps/web` → `apps/api` → `apps/agent`)

A conversa com a IA hospedada pela Fatia atravessa as três camadas, e cada uma tem um papel que as
outras não podem assumir:

```
PWA  /chat/[id]          assistant-ui + useLangGraphRuntime
  │  POST /api/chat — SSE nativo do LangGraph
  ▼
apps/api  /chat          proxy byte a byte · persistência · cota · memórias · título
  │  X-Fatia-Agent-Key + Bearer da pessoa
  ▼
apps/agent  /chat        hidratar → [planejar] → agente ⇄ ferramentas → portão | orçamento → validar → fechar
  ├─ checkpointer        schema agent_checkpoint, no mesmo Postgres
  └─ /mcp da apps/api    com o Bearer da pessoa — o único caminho até dado de domínio
```

- **O PWA** (`apps/web/src/components/chat/`) usa o runtime LangGraph do assistant-ui: gera o
  `conversationId` na URL (`/chat` → `/chat/[id]`), mostra lista de conversas (busca, renomear,
  apagar), memórias, aviso de cota, plano, artefatos nos cartões de tool, voto com motivos, e os
  cartões de pausa. Não carrega argumento de escrita: responde sim ou não por `toolCallId`.
- **A API** (`apps/api/src/chat/`) é a dona do que persiste. Ela repassa o SSE nativo do agente
  **byte a byte**, escrevendo antes de ler, e só lê o que precisa gravar (`leitor-do-turno.ts`):
  `Message` com `metadata` (status do turno, a pausa aberta, quantas fotos), `runId` e o voto.
  Emite `persisted` com os ids gravados. Antes de abrir o turno ela confere a cota (`AiUsage`) e
  junta o histórico e as memórias da pessoa; depois soma o `usage` de cada chamada ao modelo. É
  também ela quem apaga o checkpoint de uma conversa apagada, por SQL direto no schema
  (`checkpoint-purge.service.ts`) — a eliminação não pode depender de o agente estar no ar.
- **O agente** (`apps/agent/src/fatia_agent/chat/`) roda o grafo com estado. A thread é
  `{userId}:{conversationId}`, e o `userId` sai do `get_me` chamado com o Bearer, nunca do corpo.
  Dado de domínio, ele alcança só pelo `/mcp`.

**A IA hospedada passa por um módulo só** (`apps/api/src/ai/`). Turno, ditado, título e foto de
refeição chamam o `HostedAiService`, e cada método faz, nesta ordem: portão de plano e cota
(`AiAccessService`, ADR 024) → quem paga (`AiUsage.paidBy`, ADR 025) → agente → uso gravado. A
gravação nunca derruba a resposta, mas não é opcional: o turno grava um lançamento por modelo ao
fim do stream (`HostedTurn.finish`), inclusive quando ele quebrou, e um turno sem `usage` vira
lançamento **não medido**. O título herda o direito do turno que o abriu — só existe pela
`HostedTurn` — e grava com o mesmo pagador. O cliente HTTP do agente é um adapter só
(`AgentAdapter`, implementado por `HttpAgentAdapter`): base, `X-Fatia-Agent-Key`, timeouts, uma nova
tentativa quando o socket caiu antes da resposta, a tabela `code` do agente → exceção do Nest e o
`/capabilities` em cache. O `AiModule` **não exporta** o adapter, então nenhum outro módulo chama o
agente sem passar pelo portão e pelo livro-caixa; os testes usam um adapter falso. Todas as rotas
de inferência do agente devolvem `usage` (modelo e tokens), e é por ele que a foto sai precificada.

**O chat lê e escreve, com confirmação.** O recorte é o das três camadas da
[ADR 022](ADR/022-classificacao-3-camadas-do-chat.md), derivado das anotações que o `/mcp` serve:
READ_ONLY executa direto, CONFIRMABLE pausa e só executa com o sim da pessoa, RESTRICTED nunca é
oferecida ao modelo. Apagar registro de nutrição, treino, água, peso e passos é CONFIRMABLE, com o
cartão nomeando o que some; excluir a conta, compartilhar e consentir dados, exportar e bloquear
são RESTRICTED, numa lista travada por teste ([ADR 051](ADR/051-ia-apaga-nutricao-e-treino-com-cartao.md)). O que executa depois do sim é o `tool_call` guardado
no checkpoint — o que a pessoa viu é o que roda, sem o cliente como portador dos argumentos.

**Três tipos de pausa, um mecanismo só** (`interrupt()` + retomada, ADR 023): `confirm` (escrita
CONFIRMABLE), `question` (a tool local `ask_user`, com formulário tipado) e `continue` (o teto de
voltas de tool acabou, e o agente pergunta se segue em vez de cortar calado). A retomada traz o
`interruptId` da pausa, e o agente recusa com 409 um id que não é o pendente. A pausa aberta fica em
`Message.metadata.interrupt` até o turno seguinte, e é isso que faz o cartão voltar depois de um F5.

**A tela não mostra nada de programador.** O cartão de confirmação pede à API um resumo da chamada
pausada (`POST /api/chat/preview`, em `apps/api/src/chat/previa/`): os argumentos passam pelo mesmo
`inputSchema` que o `/mcp` aplica, cada campo vira rótulo em português (`rotulos.ts`, com spec que
reprova campo sem rótulo) e cada id vira o nome do que aponta, lido só na conta de quem pergunta.
Argumento que a tool recusaria desabilita o "Confirmar". As tools aparecem pelo `title` do `/mcp`
(`GET /api/chat/tools` cobre o histórico depois de um F5), sem nome técnico nem JSON, e o `validar`
do agente refaz a resposta que cita o nome interno de uma ferramenta.

**Foto e ditado não persistem** ([ADR 020](ADR/020-foto-e-audio-trafegam-sem-persistencia.md)). A
foto do chat é recodificada no aparelho (o que tira o EXIF antes de sair), limpa de novo na API e vai
ao modelo de visão só naquele turno; o checkpoint guarda uma marca no lugar dos bytes, e `Message`
guarda só **quantas** fotos foram. Depois de recarregar, a tela mostra que a foto foi enviada e não
fica guardada. O ditado manda o áudio cru à API e dela ao `/transcribe` do agente; o texto volta ao
campo de mensagem e **nunca é enviado sozinho** — a pessoa lê e decide. Do áudio, fica só a duração,
como unidade de custo.

**Os corpos grandes são por rota.** O parser global de JSON da API tem teto de 100 kB, o certo para
o resto da superfície. `apps/api/src/chat/corpos-do-chat.ts` registra em `main.ts` um parser de JSON
maior **só** para `POST /api/chat` (até três fotos em base64) e um parser de áudio cru **só** para
`POST /api/chat/transcribe`. Subir o teto global abriria todas as outras rotas para corpos grandes.

**Memória é pedido da pessoa, não inferência do agente.** `UserMemory` guarda o que ela pediu para
lembrar, com teto de quantidade e de tamanho porque toda memória entra em todo prompt. Guardar e
esquecer passam pela confirmação (`save_memory` e `forget_memory` são CONFIRMABLE); a lista aparece e
se apaga na tela do chat, sai no export e vai embora com a conta.

### Compartilhado (`packages/db`)

- Schema Prisma único compartilhado entre API e (eventualmente) scripts/seeds
- Tipos gerados consumidos pela API; o web NÃO importa Prisma direto, apenas DTOs via tipos compartilhados ou OpenAPI

### Identidade (`infra/`, externa ao código)

- **Logto** — Identity Provider OIDC self-hosted, container próprio, banco `logto` no mesmo Postgres
- Console admin acessível pra criar usuários (admin manualmente convida família/amigos)

### Infra (`infra/`)

- `docker-compose.yml` — Postgres + Logto + API + Web
- `postgres-init/` — scripts para criar database `logto` automaticamente
- Volumes nomeados para dados Postgres (compartilhado entre databases)
- Backups via `pg_dump --all` em cron host (cobre `fatia` e `logto` juntos)

## Decisões-chave

### D1. Mono-repo com pnpm workspaces + Turborepo

**Motivo:** API e Web compartilham tipos. Turborepo dá cache de builds. pnpm é mais rápido que npm/yarn e gerencia bem workspaces.

### D2. MCP server no mesmo processo da API

**Motivo:** evitar duplicação de auth, acesso a Prisma, lógica de negócio. NestJS expõe um endpoint `/mcp` que delega para um `McpService` que usa os mesmos services REST.  
**Trade-off:** se MCP precisar escalar separado, refator depois. Por agora YAGNI.

### D3. Auth via Logto (provider OIDC self-hosted) — supersedes a decisão original

**Motivo:** conectores remotos no Claude exigem OAuth 2.1 com Dynamic Client Registration, PKCE e Resource Indicators. Implementar do zero leva ~14 dias e concentra risco de segurança. Logto resolve isso pronto.  
**Implicações:** PWA e Claude usam o mesmo flow OAuth → mesmo identity, mesmo refresh. NestJS valida JWT, não emite. Ver ADR 008.

### D4. Sem armazenamento de fotos

**Motivo:** Claude analisa a foto e envia dados estruturados. Foto cumpriu papel. Economiza storage, simplifica LGPD, remove dependência de S3/MinIO.  
**Reversibilidade:** adicionar `photoUrl` em `Meal` é uma migration trivial.

### D5. Schema com `MealItem.foodName` redundante

**Motivo:** snapshot histórico. Se editamos `Food.name` no catálogo, refeições passadas continuam mostrando o nome com que foram logadas.

### D6. Goals em range (min-max)

**Motivo:** observação do BWS — metas exatas são frustrantes na prática. Range reflete melhor a realidade nutricional.

### D7. TACO como base nutricional, sem USDA na v1

**Motivo:** ~600 alimentos brasileiros cobrem 95% do uso real. USDA adiciona complexidade (API externa, normalização) sem valor proporcional na v1.

### D8. PWA, não app nativo

**Motivo:** zero distribuição, zero approval store, deploy = git push. Limitação de câmera/notifs é aceitável para o uso real.

### D9. Sem migrations destrutivas em produção

**Política:** migrations são append-only depois do primeiro deploy. Renomeações viram add-new + backfill + remove-old em três deploys.

### D10. Seed da TACO via script idempotente

**Motivo:** schema da TACO pode mudar. Script roda `upsert` por nome+source, não duplica.

## Modelo de dados (resumo)

Ver `packages/db/prisma/schema.prisma` para o schema completo.

**Entidades principais:**

- `User` (sem `passwordHash` — identidade externa via `logtoSub`), `UserGoals`
- `Food`, `FoodGroup`, `Meal`, `MealItem`
- `Exercise`, `WorkoutPlan`, `WorkoutPlanExercise`, `WorkoutSession`, `SessionSet` (cobre força e cardio)
- `WeightLog`, `StepLog`
- `Group`, `GroupMembership`, `ProfessionalLink`, `ProfessionalAccessLog` — B2B (ADR 014)
- `Conversation`, `Message`, `UserMemory`, `AiUsage` — chat hospedado e o livro-caixa da inferência paga (#135). O estado de trabalho do grafo fica fora do Prisma, no schema `agent_checkpoint` (ADR 023)

> **Removido em ADR 008:** `McpToken`. Tokens MCP estáticos foram substituídos por JWTs do Logto (OAuth flow).

**Invariantes:**

- Toda entidade owned-by-user tem `userId` indexado
- Toda query passa por um guard que injeta `userId` do JWT validado
- `onDelete: Cascade` em tudo que pertence ao usuário (LGPD-friendly)
- Provisioning lazy: primeiro JWT com `sub` desconhecido cria `User` automaticamente
- **Papel de grupo não autoriza leitura de dado de saúde.** `GroupRole` governa administração;
  a única leitura entre contas vem de `ProfessionalLink` e passa por
  `sharing/professional-access.service.ts` (ADR 014). Os services de domínio não sabem que
  grupo existe
- **Conteúdo que atravessa contas é cópia, e a cópia tem um lugar só.** O formato congelado é
  `sharing/plan-snapshot.ts` e quem materializa é `sharing/plan-materializer.service.ts` — a
  mesma máquina para o aceite de oferta do profissional (#157) e para a adoção de plano pronto
  do grupo (#162). O snapshot é **autocontido**: exercício custom do autor viaja por valor e
  vira exercício de quem adota; exercício do catálogo público viaja por id. Um segundo
  materializador diverge do primeiro no próximo campo de `WorkoutPlan`

## Segurança

### Autenticação (delegada ao Logto)

- Logto self-hosted gerencia senhas, hashing (argon2 internamente), recovery, MFA
- API NestJS é puramente **resource server** — não vê senhas, não emite tokens
- JWTs do Logto: assinados RS256, validados via JWKS público (`{LOGTO_ENDPOINT}/oidc/jwks`)
- Validações obrigatórias em cada request:
  - Assinatura via JWKS (cache de chaves públicas)
  - `iss` (issuer) bate com `LOGTO_ENDPOINT`
  - `aud` (audience) bate com `LOGTO_AUDIENCE` configurado
  - `exp` não expirou
  - `sub` (subject) presente

### Autorização

- `JwtAuthGuard` global, com `@Public()` decorator pra exceções (apenas `/health` e `/.well-known/*`)
- Mesmo guard cobre REST e MCP — JWT é JWT
- Guard popula `req.user` com `{ id, role, logtoSub }` (resolve `User` local pelo `logtoSub`)
- Services NUNCA aceitam `userId` como parâmetro do controller — sempre `@CurrentUser()`
- Provisioning lazy: se `User` não existe pra um `logtoSub` válido, criar com role default `USER`
- Leitura em nome de outra pessoa (B2B) entra por `membershipId`, nunca por id de usuário, e é
  resolvida só em `SharingModule` (`sharing/professional-access.service.ts`). Recusa é
  `NOT_FOUND` idêntico ao de um estranho — ver `docs/THREAT_MODEL.md` §8
- **O painel do dono da academia (`InsightsModule`, #159/#160) não é leitura entre contas: é
  agregação.** Ele nunca resolve um indivíduo — não importa `ProfessionalAccessService`, não
  recebe `membershipId`, não devolve id de pessoa. O que o protege é outra coisa: opt-in por
  membro, catálogo fechado de recortes (sem construtor de filtro) e supressão de célula pequena
  **com complemento**, num caminho só (`insights/insights.service.ts`). A definição está em
  `docs/AGGREGATION_POLICY.md`, é pública e é conferida por teste contra o código

### Headers e CORS

- HTTPS obrigatório em produção (Dokploy/Traefik faz SSL automático)
- CORS restrito a `WEB_ORIGIN`
- HSTS, CSP, X-Frame-Options via helmet

### Rate limiting

- `@nestjs/throttler` no `/mcp` (180/min por usuário) e endpoints REST sensíveis

### Backup

- `pg_dump` diário via cron no host
- 7 dias de retenção local, 30 dias em backup remoto (rclone para S3/B2 — fora de escopo da v1, anotado)

## Observabilidade

- Logs estruturados JSON via `nestjs-pino`, com `trace_id` e `span_id` em cada linha
- `/health` endpoint com check de Postgres (`SELECT 1`); responde 503 se o banco não responder
- Erros com stack trace em logs, não em response
- **OpenTelemetry** no `apps/api`: trace e métrica, exportados por OTLP para um collector

**Auto-hospedado, sem conta externa** (issue #39, invertendo o "Out of scope" que a issue
originalmente declarava para tracing distribuído). Collector → Tempo (trace), Loki (log),
Prometheus (métrica), Grafana (painel), tudo em `infra/docker-compose.observability.yml` —
compose **separado**, para o `pnpm infra:up` do dia a dia continuar subindo só Postgres e Logto.

Duas decisões que valem registro:

- **Instrumentar sempre, exportar por configuração.** Sem `OTEL_EXPORTER_OTLP_ENDPOINT` nada é
  registrado: nem patch de instrumentação, nem exportador, nem timer. Quem roda o Fatia
  auto-hospedado não é obrigado a subir cinco containers.
- **A API não expõe `/metrics`.** Ela empurra OTLP; o collector é quem apresenta as séries ao
  Prometheus. Elimina a rota que poderia ser publicada na internet por engano.

Dado sensível em telemetria: ver `docs/THREAT_MODEL.md` §"Telemetria". Runbook e custo medido em
`docs/OPERATIONS.md` §Observabilidade.

**Ainda não feito:** alertas (motor existe, nenhuma regra criada), instrumentação do Prisma e
uptime externo ao host.

## Deploy

### Ambientes

- **dev:** local, `docker compose up`
- **prod:** servidor próprio, mesmo `docker compose up -d` com `.env.prod`

### Pipeline (manual na v1)

```bash
git push
ssh server
cd fatia
git pull
docker compose pull
docker compose up -d --build
docker compose exec api pnpm db:migrate:deploy
```

CI/CD com GitHub Actions fica pra Fase 5+.

## Performance

Não é preocupação na v1. Postgres aguenta milhões de rows sem otimização para o caso de uso (10 usuários, ~5 meals/dia cada). Índices em `(userId, eatenAt)` e `(userId, startedAt)` cobrem 95% das queries.
