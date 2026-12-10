# ADR 054 — Login, cadastro e "esqueci a senha" na tela da web, pela Experience API no servidor do Next

**Status:** Accepted
**Data:** 2026-12-09
**Revê:** o ponto "A web continua na tela do Logto" da [ADR 050](./050-login-e-cadastro-dentro-do-app.md)
(e, com ela, o que restava da [ADR 008](./008-logto-oidc-provider.md) sobre a senha só na tela do Logto)

## Contexto

A ADR 050 levou o cadastro, o login e o "esqueci a senha" do app para telas próprias, pela
Experience API do Logto. A web (desktop e PWA) ficou para trás: pedia nome e e-mail e mandava a
pessoa à tela do Logto para digitar a senha, recuperar a senha e confirmar o e-mail. O dono do
produto pediu o mesmo fluxo do app na web (#541).

O app consegue rodar a Experience API porque o `fetch` dele guarda o cookie da interação num jar
próprio. No navegador isso não dá: o cookie `_interaction` é do domínio do Logto, e o JavaScript da
web não o lê nem o manda (CORS e `SameSite`). A Experience API foi feita para a tela do próprio
Logto ou para um cliente nativo, não para uma página de outro domínio.

## Decisão

1. **O fluxo roda no servidor do Next**, em `POST /api/auth/[action]`
   (`apps/web/src/app/api/auth/[action]/route.ts`), com os mesmos fluxos de
   `packages/api-client/src/auth-experience.ts` que o app usa (`signInWithPassword`,
   `requestSignupCode`/`completeSignup`, `requestPasswordResetCode`/`completePasswordReset`). As
   ações: `sign-in`, `sign-up-code`, `sign-up`, `reset-code` e `reset`.

2. **A sessão da web continua a do `@logto/next`.** A autorização começa pelo
   `LogtoClient.handleSignIn` do `@logto/next` (com `prompt=login consent`, como antes), que grava
   `state` e code verifier na sessão dele; a única mudança é `response_mode=form_post`
   (`extraParams`), para o Logto devolver `code` e `state` num HTML que o servidor lê em vez de
   redirecionar o `fetch` para o callback. O servidor monta `<LOGTO_BASE_URL>/api/logto/callback?code&state`
   e chama o `handleSignIn` (callback) do `@logto/next`: o mesmo caminho do login pela tela do
   Logto, com o mesmo cookie de sessão, os mesmos tokens e o mesmo refresh.

3. **O jar dos cookies do Logto**, entre pedir o código e concluir, vai ao navegador num cookie
   próprio, `fatia_auth_flow`: `httpOnly`, `SameSite=Strict`, `Path=/api/auth`, `Secure` em HTTPS,
   15 minutos, cifrado com AES-256-GCM (chave derivada por HKDF do `LOGTO_COOKIE_SECRET`, o segredo
   de cookie que a web já tem; sem env nova). Leva o jar, o e-mail, o `verificationId` e o tipo do
   fluxo — **nunca a senha**, que o navegador manda de novo no segundo passo, como o app guarda em
   memória. Um jar do cadastro não conclui uma troca de senha, e vice-versa. O fim do fluxo o
   apaga (`Expires` no passado); um erro (código errado, senha recusada) o devolve atualizado, para
   tentar de novo sem pedir outro código. `createExperienceClient` ganhou um `jar` opcional para
   isso; o app continua criando um novo por fluxo.

4. **"Esqueci a senha" não mexe na sessão de quem está logado** ao pedir o código: a interação
   abre com uma autorização descartável (PKCE e `state` aleatórios, nunca trocados por token), e só
   no fim, depois de trocar a senha, a web entra com a senha nova pelo caminho do item 2 — como o
   app. Logado ("Trocar senha", em Você), o e-mail é o da conta e não muda.

5. **Telas iguais às do app**, nas pranchas Onb-01b (conta direta: abas Criar conta / Entrar) e
   Onb-01a (convite: rótulos visíveis e a cor da comunidade), com o passo do código, o link
   "Esqueci minha senha" e a rota `/forgot-password`. As regras de senha vêm da página pública do
   Logto e são avisadas enquanto a pessoa digita (`passwordIssues`); os erros do Logto voltam em
   português (`experienceErrorMessage`). Os links "Entrar" e "Criar conta" do site e do convite
   (`signInHref`) passam a abrir essas telas.

6. **Google e Apple não mudam:** continuam no navegador, por `/api/logto/sign-in?social=…`
   (`direct_sign_in`), só com o conector configurado.

## O trade-off: a senha passa pelo servidor da web

Até aqui a senha digitada na web só tocava o Logto. Agora ela chega ao servidor do Next (nosso, por
TLS) e segue dele ao Logto. Um defeito no servidor da web passaria a poder expor a senha — o mesmo
risco que a ADR 050 aceitou para o app, com um servidor no meio.

Mitigações:

- a senha só existe no corpo do POST e na chamada ao Logto: **nunca é registrada** (o log das rotas
  leva só o código de erro do Logto e o nome do erro inesperado; a resposta nunca a ecoa), nunca é
  guardada (nem no cookie do jar) e não passa pela API da Fatia;
- **CSRF:** as rotas só aceitam POST com `Origin` igual ao `LOGTO_BASE_URL` e corpo
  `application/json` (um `<form>` de outro site não consegue mandar JSON sem preflight);
- **sem redirecionamento aberto:** o `next` passa por `safeNextPath`; só caminho deste app;
- **limite por IP** nas rotas novas (5 envios de código e 20 tentativas de login ou conclusão por
  10 minutos, em memória do processo), porque o Logto agora vê só o IP do servidor da web e o teto
  por IP dele deixa de separar as pessoas. IPv6 conta por /64 (quem tem um /64 tem 2^64
  endereços). Os envios de código têm também um teto **por e-mail de destino** (5 por 10 minutos,
  venha de onde vier), que é o que barra o bombardeio de códigos na caixa de alguém — ao custo de um
  atacante poder gastar os 5 de uma vítima por 10 minutos. Com o mapa cheio, saem as chaves vencidas
  e as mais antigas dentro do teto, nunca as bloqueadas. O bloqueio por conta (tentativas de senha),
  a política de senha e a checagem de vazamento continuam no Logto;
- **a sessão de quem está logado não cai por engano:** o `handleSignIn` do `@logto/next` apaga os
  tokens da sessão atual antes de começar. Por isso a senha do login é conferida antes numa
  autorização descartável (um `code` que ninguém troca), e o pedido de código do cadastro e do
  "esqueci a senha" também usa autorização descartável; a do `@logto/next` só abre com a senha já
  aceita, no fim. Custa uma conferência de senha a mais no login (achado da revisão do PR #547);
- **sem oráculo novo de "este e-mail existe":** as rotas repassam a frase do Logto e nada além. Pelo
  que se conferiu no Logto 1.36, e-mail inexistente e senha errada dão a mesma resposta no login, e
  o pedido de código manda o e-mail mesmo para conta que já existe (cadastro) ou que não existe
  (senha); a recusa só vem ao concluir, com o código da caixa de entrada na mão.

## Consequências

### Positivas

- Um fluxo só, igual no app e na web; o nome é pedido uma vez, e o código do e-mail é digitado na
  própria tela.
- A sessão da web não mudou: o callback, os cookies e os tokens são os do `@logto/next`.
- Sem env nova (a `LOGTO_COOKIE_SECRET` passa a ser obrigatória no compose de produção, que recusa subir sem ela) e sem mudança no Logto (o redirect cadastrado é o mesmo `/api/logto/callback`).

### Negativas

- O servidor da web passa a manipular a senha (acima).
- Mais uma dependência da Experience API, menos estável que o OIDC: um upgrade do Logto precisa
  rodar os testes de `@fatia/api-client` e de `apps/web/src/app/api/auth`, e o roteiro de ponta a
  ponta do PR da #541.
- O limite por IP é por processo; com mais de uma réplica da web, o teto real multiplica.

### Neutras

- `/api/logto/sign-in?tela=…` continua funcionando para links antigos, mas nada no app aponta mais
  para ele sem `social`.

## Alternativas consideradas

- **Proxy do domínio do Logto pela web** (servir `/api/experience` sob o nosso domínio para o
  cookie da interação ser nosso): exigiria reescrever cookies e cabeçalhos do Logto e expor a
  Experience API inteira pelo nosso domínio. Rejeitada: superfície maior que cinco rotas fechadas.
- **Jar em memória no servidor (ou no Redis) com um id no cookie:** a web roda sem estado e sem
  Redis; o cookie cifrado faz o mesmo sem guardar nada.
- **Continuar na tela do Logto:** é o que o dono do produto pediu para mudar.
