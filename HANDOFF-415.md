# HANDOFF #415 — Site: home, academias, personais, criadores, planos, ajuda e 404

- Branch: `redesign/415-site` (worktree t3-4856803a).
- Portas: API 3115, site 3215. Banco: `fatia_t415` (só para o teste de ponta a ponta do formulário).
- Briefs: `~/.cache/fatia-briefs/kiro-redesign.md`, `kiro-taste.md` (a skill manda mais que a prancha, decisão do usuário 2026-11-30).
- Skill: `~/.cache/taste-skill-src/repo/skills/taste-skill/` (não editar). Trabalho em `apps/site/.taste-skill/` (ignorado).
- Pranchas `Site-*` NÃO estão na cópia local do canvas (só listadas em `canvas.json`). Conteúdo tirado do texto da issue.

## Decisões

- site-kind `software`, page-type `software`. Paleta pela `start.mjs brand` com as cores da marca (escuro e claro, o claro numa media query). Tipo dealt: `schibsted` (Schibsted Grotesk, self-hosted pelo @fontsource, sem Google Fonts por privacidade).
- Deal do site: nav-cards, footer-dark, buttons tonal, logo = ícone do app (substitui o mark).
- Heróis: home split, academias triptych, personais collage, criadores centred, planos split, ajuda triptych, 404 collage.
- Momentos: home letters-assemble + line-carries-colour; academias word-highlight + pinned-chapters; personais pinned-chapters; criadores iris-opens; planos letters-assemble; ajuda marquee-row; 404 nenhum (waiver).
- Close/rhythm por página: home close-type/surface-pairs; academias close-type/space; personais close-word/dark-band; criadores close-type/dark-band; planos close-word/dark-band; ajuda close-word/space; 404 close-type.
- Kit copiado sem mudança em `apps/site/public/assets/` (fora do prettier e do eslint).
- Sem aviso de cookies: o site não grava cookie nem mede nada.
- Formulário de demo: `POST /api/public/demo-requests` (multipart do system.js), tabela `DemoRequest`, e-mail para `DEMO_REQUEST_EMAIL_TO` e webhook `DEMO_REQUEST_WEBHOOK_URL`; CORS só nessa rota para a origem do site.

## Checklist

- [ ] kit + layout Site.astro + Header/Footer documentados
- [ ] libs testadas (preços, calculadora, busca da ajuda) — vermelho antes
- [ ] 7 páginas
- [ ] API demo-requests (teste vermelho antes) + migration + env
- [ ] SEO: sitemap, robots, OG, JSON-LD
- [ ] checagens da skill em ~/.cache/fatia-vis/415/taste/
- [ ] passada visual 1440/1024/768/390/320, escuro e claro
- [ ] REDESIGN_PROGRESS (etapa 12) com divergências
- [ ] PR + CI verde; apagar este arquivo no último commit

## Estado

- Kit copiado, deps (schibsted, vitest) instaladas. Próximo: libs + testes.

- Memória (3b): vitest/jest com --maxWorkers=2; build, tsc, suíte inteira e Chrome da skill dentro de flock /tmp/fatia-heavy.lock, um de cada vez.

## Pausa (2026-11-30)

O Kiro atingiu o limite mensal de uso e o agente parou no meio. O orquestrador fez um commit wip do que estava na árvore (pode estar incompleto ou com teste vermelho). Retome lendo este HANDOFF, git log e git diff do último commit; as regras de memória da seção 3b de ~/.cache/fatia-briefs/kiro-redesign.md valem.

## Pranchas vistas (2026-11-30, depois da sincronização do canvas)

Prints e vídeos: `~/.cache/fatia-vis/415/board/` (`<Prancha>.fold-NN.png` a cada 900/844 px, `.full.png`, `.sheet.jpg`, `.webm`, `.start.jpg` com os 4 s iniciais a 2 qps). Site: `~/.cache/fatia-vis/415/web/` (mesmo script, `scripts/_shoot415.mjs`). Lado a lado: `~/.cache/fatia-vis/415/compare/`.

Movimento comum a todas (CSS da prancha): palavras do h1 sobem (`wUp` .9 s, 70 ms entre palavras), o resto entra em fade (`wFade` .8 s, 90 ms em escada), celular com chips que pulam (`wPop` .9 s mola) e flutuam (`wBob` 6 s, loop), anel das calorias fecha (1,8 s), barras enchem (1,4 s), fatia girando no fundo (40 s, loop), faixa que corre (32 s, loop, pausa no hover) e outra ligada à rolagem, barra de progresso no topo (scroll()), revelar ao rolar em títulos e cartões (view()), texto que acende (Nosso jeito), rolagem lateral fixa (Um dia), recorte que abre, cartões de preço que inclinam, rodapé com "fatia" gigante que sobe, FAQ em acordeão, aviso de cookies.

- **Home:** herói texto à esquerda (eyebrow, h1 enorme em 3 linhas, lojas, 3 checks) e celular com o Hoje e 4 chips; 2 faixas; "Nosso jeito" (texto que acende); Registrar em 3 cartões (scan da foto em loop 2,6 s, onda de voz, texto digitando); Um dia com o Fatia (4 horários em rolagem lateral fixa); MCP (hub com ChatGPT, Claude, outra IA, linhas tracejadas animadas); comunidade (interruptores de consentimento que ligam um a um + 4 itens); privacidade (3 cartões); para equipes (lista 01–03 com hover); planos (3 cartões: Free, PRO, Pago pela equipe); FAQ acordeão; CTA com QR; rodapé com wordmark.
- **Academias:** herói com painel (Em risco, 3 números, assistente) e chip "Check-in pelo QR"; 3 números com fonte (ACAD Brasil); antes/depois com alternância sem/com; bento de 9 recursos; como começa em 4 passos com linha que enche; calculadora com −/+ (mensal); preço do assento; "Para ficar claro" com chips; formulário com faixas em chips e estado enviado; FAQ.
- **Personais:** herói com editor de treino e celular com plano recebido; "o que sai da rotina" (4 cartões com risco que corta o nome antigo); ferramentas em cartões que empilham (sticky + escala); WhatsApp; preço em 3 cartões; FAQ; CTA.
- **Criadores (Influencers):** acento laranja; herói com celular da comunidade (ranking, enquete, programa); 2 faixas; 7 recursos; página pública; como funciona em 4 passos; FAQ; CTA.
- **Planos:** herói centrado, alternância mensal/anual; 4 cartões; quem paga a IA (4); tabela comparativa; 4 garantias; FAQ; CTA com QR.
- **Ajuda:** herói centrado com busca e termos; 6 categorias com contagem; mais lidos; vídeos; WhatsApp, e-mail e status.
- **404:** h1 "Essa fatia não existe." com anel da marca girando; dois botões.
