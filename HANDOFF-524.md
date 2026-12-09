# HANDOFF #524 — itens de segurança da etapa 2

- Branch: `t3/seguranca-etapa2-avatar-lembretes-google` (worktree T3)
- Porta API: 4523 (não precisou subir)
- Banco: `fatia_t523` (URL em `/tmp/524-dburl`). Derrubar no fim.
- API usa **jest** (não vitest): `pnpm exec jest <padrão> --maxWorkers=2` em apps/api com `DATABASE_URL`.

## Checklist

- [ ] 1. Avatar pendente: teto por pessoa (teste vermelho → verde)
- [ ] 2. Job de lembretes: `nextSendAt` + índice + filtro no banco (teste vermelho → verde)
- [ ] 3. Logto Google `email_verified=false`: conferir fonte, registrar, corrigir se preciso
- [ ] REDESIGN_PROGRESS + THREAT_MODEL
- [ ] lint, typecheck, testes; gitleaks; PR; CI verde
- [ ] DROP DATABASE fatia_t523; apagar este HANDOFF no último commit

## Item 1 — avatar (feito)

- Não havia teto de pendentes em outro tipo de upload (só o throttle de 30/min na rota). Padrão novo: `USER_AVATAR_UNUSED_MAX = 3` em `media.service.ts`.
- Ao pedir URL de `user_avatar`, as soltas da pessoa (PENDING ou READY sem ser a foto atual) além das 2 mais novas saem com `discard` (linha + objeto do bucket). A nova sempre fica.
- Vermelho (`profile.integration` › "fotos soltas têm teto por pessoa (#524)"):
  `expect(received).toHaveLength(expected) — Expected length: 3, Received length: 5`
- Verde depois; profile/media/user-isolation 375/375 (precisou de seed:exercises no banco).

## Estado atual

Ambiente pronto (pnpm install, banco migrado).
