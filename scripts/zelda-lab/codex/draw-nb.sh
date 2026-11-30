#!/bin/bash
# draw-nb.sh <kit> <sheet> [try=1]: drop-in Nano Banana counterpart to draw.sh (uses nanobanana.mjs instead of Codex).
# Reads $S/refs.json and $S/prompt.txt (or PROMPT=<file>), writes $S/raw/out-<try>.png and $S/raw/nb-<try>.log.
# Env overrides:
#   NB_MODEL=pro|2.1|2|<id>   (default: pro -> gemini-3-pro-image)
#   NB_SIZE=2K|1K             (default: 2K)
#   NB_ASPECT=3:2|2:3|1:1|... (default: inferred from cells.json size, else 3:2)
#   NB_PROVIDER=agy|gemini|wavespeed|auto (default: agy — Antigravity subscription, $0)
#   PROMPT=<file>             (override $S/prompt.txt)
set -u
here=$(cd "$(dirname "$0")" && pwd); repo=$(cd "$here/../../.." && pwd)
kit=$1; s=$2; n=${3:-1}
S=${CODEX_WORK:-$repo/tmp/codex-kits}/$kit/sheets/$s
[ -f "$S/guide.png" ] || { echo "no sheet $S (run sheet.py $kit)"; exit 1; }
mkdir -p "$S/raw"

# Build --ref flags in refs.json order
ref_args=()
while IFS= read -r r; do
  [ -n "$r" ] && ref_args+=(--ref "$S/$r")
done < <(python3 -c "import json,sys
for r in json.load(open(sys.argv[1])): print(r)" "$S/refs.json")

# Infer aspect ratio from cells.json size unless NB_ASPECT is set
aspect="${NB_ASPECT:-}"
if [ -z "$aspect" ] && [ -f "$S/cells.json" ]; then
  aspect=$(python3 -c "import json,sys
w, h = json.load(open(sys.argv[1])).get('size', [1536, 1024])
r = w / h
if abs(r - 1.0) < 0.08: print('1:1')
elif abs(r - 1.5) < 0.08: print('3:2')
elif abs(r - (2/3)) < 0.08: print('2:3')
elif abs(r - (16/9)) < 0.08: print('16:9')
elif abs(r - (4/3)) < 0.08: print('4:3')
else: print('3:2')" "$S/cells.json")
fi
aspect="${aspect:-3:2}"
model="${NB_MODEL:-pro}"
size="${NB_SIZE:-2K}"
provider="${NB_PROVIDER:-agy}"
prompt_file="${PROMPT:-$S/prompt.txt}"
out_png="$S/raw/out-$n.png"
log_file="$S/raw/nb-$n.log"

start=$(date +%s)
extra=()
[ -f "$S/cells.json" ] && extra+=(--cells "$S/cells.json")

node "$here/../nanobanana.mjs" \
  --model "$model" \
  --provider "$provider" \
  --aspect "$aspect" \
  --size "$size" \
  "${ref_args[@]}" \
  --prompt-file "$prompt_file" \
  --out "$out_png" \
  --parity \
  "${extra[@]}" \
  > "$log_file" 2>&1
rc=$?

if [ "$rc" -eq 0 ] && [ -f "$out_png" ]; then
  echo "$kit/$s try $n [nb:$model]: ok in $(( $(date +%s) - start )) s"
  cat "$log_file"
else
  echo "$kit/$s try $n [nb:$model]: NO IMAGE after $(( $(date +%s) - start )) s (see raw/nb-$n.log)"
  tail -n 10 "$log_file"
  exit 1
fi
