# HANDOFF #557 — app desloga em qualquer 401

- Branch: `fix/557-sessao-401` (worktree t3-05b83759…)
- Portas: API 4557, web 3557. Banco: `fatia_t557` (apagar no fim: `DROP DATABASE fatia_t557`).
- Emulador: hostId `local`, `emulator-5554`, trava `/tmp/fatia-emu-session.lock`.

## Desenho

- `SessionManager.doRefresh`: falha passageira LANÇA `NetworkError` (não devolve token vencido).
- `ApiTransport.onUnauthorized(ctx)` recebe `{ path, body, attempt, authorization }` e pode devolver `'retry'`.
  `apiFetch` e o chat refazem o pedido UMA vez; o 2º 401 chama de novo com `attempt: 2`.
- Mobile: `SessionManager.recoverFromUnauthorized({ rejectedToken, attempt })`:
  attempt 2 → encerra (`repeated-401`); token já trocado → retry sem renovar; senão `forceRefresh` (inFlight único).
  `invalid_grant` → encerra sem revogar. Transitório → `NetworkError`.
- Fim forçado (invalid_grant / repeated-401 / sem refresh token): limpa cofre, loja, aviso do treino; NÃO revoga.
  Só o sair manual revoga e fecha a sessão do navegador.
- Cofre: grava refresh token primeiro, em sequência.
- Registro do motivo: `console.warn('[auth] sessão encerrada: <motivo>')` (logcat) + últimos 10 no SecureStore.
- PWA: 401 não desloga (só log). Falha passageira do Logto vira 401 `proxy-no-token` com texto "sessão expirou" — registrado.

## Checklist

- [x] testes vermelhos (api-client http/chat, mobile session-manager/token-store/dictation)
- [x] implementação verde (api-client 92, mobile 70; typecheck ok)
- [ ] emulador
- [ ] lint/typecheck/suítes (flock)
- [ ] PR, CI
