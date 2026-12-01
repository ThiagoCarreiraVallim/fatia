# Ficha das lojas: capturas e conferências (#417)

O envio, as contas das lojas, os builds e a revisão ficam na história de produção (#358, #354).
Aqui ficam as capturas de tela e a lista do que conferir antes do envio.

## Capturas

**Onde estão:** fora do git, em `~/Documentos/pessoal/fatia-loja/capturas/`, uma pasta por tamanho.
Os prints crus do emulador ficam em `originais/` (`hoje.png`, `voz.png`, `desafio.png`).

| Pasta               | Tamanho (px) | Para                                 |
| ------------------- | ------------ | ------------------------------------ |
| `ios-6.9`           | 1320 × 2868  | App Store, iPhone 6,9" (obrigatório) |
| `ios-6.5`           | 1284 × 2778  | App Store, iPhone 6,5"               |
| `android-phone`     | 1080 × 1920  | Google Play, telefone                |
| `android-tablet-7`  | 1200 × 1920  | Google Play, tablet 7"               |
| `android-tablet-10` | 1600 × 2560  | Google Play, tablet 10"              |

Sem iPad: o app tem `supportsTablet: false` no iOS (`apps/mobile/app.config.ts`).

**Ordem e textos** (prancha `Ex-07-Lojas`, em português do Brasil):

1. `01-hoje`: "Registre em segundos" / "Foto, voz ou busca". Tela Hoje: 934 kcal comidas (o anel mostra
   "1.066 restam" da meta de 2.000), água 800 ml, 4.231 passos, próximo treino "Legs".
2. `02-voz`: "Fale e a IA registra" / "Você confere antes de gravar". A conversa "almocei frango e arroz"
   parada no cartão "Confere antes de gravar" (Almoço, 150 g de frango, 120 g de arroz, Gravar ou Ajustar).
3. `03-desafios`: "Desafios com a sua academia" / "Constância, nunca peso". "Semana ativa" em dias ativos:
   Bruno 6, Marina 6, Ana (você) 5. Nada de peso nem foto de corpo.

**Regras (Apple 2.3.3):** cada captura é um print da tela que o app tem, sem retoque. O script só recorta
a área do app (tira as barras do Android) e põe o título em cima. Sem preço e sem venda fora da loja.
Os dados são da conta de demonstração num banco descartável, nunca de usuário real.

### Refazer

Refaça quando Hoje, o cartão de confirmação da IA ou o ranking do desafio mudarem.

1. Banco descartável (`fatia_<sufixo>`), `prisma migrate deploy` e os seeds `seed:exercises`, `seed:taco`
   e `seed:portions`. Suba a API apontando para ele.
2. No Expo Go, entre como `demo@fatia.local`. É o primeiro login que cria o `User`. Depois rode
   `pnpm --filter @fatia/db seed:demo` com o mesmo `DATABASE_URL` e dê `pnpm billing:grant-pro demo@fatia.local`
   (a IA é do PRO).
3. Ajuste o desafio "Semana ativa" para Bruno 6, Marina 6 e Ana 5. Na #417 isso foi feito à mão, em SQL,
   no banco descartável: a Ana entra na Academia Demo, a Carla vira Marina e a janela começa 6 dias antes.
   O mesmo vale para a conversa pausada (uma `Message` com `metadata.status = "interrupted"` e a chamada
   de `log_meal`).
4. Desligue o "Tools button" do Expo Go e feche os avisos do LogBox. Tire os prints em 1080 × 2400.
5. `node scripts/store-screenshots.mjs <pasta-dos-prints> ~/Documentos/pessoal/fatia-loja/capturas`.

Tire os prints de dia: a saudação de Hoje segue o relógio do aparelho ("Boa madrugada" às 1 h).

## Conferências antes do envio

Esta lista alimenta a história de produção. Cada item pertence à issue da tela; aqui só se confere.

- [ ] **App Privacy (Apple) e Data safety (Google):** foto da refeição (guardada só com a chave "Guardar
      fotos das refeições", ADR 038), dados de saúde (peso, refeições, água, passos, treinos), provedores
      de IA (OpenRouter) e de busca na web (só a consulta, com aceite, #384), conteúdo publicado no mural
      da comunidade.
- [ ] **Classificação etária:** provável 13+, por causa do mural com conteúdo de usuários e do chat com IA.
      A decisão final é da produção (ADR 038 e o consentimento de IA de terceiros).
- [ ] **Acessibilidade:** Dynamic Type, VoiceOver e TalkBack em Hoje, Nutrição, Treino, Comunidade e Você;
      alvos de toque de 44 pt (iOS) e 48 dp (Android).
- [ ] **Itens que reprovam:** nenhum link de pagamento web no app (`EXPO_PUBLIC_IAP_ENABLED`); termos junto
      do botão de assinar; consentimento de IA de terceiros antes do primeiro uso; bloquear pessoa (Você ›
      Pessoas bloqueadas); textos das permissões de câmera, microfone e fotos (`app.config.ts`); Entrar com
      a Apple ao lado do Google (#371); apagar a conta pelo app e pela web (`/apagar-conta`); texto de saúde.
