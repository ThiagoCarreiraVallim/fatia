# HANDOFF #390 — Sua semana, hábitos e check-in por QR

- Branch: `redesign/390-semana-habitos-qr` (de origin/main 318eb740)
- Portas: API 3190, web 3290
- Banco: `fatia_t390` (URL em /tmp/t390.dburl)
- Brief: /home/thiago/.cache/fatia-briefs/kiro-redesign.md

## Pranchas

Só `Pn-20-Recepcao` e `Al-V3c-Lembrete-habito` existem na cópia local. `Al-S1`, `Al-S2*`, `Al-S5`,
`Pn-34*` estão no canvas.json mas sem arquivo: seguir o texto da issue e o estilo das vizinhas.

## Decisões

- Visita = 1 por dia por comunidade, no fuso da comunidade (issue), não "1 a cada 3 h" da Pn-20.
- Token do QR: JWT HS256 com segredo por comunidade (`Group.checkinSecret`, gerado na 1ª vez),
  `gid` + `exp` 30 s (+5 s de folga de leitura). Outra comunidade: assinatura e `gid` não batem.
- Visitas aparecem para a equipe sem compartilhamento: exceção explícita, ADR nova, aviso no Al-S5.
- "Agora na academia" = visitas das últimas 2 h, rotulado como estimativa, sem lista por pessoa.
- Recusar hábito da equipe: simples, sem motivo.
- HABIT_DAYS e GYM_VISITS entram como métricas de desafio (kind METRIC).
- Card do Instagram: botão desabilitado, ponto de extensão para a #392.
- Demo: 4º cartão volta a Hábitos.

## Checklist

- [ ] schema + migration
- [ ] API hábitos (aluno), biblioteca, envio da equipe
- [ ] API check-in, QR, recepção
- [ ] dashboard/week com comparação e hábitos
- [ ] MCP tools
- [ ] LGPD export/exclusão, user-isolation
- [ ] push de domingo
- [ ] api-client
- [ ] web aluno, painel
- [ ] app
- [ ] demo, ficha, relatório
- [ ] docs, REDESIGN_PROGRESS
- [ ] passada visual
- [ ] PR + CI

## Estado

Explorando código.

## Pausa (2026-11-30)
O Kiro atingiu o limite mensal de uso e o agente parou no meio. O orquestrador fez um commit wip do que estava na árvore (pode estar incompleto ou com teste vermelho). Retome lendo este HANDOFF, git log e git diff do último commit; as regras de memória da seção 3b de ~/.cache/fatia-briefs/kiro-redesign.md valem.
