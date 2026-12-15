# ADR 056 — Login do conector MCP na tela do Fatia, e sessão do conector que dura

**Status:** Accepted
**Data:** 2026-12-15
**Complementa:** [ADR 008](./008-logto-oidc-provider.md) (facade OAuth do MCP) e
[ADR 054](./054-login-da-web-pela-experience-api-no-servidor.md) (login da web pela Experience API)

## Contexto

Dois problemas no conector do Claude (#565):

1. **Tela.** O `/oauth/authorize` do facade mandava o navegador à tela hospedada do Logto
   (`auth.fat.ia.br`). Desde a ADR 054 a web e o app entram pela tela do próprio Fatia; o conector
   era o único caminho que ainda mostrava a tela do Logto.
2. **Sessão.** O dono relatou que o conector "desconecta de tempos em tempos". Reproduzido contra o
   Logto local (1.36) com `scripts/mcp-refresh-probe.ts`:
   - **Sem refresh token.** O facade pedia `offline_access` sem `prompt=consent`. O oidc-provider do
     Logto descarta o `offline_access` nesse caso (`lib/actions/authorization/check_scope.js`) e o
     `issueRefreshToken` do Logto só emite refresh token com `offline_access` (ou com "Always issue
     refresh token", desligado no app MCP local). O `/oidc/token` devolvia só o access token de
     1 hora; vencido, o Claude pedia para conectar de novo.
   - **Rotação.** O app MCP gira o refresh token depois de 70% da validade (14 dias → ~9,8 dias).
     Se o token velho voltar mais de 3 s depois da rotação (o cliente perdeu a resposta e tentou
     de novo), o Logto trata como roubo: revoga a concessão inteira e o token novo morre junto
     (`invalid_grant` nos dois).
   - **`scope` no refresh.** O discovery anuncia `read` e `write`, que não existem no Logto. Um
     refresh com `scope=read write` dava `invalid_scope` para sempre.
   - **Validade.** O refresh token do app MCP vale 14 dias (local) e só é renovado no uso depois de
     70% dela: quem não usa o conector por 14 dias precisa conectar de novo.

## Decisão

1. **`/oauth/authorize` → `MCP_LOGIN_PAGE_URL?authorize=<URL do Logto>`.** O facade monta a mesma
   autorização de antes (PKCE dele, `state` dele, callback dele) e, com a variável definida, manda o
   navegador à `/connect` da web levando essa URL. Vazia, vai ao Logto como antes — é o
   interruptor para voltar atrás sem deploy de código.
2. **A `/connect` mostra o formulário de conta da web** (`AccountForm`, o mesmo do `/login`), em
   "Entrar", com "Criar conta" e "Esqueci minha senha" (`/forgot-password?authorize=`). Cada envio
   leva `connect` às rotas da ADR 054 (`/api/auth/sign-in`, `sign-up`, `reset`), que, no fim,
   rodam a Experience API **contra a autorização do facade** (com `response_mode=form_post`) em vez
   da autorização do `@logto/next`, e devolvem `redirectTo` = callback do facade com `code` e
   `state`. O navegador segue; o facade cunha o código dele e volta ao Claude, como sempre.
3. **Google e Apple** continuam no navegador: a mesma autorização com `direct_sign_in=social:<x>`;
   o Logto volta sozinho ao callback do facade.
4. **Sessão:** o facade pede `prompt=consent` (o app MCP é próprio: o Logto consente sem tela),
   não repassa o `scope` do cliente no refresh (RFC 6749 §6: sem `scope`, vale o original), e
   responde de novo a mesma resposta a um refresh token repetido por 60 s (sha256 do token → a
   promessa da chamada ao Logto, em memória; dois pedidos juntos vão uma vez só; erro não fica).

## Segurança

- **Sem redirecionamento aberto.** A web só aceita (`parseConnectorAuthorizeUrl`) uma URL na
  origem do `LOGTO_ENDPOINT`, caminho `/oidc/auth`, `client_id` igual ao `LOGTO_MCP_APP_ID`,
  `redirect_uri` igual a `NEXT_PUBLIC_API_URL` + `/oauth/callback`, `response_type=code`,
  `code_challenge` com `S256`, `state`, e nenhum parâmetro fora da lista (nem repetido, nem
  credencial ou fragmento na URL, até 2048 caracteres). O `code` só pode ir ao facade, e o
  navegador só volta com o `state` da própria autorização.
- **PKCE, `state`, uso único, allowlist do `redirect_uri` e vínculo de cliente não mudam:** quem
  decide tudo isso continua sendo o facade, no callback e no `/oauth/token`.
- **Phishing de autorização.** Quem tem um cliente DCR pode montar uma autorização e mandar o link
  a uma vítima; se ela entrar, o código vai ao cliente do atacante. É o mesmo risco do link direto
  ao `/oauth/authorize` com a tela do Logto (que também não mostra o destino); esta ADR não o
  aumenta. Mostrar o nome e o domínio do cliente na `/connect` fica para quando houver um jeito de
  confirmar esses dados no servidor.
- **CSRF e força bruta:** as mesmas travas da ADR 054 — POST só em JSON com `Origin` da web, e o
  login do conector conta no balde `sign-in` (20 por 10 min por IP; /64 no IPv6).
- **Fixação de sessão:** o jar da Experience API é novo a cada pedido e nunca vai ao navegador; o
  cookie de fluxo (cadastro e senha) é o cifrado da ADR 054. Nenhuma sessão do Logto fica no
  navegador.
- **Quem já está logado na web** digita a senha da conta que vai conectar (pode ser outra), e a
  sessão da web não é tocada: o caminho do conector não chama o `@logto/next`. Não dá para
  aproveitar a sessão da web: depois da ADR 054 o navegador não tem sessão no Logto, e o Logto não
  troca token de um app por código de outro.
- **Referer:** a `/connect` tem `referrer: no-referrer`, porque a URL leva `state` e desafio PKCE.
- **Replay do refresh:** quem apresentar o mesmo refresh token nos 60 s depois de um refresh recebe
  a mesma resposta — inclusive o token girado — sem disparar a detecção de reuso do Logto. Quem tem
  o token velho já podia usá-lo antes da rotação; a janela troca 57 s de detecção de reuso por não
  derrubar a conexão de quem perdeu a resposta. Fica só em memória (a API roda em um contêiner);
  com mais réplicas, cada uma guarda a sua.

## Consequências

### Positivas

- Uma tela de login só para web, app e conector.
- O conector recebe refresh token e não cai a cada hora; uma repetição do refresh não derruba a
  concessão.

### Negativas

- A senha do login do conector passa pelo servidor da web (o mesmo trade-off da ADR 054).
- Duas envs novas: `MCP_LOGIN_PAGE_URL` na API e `LOGTO_MCP_APP_ID` (só o id) na web.
- Quem já conectou antes desta mudança tem uma conexão sem refresh token: precisa conectar de novo
  uma vez.

### Neutras

- A validade do refresh token (TTL do app MCP no Logto) é configuração do Logto de produção, que o
  código não muda. O passo para o dono está em [`docs/MCP_OAUTH.md`](../MCP_OAUTH.md#sessão-do-conector).

## Alternativas consideradas

- **Mandar só o `state` à web e a web buscar a autorização na API:** evita a URL do Logto na barra
  de endereço, mas pede um endpoint novo e guardar a URL (o callback depende do host do pedido). A
  validação estrita da URL dá a mesma garantia com menos superfície.
- **Ligar "Always issue refresh token" no app MCP do Logto:** resolve a falta de refresh token, mas
  depende de configuração de produção; `prompt=consent` resolve no código e vale em qualquer Logto.
- **Desligar a rotação do refresh token:** sem rotação o refresh token vence em 14 dias mesmo com
  uso; pior que a janela de replay.
