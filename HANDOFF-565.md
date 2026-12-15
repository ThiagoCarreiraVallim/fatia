# HANDOFF #565 — conector MCP: login pela tela do Fatia e sessão que não cai

Branch: `fix/565-conector-login-sessao` (de origin/main 3de47bd9). Worktree: este.
Logto local: `docker start fatia-postgres fatia-mailpit fatia-logto` (1.36, porta 3001).
Conta: demo@fatia.local / Fatia-demo-2026!

## Evidência (Logto local, `scripts/mcp-refresh-probe.ts`)

- (a) CONFIRMADA: authorize do facade sem `prompt` → `/oidc/token` sem `refresh_token`
  (oidc-provider `check_scope.js` + `issueRefreshToken` do Logto; app MCP com
  `alwaysIssueRefreshToken=false`). Com `prompt=consent` vem refresh_token.
- (b) CONFIRMADA: rotação só depois de 70% do TTL (14 d → ~9,8 d). Token velho reusado
  depois de 3 s da rotação → `invalid_grant` e a concessão inteira é revogada (o novo
  também morre). Paralelo dentro de 3 s passa.
- (c) TTL 14 d (local); sem uso por 14 d, o refresh vence. Grant máx. 180 d. Prod: o dono confere.
- extra: refresh com `scope=read write` (escopos do nosso discovery) → `invalid_scope`.

## Plano

- [x] API: `prompt=consent` no authorize do Logto
- [x] API: refresh ignora `scope` do cliente
- [x] API: replay idempotente do refresh por 60 s (sha256 do token) + single-flight
- [x] API: authorize redireciona para `MCP_LOGIN_PAGE_URL?authorize=<url do Logto>` (vazio = Logto direto)
- [x] Web: `lib/connector-authorize.ts` valida a URL (origem Logto, /oidc/auth, client_id MCP, redirect_uri = API/oauth/callback)
- [x] Web: `/connect` com AccountForm (prop `connect`), forgot-password com `connect`
- [x] Web: route `/api/auth/*` com `connect` → Experience API na URL do conector → `redirectTo` = callback do facade
- [x] ADR 056, docs/MCP_OAUTH.md, compose prod e .env.example
- [x] Prints 390/1440 claro/escuro em ~/.cache/fatia-vis/565/
- [ ] PR, CI verde, apagar este arquivo

## Estado

Tudo implementado e validado ponta a ponta (prints em ~/.cache/fatia-vis/565, saída do vermelho no scratchpad). Falta: lint, typecheck, e2e da API, PR e CI. Web local: rodar `next dev` com o .env do repo principal carregado (o worktree não tem .env).
