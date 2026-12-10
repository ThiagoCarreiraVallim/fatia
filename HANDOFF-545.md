# HANDOFF #545 — chat: confirmação vira recusa, cartão some, mensagens vazias, web antes do cadastro

- Branch: `t3/corrige-log-meal-recusa-545` (worktree do T3)
- Portas: API 4545 · web 3545 · agente 8545 · banco `fatia_t545` (só se precisar subir; apagar no fim)
- Dados de produção: só na linha do tempo do orquestrador. NUNCA copiar para teste/commit/PR.

## Achados (investigação)

- Reproduzido no grafo real (InMemorySaver): 4 rodadas de leitura + ask_user → pausa `continue`
  (MAX_RODADAS_DE_TOOL=4) → "Continuar" pausa de novo em ms como `question` (é o run de 321 ms) →
  resposta → log_meal → `confirm`. Ids de pausa são únicos; aprovar com `{approvals:{id:true}}` grava.
  Agente/API não transformam "Gravar" em recusa no caminho principal.
- RECUSADA nasce só de `approvals[id] !== true`. Nos cartões (web e app) o único botão negativo é
  **Ajustar** ("Não grava. Diga no campo o que mudar"); com a prévia inválida, é o único botão.
  O agente devolve ao modelo "A pessoa recusou…", e o modelo responde "não registrei então" /
  "recusou de novo" em vez de perguntar o que ajustar.
- Mesma frase reenviada 35 s depois de uma retomada: é o que "Tentar de novo" faz depois de um erro
  num turno de retomada (web: `failedQuestion`→append; app: `retry()`→`lastText`). Reenviar a
  pergunta abandona a pausa aberta (cartão "some", chamada vira "não executada").
- Pausa sem texto (retomada que só abre a pergunta) é gravada com content "" — necessário para o
  cartão voltar no F5 e para o desfecho; telas pulam linha sem texto e sem tool (conferir).
- web_search não tem argumento: a pergunta sai SEMPRE da última fala → 4 chamadas no mesmo pedido
  repetem a mesma busca. Teto por turno faz sentido em 1.

## Plano / checklist

- [x] agente: Ajustar ≠ recusa (texto para o modelo + prompt) — teste vermelho primeiro
- [x] agente: teto de web_search por turno (1) — teste vermelho
- [x] agente: prompt com ordem search_food → web, sem tools irrelevantes; caso no eval + teste
- [x] web/app/api-client: reconhecer o desfecho novo (prefixo) mantendo o antigo
- [x] app: retry depois de retomada recarrega a conversa (não reenvia a pergunta) — vitest vermelho
- [x] web: idem — vitest vermelho
- [x] mensagens vazias: teste das telas (web historyToMessages / app threadFromHistory)
- [ ] lint/typecheck/testes dos pacotes; gitleaks; PR; CI

## Estado

- Agente, clientes e retry (web+app) feitos e verdes. Web usa `aui.threads().reloadMainThread()`
  (o `aui.thread().unstable_refetchThread` é undefined no runtime do LangGraph — o live-join usa ele).
- Mensagens vazias: telas já pulam linha sem texto e sem tool (testes existentes); API grava a linha
  vazia de propósito (cartão no F5, desfecho).
- Falta: rebase, apagar HANDOFF, gitleaks, PR, CI.
