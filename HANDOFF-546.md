# HANDOFF #546 — Langfuse integração completa

- Branch: `feat/546-langfuse-completo` (worktree t3-7d16b86e…)
- Portas: API 4546, agente 8546. Banco: `fatia_t546` (apagar no fim: `DROP DATABASE fatia_t546`).
- Outro agente (#545) mexe em chat/graph.py e prompts: diff mínimo no graph.py (ganchos). `git fetch && git rebase origin/main` com frequência.

## Decisões
- Só `tracing.py` (e o novo `prompt_registry`/evals) conhece o SDK. Observações com pai explícito.
- Tool span com entrada/saída mascaradas e cortadas (`LANGFUSE_CAPTURE_TOOL_IO`, padrão on). ADR nova (049?) amplia a 034.
- Prompt Management: cache próprio em memória; miss → texto do código na hora + busca em background. Versão do Langfuse só vale se `config.code_sha` == hash do texto do código atual (correção de prompt no código nunca é sobrescrita por versão velha no Langfuse). Comando `python -m fatia_agent.prompt_sync` cria/atualiza os prompts a partir do código.
- Scores: `user_feedback` (já existe), `confirmation_refused`, `tool_error`.
- Eventos: pausa (kind), retomada (aprovado/recusado / resposta do ask_user mascarada).
- Logs: filtro põe `trace_id` no log; WARNING+ dentro do turno vira evento no trace.
- API: adapter manda `X-Fatia-Trace-User` (agente faz HMAC) e `client` (web/app pelo User-Agent).
- Evals: `python -m fatia_agent.eval.chat ... --langfuse` sobe dataset `fatia-chat-benchmark` e roda experiment; judge (OpenRouter) para casos de registro de refeição.

## Checklist
- [ ] tracing: tool IO, eventos, erro com mensagem, tags/metadata, logs
- [ ] prompts
- [ ] scores
- [ ] rotas fora do turno (recognize-meal, read-label, staff-chat, title, transcribe) com trace + user
- [ ] API (jest)
- [ ] evals/experiment + judge
- [ ] docs: ADR, /privacy, THREAT_MODEL, OPERATIONS, .env.example, compose
- [ ] lint/typecheck/testes; gitleaks; PR; CI

## Estado
Início: mapeado o desenho; nada implementado.
