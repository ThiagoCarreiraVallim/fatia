# HANDOFF #541 — login da web igual ao app (Experience API no servidor do Next)

- Branch: `fix/541-web-login-experience` (de origin/main d8260450)
- Worktree: /home/thiago/.t3/worktrees/fatia/t3-88f65679-cc2bc23eec6133db
- Portas: API 4540, web 3540. Banco: `fatia_t540`.
- Prints: ~/.cache/fatia-vis/541/{board,web,app}
- Scripts locais (não versionados): `.vis541/` (no info/exclude)

## Decisões

- Fluxo roda no servidor do Next (`app/api/auth/*`), reaproveitando `auth-experience.ts`.
- Authorize começa pelo `@logto/next` (`handleSignIn`) com `extraParams.response_mode=form_post`:
  state e code verifier ficam na sessão dele; o `code`/`state` do form_post viram
  `<redirectUri>?code&state` e entram no `handleSignIn` (callback) do `@logto/next`.
- `createExperienceClient` ganha `jar` opcional (Map injetável) para o jar sobreviver entre
  as duas requisições (pedir código → concluir), guardado em cookie httpOnly cifrado (AES-GCM,
  chave derivada de LOGTO_COOKIE_SECRET), 15 min.
- Sem infra de rate limit na web: limitador em memória por IP nas rotas novas (o Logto passa a
  ver só o IP do servidor da web).

## Checklist

- [x] pranchas renderizadas + vídeo (~/.cache/fatia-vis/541/board)
- [x] testes vermelhos (rotas, componente, api-client jar) — red-*.txt em fatia-vis/541
- [x] implementação
- [ ] ADR 051 + THREAT_MODEL
- [x] e2e contra Logto local (cadastro/Mailpit, entrar, esqueci) + erros — `.vis541/e2e.mjs`, resultado em fatia-vis/541/e2e/results.json (19 PASS)
- [ ] prints 390/1440 claro/escuro
- [ ] lint/typecheck/testes; gitleaks; PR; CI verde

## Estado atual

- Rota /api/auth/[action] verde (23 testes). Próximo: componentes (AccountForm, ForgotPassword), depois e2e.
- Logto LOCAL: redirect http://localhost:3540/api/logto/callback e post-logout http://localhost:3540 adicionados no app "Fatia Web" (tabela applications do banco logto). Remover no fim.

## Processos no ar (matar pelo PID)

- API 4540: /tmp/541-api.pid (log ~/.cache/fatia-dev/541-api.log), de apps/api/dist com DATABASE_URL=fatia_t540
- Web 3540: /tmp/541-web.pid (log ~/.cache/fatia-dev/541-web.log), `next dev` com LOGTO_BASE_URL=http://localhost:3540
- Achado no e2e: o Next perdia `Max-Age=0` ao apagar o jar (junto com cookies() do @logto/next) → corrigido com Expires=1970.
- Achado: Logto manda o código de cadastro mesmo para e-mail existente; recusa só ao concluir (user.email_already_in_use).
