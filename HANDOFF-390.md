# HANDOFF #390 — Sua semana, hábitos e check-in por QR

- Branch: `redesign/390-semana-habitos-qr` (rebaseada em origin/main ca75735a, #372)
- Portas: API 3190, web 3290
- Banco: `fatia_t390` (URL em /tmp/t390.dburl; recriar com `bash /tmp/t390-resetdb.sh`)
- Brief: /home/thiago/.cache/fatia-briefs/kiro-redesign.md (memória 3b, kill só PID próprio 3c, prancha 5)
- Histórico reescrito num commit só (gitleaks: tokens de teste agora `qr-de-teste`). Push forçado f16835df.

## Pranchas (renderizadas em ~/.cache/fatia-vis/390/board, vídeos em board/video)

Al-S1, S2, S2b, S2c, S2d, S5, S6, Pn-20, Pn-34, Pn-34b.

- Al-S1: X, navegação de semana (chevL/chevR, próxima desliga na atual), compartilhar; "SUA SEMANA",
  "6/7" grande (pop), "dias ativos · melhor que a anterior", 7 pílulas (feito = contorno verde, hoje =
  verde cheio), 4 cartões (treinos +N, dias na meta +N, dias seguidos, Nª semana ativa), CTA card.
- Al-S2: voltar, "Hábitos", "+" lime; "3 de 5" + "hoje" + anel; cartões (check quadrado 32px, nome,
  chip do tipo "sim ou não/quantidade/frequência", sub "todo dia"/"12/20 min"/"3× na semana · 2/3",
  sino + hora), à direita "13 dias" (sequência do hábito); fundo verde suave quando feito; link Biblioteca.
- Al-S2b: X "Novo hábito"; BIBLIOTECA em chips; Nome; Tipo "Feito/Meta numérica/Duração" + exemplo;
  Meta com − valor +; Frequência "Diário/Semanal · 3×"; cartão Lembrete com sino e switch; "Criar hábito".
- Al-S2d: "Hábito da Helena", faixa marrom com avatar "Da Helena · você pode ajustar ou recusar",
  mesmo formulário, "Aceitar hábito" e "Recusar" (texto).
- Al-S5: X, "QR da recepção", moldura com cantos verdes, linha de leitura animada; folha sobe com
  círculo verde, "Visita registrada", "Academia Demo · 18:04 · 9ª no mês", "Começar treino de hoje", "Agora não".
- Pn-34: cartões em 4 colunas (ícone, nome, chip tipo, frequência), "Hábito próprio" no topo.
  Pn-34b: cartão "Personalizar · X" com Nome, Tipo, Frequência (Diário/Semanal + vezes), Sugerir
  lembrete, "Voltar à biblioteca", "Enviar para alunos".

## Decisões

- Visita = 1 por dia por comunidade, no fuso da comunidade (issue), não "1 a cada 3 h" da Pn-20.
- Token do QR: JWT HS256, segredo por comunidade em `GroupCheckinKey`, `gid`+`aud`, 30 s + 5 s.
- Visitas para a equipe sem compartilhamento: exceção explícita, ADR 052, aviso no Al-S5.
- "Agora na academia" = visitas das últimas 2 h, rotulado estimativa.
- Recusar hábito: simples, sem motivo.
- HABIT_DAYS e GYM_VISITS como métricas METRIC.
- Card do Instagram: botão desligado (`WEEK_CARD_ENABLED=false`), #392.
- Demo: 4º cartão volta a Hábitos (Ana com 2 hábitos, libera HABITS).
- Resumo de domingo: `WeekSummaryJob`, tipo `WEEK_SUMMARY` no grupo "Você" (ligado), texto sem número.
- Regra de localização da Pn-20 fica de fora.

## Feito

schema+migration; API hábitos/equipe/check-in/recepção/semana/domingo; MCP (6 tools, docs e contagens);
export LGPD; isolamento; lembrete de hábito; api-client; web aluno (semana, hábitos, form, check-in,
Hoje, menu +); painel (hábitos, recepção, configurações); app (subagente: semana, hábitos, check-in, Hoje, menu).

## Falta

- [ ] Alinhar às pranchas novas: S1 (navegação de semana `?date=`, stats), S2 (sequência por hábito,
      chips, anel), S2b (chips biblioteca, labels, stepper), S2d, S5 web, Pn-34 cartões, biblioteca padrão
      com os nomes da prancha; mobile idem
- [ ] ADR 052; REDESIGN_PROGRESS (etapa 11); PERMISSIONS texto
- [ ] suítes completas api/web/mobile/api-client, lint, typecheck
- [ ] passada visual (web 1440/390 claro/escuro, app)
- [ ] PR + CI; apagar HANDOFF; DROP DATABASE fatia_t390
