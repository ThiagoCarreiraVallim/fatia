# HANDOFF #411 — Assistente da equipe e agente da comunidade

- Branch: t3/painel-assistente-agente-comunidade
- Portas: API 3111, web 3211, agente 8111
- Banco: fatia_t411 (URL em /tmp/t411-dburl)
- Pranchas: ~/.cache/fatia-vis/411/board/

## Decisões

- Conversas da equipe: `Conversation.kind=STAFF` + `staffGroupId`; o chat do aluno filtra `kind=MEMBER`.
- Aceite do assistente por usuário e comunidade (`StaffAssistantConsent`); quem não é dono só liga depois que o dono ligou.
- Tools no agente Python (`fatia_agent/staff`), executadas pela API em `POST /groups/:groupId/assistant/tools/:name` com o Bearer do usuário; groupId vem da API, nunca do modelo.
- Escrita: a tool só cria `StaffAssistantAction` PENDING; executa no `confirm` (updateMany PENDING→CONFIRMED, uso único).
- Cota: `STAFF_ASSISTANT_MONTHLY_MICROS` por comunidade/mês, `AiUsage` feature `staff_assistant`, `paidBy=GROUP`; mais a cota diária existente.
- Demo (#412): sem IA no assistente.
- Agente: `GroupAgent.acceptedAt/acceptedById`; ligar pela 1ª vez exige `accepted: true`.
- Provedor no aceite Pn-12b: `AI_CONSENT_PROVIDER` (OpenRouter).
- Recepção/criador: sem `assistant.use`.

## Checklist

- [ ] schema + migration
- [ ] API: módulo staff-assistant + testes (isolamento, scoping, confirmação)
- [ ] API: aceite do agente
- [ ] agente Python: /staff-chat + testes (injeção)
- [ ] api-client
- [ ] web: /assistant + agente Pn-12/12b
- [ ] docs (PERMISSIONS, REDESIGN_PROGRESS, env)
- [ ] prints, PR
