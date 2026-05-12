# GPUMind Development Setup

## Prerequisites

| Tool | Version | Why |
| --- | --- | --- |
| Node.js | ≥ 18 | TS toolchain |
| pnpm | ≥ 9 | Workspace manager |
| Rust | stable (≥ 1.78) | Core engine |
| wasm-pack | latest | Rust → WASM build |

Install Rust toolchain components:

```bash
rustup target add wasm32-unknown-unknown
cargo install wasm-pack
```

## First-time setup

```bash
pnpm install
pnpm build:wasm    # ~30s, produces packages/core/wasm/*
pnpm dev           # starts playground at http://localhost:5173
```

## Repository layout

```
crates/                 # Rust workspace
  core/                 # scene graph, node model
  layout/               # Buchheim's Walker tree layout
  geometry/             # AABB, hit-test, spatial index
  renderer/             # GPU instance buffer preparation
  wasm-bindings/        # JS-facing wasm-bindgen entry
packages/
  core/                 # @gpu-mind/core (TS + bundled wasm)
apps/
  playground/           # local development demo
```

## Useful commands

| Command | Purpose |
| --- | --- |
| `pnpm build:wasm` | Compile Rust → WASM |
| `pnpm build` | Build all packages |
| `pnpm dev` | Start playground (auto-rebuilds TS) |
| `pnpm test` | Run unit + bench tests |
| `cargo test --workspace --exclude gpu-mind-wasm` | Rust tests only |
| `cargo clippy --workspace --all-targets` | Rust lint |

## Releasing (future)

We will use Changesets once the API stabilises.
