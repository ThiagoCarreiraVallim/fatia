# ADR 055 — Langfuse completo: tools com entrada e saída, prompts, scores e experiments

**Status:** Accepted (amplia a ADR 034; #546)
**Data:** 2026-12-09

## Contexto

A ADR 034 pôs o chat no Langfuse Cloud com o mínimo: a pergunta e a resposta mascaradas, o custo
e o nome de cada tool, sem o resultado dela. As chaves ficaram vazias em produção até dezembro;
quando foram preenchidas, o trace se mostrou curto para o que se quer dele: saber **por que** uma
resposta saiu errada (o que a tool devolveu, o que o modelo leu), medir a qualidade ao longo do
tempo e mexer no prompt sem um deploy.

## Decisão

1. **Tool com entrada e saída.** Cada tool (do chat e do assistente da equipe) é um span com os
   argumentos e o texto devolvido, **cortados em 4 000 caracteres** e passados pelo mesmo `mask`
   (e-mail, CPF, CNPJ, telefone). A geração passa a mostrar o resultado das tools que o modelo
   leu, também cortado e mascarado. `LANGFUSE_CAPTURE_TOOL_IO=false` volta ao desenho da 034.
2. **O que continua sem sair:** fotos (viram `[imagem]`), áudio, o id da pessoa (vai o HMAC com a
   `AGENT_API_KEY`), o e-mail da conta e o comentário livre do 👎.
3. **Trace inteiro por turno.** Tags e metadata: tipo de conversa (`agent:fatia`,
   `agent:community`, `agent:staff`), cliente (`client:web`/`client:app`, pelo User-Agent na
   API), modelo, versão e ambiente. Pausa e retomada viram eventos (o que foi pedido; aprovou,
   recusou ou o que respondeu ao `ask_user`). Erro com `level=ERROR` e `code: mensagem`
   mascarada. Aviso de log durante o turno vira evento no trace, e todo log do agente leva o
   `trace_id`.
4. **Fora do chat também.** Foto do prato, rótulo, título e ditado viram um trace de uma
   geração. A API manda ao agente `X-Fatia-Trace-User` com o **HMAC** de quem pediu — a mesma
   conta do agente —, nunca o id cru: a foto continua sem nada que abra um cadastro.
5. **Scores.** `user_feedback` (o voto, já existia), `confirmation_refused` (1 recusou alguma
   escrita da pausa, 0 aprovou todas) e `tool_error` (na observação da tool que falhou).
6. **Prompt Management, com o código como reserva.** O sistema do chat, o título, a pergunta da
   busca, a foto do prato e o rótulo são prompts `fatia-*` no Langfuse (rótulo
   `LANGFUSE_PROMPT_LABEL`, padrão `production`). A busca é em segundo plano e com cache: o turno
   **nunca espera** o Langfuse e, sem ele, usa o texto do código. Uma versão do Langfuse só vale
   se o `config.code_sha` dela for o hash do texto do código atual — uma correção feita no código
   não é desfeita por uma versão velha guardada lá. `python -m fatia_agent.prompt_registry sync`
   sobe o texto do código quando ele muda. A geração aponta a versão usada.
7. **Datasets e experiments.** O benchmark do chat (`eval/chat`) sobe ao dataset
   `fatia-chat-benchmark` e roda como experiment (`--langfuse`), com os checks determinísticos
   como scores e um juiz (LLM-as-judge) **pelo OpenRouter** nos casos de registro de refeição.
8. Continua valendo a 034: sem as duas chaves, nada sai; exportação em lote e fora do caminho da
   resposta; nada do Langfuse derruba ou atrasa o chat.

## Consequências

### Positivas

- Uma resposta errada se explica no próprio trace: o que a tool devolveu e o que o modelo leu.
- Taxa de recusa, de erro de tool e de 👎 por versão de prompt e por modelo, no painel.
- Ajuste de prompt sem deploy, com volta automática ao código quando o código muda.

### Negativas

- **Mais dado de saúde no fornecedor.** O resultado das tools é o registro da pessoa (refeições,
  peso, treino), mascarado só nos padrões de identificação. A política de privacidade e o
  THREAT_MODEL (item 19) dizem isso; o interruptor é `LANGFUSE_CAPTURE_TOOL_IO`.
- **O Langfuse vira fonte de prompt.** Quem tem acesso de escrita ao projeto muda o que o modelo
  lê. As garantias que importam (confirmação antes de gravar, recorte de tools, isolamento por
  pessoa) são mecanismo de código, não instrução de prompt (ADR 022, 023), e um prompt adulterado
  não as desliga. O acesso ao projeto é do dono; `LANGFUSE_PROMPTS_ENABLED=false` desliga.

### Neutras

- Volume maior no plano Hobby; `LANGFUSE_SAMPLE_RATE` continua sendo a alavanca.

## Alternativas consideradas

- **Mandar o resultado das tools sem corte:** uma consulta de 30 dias de refeições viraria
  dezenas de KB por span. O corte guarda o começo, que é o que se lê ao depurar.
- **`get_prompt` do SDK direto no turno:** a primeira busca é síncrona e, com o Langfuse lento,
  atrasaria a primeira resposta de cada processo.
- **Versão do Langfuse sempre vencendo o código:** foi o que quase aconteceu com a correção do
  prompt de confirmação (#545) — uma versão antiga lá reverteria a correção sem ninguém ver.
- **Juiz hospedado no Langfuse (evaluator da UI):** possível com uma conexão OpenAI-compatível
  apontada ao OpenRouter, e documentado como opção no OPERATIONS; o juiz no código roda junto do
  benchmark e fica versionado no repositório.
