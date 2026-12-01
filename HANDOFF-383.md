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

- [ ] schema + migration
- [ ] API aluno, painel, job, push, Para fazer, meta body_fat, WeightLog
- [ ] MCP 6 tools
- [ ] export LGPD, isolamento, no-body-comparison
- [ ] api-client
- [ ] web aluno (G2, G3, G3b, G4)
- [ ] app aluno
- [ ] painel Pn-17/17c, ficha Pn-05b/05c
- [ ] demo seed (outubro da Ana)
- [ ] docs PERMISSIONS, DATA_RETENTION, MCP, REDESIGN_PROGRESS (etapa 11)
- [ ] visual, PR, CI

## Estado

Explorado o código; começando o schema.

## Pausa (2026-11-30)
O Kiro atingiu o limite mensal de uso e o agente parou no meio. O orquestrador fez um commit wip do que estava na árvore (pode estar incompleto ou com teste vermelho). Retome lendo este HANDOFF, git log e git diff do último commit; as regras de memória da seção 3b de ~/.cache/fatia-briefs/kiro-redesign.md valem.
