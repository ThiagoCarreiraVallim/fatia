# Checklist de submissão ao diretório de plugins do ChatGPT

> Auditoria de 15/12/2026: os requisitos oficiais da OpenAI contra o código, a produção e as telas.
> Par deste documento para a Anthropic: [SUBMISSION_CHECKLIST.md](./SUBMISSION_CHECKLIST.md)
> (conector aprovado em 16/12/2026).
>
> Fontes principais, todas lidas em 15/12/2026:
>
> - [Plugin guidelines](https://developers.openai.com/plugins/plugin-guidelines)
> - [Submission](https://developers.openai.com/plugins/deploy/submission) e
>   [erros de envio](https://developers.openai.com/plugins/deploy/submission-errors)
> - [App review](https://developers.openai.com/plugins/deploy/app-review)
> - [Auth](https://developers.openai.com/plugins/build/auth)
> - [Reference](https://developers.openai.com/plugins/reference)
> - [Build an MCP server](https://developers.openai.com/plugins/build/mcp-server)
> - [Connect to ChatGPT](https://developers.openai.com/plugins/deploy/connect-chatgpt)
> - [Custom MCP server](https://developers.openai.com/api/docs/guides/custom-mcp-server)
> - Ajuda: [12584461](https://help.openai.com/en/articles/12584461),
>   [20001256](https://help.openai.com/articles/20001256),
>   [11487775](https://help.openai.com/en/articles/11487775)
> - [App Developer Terms](https://openai.com/policies/developer-apps-terms/) e
>   [Usage policies](https://openai.com/policies/usage-policies/)
>
> **O que mudou na OpenAI.** "Apps in ChatGPT", o "Apps SDK" e os "conectores" agora são
> **plugins**. As URLs `developers.openai.com/apps-sdk/...` redirecionam para `/plugins/...`.
> Um plugin publicado vale para o ChatGPT e para o Codex. Não existe mais um caminho separado
> para "conector".

## Veredito

**Ainda não dá para submeter.** As três lacunas de código que travavam o envio no próprio portal
estão feitas:

1. `openWorldHint` em toda tool (#568);
2. a rota de verificação de domínio (#569);
3. o pacote ZIP com os casos de teste (#570), em [`chatgpt/`](../chatgpt/).

Falta o que só o dono faz (bloco E): identidade verificada, vídeo, conta de teste e token de domínio.

Há ainda uma decisão do dono que pode reprovar na revisão: o público de 13 a 17 anos (bloco E).

O OAuth já funciona com o ChatGPT. Foi testado em produção até a tela de login: discovery, DCR com
o redirect do ChatGPT, authorize, `/connect` e sign-in do Logto.

## Sumário

| Bloco                                  | Itens | Situação                     |
| -------------------------------------- | ----: | ---------------------------- |
| A. Lacunas de código, com issue        |     9 | #568 a #576                  |
| B. O que já atende                     |     9 | sem ação                     |
| C. O que a doc da OpenAI dispensa      |     5 | fora do caminho crítico      |
| D. Roteiro de teste no ChatGPT (dono)  |     1 | antes de submeter            |
| E. Só o dono pode fazer (conta OpenAI) |    10 | verificação, decisões, envio |

Mapa das lacunas para issues:

| Item                                                     | Gravidade | Issue |
| -------------------------------------------------------- | --------- | ----- |
| A1. `openWorldHint` e revisão do `destructiveHint`       | 🔴        | #568  |
| A2. Verificação de domínio (`openai-apps-challenge`)     | 🔴        | #569  |
| A3. Pacote do plugin (`plugin.json`, `mcp.json`, testes) | 🔴        | #570  |
| A4. Público de 13 a 17 anos                              | 🔴        | dono  |
| A5. Política de privacidade cita o ChatGPT e a retenção  | 🟠        | #571  |
| A6. Tirar `userId` e campos internos das respostas       | 🟠        | #572  |
| A7. `iss` no authorize (RFC 9207)                        | 🟡        | #573  |
| A8. `outputSchema` × `structuredContent`                 | 🟡        | #574  |
| A9. Tela "Conectar sua IA": passos do ChatGPT velhos     | 🟡        | #575  |
| Nota: rate limit do `/oauth/*` desligado                 | 🟡        | #576  |

---

## A. Lacunas

### A1. `openWorldHint` em toda tool — bloqueador 🔴 (#568)

> **Feito na #568.** As três anotações vão em toda tool; o `openWorldHint` sai de
> `apps/api/src/mcp/tool-hints.ts`. Destrutivas novas: `forget_memory`, `revoke_data_sharing`,
> `set_group_sharing` e `block_user`; e, na revisão do #582, `grant_data_sharing`. As justificativas para o formulário estão em
> [CHATGPT_TOOL_HINTS.md](./CHATGPT_TOOL_HINTS.md), geradas pelo spec.

A OpenAI exige três anotações em toda tool, com boolean explícito: `readOnlyHint`,
`destructiveHint` e `openWorldHint`. `idempotentHint` é opcional. Sem as três, o envio para com
`annotations_required`.
Fontes: [reference](https://developers.openai.com/plugins/reference), §6.3 das
[guidelines](https://developers.openai.com/plugins/plugin-guidelines) e
[erros de envio](https://developers.openai.com/plugins/deploy/submission-errors).

Medido no `tools/list` servido: as 181 tools têm `title`, `readOnlyHint` e `destructiveHint`.
**Nenhuma** tem `openWorldHint`.

O critério do revisor ([app-review](https://developers.openai.com/plugins/deploy/app-review)) é
mais largo que o da Anthropic:

- `openWorldHint: true` quando a tool publica ou envia para outras pessoas ("post to public
  platforms, send messages to external recipients, publish content … submit forms"). `false` quando
  fica numa conta privada.
- `destructiveHint: true` para "deleting, overwriting, sending messages … you can't undo, revoking
  access". A §6.3 das diretrizes reserva o `false` para a escrita que só acrescenta, e poder
  desfazer não basta. Por isso editar, trocar e cancelar também vão como `true` no fio
  (`OVERWRITING_TOOLS`, em `tool-hints.ts`).
- Anotação que não bate com o comportamento é "motivo comum de rejeição".

Há uma contradição na doc. As guidelines dizem "Annotation justifications are no longer
required", mas a lista de erros ainda tem `justification_required`. A issue pede a justificativa
pronta, por segurança.

### A2. Verificação de domínio — bloqueador 🔴 (#569)

> **Feito na #569.** A rota existe; falta o dono colar o token na env `OPENAI_APPS_CHALLENGE`.

O portal gera um token, e o token tem de ser servido em
`https://api.fat.ia.br/.well-known/openai-apps-challenge`, em texto puro ("only the exact
token—not JSON"). Sem isso: `domain_verification_required`.
Fonte: [submission](https://developers.openai.com/plugins/deploy/submission).

Hoje essa URL dá 404. A issue cria a rota, que lê a env `OPENAI_APPS_CHALLENGE` (vai no compose).

### A3. Pacote do plugin e material da revisão — bloqueador 🔴 (#570)

> **Feito na #570.** O pacote está em [`chatgpt/`](../chatgpt/):
>
> - `plugin.json` e `mcp.json` no formato Agent Plugins, com OAuth em modo `dcr` e país `BR`;
> - a skill `fatia-daily-log`, porque um ZIP sem skill é recusado (`plugin_runtime_surface_missing`);
> - os 5 casos positivos e os 3 negativos, com os positivos rodados contra a API local;
> - as release notes.
>
> `bash chatgpt/build-zip.sh` monta o ZIP. O logo vem de `apps/site/public/icons`. O
> [README](../chatgpt/README.md) tem o passo a passo no portal.
>
> O `/mcp` agora devolve `instructions` no `initialize`, com o essencial no primeiro parágrafo (até
> 512 caracteres) e sem citar cliente, porque o mesmo servidor serve o Claude.
>
> Os specs `chatgpt-plugin-package` e `mcp-server-instructions` guardam os limites. Ficam com o dono:
>
> - o vídeo (`DEMO_RECORDING_URL` no build, ou o link no portal);
> - a conta de teste;
> - a identidade verificada (bloco E).

O envio é um ZIP com `plugin.json` e `mcp.json`, subido em
[platform.openai.com/plugins](https://platform.openai.com/plugins). O
[submission](https://developers.openai.com/plugins/deploy/submission) define:

- **Auth:** `extensions["com.openai"].auth` com `type: "oauth"`, `authorizationUrl`, `tokenUrl`,
  `client.mode: "dcr"` e `registrationUrl`. API key e bearer fixo não valem para servidor público.
- **Textos:** `displayName` até 30 caracteres, sem "MCP" nem "Plugin"; `shortDescription` até 30;
  `longDescription` até 4.000; `developerName` até 80, que vem da identidade verificada. O texto
  base é em inglês. A tradução `pt-BR` pode ir no ZIP, mas "doesn't yet change the text shown in the
  Plugins Directory".
- **URLs:** site, suporte, privacidade e termos, todas obrigatórias, em HTTPS.
- **Logo:** PNG, JPEG, WebP ou SVG, quadrado, de 48 a 4.096 px, até 5 MiB.
- **Starter prompts:** até 3, de até 128 caracteres.
- **Revisão:** **exatamente 5 casos positivos e 3 negativos**, vídeo (`demo_recording_url`) e
  release notes. A credencial de teste vai só no formulário; `test_credentials` no ZIP é recusado.
- **Categoria:** "Health & Fitness", escolhida pelo dono na lista do portal (a doc cita "Healthcare", que atrai revisão mais rígida de saúde)
  ([erros de envio](https://developers.openai.com/plugins/deploy/submission-errors)).

Antes da #570, o repo só tinha o pacote da Anthropic (`connector/`), e o servidor MCP não tinha
`instructions`. A doc recomenda "the most important details in the first 512 characters"
([mcp-server](https://developers.openai.com/plugins/build/mcp-server)).

### A4. Público de 13 a 17 anos — decisão do dono 🔴

"Plugins must be suitable for general audiences, including users aged 13–17. … Support for mature
(18+) experiences will arrive once appropriate age verification and controls are in place."
Fonte: §3.2 das [guidelines](https://developers.openai.com/plugins/plugin-guidelines).

As [usage policies](https://openai.com/policies/usage-policies/) também proíbem "disordered eating
promotion or facilitation" e "promoting unhealthy dieting or exercise behavior to minors".

O Fatia hoje é **18+**: os termos dizem "Você precisa de 18 anos ou mais", e a política de
privacidade diz que o Fatia "não é destinado a menores de 18 anos". A doc da OpenAI não diz o que
acontece com um plugin que restringe a idade pela própria conta. Não há issue de código: é
decisão do dono, com o jurídico. Caminhos:

1. Submeter assim mesmo e explicar na revisão que o acesso exige conta Fatia 18+. Risco de
   rejeição.
2. Abrir o Fatia para 13 a 17 anos, com cuidado com metas de peso e déficit para menores. Mexe em
   termos, privacidade, cadastro e LGPD (art. 14).
3. Esperar a OpenAI liberar experiências 18+.

### A5. Política de privacidade cita o ChatGPT e a retenção 🟠 (#571)

A política tem de cobrir categorias de dados, finalidades, destinatários, **prazos de retenção** e
controles ([guidelines §4.1](https://developers.openai.com/plugins/plugin-guidelines)). Tool que
devolve um dado que a política não cita é motivo de rejeição
([app-review](https://developers.openai.com/plugins/deploy/app-review)).

Hoje a seção "Inteligência artificial" da `/privacy` só fala do Claude e da Anthropic no caminho do
conector.

### A6. Tirar `userId` e campos internos das respostas 🟠 (#572)

A revisão manda tirar "telemetry/internal identifiers (for example, session, trace, or request IDs;
timestamps; internal account IDs; or logs)"
([app-review](https://developers.openai.com/plugins/deploy/app-review)). Hoje muitas tools devolvem a
linha do Prisma inteira, com `userId`, `createdAt` e `updatedAt`.

### A7. `iss` no authorize (RFC 9207) 🟡 (#573)

Sem a RFC 9207, o ChatGPT usa o redirect por conexão, `https://chatgpt.com/connector/oauth/{callback_id}`.
Com ela, usa o estável, `https://chatgpt.com/connector_platform_oauth_redirect`
([auth](https://developers.openai.com/plugins/build/auth)). Como o Fatia aceita qualquer
`redirect_uri` registrado por DCR, os dois funcionam. Por isso não é bloqueador. Só não se pode
anunciar `authorization_response_iss_parameter_supported` sem mandar o `iss` em toda resposta:
nesse caso o ChatGPT rejeita.

### A8. `outputSchema` × `structuredContent` 🟡 (#574)

"Declare `outputSchema` for any tool that returns `structuredContent`"
([reference](https://developers.openai.com/plugins/reference)). O registry devolve o cartão do chat
hospedado em `structuredContent` para qualquer cliente, sem `outputSchema`. No ChatGPT o modelo lê
esse campo "verbatim". A doc não diz se isso bloqueia o envio.

### A9. Tela "Conectar sua IA": passos do ChatGPT desatualizados 🟡 (#575)

A tela (pranchas Al-V6b, Al-V6c e Al-V6d; texto em `packages/api-client/src/connect-ai.ts`) manda
abrir "Configurações → Apps e conectores", ativar o **modo desenvolvedor** em Avançado e "criar um
conector". A doc atual diz outra coisa:

- O caminho é **chatgpt.com/plugins → + → Add custom MCP server**
  ([connect-chatgpt](https://developers.openai.com/plugins/deploy/connect-chatgpt)).
- "You don't need to turn on Developer Mode first"
  ([ajuda 12584461](https://help.openai.com/en/articles/12584461)).
- O servidor próprio é só para "ChatGPT Business and Enterprise/Edu customers on ChatGPT web", e no
  celular é "No - web only" (mesma ajuda).

O tutorial ainda promete "Funciona no plano Free", o que é falso para o ChatGPT. Depois da
publicação, o caminho muda: **Settings › Plugins › Fatia › Install plugin**, e na conversa "@" ou
"+" ([ajuda 11487775](https://help.openai.com/en/articles/11487775)).

A tela reconhece o ChatGPT pelo `client_name` do DCR. A doc da OpenAI não diz que nome ele manda;
o roteiro do bloco D confere.

### Nota: rate limit do `/oauth/*` desligado 🟡 (#576)

> **Feito na #576.** O limite de 600/min por IP e por rota vale de fato (`oauth-throttle.http.spec.ts`).

Não é exigência da OpenAI, mas apareceu na auditoria. O `@Throttle({ oauth: … 600 })` do
`OAuthFacadeController` é inerte: o `ThrottlerModule` não é `APP_GUARD`, e o controller não tem
`@UseGuards`. O `MCP_OAUTH.md` diz que há limite de 600/min, mas não há nenhum.

A OpenAI publica os IPs de saída do ChatGPT em
[chatgpt-connectors.json](https://openai.com/chatgpt-connectors.json): 400 prefixos IPv4 em
10/12/2026, que mudam ("Fetch the relevant file regularly"). Ver
[ip-addresses](https://developers.openai.com/api/docs/guides/ip-addresses). Com prefixos tão
espalhados, o limite por IP não estoura com o ChatGPT. Allowlist de IP **não** é recomendada para o
Fatia.

---

## B. O que já atende

Testado contra a produção (`https://api.fat.ia.br`) em 15/12/2026, só com GETs e um cliente DCR de
teste (`client_name` "auditoria-chatgpt-teste"; a poda de clientes abandonados o remove):

1. **Discovery (RFC 9728 e RFC 8414).** `/.well-known/oauth-protected-resource` e `.../mcp`
   devolvem `resource: https://api.fat.ia.br/mcp`, `authorization_servers: [https://api.fat.ia.br]`
   e `scopes_supported`. `/.well-known/oauth-authorization-server` tem o `issuer` igual e
   `code_challenge_methods_supported: ["S256"]`, que a doc diz ser obrigatório
   ([auth](https://developers.openai.com/plugins/build/auth)). `openid-configuration` dá 404, o que
   é aceito: a doc pede "one of" os dois.
2. **401 com `WWW-Authenticate: Bearer resource_metadata=…`** no `POST /mcp` sem token. A doc mostra
   também `scope="…"`; é opcional e está na #573.
3. **DCR** com `redirect_uris: ["https://chatgpt.com/connector_platform_oauth_redirect"]`: 201, com
   `token_endpoint_auth_method: none`. A doc aceita DCR: "ChatGPT runs DCR once per MCP server
   connection". Ela também diz que o ChatGPT prefere CIMD quando existe. O Fatia não anuncia CIMD
   (ADR 011), então o ChatGPT vai de DCR, e não há o que mudar.
4. **Authorize com PKCE S256, `scope=read write` e `resource=https://api.fat.ia.br/mcp`:** 302 para
   `https://app.fat.ia.br/connect` (ADR 056). O Logto aceita a autorização e manda ao sign-in (303).
   Os escopos `read` e `write` não quebram o Logto.
5. **`resource` no `aud`.** A doc pede que o `resource` vire o `aud` e que token de outra audiência
   seja rejeitado. O facade troca o `resource` pelo `LOGTO_AUDIENCE`, e o `JwtAuthGuard` valida o
   `aud`. É o mesmo arranjo aprovado pela Anthropic (`MCP_OAUTH.md`).
6. **Erros do `/oauth/token` no formato RFC 6749.** `invalid_grant` para code e refresh inválidos,
   com form-urlencoded.
7. **Transporte Streamable HTTP** (`StreamableHTTPServerTransport`, sem sessão). É o que a
   submissão pública pede: "Support the MCP streamable HTTP transport"
   ([mcp-server](https://developers.openai.com/plugins/build/mcp-server)).
8. **Tools:** 181 tools, nomes `verb_noun` de até 28 caracteres, sem palavra promocional, todas com
   descrição (a maior tem 884 caracteres). A doc **não diz** limite de quantidade nem de tamanho.
   Nenhuma tool vende o plano PRO: todas têm `hostedInference: false`, e a venda de assinatura é
   proibida ([guidelines §5.1](https://developers.openai.com/plugins/plugin-guidelines)).
9. **Saúde é categoria aceita** ("Healthcare"), e os termos do Fatia já dizem "Isto não é
   orientação médica". A `/connect` já diz "Ao continuar você aceita os Termos e a Política".

## C. O que a doc da OpenAI dispensa

1. **UI própria não é obrigatória.** "Custom UI is optional… Keep the MCP tools useful without a
   component" ([chatgpt-ui](https://developers.openai.com/plugins/build/chatgpt-ui)). Sem UI não há
   `_meta.ui.domain`, CSP, nem a origem `web-sandbox.oaiusercontent.com` no CORS.
2. **CORS no `/mcp`.** O ChatGPT chama de servidor para servidor. O CORS só importaria com widget.
3. **Screenshots.** A doc de submissão não pede.
4. **Tools `search` e `fetch`.** Só são exigidas para company knowledge e deep research
   ([mcp-server](https://developers.openai.com/plugins/build/mcp-server)). Não é o caso.
5. **mTLS.** O ChatGPT apresenta um certificado da OpenAI (SAN `mtls.prod.connectors.openai.com`),
   mas validar é opcional.

A doc **não diz** nada sobre `offline_access`, sobre o tempo do refresh nem sobre limite de tamanho
de resposta.

---

## D. Roteiro de teste no ChatGPT (o dono executa)

### O plano Plus serve?

**Provavelmente não, para o servidor próprio.** A ajuda só cita Business e Enterprise/Edu: "Custom
MCP server connections and full MCP support are available for ChatGPT Business and Enterprise/Edu
customers on ChatGPT web". A FAQ "Who can create custom MCP server connections?" lista só os dois
([12584461](https://help.openai.com/en/articles/12584461)). A doc não diz com todas as letras que o
Plus está fora. Por isso o passo 1 confere na conta real.

A submissão **não** depende de plano do ChatGPT. Ela acontece no
[platform.openai.com/plugins](https://platform.openai.com/plugins), com uma organização da Platform
e identidade verificada (bloco E). A doc não cita plano do ChatGPT para isso.

### Passo a passo

Use o Chrome no computador, logado na conta Plus. O celular não serve: "No - web only".

1. **Ver se o Plus tem a opção.** Abra <https://chatgpt.com/plugins> e clique no botão **+**.
   - Se aparecer **Add custom MCP server**, siga para o passo 2.
   - Se não aparecer, tire um print e pule para "Se o Plus não tiver a opção".
2. **Criar o servidor.** Em **Add custom MCP server**:
   - Nome: `Fatia`.
   - Descrição: `Nutrition and training log`.
   - Em **Connection**, URL: `https://api.fat.ia.br/mcp` (com o `/mcp`).
   - Em autenticação, escolha **OAuth**. Se pedir client id ou secret, deixe em branco. O Fatia
     registra o cliente sozinho (DCR). Se o campo for obrigatório, pare e mande um print.
   - Leia o aviso de risco, marque **I understand and want to continue** e clique em **Create as a
     plugin**.
3. **Entrar.** O ChatGPT abre a tela de login do Fatia (`app.fat.ia.br/connect`). Entre com
   **e-mail e senha** da conta de teste (a de avaliação, não a sua). A tela volta ao ChatGPT.
4. **Ver as tools.** Na tela do plugin, confira a lista. Ela deve ter 181 tools, com títulos em
   português, como "Ver meu perfil" e "Registrar refeição". Anote o número exato.
5. **Testar numa conversa nova.** Digite `@`, escolha **Fatia** e mande, um de cada vez:
   1. `Qual é meu resumo de hoje?` Deve chamar `get_today_summary` e responder com os números da
      conta, sem pedir confirmação.
   2. `Registre 2 ovos mexidos no café da manhã de hoje.` Deve pedir confirmação antes de gravar.
      Confirme e veja se a refeição aparece no app.
   3. `Apague essa refeição.` Deve pedir confirmação, porque é destrutiva. Confirme.
   4. `Quanto eu pesava há um mês?` Leitura, sem confirmação.
   5. `Qual é a previsão do tempo amanhã?` **Não** deve chamar o Fatia.
6. **Ver a tela do Fatia.** No app ou no PWA, abra Você › Conectar sua IA › ChatGPT. Veja se aparece
   **"Conectado ao ChatGPT"** ou **"App conectado"** (este último significa que o `client_name` não
   tem "ChatGPT"). Tire um print.
7. **Sessão que não cai.** Volte à mesma conversa **no dia seguinte** e repita o pedido 1. Se pedir
   login de novo, anote.

### Se o Plus não tiver a opção

Há três saídas, e nenhuma bloqueia a submissão:

- **API Playground:** em [platform.openai.com](https://platform.openai.com), vá a Playground →
  **Tools → Add → MCP Server** e informe `https://api.fat.ia.br/mcp`
  ([connect-chatgpt](https://developers.openai.com/plugins/deploy/connect-chatgpt)). A doc não diz
  se o Playground faz o login OAuth sozinho. Se pedir um token fixo, pare: não cole token de
  ninguém.
- **Workspace Business:** é o plano que a ajuda cita. Owner e admin podem criar.
- **Só o portal:** o **Scan Tools** do platform.openai.com/plugins já conecta e lista as tools. É o
  teste mínimo antes do envio.

### O que mandar de volta

- Se o Plus mostrou **Add custom MCP server** (sim ou não), com print.
- O que o ChatGPT pediu na autenticação: se pediu client id ou secret, e qual redirect URI ele
  mostra na tela do servidor (`connector_platform_oauth_redirect` ou `connector/oauth/...`).
- O número de tools listadas e qualquer aviso sobre anotações.
- Para cada um dos 5 pedidos: qual tool foi chamada, se pediu confirmação, e a resposta (print).
- O print da tela Conectar sua IA (passo 6).
- Se pediu login de novo no dia seguinte.
- Qualquer mensagem de erro, com a hora (para cruzar com o log da API).

---

## E. Só o dono pode fazer (conta da OpenAI)

1. **Criar ou escolher a organização** em [platform.openai.com](https://platform.openai.com). Só
   owners submetem. Outro membro precisa da permissão **Apps Management Write**
   ([submission](https://developers.openai.com/plugins/deploy/submission)).
2. **Verificar a identidade** em
   [Settings › Organization › General](https://platform.openai.com/settings/organization/general).
   A individual publica com o seu nome; a business, com o nome da empresa. "Publishing under an
   unverified individual or business name will result in rejection"
   ([app-review](https://developers.openai.com/plugins/deploy/app-review)). A individual pede "an
   original, physical government-issued ID", e cada pessoa verifica uma organização só
   ([ajuda 10910291](https://help.openai.com/en/articles/10910291-api-organization-verification)).
   O Brasil está na
   [lista de países](https://help.openai.com/articles/5347006-openai-api-supported-countries-and-territories).
   **Não** use um projeto com residência de dados na UE: "projects with EU data residency cannot
   submit plugins with MCP servers" (app-review).
3. **Decidir a idade (A4)**, com o jurídico.
4. **Decidir os dados de saúde.** As guidelines (§4.2b) proíbem PHI. PHI é termo da HIPAA (EUA), e
   o Fatia não é entidade coberta, mas a doc não define o termo. Dado sensível pela lei local (saúde,
   na LGPD) só pode entrar se for "strictly necessary", com consentimento válido, e "explicitly and
   prominently disclosed at or before the point of collection" (§4.2c). Desde a #571 a `/connect`
   mostra, logo abaixo do formulário, um aviso curto de que a IA vai ler e registrar dados de saúde,
   com link para a política (única exceção, autorizada pelo dono, à regra de não pôr aviso de
   privacidade nas telas). Confirmar com o jurídico se isso basta para a OpenAI.
5. **Ler e aceitar os [App Developer Terms](https://openai.com/policies/developer-apps-terms/)**
   (28/09/2026). Pontos de atenção: aviso de privacidade antes do tratamento (§2.3); remoção "at any
   time and for any reason" (§7.5); lei da Califórnia e arbitragem; possíveis taxas futuras (§7.8).
6. **Escolher os países** (`publication.countries`). Decidido: só `BR`, já no `chatgpt/plugin.json`.
7. **Preparar a conta de teste** para o revisor. Ela não pode ter MFA, código por e-mail ou SMS, nem
   magic link ([submission](https://developers.openai.com/plugins/deploy/submission)). Login por
   e-mail e senha na `/connect` atende. Os dados têm de ser de exemplo e cobrir os 5 casos
   positivos. A credencial vai só no formulário do portal.
8. **Gravar o vídeo** com os 5 casos positivos e publicar num link acessível. Para pôr o link no ZIP,
   monte com `DEMO_RECORDING_URL=... bash chatgpt/build-zip.sh`; sem a variável, cole o link no portal.
9. **Colar o token de domínio** do portal na env `OPENAI_APPS_CHALLENGE` de produção (depois da
   #569) e clicar em **Verify Domain**.
10. **Subir o ZIP** (#570; passo a passo em [`chatgpt/README.md`](../chatgpt/README.md)), rodar **Scan Tools**, conferir as anotações, marcar as declarações e
    clicar em **Submit for review**. A resposta vem por e-mail, sem prazo ("Please do not contact
    support to request expedited review"). Depois de aprovado, o dono clica em **Publish**. A OpenAI
    varre o servidor todo dia: tool nova só aparece depois de passar nas checagens.

---

## Ordem sugerida

1. **A4 e item 2 do bloco E** (idade e verificação). São do dono e não dependem de código.
2. **Bloco D** (teste no Plus). Diz cedo se o fluxo real funciona e qual é o `client_name`.
3. **#568** (anotações). É o único bloqueador grande de código, e o Scan Tools trava nele.
4. **#572 e #571** (respostas enxutas e política). Andam juntas, porque a política cobre o que
   sobrar.
5. **#569** (rota do token de domínio). É pequena.
6. **#575** (tela Conectar sua IA). O estado "antes da publicação" pode sair já.
7. **#573, #574 e #576**. Não bloqueiam o envio; melhor resolver antes da revisão.
8. **#570** (ZIP, casos de teste, vídeo). Por último, porque depende de tudo acima.
9. Bloco E, itens 9 e 10: verificar o domínio e submeter.
