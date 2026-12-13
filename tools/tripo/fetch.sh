#!/usr/bin/env bash
# Baixa um GLB exportado pelo Tripo (URL assinada, curta) para a pasta de brutos fora do repositório.
# Uso: tools/tripo/fetch.sh <id> '<download_url>'   -> /tmp/tripo/raw/<id>.glb
set -euo pipefail
mkdir -p /tmp/tripo/raw
out="/tmp/tripo/raw/$1.glb"
for i in 1 2 3 4; do
  if curl -sf -o "$out" "$2"; then break; fi
  sleep $((i * 2))
done
head -c 4 "$out" | grep -q glTF || { echo "falhou: $1" >&2; exit 1; }
echo "$out $(stat -c %s "$out")"
