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

## Item 2 — job de lembretes (feito)

- Coluna `Reminder.nextSendAt` (nullable) + índice `[enabled, nextSendAt]`, migration `20261209120000_reminder_next_send_at` só aditiva; backfill `nextSendAt = CURRENT_TIMESTAMP` (a 1ª rodada carrega cada um uma vez e grava o valor real no fuso da pessoa).
- `findMany` filtra `dueRemindersWhere(now)`: ativo + (`nextSendAt` null ou `<= now`).
- `nextSendAt(rule, tz, after)` em `reminder-rules.ts`: primeiro horário > `after`, nos dias da semana, no fuso; erra sempre para antes (DST: hora repetida dá as duas, hora que não existe dá um instante antes do salto).
- Disparo: a reserva grava `lastSentAt` e o próximo envio. Não venceu (ou silêncio noturno): recalcula de `max(lastSentAt, now − 10 min)`, então o horário que ainda cabe no catch-up continua carregado.
- `null` = recalcular na próxima rodada: criar (default), editar (`ReminderService.update`, `HabitService.setReminder`) e trocar o fuso (`ProfileService.updateMe`, tool MCP `update_timezone`, via `rescheduleRemindersOf`). Decisão: calcular na escrita exigiria o fuso em cada caminho e quebraria os testes que simulam a hora; `null` é sempre seguro.
- Teto do dia: antes somava `sentCount` da lista carregada; agora a lista é só o que vence, então virou `aggregate` sobre os lembretes ativos da pessoa (mesma regra).
- `updatedAt` no `where` das escritas do job: edição no meio da rodada ganha.
- Vermelhos:
  - "a rodada só carrega do banco o que pode vencer agora (#524)": `expect(received).not.toContain(expected) — Expected value: not "706f8d14-…"; Received array: ["8c63c737-…", "706f8d14-…", "64ba8a1e-…"]`
  - "editar o lembrete ou trocar o fuso…", sem o `nextSendAt: null` no update: `Expected length: 1, Received length: 0` (linha 350); sem o reset do fuso: `expect(received).toBeNull() — Received: 2026-11-17T19:00:00.000Z`.
  - Unidade "nunca passa do minuto em que o lembrete vence (America/New_York, 2026-10-31)": pegou a hora repetida do fim do horário de verão (`Expected: <= 1793512820000, Received: 1793516400000`); corrigido devolvendo as duas ocorrências.
- O teste antigo "o envio do lembrete de hábito cala…" zera `lastSentAt` à mão; passou a zerar também `nextSendAt`, senão passaria por não carregar.
- reminder + habit: 114/114.

## Item 3 — Logto Google `email_verified` (feito)

- Versões: prod `svhd/logto:${LOGTO_VERSION:-1.30}` (tag v1.30.1), dev `svhd/logto:1.36.0`.
- Google: **descarta**. `connector-google` 1.8.0 (v1.30.1) e 1.8.2 (v1.36.0), `parseUserInfoResponse`: `email: conditional(email_verified && email)`; guard `email_verified: z.boolean().optional()`. OAuth e One Tap passam por ela. Core `findSocialRelatedUser` (libraries/social.ts:159) só acha conta por `info.email`. Fonte: https://github.com/logto-io/logto/blob/v1.30.1/packages/connectors/connector-google/src/index.ts#L161-L176 . Confirmado também em GHSA-gc94-xqg8-v8r7 ("Google, GitHub and OIDC connectors are not affected"). Sem mudança no Google; `automaticAccountLinking` fica.
- Achado no caminho: **Apple vulnerável** nas duas versões (GHSA-gfg4-7mg4-wpm2, crítico, corrigido no Logto 1.46.0): o conector prefere o `user.email` sem assinatura. Desligar o vínculo automático não resolve (o `linkSocialIdentity` vem do cliente; GHSA-gc94). Correção só no código: o bootstrap não liga a Apple com `LOGTO_VERSION` < 1.46 (padrão 1.30) e avisa para apagar o conector existente. Produção não foi tocada; atualizar o Logto fica com o dono.
- Docs: THREAT_MODEL §23 (novo) e §13 (teto do avatar); OPERATIONS (aviso na Apple, `LOGTO_VERSION` no bloco do bootstrap); `.env.example` (`LOGTO_VERSION=1.30`).

## Estado atual

Ambiente pronto (pnpm install, banco migrado).
