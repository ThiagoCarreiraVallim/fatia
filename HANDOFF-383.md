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
