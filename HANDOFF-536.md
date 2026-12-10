# HANDOFF #536: uma linha de botões só (ações da página na barra do topo)

- Branch `fix/536-acoes-barra-topo` (de origin/main 484fb27c).
- Portas: API 4536 (`/tmp/536-api.pid`), web 3536 (`/tmp/536-web.pid`). Banco `fatia_t536`.
- Prints: `~/.cache/fatia-vis/536/`. Pranchas renderizadas: `~/.cache/fatia-vis/536/board/` (cópia do canvas em `~/.cache/fatia-vis/536/canvas`).
- Ferramentas (fora do git): `.taste-skill/` copiada da #520, ajustada para 536.

## Pranchas: ações na barra do topo (desktop)

Extraído do `<header class="sh-head">` de cada `Pn-*` (`/tmp/536-heads.py`). PRI = primário verde, out = contorno.

- Pn-01 Visão: out Comunicado [megafone] · PRI Novo plano [+] ← único lugar das ações padrão
- Pn-02 Revisar, Pn-12 Agente, Pn-18 Enviar, Pn-21 Demo, Pn-32 Presencial, Pn-35b, Pn-36 Assistente, Pn-38 Integrações: nada
- Pn-03 Relatório: out Baixar PDF [download]
- Pn-04 Membros: out Equipe [escudo] · PRI Convidar [+]
- Pn-05 Ficha: out (telefone) [whats] · out Pedir avaliação [régua] · PRI Adicionar plano [+]
- Pn-06 Convites: out Convidar por e-mail [send] · PRI Novo link [+]
- Pn-07 Assentos: PRI Ajustar assentos [sliders]
- Pn-08 Conteúdo: out Nova dica [book] · out Novo plano alimentar [apple] · PRI Novo plano de treino [+]
- Pn-09 Editor plano: out Enviar para… [send] · PRI Salvar [check]; Pn-09e: out Descartar · PRI Salvar na cópia da Ana
- Pn-10 Dica: PRI Salvar [check]
- Pn-11 Exercícios: PRI Novo exercício [+]; Pn-11b: out Duplicar [layers] · PRI Salvar exercício [check]
- Pn-13 Desafios: PRI Novo desafio [+]
- Pn-14 Moderação: out Ver o mural como membro [eye] · out Enquete [list] · PRI Comunicado [+]
- Pn-15 Configurações: PRI Salvar
- Pn-17 Avaliações: PRI Pedir avaliação [+]
- Pn-19 Equipe: PRI Convidar para a equipe [+]
- Pn-20 Recepção: out Abrir em tela cheia [qr]
- Pn-22 Ativação: out Copiar link geral [link] · PRI Convidar [+]
- Pn-23 Boas-vindas: out Ver como aluno [phone] · PRI Publicar/… ; Pn-23c: PRI Criar página [+]
- Pn-24 Editor dieta: out Gerar com IA [spark] · out Enviar para… [send] · PRI Salvar [check]
- Pn-25 Origens: out Links e QRs [qr]
- Pn-26 Enquete: out Ver no mural [eye] · PRI Nova enquete [+]
- Pn-27 Novidades: PRI Sugerir uma ideia [spark]
- Pn-28 Parceiros: out Ver no app [phone] · PRI Benefício [+]
- Pn-29 Questionários: out Prévia no app [phone] · PRI Enviar [send]
- Pn-30 Programas: PRI Enviar plano [send]
- Pn-31 Automações: PRI Nova automação [+]
- Pn-34 Hábitos: PRI Hábito próprio [+]
- Pn-35 Sessão: out Ficha da Ana [user]
- Pn-37 Ofertas: PRI Nova oferta [+]
- Pn-39 Agenda: out Ver como membro [eye] (some no estreito) · PRI Aula ou evento [+]
- Em todas, o corpo da página tem o h1 e o subtítulo, sem linha de botões.

## Pranchas mobile (Pn-M*)

- Topo: título (ou "Painel · <comunidade>") e **um** botão-ícone verde à direita, com aria-label: M1/M3 "Enviar plano" [+], M2 "Chamar no WhatsApp", M5 "Nova aula" [+], M4 nada.

## Checklist

- [ ] Testes vermelhos do shell (ações da página × padrão)
- [ ] Área de ações no header do shell (portal)
- [ ] Páginas migradas
- [ ] Mobile 390
- [ ] Prints 1440/1024/390 escuro/claro
- [ ] REDESIGN_PROGRESS
- [ ] PR, CI verde

## Estado

Pranchas lidas. Próximo: subir ambiente e escrever os testes.
