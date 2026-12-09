# HANDOFF #519 — ditado no chat com retorno visual

- Branch: `fix/519-ditado-chat` (de origin/main f4f621ab)
- API: porta 4519 · banco `fatia_t519`
- Emulador: `emulator-5554` (host local), trava `/tmp/fatia-emu-session.lock`
- Prints: `~/.cache/fatia-vis/519/`

## Checklist

- [x] Render + vídeo da prancha Al-M17 (e M11, H6c7) → `~/.cache/fatia-vis/519/board/`
- [x] Reproduzir bug no emulador, anotar causa
- [x] Testes vermelhos (8 de 12 vermelhos contra a lógica da main copiada; saída em ~/.cache/fatia-vis/519/red.txt) da máquina de estados
- [x] Implementação (dictation-machine.ts, dictation.ts, dictation-bar.tsx, composer.tsx)
- [ ] Passada visual escuro/claro
- [ ] REDESIGN_PROGRESS + PR + CI

## Ambiente que montei (matar só estes grupos)

- API 4519 (`~/.cache/fatia-dev/api-t519.log`), com `AGENT_BASE_URL=http://localhost:8519` e `AI_REQUIRES_PLAN=false`.
- Agente 8519 (`~/.cache/fatia-dev/agent-t519.log`, `.env` copiado da main): o 8100 da main estava fora do ar, e sem agente o microfone some.
- Metro: `EXPO_PUBLIC_API_URL=http://192.168.15.5:4519 EXPO_PUBLIC_LOGTO_ENDPOINT=http://192.168.15.5:3001` (o IP do `.env` da main está velho).
- Demo logado no Expo Go; onboarding feito no fatia_t519. O "Pular" do onboarding fica sob o Tools button do Expo Go: tocar em 890 285.

## Prancha Al-M17: o que anima

- rec: barra de 56 px, fundo danger a 12 %, ponto pulsando (anel que se expande), tempo `0:0N` em danger negrito tabular, 10 barras danger (40/80/55/100/65/30/75/45/90/35 %), Cancelar (x, ghost) e Parar (círculo danger com check). Acima, escudo e "O áudio vira texto e é descartado.". A barra entra com `sin` (sobe 8 px com fade, .45 s).
- trans: barra card, spinner de 16 px (borda surface-3, topo lime girando) e "Transcrevendo…".
- done: campo com borda lime, mic "Gravar de novo" à esquerda, texto editável, enviar lime. Rótulo "Confira e envie".
- As palavras aparecendo ao vivo pedem transcrição em streaming: fica de fora (o servidor transcreve o arquivo inteiro).

## Causa real (reproduzida no emulador, código da main)

1. Toque duplo, ou toque durante o início, que é assíncrono: o botão continua "Ditar mensagem" enquanto pede permissão, troca o modo de áudio e prepara. O 2º toque chama `prepareToRecordAsync` de novo, que rejeita com "AudioRecorder has already been prepared". A promessa não é tratada: no dev vira LogBox, em produção some calada. Qualquer falha de início some do mesmo jeito.
2. `stop()` sem try em `recorder.stop()`/`setAudioModeAsync`: se rejeitar, o estado fica em `recording` e o campo travado.
3. Transcrição vazia (silêncio) volta `text: null, error: null`: nada acontece, nenhum aviso.
4. Sem agente (8100 fora), o mic nem aparece. É por desenho (capabilities).

O caminho feliz funciona: gravou, `POST /api/chat/transcribe` 200, texto no campo.

## Estado atual

Implementado e verde. Próximo: passada visual no emulador (escuro e claro).
