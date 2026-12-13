#!/usr/bin/env bash
# Builds the site's Rust engines to WebAssembly and copies them where the frontend imports them:
#   wasm/metro  -> frontend/src/wasm/metro.wasm   (Namma Metro planner)
#   wasm/search -> frontend/src/wasm/search.wasm  (search that forgives spelling, across scripts)
#   wasm/typing -> frontend/src/wasm/typing.wasm  (Telugu and Kannada typing with English letters)
#   wasm/game   -> frontend/src/wasm/game.wasm    (Padham, the daily word game)
#   wasm/journey -> frontend/src/wasm/journey.wasm (bus and train journeys across the towns)
#   wasm/photo  -> frontend/src/wasm/photo.wasm   (photos made smaller on the phone before upload)
#   wasm/nearby -> frontend/src/wasm/nearby.wasm (nearby ranking and duplicate filtering)
# Needs: rustup target add wasm32-unknown-unknown
# Also builds wasm/textkit, the same matching as a native program for the server (backend/app/textkit.py).
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
(cd "$root/wasm/fuzzy" && cargo test --quiet)
mkdir -p "$root/frontend/src/wasm"
for name in metro search typing game journey photo nearby; do
  (cd "$root/wasm/$name" && cargo test --quiet && cargo build --release --target wasm32-unknown-unknown --quiet)
  cp "$root/wasm/$name/target/wasm32-unknown-unknown/release/$name.wasm" "$root/frontend/src/wasm/$name.wasm"
done
(cd "$root/wasm/textkit" && cargo test --quiet && cargo build --release --quiet)
ls -l "$root/frontend/src/wasm" "$root/wasm/textkit/target/release/textkit"
