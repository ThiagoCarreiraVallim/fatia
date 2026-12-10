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

1. **Tool com entrada e saída — só as de registro, numa lista fechada.** Cada tool é um span com
   o nome, a duração, o desfecho e o tamanho. Entrada e saída vão **só** das tools de registro do
   diário da própria pessoa — refeições, alimentos, água, passos, peso e medidas, treino e metas
   (`TOOL_IO_DOMAIN` em `tracing.py`) —, no span e na mensagem de tool que a geração seguinte
   reenvia ao modelo. Antes de sair, o JSON perde as chaves de pessoa (`redact_personal`: `id`,
   `userId` e todo `*Id` de gente, o objeto de quem criou/atribuiu, `nickname`, nascimento,
   WhatsApp, telefone, e-mail, avatar e toda `*Url`, que pode ser assinada; `name` cai quando o
   objeto tem cara de pessoa), passa pelo `mask` (e-mail, CPF, CNPJ, telefone) e **só então** é
   cortado em 4 000 caracteres. Tool fora da lista — perfil (`get_me`, `update_me`), conta,
   comunidade, compartilhamento, lembretes, hábitos, memória e tool nova até alguém pôr na lista —
   vai só como tamanho. `LANGFUSE_CAPTURE_TOOL_IO=false` volta ao só-tamanho da 034 para todas.
2. **O que continua sem sair:** fotos (viram `[imagem]`), áudio, o id da pessoa (vai um HMAC com a
   `LANGFUSE_USER_HMAC_KEY` ou, sem ela, a `AGENT_API_KEY`; sem nenhuma das duas, o trace vai sem
   pessoa), o e-mail da conta, o comentário livre do 👎, o perfil e — no assistente da equipe — o
   que as tools leram dos alunos (ver 9).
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
9. **Assistente da equipe (`/staff-chat`): das tools, só o tamanho.** `list_at_risk`,
   `find_members` e as demais devolvem nome e situação de alunos que não aceitaram a IA — terceiros
   que não consentiram. Do trace `agent:staff` saem o nome da tool, a duração, o desfecho e o
   tamanho; nem a entrada nem a saída, nem no span nem na geração. A pergunta e a resposta de quem
   da equipe conversa saem como em qualquer conversa (mascaradas) e **podem citar um aluno pelo
   nome**, se a pessoa da equipe ou o modelo o fizer: é o resíduo que fica, e está no THREAT_MODEL.

## Consequências

### Positivas

- Uma resposta errada se explica no próprio trace: o que a tool devolveu e o que o modelo leu.
- Taxa de recusa, de erro de tool e de 👎 por versão de prompt e por modelo, no painel.
- Ajuste de prompt sem deploy, com volta automática ao código quando o código muda.

### Negativas

- **Mais dado de saúde no fornecedor.** O resultado das tools é o registro da pessoa (refeições,
  peso, treino), mascarado só nos padrões de identificação. A política de privacidade e o
  THREAT_MODEL (item 19) dizem isso; o interruptor é `LANGFUSE_CAPTURE_TOOL_IO`.
- **O Langfuse vira fonte de prompt.** Quem escreve no projeto muda o que o modelo lê — e não é
  só quem entra no painel: a `LANGFUSE_SECRET_KEY`, que mora no env do agente, basta para criar
  uma versão `production` pela API. O `code_sha` **não é assinatura**: é o sha256 do texto público
  do repositório, e impede versão **velha**, não versão **adulterada**. Mitigação: (a) as garantias
  que importam (confirmação antes de gravar, recorte de tools, isolamento por pessoa) são
  mecanismo de código, não instrução de prompt (ADR 022, 023), e um prompt adulterado não as
  desliga; (b) teto de tamanho — versão maior que 2× o texto do código (ou 120 000 caracteres)
  não vale e o agente volta ao código, então um prompt gigante não estoura o contexto de todo
  turno; (c) a geração aponta a versão usada, e uma versão nova aparece no painel para conferência
  (Prompts → histórico); (d) vazou o env do agente, **rotacione a chave** do Langfuse (Settings →
  API keys) junto das outras; (e) `LANGFUSE_PROMPTS_ENABLED=false` desliga.

### Neutras

- Volume maior no plano Hobby; `LANGFUSE_SAMPLE_RATE` continua sendo a alavanca.

### Revisão do PR #551

A primeira versão mandava a entrada e a saída de **toda** tool, inclusive o `get_me` (id cru,
nome, nascimento, WhatsApp, URL assinada da foto) e as do assistente da equipe (alunos que não
consentiram); o `mask` deixava passar CPF e celular em formatos comuns (`123 456 789 09`,
`987654321`) e era aplicado depois do corte; o prompt do Langfuse não tinha teto; o HMAC caía numa
chave fixa sem `AGENT_API_KEY`. Os itens 1, 2, 9 e as Negativas acima são o desenho corrigido;
`apps/agent/tests/test_langfuse_privacy.py` guarda as regressões.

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
