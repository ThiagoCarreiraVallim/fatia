# HANDOFF #564 — login web bom no desktop

- Branch: `t3/login-layout-desktop` (worktree T3). Web dev local: porta 3164 (PID em /tmp/564-web.pid),
  Logto falso só com `/api/.well-known/sign-in-exp` na 3165 (PID em /tmp/564-fake-logto.pid,
  script no scratchpad `fake-logto.mjs`) para Google/Apple aparecerem nos prints. Sem banco.
- Subir a web: `cd apps/web && set -a && . /home/thiago/Documentos/pessoal/fatia/.env && set +a &&
  LOGTO_ENDPOINT=http://localhost:3165 ../../node_modules/.bin/next dev -p 3164`
- Prints: `node shots.mjs ~/.cache/fatia-vis/564/<antes|depois>` (scratchpad; mocka /api/auth/* pelo
  Playwright: erro 422, "hang" para carregando, ok para código). Antes: `~/.cache/fatia-vis/564/before/`.

## Decisões
- Só layout. Lógica de auth intocada (route.ts, auth-guard, ADR 054). `AccountForm`/`ForgotPasswordForm`
  sem mudança de API (o #565 reaproveita).
- Desktop (`lg+`): duas colunas. Esquerda = o mesmo conteúdo do celular (marca, título, formulário, termos)
  numa coluna de ~420 px centrada; direita = painel de marca (copy do site, sem promessa nova, sem aviso
  de privacidade). `md` (768–1023): coluna única centrada, sem o brilho cortado.
- Celular (< md): igual ao de antes.
- Esqueci a senha: mesmo shell; logado ("Trocar senha") sem o painel de marca.

## Checklist
- [x] prints antes (390/1024/1280/1440 × claro/escuro × 9 estados)
- [x] testes vermelhos (3, por falta do complementary "O Fatia")
- [x] shell + painel (auth-layout.tsx)
- [x] prints depois + comparação (390 idêntico, AE=0)
- [ ] lint/typecheck/vitest web (lock pesado), gitleaks, PR, CI
