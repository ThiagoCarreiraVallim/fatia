# OAuth do MCP — fluxo ponta a ponta

> Entregável da issue #91 (frente 1 da épica #38). Documenta como o Fatia satisfaz a
> [spec de autorização do MCP](https://modelcontextprotocol.io/specification/draft/basic/authorization)
> sem que o cliente precise configurar nada, e onde cada endpoint aterrissa no Logto.
>
> A decisão de usar o Logto como IdP está na [ADR 008](./ADR/008-logto-oidc-provider.md).

## O problema que o facade resolve

A spec do MCP exige que o servidor exponha **Dynamic Client Registration** (RFC 7591): o Claude
precisa se registrar sozinho, sem ninguém copiar client id e secret na mão.

O Logto é um IdP OIDC completo, mas **não expõe DCR público**. Registrar um app exige a
Management API, autenticada.

A saída foi a API NestJS agir como **Authorization Server público** — com DCR, `/oauth/authorize`
e `/oauth/token` próprios — e **federar internamente** para o Logto usando um único app
pré-registrado. Para o Claude, o Logto é invisível.

```
Claude  ──►  API do Fatia (AS público, faz DCR)  ──►  Logto (IdP real)
             apps/api/src/auth/oauth-facade.*          um app fixo
```

## Mapeamento endpoint → Logto

| O que o cliente MCP chama                     | Arquivo                                   | Para onde vai                                                                                                |
| --------------------------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `GET /.well-known/oauth-protected-resource`   | `oauth-discovery.controller.ts`           | Nada. Responde metadata apontando a própria API como AS                                                      |
| `GET /.well-known/oauth-authorization-server` | `oauth-discovery.controller.ts`           | Nada. Anuncia os endpoints abaixo, `S256` e `token_endpoint_auth_method: none`                               |
| `GET /.well-known/openai-apps-challenge`      | `oauth-discovery.controller.ts`           | Nada. Devolve em texto puro o token da env `OPENAI_APPS_CHALLENGE` (diretório do ChatGPT, #569); vazia = 404 |
| `POST /oauth/register` (DCR, RFC 7591)        | `oauth-facade.{controller,service}.ts`    | Nada. Cria uma linha `McpOAuthClient` local com `client_id` = `mcp_<hex32>`                                  |
| `GET /oauth/authorize`                        | idem                                      | Redireciona para a `/connect` da web (ADR 056), que entra no `{LOGTO_ENDPOINT}/oidc/auth`                    |
| `GET /oauth/callback`                         | idem                                      | Recebe o Logto e redireciona ao `redirect_uri` do cliente                                                    |
| `POST /oauth/token`                           | idem                                      | `POST {LOGTO_ENDPOINT}/oidc/token`                                                                           |
| `POST /mcp` (autenticado)                     | `mcp.controller.ts` + `jwt-auth.guard.ts` | Valida o JWT via JWKS do Logto                                                                               |

Os endpoints de discovery e o `/oauth/*` são marcados com `@Public()` — precisam responder sem
token, senão o fluxo nunca começa.

## O fluxo, passo a passo

### 1. Descoberta

O Claude faz `GET /.well-known/oauth-protected-resource`, recebe `authorization_servers: [<base
url da API>]`, e então busca `/.well-known/oauth-authorization-server` naquela base.

A base URL é derivada de `X-Forwarded-Proto` / `X-Forwarded-Host` — não é hardcoded. É o que
permite a mesma imagem rodar em localhost e atrás do Traefik.

### 2. Dynamic Client Registration

```http
POST /oauth/register
{ "redirect_uris": ["https://claude.ai/api/mcp/auth_callback"], "client_name": "Claude" }
```

Resposta: `client_id` novo, `token_endpoint_auth_method: "none"`. **Cliente público** — não há
segredo, e a autenticação do token endpoint é o PKCE.

### 3. Authorization request

```http
GET /oauth/authorize?client_id=...&redirect_uri=...&code_challenge=...&code_challenge_method=S256&state=...
```

O facade valida que o `redirect_uri` foi registrado para aquele `client_id` e que há
`code_challenge` — **PKCE é obrigatório**, não opcional.

Então grava um `McpOAuthAuthorization` e redireciona ao Logto. Três detalhes que não são óbvios:

- **Dois PKCE independentes.** O `code_challenge` do cliente fica guardado em
  `clientCodeChallenge` para ser verificado no passo 5. O facade gera um **segundo** par
  (`logtoCodeVerifier`) para a sua própria conversa com o Logto. Um não vaza no outro.
- **Dois `state`.** O `state` enviado ao Logto é gerado pelo facade e é a chave da linha. O
  `state` original do cliente vai para `clientState` e volta no redirect final — sem ele o Claude
  descarta o callback.
- **`resource` normalizado.** Clientes MCP costumam mandar o resource com barra no final. O Logto
  faz match exato e responde `invalid_target`. `resolveResource()` sempre devolve o
  `LOGTO_AUDIENCE` configurado, ignorando o que veio.

O scope enviado ao Logto sempre inclui `openid` e **`offline_access`**, com **`prompt=consent`**.
Sem o `consent`, o oidc-provider do Logto descarta o `offline_access` e o `/oidc/token` não devolve
refresh token: o Claude perdia o acesso quando o access token vencia, em uma hora (#565).

**Para onde vai o navegador (ADR 056).** Com `MCP_LOGIN_PAGE_URL` (no compose:
`https://app.<dominio>/connect`), o facade manda o navegador à tela de login do Fatia com a URL do
Logto em `?authorize=`. A web confere que é a autorização do app MCP com o callback do facade
(`apps/web/src/lib/connector-authorize.ts`), roda a Experience API contra ela no servidor (entrar,
criar conta ou trocar a senha) e manda o navegador ao `/oauth/callback` com `code` e `state`. Google
e Apple vão ao Logto com a mesma autorização (`direct_sign_in`). Vazia, o navegador vai direto ao
Logto, como antes.

### 4. Callback

O usuário entra na `/connect` (ou na tela do Logto, sem `MCP_LOGIN_PAGE_URL`). O navegador chega a
`GET /oauth/callback?code=<logto>&state=<nosso>`.

O facade encontra a linha pelo `state`, guarda o `logtoCode`, **cunha um código próprio** e
redireciona ao `redirect_uri` do cliente com esse código e com o `clientState`.

O código entregue ao cliente **não** é o código do Logto. O do Logto nunca sai do servidor.

### 5. Token exchange

```http
POST /oauth/token
grant_type=authorization_code&code=<nosso>&redirect_uri=...&client_id=...&code_verifier=...
```

Antes de falar com o Logto, o facade verifica, em ordem:

1. o código existe e já passou pelo callback (`logtoCode` presente);
2. não foi usado (`consumedAt` nulo) — **uso único**;
3. não expirou (`expiresAt`), TTL de 10 minutos;
4. o `client_id` é o mesmo que iniciou o fluxo;
5. o `redirect_uri` é o mesmo;
6. `SHA256(code_verifier) === clientCodeChallenge` — **PKCE**.

Só então troca o `logtoCode` pelos tokens no Logto, usando o `logtoCodeVerifier`, e marca
`consumedAt`.

Os tokens do Logto são repassados ao cliente **sem serem armazenados**.

### 6. Chamadas ao `/mcp`

`Authorization: Bearer <jwt>`. O `JwtAuthGuard` valida assinatura via JWKS, `iss`, `aud`, `exp` e
`sub`, e resolve o `sub` para o `User` local — provisionando na primeira vez.

### Refresh

`grant_type=refresh_token` é repassado ao Logto, **sem o `scope` do cliente**: os escopos do
discovery (`read`, `write`) não existem no Logto, e pedi-los dava `invalid_scope` (#565). O facade
não guarda refresh tokens, só o hash deles (ver "Quem conectou o quê").

**Repetição do refresh (#565).** A resposta de um refresh vale por 60 s para o mesmo refresh token
(sha256 dele, em memória): a repetição recebe a mesma resposta sem ir ao Logto, e dois pedidos
juntos vão uma vez só. Sem isso, um cliente que perdeu a resposta da rotação e tentava de novo com o
token velho fazia o Logto revogar a concessão inteira (ver "Sessão do conector").

Erro do Logto no `/oauth/token` (code ou refresh) sai como `OAuthError`, no formato da RFC 6749
(`mapLogtoTokenError`). O que importa é não mandar `invalid_grant` à toa: com ele o Claude
descarta o refresh token e pede o login de novo.

| O Logto respondeu                                                                | O cliente recebe                                                                |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `invalid_grant`, `invalid_request`, `invalid_scope`, `unsupported_grant_type`    | o mesmo código, 400                                                             |
| 5xx sem código, corpo que não é JSON, `temporarily_unavailable`, ou fetch falhou | `temporarily_unavailable`, 503                                                  |
| `invalid_client`, `invalid_target`, `unauthorized_client`, `server_error`, outro | `server_error`, 500 (configuração do facade no Logto: segredo, resource, grant) |

### Quem conectou o quê (#388)

A tela "Conectar sua IA" mostra "Conectado ao Claude · último acesso agora". Para isso existem
as tabelas `McpOAuthConnection` (pessoa × cliente DCR) e `McpOAuthConnectionToken` (hashes dos
tokens de cada conexão), porque a `McpOAuthAuthorization` some minutos depois do login e não serve
de vínculo.

- **Nasce só na troca do code.** O cliente é o da autorização verificada (PKCE, `redirect_uri`) e
  o dono é o `sub` do access token que o Logto acabou de emitir, verificado pelo JWKS
  (`McpConnectionRecorder`). Um segundo login no mesmo cliente (outro aparelho) soma tokens à
  mesma conexão.
- **Refresh renova, nunca cria.** A conexão é achada pelo SHA-256 do refresh token apresentado.
  O `client_id` do corpo é público e não decide nada (diferente do da conexão, só vai para o
  log): mandar o `client_id` do app de outra pessoa não cria linha nem mexe na dela. Se o token
  novo for de outro `sub`, nada muda. Com rotação, o hash do refresh velho sai na hora. Refresh
  sem `client_id` funciona igual.
- **Tokens com validade.** Cada conexão guarda os hashes de vários access tokens (validade =
  `expires_in`) e do refresh token (até a rotação, ou 90 dias). Os vencidos são apagados na
  gravação seguinte. Nunca o token em si.
- **Nunca atrasa a resposta.** A gravação roda depois de devolver os tokens, sem `await`: o Logto
  já girou o refresh token, e um cliente que desiste por demora perde o único válido. Erro aqui
  só vira aviso no log.
- **Último acesso:** cada chamada ao `/mcp` procura o hash do Bearer entre os access tokens ainda
  válidos e atualiza `lastUsedAt` (no máximo uma escrita por minuto). O token do PWA e do app não
  casa com nenhuma linha.
- **Leitura:** `GET /users/me/mcp-connections` devolve `serverUrl` (`API_PUBLIC_URL` + `/mcp`, o
  mesmo `resource` do metadata para quem chega pelo endereço público) e as conexões da própria
  pessoa (`clientName`, `connectedAt`, `lastUsedAt`). Isolamento em `user-isolation.spec.ts`.
- **"Conectado" vence:** a tela só diz "Conectado" com último acesso nos últimos 30 dias
  (`CONNECTED_WINDOW_DAYS`); depois, "conectado antes", com o teste à mão. O Fatia não sabe
  quando a pessoa remove o conector na IA.
- Quem conectou antes destas tabelas só aparece depois de conectar de novo: o refresh não cria
  conexão.

## Sessão do conector

Quanto o conector fica conectado depende do app MCP no Logto, reproduzido no Logto local 1.36 com
`scripts/mcp-refresh-probe.ts` (nunca rode contra produção: o teste de reuso revoga a concessão):

- **Refresh token** só com `offline_access` + `prompt=consent` (o facade manda os dois desde a #565).
  Quem conectou antes disso tem uma conexão sem refresh token e precisa conectar de novo uma vez.
- **Rotação:** com "Rotate refresh token" ligado, o Logto gira o token depois de 70% da validade. O
  token velho ainda vale por 3 s; depois disso, usá-lo revoga a concessão inteira (`invalid_grant`).
  A repetição do refresh no facade cobre o cliente que perdeu a resposta.
- **Validade:** "Refresh token time-to-live" do app (14 dias no local). Quem não usa o conector por
  esse tempo precisa conectar de novo; com uso, a rotação renova a validade. A concessão (Grant)
  dura no máximo 180 dias no Logto.

**Passo para o dono, no Logto de produção** (o código não mexe nele): console do Logto →
Applications → o app do facade MCP (o do `LOGTO_MCP_APP_ID`) → Advanced settings:

1. confira que **Rotate refresh token** está ligado (deixe ligado);
2. suba **Refresh token time-to-live (days)** de 14 para **90** (ou até 180, o teto da concessão),
   para o conector sobreviver a semanas sem uso;
3. salve. Vale para os refresh tokens emitidos ou girados depois disso; quem conectou antes da #565
   conecta de novo uma vez de qualquer jeito.

"Always issue refresh token" não é preciso: o `prompt=consent` já resolve.

## Exigências do diretório de conectores

Além da spec MCP genérica, a doc de [authentication](https://claude.com/docs/connectors/building/authentication)
tem pedidos específicos do Claude. Endereçados na #170:

| Exigência                                                             | Como fica                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `resource` do metadata igual à URL que o usuário digita, **com path** | `/.well-known/oauth-protected-resource` e `.../mcp` devolvem `https://api.<dominio>/mcp`. Não é o `LOGTO_AUDIENCE` — aquele é o `aud` do JWT, outro conceito.                                                                                                                                                                                                                                                                                                                            |
| Erros do `/token` no formato RFC 6749                                 | `OAuthError` serializa `{ error, error_description }`. O Claude decide pelo campo `error`: com `invalid_grant` refaz o consentimento; com formato desconhecido, repete em laço.                                                                                                                                                                                                                                                                                                          |
| Rate limit compatível com o egress compartilhado                      | Discovery isento. `/oauth/*` só no balde `oauth`: 600/min por IP e por rota, com o `ClientIpThrottlerGuard` (o IP é o último salto do `X-Forwarded-For`), e sem o `default` de 100/min. O tráfego da Anthropic sai de `160.79.104.0/21` e o do ChatGPT dos prefixos de [`chatgpt-connectors.json`](https://openai.com/chatgpt-connectors.json), que mudam; por isso não há allowlist. Até a #576 o `@Throttle` era inerte, sem guard na rota; `oauth-throttle.http.spec.ts` prova o 429. |
| DCR × CIMD                                                            | Mantido DCR, com poda de clientes abandonados. Decisão e alternativas em [ADR 011](./ADR/011-dcr-vs-cimd.md).                                                                                                                                                                                                                                                                                                                                                                            |

## Variáveis de ambiente

| Variável                       | Obrigatória | Para quê                                                                                                                            |
| ------------------------------ | ----------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `LOGTO_ENDPOINT`               | sim         | URL pública do Logto                                                                                                                |
| `LOGTO_AUDIENCE`               | sim         | Identifier do recurso MCP no Logto. É o `aud` validado no JWT e o `resource` enviado — tem de bater **exatamente** com o registrado |
| `LOGTO_MCP_APP_ID`             | sim         | App "Traditional Web" no Logto para o facade                                                                                        |
| `LOGTO_MCP_APP_SECRET`         | sim         | Secret do app acima                                                                                                                 |
| `MCP_LOGIN_PAGE_URL`           | não         | Tela de login do conector na web (`https://app.<dominio>/connect`). Vazia = a tela do Logto (ADR 056)                               |
| `OPENAI_APPS_CHALLENGE`        | não         | Token de verificação de domínio do diretório de plugins do ChatGPT (#569). Vazio = `/.well-known/openai-apps-challenge` dá 404      |
| `LOGTO_M2M_APP_ID` / `_SECRET` | não         | Só para `delete_my_account` apagar a identidade — ver [DATA_RETENTION](./DATA_RETENTION.md)                                         |

**Redirect URI a cadastrar no app MCP do Logto:** `{URL pública da API}/oauth/callback`.

**Na web:** `LOGTO_MCP_APP_ID` (só o id, nunca o secret) e `NEXT_PUBLIC_API_URL`; sem eles a
`/connect` recusa toda autorização.

## Segurança do facade

- **PKCE obrigatório** no authorize; verificado no token exchange.
- **Código de uso único**, TTL de 10 minutos, com `consumedAt` no banco.
- **`redirect_uri` só da allowlist** registrada via DCR.
- **Vínculo de cliente**: um `client_id` não resgata código de outro, mesmo com o verifier certo.
- **Callback não reutilizável**: `state` já consumido é recusado.
- **Limpeza de authorizations expiradas** no início de cada authorize. Elas nunca dão acesso
  (a validação checa `expiresAt`/`consumedAt`), mas guardavam material criptográfico de todo login
  já feito.

Coberto por `apps/api/src/auth/__tests__/oauth-flow.e2e.spec.ts` (fluxo completo contra Postgres
real, com só o Logto stubado) e por `oauth-facade.service.spec.ts` (por passo, com mocks).

### Rotação das credenciais do app MCP

Trocar `LOGTO_MCP_APP_SECRET` no console do Logto e no ambiente. Invalida fluxos em andamento
(janela de 10 min) mas **não** os tokens já emitidos — quem já está conectado segue conectado até
o token expirar, e o refresh volta a funcionar com o secret novo. Não há necessidade de reconectar
os clientes.

## Revogação (RFC 7009) — decisão

**O facade não expõe `POST /oauth/revoke`, e isso é deliberado.**

Os tokens são emitidos e assinados pelo Logto, não pelo facade — ele nunca os armazena. Um
endpoint de revogação aqui teria de repassar ao Logto, ou seja: seria uma casca sem estado
próprio a revogar.

A spec de autorização do MCP **não exige** revocation endpoint, e o metadata em
`/.well-known/oauth-authorization-server` não anuncia `revocation_endpoint` — clientes conformes
não vão procurá-lo.

O que existe hoje para cortar acesso:

- **No Claude:** remover o conector descarta os tokens do lado do cliente.
- **No Logto:** o console permite invalidar sessões e apagar o usuário.
- **No Fatia:** apagar a conta (`delete_my_account`) remove o `User`, e o token vira inútil — o
  `sub` deixa de resolver.

Por isso a tela "Conectar sua IA" (#388) diz "para desconectar, remova o conector no app da sua
IA", e não oferece um botão de desconectar.

O que **falta**, e está registrado como limitação em
[`docs/THREAT_MODEL.md`](./THREAT_MODEL.md): não há como o usuário revogar uma sessão específica
pela interface do Fatia sem apagar a conta.

**Reabrir esta decisão se:** a Anthropic pedir revocation na submissão, ou o Fatia passar a emitir
tokens próprios em vez de repassar os do Logto.

## Validar no Claude

Automatizado não cobre — precisa ser feito à mão uma vez, contra a instância hospedada:

1. Claude → Settings → Connectors → Add custom connector, apontando para `{API}/mcp`.
2. Confirmar que o Claude **não pede** client id nem secret (prova o DCR).
3. Concluir o login na tela do Fatia (`/connect`), com e-mail e senha, e voltar ao Claude.
4. Pedir ao Claude "quais tools do Fatia você tem?" — deve listar as 87.
5. Pedir "registre uma refeição de teste" e "inicie um treino" — o critério de pronto da épica #38.
6. Conferir no banco que há um `McpOAuthClient` com `lastUsedAt` preenchido e, em Você › Conectar
   sua IA, que a tela mostra "Conectado ao Claude" com o último acesso.
