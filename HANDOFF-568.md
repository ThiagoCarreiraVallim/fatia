# HANDOFF #568 / #569 / #576

Branch: `feat/568-chatgpt-hints-challenge-throttle` (de origin/main 34aa5d9c). PR único.
Banco: nenhum até agora (testes sem DB). Se precisar: `fatia_chatgpt1` (criar e apagar).
Install: `pnpm install --frozen-lockfile --ignore-scripts` + `prisma generate` em packages/db (sharp falha sem ignore-scripts).

## Decisões
- #569: rota no `OAuthDiscoveryController` (já `@SkipThrottle`, `@Public`), lê `process.env.OPENAI_APPS_CHALLENGE` na hora; vazio → 404; `text/plain`, só o token (trim). Exclusão em main.ts (o global-prefix.spec pega sozinho).
- #576: `@UseGuards(ClientIpThrottlerGuard)` + `@SkipThrottle({ default: true })` no facade (senão o balde default de 100/min também valeria). Config dos throttlers extraída para `common/throttlers.ts` para o teste usar a real. Por IP (último salto do XFF), por rota. Sem allowlist.
- #568: `openWorldHint` central (mapa com decisão por tool em `mcp/tool-hints.ts`), servido pelo registry; justificativas em inglês geradas em doc. destructive: forget_memory, revoke_data_sharing, set_group_sharing, block_user → true. update_*/set_* ficam false com motivo. `stop_sharing` sai do braço B (compõe destrutiva; regra "destrutiva não se redesenha").

## Checklist
- [ ] #569 teste vermelho → verde
- [ ] #576 teste vermelho → verde
- [ ] #568 spec vermelho → verde, docs regeneradas
- [ ] lint/typecheck/test api; agent tests se tocar jsonl
- [ ] PR + CI
