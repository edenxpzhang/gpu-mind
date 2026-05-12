# GPUMind

> The world's fastest mind mapping tool powered by **WebGPU + Rust + WebAssembly**.
> Inspired by Figma's rendering architecture. Targets **60 FPS at 100k nodes**.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![npm](https://img.shields.io/badge/npm-pending-red.svg)]()

## ✨ Features

- 🚀 **WebGPU** rendering pipeline, no fallback. Modern browsers only.
- 🦀 **Rust + WASM** core for layout, hit-test, and scene graph.
- 🧵 **Off-main-thread** via OffscreenCanvas + Web Worker.
- 📦 **Framework-agnostic** TypeScript SDK (with optional React/Vue wrappers).
- ⚡ Targets **60 FPS** rendering up to 100,000 nodes.
- 📝 First-class English + CJK text rendering via runtime MSDF + LRU atlas.

## 🚧 Status

**Pre-alpha. Active development.** Not ready for production.

Roadmap milestones: see [ROADMAP.md](./ROADMAP.md).

## 🌐 Browser Requirements (v1)

| Feature | Minimum |
| --- | --- |
| WebGPU | Chrome / Edge **113+** · Safari **17.4+** · Firefox **121+** (with flag) |
| OffscreenCanvas | Chrome **69+** · Firefox **105+** · Safari **16.4+** |
| WebAssembly | All evergreen browsers |
| SharedArrayBuffer (optional) | Requires COOP/COEP headers |

> ⚠️ This project does **not** ship a WebGL2 fallback. If your target users
> use older browsers, this library is not for you.

## 🏗 Architecture

```
┌─────────────────────────────────────┐
│      Main Thread (UI)               │
│   public SDK · DOM events           │
└──────────────┬──────────────────────┘
               │ postMessage / SAB
┌──────────────▼──────────────────────┐
│      Web Worker                     │
│   ┌───────────────────────────────┐ │
│   │  WASM Core (Rust)             │ │
│   │  scene · layout · hit-test    │ │
│   └───────────┬───────────────────┘ │
│   ┌───────────▼───────────────────┐ │
│   │  WebGPU Renderer              │ │
│   │  via OffscreenCanvas          │ │
│   └───────────────────────────────┘ │
└─────────────────────────────────────┘
```

## 📦 Packages

| Package | Description |
| --- | --- |
| `@gpu-mind/core` | Core SDK + WASM bindings |
| `@gpu-mind/react` | React wrapper (planned) |
| `@gpu-mind/vue` | Vue wrapper (planned) |
| `@gpu-mind/exporters` | Markdown / OPML / JSON I/O (planned) |

## 🛠 Development

```bash
# Prerequisites: Node 18+, pnpm 9+, Rust 1.78+, wasm-pack
pnpm install
pnpm build:wasm   # Build Rust → WASM
pnpm dev          # Run playground demo
```

## 📜 License

MIT © edenxpzhang
