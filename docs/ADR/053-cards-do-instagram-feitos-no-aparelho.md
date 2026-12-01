# ADR 053 — Cards do Instagram feitos no aparelho, com corpo escondido por padrão

**Status:** Accepted
**Data:** 2026-12-01
**Muda:** a regra da #326 ("o card nunca leva peso, medida nem calorias"). **Complementa:**
[ADR 027](./027-desafios-por-aderencia-a-propria-meta.md) — o card nunca compara a pessoa com
outra.

## Contexto

A #392 (pranchas Al-IG1 a Al-IG5 e Al-S6) cria cards de 1080×1920 para os Stories: o dia, um
treino concluído, a semana de treino, a semana de nutrição e a semana completa. Os cards IG1 e
IG4 mostram calorias, e o IG5 mostra a variação de peso da semana. A #326 dizia que o card nunca
levaria peso, medida nem calorias.

O card é dado de saúde saindo do app. Gerar a imagem no servidor mandaria esses números para um
serviço que não precisa deles, e a imagem ficaria em algum lugar.

## Decisão

- **Calorias liberadas, corpo escondido por padrão.** O card mostra kcal, macros, água, passos e
  treino como na prancha. Peso, variação de peso e medidas só entram com a chave "Mostrar peso e
  medidas" ligada; o padrão é desligado, e a última escolha fica em `User.shareShowBody`.
- **A imagem é feita no aparelho.** Um SVG único (`buildShareCardSvg`, no api-client) vira PNG
  no navegador (canvas) e no app (`react-native-svg`, que já vem no Expo Go). Não há rota de
  imagem, nada vai ao servidor e nada fica guardado, então nada entra no export nem na exclusão.
- **Só dados de quem está logado.** O card lê rotas que já existem e que só servem à própria
  conta (`/dashboard/today`, `/dashboard/week?date=`, o resumo da sessão, os recordes). A
  semana ganhou campos só de leitura para os cards; nenhum modelo novo.
- **Nunca compara corpos** nem leva foto. A comparação que aparece é com a própria semana
  anterior.
- **Só a marca do Fatia** (logotipo, `fat.ia.br`, "feito no Fatia") e só 9:16. Marca da
  comunidade, desafio, conquista, marco e 1:1 ficam para uma issue futura.

## Consequências

### Positivas

- Nenhum dado de saúde sai do aparelho sem a pessoa compartilhar.
- Web e app desenham o mesmo card, testado num lugar só.

### Negativas

- O SVG não mede texto: os textos longos são cortados por uma estimativa de largura.
- No Expo Go não há atalho direto para os Stories: "Stories" abre a folha do sistema, onde o
  Instagram aparece.

### Neutras

- Compartilhar o card não é categoria de compartilhamento com a equipe (ADR 014).

## Alternativas consideradas

- **`POST /share/cards` que devolve PNG:** manda o dado ao servidor e pede uma lib de imagem lá.
- **`react-native-view-shot`:** captura a tela, mas o SVG já exporta sozinho e serve à web.
- **Esconder kcal também:** contraria a prancha e o pedido da issue.
