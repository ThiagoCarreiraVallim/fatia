# HANDOFF #572 — tirar userId e campos internos das respostas das tools

Branch: fix/572-campos-internos-tools (de origin/main 34aa5d9c). Worktree: /home/thiago/.t3/worktrees/fatia/t3-05060415-f1ece99adcadc062
Banco: não precisa (sanitizador puro; teste unitário). Se precisar: fatia_chatgpt2.

## Decisões
- Sanitizador único em apps/api/src/mcp/tool-result-sanitizer.ts, aplicado no `ok()` do registry
  (só o TEXTO que o modelo lê; o structuredContent é montado do dado cru e não leva esses campos).
- Sai em qualquer nível: userId, *UserId, ownerId, authorId, updatedAt, deletedAt, ids de origem
  (clonedFromId, fromTemplateId, fromOfferId, fromSessionId), searchName, telemetria (traceId, spanId).
- createdAt sai, exceto nas tools em que é a data do registro para a pessoa (lista CREATED_AT_KEPT_IN).
- get_me: sai id, onboardingStep, onboardedAt. O agente hospedado precisa do id (_owner_id) → o /mcp
  só devolve o id do get_me a quem prova ser o agente (X-Fatia-Agent-Key) ou em instância sem
  AGENT_API_KEY (LM Studio local). Agente manda a chave só nessa chamada.
- Nenhuma tool recebe id de usuário como entrada (conferido nos inputSchema): encadeamento usa
  membershipId, blockId, mealId etc., que ficam.

## Checklist
- [ ] teste vermelho (tool-result-fields.spec.ts) com saída guardada
- [ ] sanitizador + registry
- [ ] get_me / agente (header) + testes
- [ ] specs de cartão, superficie, pytest do agente
- [ ] lint/typecheck, PR, CI
