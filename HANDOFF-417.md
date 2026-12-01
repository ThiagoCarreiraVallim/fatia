# HANDOFF #417

- Branch: t3/email-codigo-capturas-lojas. API 3117, web 3217, banco fatia_t417.
- O e-mail de código é do Logto (conector SMTP, templates em `scripts/logto-bootstrap.ts`).
  Logto 1.36: código de 6 dígitos, 10 min, uso único, novo invalida o anterior, 10 tentativas (fixo).
  Manda o código para qualquer e-mail (cadastrado ou não); só diz "não existe" depois do código certo.
  O conector SMTP manda só um corpo (html OU text): sem multipart.

## Checklist

- [ ] gerador `apps/api/src/notifications/password-code-email.ts` + teste
- [ ] arquivos `infra/logto/email/forgot-password.{html,txt}` + teste anti-desvio
- [ ] bootstrap usa o gerador; docs/LOCAL_AUTH.md
- [ ] envio real pelo mailpit
- [ ] capturas (emulador) fora do git
- [ ] docs (REDESIGN_PROGRESS, SUBMISSION_CHECKLIST)
- [ ] PR
