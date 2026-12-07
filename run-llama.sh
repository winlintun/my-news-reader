#!/usr/bin/env bash
set -euo pipefail

MODELS_DIR="${MODELS_DIR:-$HOME/Desktop/hf_models}"
HOST="127.0.0.1"
PORT="9931"
PARALLEL="1"
NGL="99"
CTX="8192"
THREADS=""
MODEL_ARG=""

usage() {
  cat <<'EOF'
Usage: ./run-llama.sh [MODEL_FILE_OR_PATH] [OPTIONS]

Options:
  --lan              Bind to 0.0.0.0 for phone/LAN access (default: 127.0.0.1)
  --cpu              Disable GPU offload (-ngl 0)
  --threads N        Number of CPU threads (-t N, useful on CPU-only Linux servers)
  --parallel N       Number of parallel slots (default: 1)
  --port PORT        Server port (default: 9931)
  --ctx SIZE         Context size (default: 8192)
  --models-dir DIR   Folder containing .gguf files (default: $HOME/Desktop/hf_models)
  -h, --help         Show this help message

Examples:
  ./run-llama.sh
  ./run-llama.sh Hy-MT3-1.8B-Q8_0.gguf
  ./run-llama.sh Hy-MT3-1.8B-Q8_0.gguf --cpu --threads 6
  ./run-llama.sh MiLMMT-46-4B-v1.0.Q4_K_M.gguf --parallel 2
  ./run-llama.sh Hy-MT3-1.8B-Q8_0.gguf --lan --port 9931
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --lan)
      HOST="0.0.0.0"
      shift
      ;;
    --cpu)
      NGL="0"
      shift
      ;;
    --threads)
      THREADS="${2:?Missing value for --threads}"
      shift 2
      ;;
    --parallel)
      PARALLEL="${2:?Missing value for --parallel}"
      shift 2
      ;;
    --port)
      PORT="${2:?Missing value for --port}"
      shift 2
      ;;
    --ctx)
      CTX="${2:?Missing value for --ctx}"
      shift 2
      ;;
    --models-dir)
      MODELS_DIR="${2:?Missing value for --models-dir}"
      shift 2
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    -*)
      echo "Unknown option: $1" >&2
      usage
      exit 1
      ;;
    *)
      MODEL_ARG="$1"
      shift
      ;;
  esac
done

LLAMA_CMD=()
if command -v llama >/dev/null 2>&1; then
  LLAMA_CMD=(llama serve)
elif command -v llama-server >/dev/null 2>&1; then
  LLAMA_CMD=(llama-server)
else
  echo "Error: neither 'llama' nor 'llama-server' was found in PATH." >&2
  exit 1
fi

MODEL_PATH=""
if [[ -n "$MODEL_ARG" ]]; then
  if [[ -f "$MODEL_ARG" ]]; then
    MODEL_PATH="$MODEL_ARG"
  elif [[ -f "$MODELS_DIR/$MODEL_ARG" ]]; then
    MODEL_PATH="$MODELS_DIR/$MODEL_ARG"
  else
    echo "Error: Model file not found: $MODEL_ARG (also checked $MODELS_DIR/$MODEL_ARG)" >&2
    exit 1
  fi
else
  if [[ ! -d "$MODELS_DIR" ]]; then
    echo "Error: Models directory not found: $MODELS_DIR" >&2
    exit 1
  fi

  mapfile -t MODELS < <(find "$MODELS_DIR" -maxdepth 2 -type f -name '*.gguf' | sort)
  if [[ ${#MODELS[@]} -eq 0 ]]; then
    echo "Error: No .gguf files found in $MODELS_DIR" >&2
    exit 1
  fi

  echo "Select a GGUF model from $MODELS_DIR:"
  for i in "${!MODELS[@]}"; do
    printf "  [%d] %s\n" "$((i + 1))" "$(basename "${MODELS[$i]}")"
  done
  printf "Enter number (1-%d): " "${#MODELS[@]}"
  read -r choice
  if ! [[ "$choice" =~ ^[0-9]+$ ]] || (( choice < 1 || choice > ${#MODELS[@]} )); then
    echo "Invalid selection." >&2
    exit 1
  fi
  MODEL_PATH="${MODELS[$((choice - 1))]}"
fi

MODEL_NAME="$(basename "$MODEL_PATH")"
LOWER_NAME="${MODEL_NAME,,}"

EXTRA_ARGS=()
PROFILE="Generic GGUF (/v1/chat/completions)"

if [[ "$LOWER_NAME" == *hy-mt* || "$LOWER_NAME" == *hunyuan-mt* ]]; then
  PROFILE="Hy-MT3 (ZH->缅甸语 / EN->Burmese via /v1/chat/completions)"
  EXTRA_ARGS=(--temp 0.7 --top-p 0.6 --top-k 20 --repeat-penalty 1.05)
elif [[ "$LOWER_NAME" == *milmmt* ]]; then
  PROFILE="MiLMMT-46-4B (raw /v1/completions, no chat template)"
  EXTRA_ARGS=(--temp 0 --top-k 1 --repeat-penalty 1.05)
elif [[ "$LOWER_NAME" == *index-translate* ]]; then
  PROFILE="Index-Translate-2B (greedy + enable_thinking=false via /v1/chat/completions)"
  EXTRA_ARGS=(--jinja --temp 0)
elif [[ "$LOWER_NAME" == *translategemma* ]]; then
  PROFILE="TranslateGemma (Burmese 'my' prompt via /v1/chat/completions)"
  EXTRA_ARGS=(--temp 0.2 --top-p 0.9 --repeat-penalty 1.05)
elif [[ "$LOWER_NAME" == *qwen3* ]]; then
  PROFILE="Qwen3 (/no_think via /v1/chat/completions)"
  EXTRA_ARGS=(--temp 0.3 --top-p 0.8 --repeat-penalty 1.05)
else
  EXTRA_ARGS=(--temp 0.3 --top-p 0.9 --repeat-penalty 1.05)
fi

CMD=(
  "${LLAMA_CMD[@]}"
  -m "$MODEL_PATH"
  --host "$HOST"
  --port "$PORT"
  -c "$CTX"
  -ngl "$NGL"
  --parallel "$PARALLEL"
)
if [[ -n "$THREADS" ]]; then
  CMD+=(-t "$THREADS")
fi
CMD+=("${EXTRA_ARGS[@]}")

echo "------------------------------------------------------------"
echo "Model   : $MODEL_NAME"
echo "Profile : $PROFILE"
echo "Endpoint: http://$HOST:$PORT/v1/chat/completions"
echo "Command : ${CMD[*]}"
echo "------------------------------------------------------------"

exec "${CMD[@]}"
