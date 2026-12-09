# HANDOFF #526 + #527

- Branch: `fix/526-contraste-aviso-pwa` (de origin/main f207fbd5)
- Portas: API 4526, web 3526. Banco: `fatia_t526`.
- PIDs: /tmp/526-api.pid, /tmp/526-web.pid
- Prints: ~/.cache/fatia-vis/526/

## #526 contraste

Fonte dos tokens: `packages/design/src/tokens.ts`. Os três CSS (web, app, site) são gerados com
`pnpm --filter @fatia/design css` e conferidos por `css-parity.test.ts`. Mudar o token lá e
regenerar corrige web (3 blocos claros: data-theme, mídia, impressão), app e site juntos.

Pares reais: `text-primary` (= `--primary-text`) sobre `bg-primary-soft` (16%), `bg-primary/10`,
`/15`, `/20`, sobre `background` (#f4f5f2) ou `card` (#fff). Web, app (`bg-primary/15`) e site
(`claude-connect.astro`, `bg-primary/10`) usam o mesmo par.

Razões com #1a7f00 (claro): verde 10% no fundo 4,41; 15% 4,31; 16% 4,26; 20% 4,18. No cartão 4,50 a 4,80.

Decisão: `primary-text` claro #1a7f00 → #187700 (HSL 107.7 100% 23.4%, só a luminosidade cai 1,5 ponto).
Com ele: fundo 4,90 / 4,78 / 4,72 / 4,64; cartão 5,32 / 5,15 / 5,12 / 5,00; sobre `muted` puro 4,89.
`ring`, `ok`, `carbs` continuam #1a7f00 (texto sobre fundo/cartão, já passam 4,7).

### Vermelho (antes da correção)

`pnpm --filter @fatia/design exec vitest run src/__tests__/tokens-contrast.test.ts`

```
× selos e chips no tema light > --primary-text sobre o verde a 0.1 em --background passa 4,5:1
  AssertionError: expected 4.412631790313967 to be greater than or equal to 4.5
× ... a 0.15 em --background: expected 4.306894039815323
× ... a 0.16 em --background: expected 4.255887471322627
× ... a 0.2 em --background:  expected 4.178605046824086
Tests 4 failed | 113 passed (117)
```

## #527 aviso de instalação

`apps/web/src/components/pwa-install-prompt.tsx`, montado só em `apps/web/src/app/(app)/layout.tsx`.
Hoje: `fixed bottom-20 z-[60]`, sem reservar espaço. Não aparece no painel (`/org/...` tem layout próprio).

Decisão: o aviso sai de `fixed` e entra no fluxo, no topo do conteúdo do `<main>` (empurra, não cobre).
Só aparece com a barra de baixo visível (`useBottomChrome().visible`): na conversa (altura fixa em
100dvh), câmera e sessão ele empurraria o campo para fora da tela. Fechar remove o bloco inteiro.

### Vermelho

`pnpm --filter @fatia/web exec vitest run src/components/__tests__/pwa-install-prompt.test.tsx`

```
× aparece no fluxo da página, sem flutuar por cima do conteúdo
  AssertionError: expected <div …(3)><div …(1)>…(3)</div></div> to be null   (ancestral `fixed`)
✓ fechar tira o aviso inteiro e lembra a escolha
× não aparece nas tarefas de foco, sem a barra de baixo
  AssertionError: expected <p class="text-sm font-bold"></p> to be null
```

## Dados de teste (fatia_t526)

Login real (`.taste-skill/login.mjs`, web com LOGTO_BASE_URL=3030), `seed:demo` com DEMO_USER_ID,
`onboardedAt` marcado para Ana Demo e Bruno Equipe, marca da Academia Demo salva pelo painel
(`.taste-skill/brand.mjs`). Org: eddcd6b4-7381-4712-a8a0-129db454db89. "Hoje" é `/` (não há `/today`).

## Checagem "antes" (com o aviso visível, --pwa)

covered: Hoje 6 (390) e 9 (1440); Nutrição 2 e 4; painel 0 (o aviso não monta lá).
contrast: painel visão geral no claro, 6 (subtítulo dos passos feitos, `opacity-60` sobre
muted-foreground, 2,80:1). Não é o par verde, mas a tarefa pede contrast zerado: o `opacity-60`
passa só para o título riscado.

## Checklist

- [x] teste de contraste vermelho
- [x] token corrigido e CSS regenerados (design 245 ok)
- [x] testes do app ajustados (mobile src/theme 189 ok)
- [x] #527 teste vermelho
- [x] #527 implementado
- [x] prints antes/depois/fechado 390/1440 claro/escuro
- [x] taste skill: covered e contrast zerados (16 combinações)
- [ ] lint/typecheck/testes
- [x] REDESIGN_PROGRESS
- [ ] PR + CI verde
- [ ] derrubar API/web e DROP DATABASE fatia_t526
