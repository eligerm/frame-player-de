#!/bin/sh
# Optional contained developer toolchain; otherwise use installed build tools.
LAB_ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
TOOLS_ROOT="$LAB_ROOT/.tooling"
if [ -d "$TOOLS_ROOT/rustup" ]; then
  export RUSTUP_HOME="$TOOLS_ROOT/rustup"
  export CARGO_HOME="$TOOLS_ROOT/cargo"
fi
export PATH="$TOOLS_ROOT/cargo/bin:$TOOLS_ROOT/bun-darwin-aarch64:/opt/homebrew/bin:$PATH"
CODEX_NODE_DIR="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin"
if [ -x "$CODEX_NODE_DIR/node" ]; then export PATH="$CODEX_NODE_DIR:$PATH"; fi
export FFMPEG_DIR="${FFMPEG_DIR:-/opt/homebrew/opt/ffmpeg}"
export LIBCLANG_PATH="${LIBCLANG_PATH:-/Library/Developer/CommandLineTools/usr/lib}"
