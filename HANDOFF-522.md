# HANDOFF #522: tirar avisos de privacidade do meio dos fluxos

- Branch: `fix/522-avisos-privacidade` (de origin/main 80dbd17f)
- Portas: API 4522, web 3522. Banco: `fatia_t522` (só se precisar).
- Prints: `~/.cache/fatia-vis/522/`

## Sai (aviso de privacidade dentro de fluxo)

App:

- `chat/dictation-bar.tsx` `DictationPrivacyNote` + uso no `composer.tsx` ("O áudio vira texto e é descartado.")
- `chat/message-list.tsx` "— não fica guardada" depois de "Foto enviada"
- `chat/message-list.tsx` aviso da busca ("Só a pergunta vai a um serviço de busca…")
- `nutrition/photo-capture.tsx` pedido de câmera: "só fica guardada com a refeição se você permitir" (fica o porquê da câmera e "Você revisa…")
- `nutrition/photo.tsx` "A foto é analisada e descartada." e "A foto fica guardada junto da refeição…" (fica o enquadre)
- `nutrition/scan.tsx` "A foto não fica guardada." nas duas variantes (fica a instrução)
- `checkin/checkin-parts.tsx` pedido de câmera: "Nenhuma foto é tirada ou guardada." (fica "Ela só lê o QR da recepção.")
- `you/edit.tsx` "Localização e dados da câmera são apagados." (fica "A foto é cortada em círculo.")
  Web:
- `chat/historico.ts` `AVISO_DE_FOTO` vira "📷 Foto enviada" (renomeada para inglês)
- `chat/thread.tsx` descarte do ditado (fica "Ouvindo…")
- `chat/partes.tsx` aviso da busca
- `nutrition/label-reader.tsx` "A foto não fica guardada."
- `nutrition/meal-photo-screen.tsx` `keepNote` + link "Como tratamos seus dados" aparecem a cada foto depois do aceite: passam a só aparecer no aceite (primeira foto)
- `nutrition/day-meal-sources.tsx` rótulo do ícone "reconhecida pela IA, foto não guardada" vira "reconhecida pela IA"
- `you/edit-profile-screen.tsx`, `feed/composer.tsx`, `content/photos-field.tsx`, `content/image-field.tsx`, painel `org/.../exercises/[exerciseId]`: "Localização e dados da câmera são apagados." (fica formato/tamanho)

## Fica (e por quê)

- Aceite de IA da foto do prato (`MEAL_PHOTO_COPY.firstBody`, `keepNote` dentro do aceite) e do chat: é consentimento.
- Pergunta "Guardar as fotos das refeições?" e o resultado ("Esta foi descartada"): é escolha da pessoa e mensagem de resultado.
- `MEAL_PHOTO_COPY.cameraPermission` / `app.config.ts`: texto de permissão do sistema exigido pela Apple (5.1.1).
- `AI_COMMUNITY_COPY.review` no onboarding: passo de aceite de IA.
- `/privacy`, Termos, cartão de privacidade em Você (`keepPhotosText`).
- Painel `org/.../agent` "Quem recebe a mensagem": divulgação ao admin antes de ativar o agente, tipo aceite.
- Regras de desafio ("Ninguém vê o que você comeu", "A foto é prova… apagada 30 dias depois"), voto anônimo, "só você vê" de avaliações/comentário removido, formulário de consentimento da comunidade: regra de visibilidade social, não aviso de retenção.
- Confirmações destrutivas: sair do desafio (fotos apagadas), dica com imagem, sair da conta ("Seus dados ficam guardados"), "Foto apagada · a refeição continua", "Leitura descartada".
- Comportamento de descarte (ADR 020/038) não muda.

## Checklist

- [x] grep e lista
- [x] remoções (commit bc919164)
- [x] testes (mobile 810, web 1462), lint, typecheck
- [ ] prints app + web 390
- [ ] gitleaks (dir)
- [ ] PR + CI
