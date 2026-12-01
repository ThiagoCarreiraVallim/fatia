# HANDOFF #383 — Avaliação física

- Branch: `redesign/383-avaliacao-fisica` (de origin/main 318eb740)
- Portas: API 3183, web 3283. Banco: `fatia_t383` (env em `/tmp/t383env.sh`, rodar com bash)
- Pranchas locais: só `Al-G2-Avaliacoes` existe em `.canvas/project`. G3, G3b, G4, Pn-17, Pn-17c,
  Pn-05b e Pn-05c estão no `canvas.json` mas sem o `.dc.html` (o artifact pede login). Seguir o
  texto da issue e o estilo de Al-G2/Pn-05.
- `.canvas` é symlink para `/tmp/t383-canvas` (cópia), excluído no `.git/info/exclude`.

## Decisões

- Ação nova `member.assessments` (dono e profissional), como `member.file`.
- Pedir exige `ProfessionalLink` ativo (qualquer escopo), como mandar plano.
- Registrar junto exige BODY (porta de leitura, negada vai à trilha) e cria avaliação
  "a confirmar" (`confirmedAt` nulo). A pessoa confirma ou descarta no app; só então o peso
  vai para `WeightLog` e o pedido conclui. Nunca silencioso.
- BODY cobre dobras e bioimpedância (sem escopo novo).
- % gordura = Pollock 7 (Jackson-Pollock + Siri) com as 7 dobras, sexo e idade; senão o da bioimpedância.
- PDF: gerado na API sem dependência (PDF de texto), por link de 10 min (`AssessmentPdfLink`, só hash).
- Repetição: job de hora em hora cria o próximo pedido 7 dias antes do prazo (feito + N dias).
- PA e FC de repouso entram na seção Testes.

## Checklist

- [x] schema + migration (20261130100000_body_assessments)
- [x] API aluno, painel, job, push, Para fazer, meta body_fat, WeightLog
- [x] MCP 6 tools (docs/MCP.md, contagens 168, sha da superfície)
- [x] export LGPD, isolamento, no-body-comparison, no-body-data, sem agregado
- [x] api-client (assessments.ts, menu Você, menu painel)
- [x] web aluno (G2, G3, G3b, G4, detalhe) — falta consertar 2 testes web
- [ ] app aluno
- [x] painel Pn-17/17c, ficha Pn-05b/05c (web)
- [ ] demo seed (outubro da Ana)
- [ ] docs PERMISSIONS (feito), DATA_RETENTION, REDESIGN_PROGRESS (etapa 11)
- [ ] visual, rebase, PR, CI

## Memória

Jest de arquivo com --maxWorkers=2; suíte, tsc e build dentro de flock /tmp/fatia-heavy.lock.

## Estado

Retomado depois da pausa. Testes web vermelhos: ficha (mock de useSearchParams) e Progresso (gordura).
API=281219 WEB=281220

## Pranchas (sincronizadas em 2026-11-30, cópia em /tmp/t383-canvas)

Renderizadas e gravadas em ~/.cache/fatia-vis/383/board/ (video/<prancha>/video.webm e frames.png).

- Al-G3: seções em acordeão (uma aberta por vez), a aberta ganha contorno interno; chevron gira 180°.
  Seções: Básico, Circunferências, Dobras, Bioimpedância, Pressão e FC (N/5). Linha da seção = resumo do preenchido.
- Al-G3b: aviso marrom "Pedida pela Helena · até 15 nov / Ela vê só o que você enviar aqui";
  bloco laranja "Pedidas pela Helena N/3" com linhas (nome, dica, campo à direita); depois "Também pode enviar o resto".
- Al-G4: chips da data A (B é sempre a mais recente), tabela sem cabeçalho com pílula de diferença
  verde/âmbar, gráfico de barras da medida tocada (a última verde), botão PDF no topo e embaixo.
- Pn-17: 4 números (Para fazer, Atrasadas, Feitas no mês, Repetem sozinhas), abas Todas/Para fazer/Atrasadas/Feitas,
  tabela Aluno/Pedida por/Prazo/Repete/Status com Registrar, Lembrar, Ver resultado.
- Pn-17c: painel lateral: Para (chips), O que medir (checkbox + dica), métrica própria, Prazo, Repetir (Uma vez/30/60/90),
  Quem faz (Com a equipe / Pode fazer sozinho), rodapé Cancelar / "Pedir para Ana".
- Sem animação além do toast e do acordeão.
  Decisões: VITALS virou seção própria (Pressão e FC, como a prancha); Testes ficam como 6ª seção opcional fora do N/5
  e entram como linhas no bloco pedido. "Lembrar" uma vez por dia (remindedAt).

## Servidores

API 3183 e web 3283 por /tmp/t383-serve.sh (api|web). Sessão do e2e: vencida; auth.setup falhou contra 3030 (main fora do ar).
