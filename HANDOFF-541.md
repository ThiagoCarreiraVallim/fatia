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

- [ ] pranchas renderizadas + vídeo
- [ ] testes vermelhos (rotas, componente, api-client jar)
- [ ] implementação
- [ ] ADR 051 + THREAT_MODEL
- [ ] e2e contra Logto local (cadastro/Mailpit, entrar, esqueci) + erros
- [ ] prints 390/1440 claro/escuro
- [ ] lint/typecheck/testes; gitleaks; PR; CI verde

## Estado atual

- Lendo código; branch criada.
