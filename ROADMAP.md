# Roadmap

| Milestone | Status | Description |
| --- | --- | --- |
| **M0** Scaffold | 🟡 In Progress | Monorepo + Rust workspace + WASM build pipeline |
| **M1** Render MVP | ⬜ | WebGPU triangle/rect via OffscreenCanvas in Worker |
| **M2** Scene & Layout | ⬜ | Slot-map scene graph + Buchheim's Walker layout |
| **M3** Interaction | ⬜ | Pan/zoom, hit-test, drag, keyboard |
| **M4** Text Editor | ⬜ | DOM overlay editing, MSDF rendering, English + CJK |
| **M5** Persistence | ⬜ | JSON / Markdown / OPML import-export |
| **M6** Collaboration | ⬜ | Yjs CRDT integration |
| **M7** Framework Adapters | ⬜ | React / Vue wrappers |
| **M8** Docs & v1.0 | ⬜ | VitePress docs, npm publish |

## Non-Goals (v1)

- ❌ WebGL2 fallback
- ❌ Rich text formatting (bold/italic/colors per character)
- ❌ Right-to-left scripts (Arabic, Hebrew)
- ❌ Complex text shaping (Indic, Thai)
