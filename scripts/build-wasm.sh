#!/usr/bin/env bash
# Builds the Namma Metro planner (Rust) to WebAssembly and copies it where the site serves it.
# Needs: rustup target add wasm32-unknown-unknown
set -euo pipefail
cd "$(dirname "$0")/../wasm/metro"
cargo test --quiet
cargo build --release --target wasm32-unknown-unknown --quiet
mkdir -p ../../frontend/src/wasm
cp target/wasm32-unknown-unknown/release/metro.wasm ../../frontend/src/wasm/metro.wasm
ls -l ../../frontend/src/wasm/metro.wasm
