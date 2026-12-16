#!/usr/bin/env bash
# Monta o ZIP do plugin do Fatia para o diretório de plugins do ChatGPT (#570).
#
# Uso: bash chatgpt/build-zip.sh [saida.zip]
#      DEMO_RECORDING_URL=https://... bash chatgpt/build-zip.sh
#
# O ZIP leva só o que a doc da OpenAI pede, na raiz do arquivo:
#   plugin.json, mcp.json, skills/<skill>/SKILL.md e assets/ (logo e ícone).
# O logo vem do site (apps/site/public/icons), para não duplicar o binário no git.
# Credencial de revisor NUNCA entra aqui: vai só no formulário do portal.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT="${1:-$REPO_ROOT/chatgpt/fatia-chatgpt-plugin.zip}"
DEMO_RECORDING_URL="${DEMO_RECORDING_URL:-}"

if [[ -n "$DEMO_RECORDING_URL" && "$DEMO_RECORDING_URL" != https://* ]]; then
  echo "DEMO_RECORDING_URL precisa ser HTTPS: $DEMO_RECORDING_URL" >&2
  exit 1
fi

STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT

mkdir -p "$STAGE/assets" "$STAGE/skills"
cp "$REPO_ROOT/chatgpt/mcp.json" "$STAGE/mcp.json"
cp -R "$REPO_ROOT/chatgpt/skills/." "$STAGE/skills/"
cp "$REPO_ROOT/apps/site/public/icons/icon-512.png" "$STAGE/assets/logo.png"
cp "$REPO_ROOT/apps/site/public/icons/icon-192.png" "$STAGE/assets/icon.png"

# O plugin.json do repo não tem o vídeo: ele só existe depois que o dono grava. Com a variável, o
# link entra em review.demo_recording_url; sem ela, o campo fica de fora e o portal o pede.
python3 -I - "$REPO_ROOT/chatgpt/plugin.json" "$STAGE/plugin.json" "$DEMO_RECORDING_URL" <<'PY'
import json
import sys

source, target, demo = sys.argv[1:4]
with open(source, encoding="utf-8") as f:
    plugin = json.load(f)
if demo:
    plugin["extensions"]["com.openai"]["review"]["demo_recording_url"] = demo
with open(target, "w", encoding="utf-8") as f:
    json.dump(plugin, f, ensure_ascii=False, indent=2)
    f.write("\n")
PY

mkdir -p "$(dirname "$OUT")"
rm -f "$OUT"
python3 -I - "$STAGE" "$OUT" <<'PY'
import os
import sys
import zipfile

stage, out = sys.argv[1:3]
paths = []
for root, _dirs, files in os.walk(stage):
    for name in files:
        full = os.path.join(root, name)
        paths.append(os.path.relpath(full, stage).replace(os.sep, "/"))
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as zf:
    for rel in sorted(paths):
        zf.write(os.path.join(stage, rel), rel)
PY

echo "ZIP: $OUT"
python3 -I -m zipfile -l "$OUT"
if [[ -z "$DEMO_RECORDING_URL" ]]; then
  echo "Aviso: sem DEMO_RECORDING_URL, o ZIP vai sem o vídeo. Informe o link no portal ou monte de novo com a variável." >&2
fi
