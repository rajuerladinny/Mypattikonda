#!/usr/bin/env bash
# Builds the site's Rust engines to WebAssembly and copies them where the frontend imports them:
#   wasm/metro  -> frontend/src/wasm/metro.wasm   (Namma Metro planner)
#   wasm/search -> frontend/src/wasm/search.wasm  (search that forgives spelling, across scripts)
#   wasm/typing -> frontend/src/wasm/typing.wasm  (Telugu and Kannada typing with English letters)
# Both use wasm/fuzzy (shared text matching). Needs: rustup target add wasm32-unknown-unknown
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
(cd "$root/wasm/fuzzy" && cargo test --quiet)
mkdir -p "$root/frontend/src/wasm"
for name in metro search typing; do
  (cd "$root/wasm/$name" && cargo test --quiet && cargo build --release --target wasm32-unknown-unknown --quiet)
  cp "$root/wasm/$name/target/wasm32-unknown-unknown/release/$name.wasm" "$root/frontend/src/wasm/$name.wasm"
done
ls -l "$root/frontend/src/wasm"
