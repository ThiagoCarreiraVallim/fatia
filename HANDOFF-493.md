# HANDOFF #493 + #501

- Branch: `fix/493-501-erro-rede-menu`
- Portas: API 3193, web 3293. Banco: `fatia_t493`.
- Prints: `~/.cache/fatia-vis/493/`

## Decisões

- `packages/api-client/src/errors.ts`: `NetworkError` (kind offline | server-down | timeout) e
  `friendlyErrorMessage(error, fallback?)`, a função única que vira texto de tela.
- `apiFetch` embrulha toda falha de `fetch` em `NetworkError` (mensagem já em português, cru em `cause`,
  log só em dev). Assim quem ainda lê `.message` não mostra cru.
- 4xx com mensagem do servidor em português e sem marca técnica continua aparecendo (409 de domínio etc.).
  "X not found", defaults do Nest e 5xx viram frase fixa.

## Checklist

- [ ] teste vermelho errors.test.ts + http.test.ts
- [ ] errors.ts + apiFetch
- [ ] trocar `.message` nas telas do app e da web
- [ ] #501 menu do perfil + sino do Hoje
- [ ] prints emulador (topo, meio, fim, escuro)
- [ ] lint/typecheck/testes, PR, CI
