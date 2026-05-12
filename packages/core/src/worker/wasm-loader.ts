/**
 * @generated-by AI: edenxpzhang
 * @generated-date 2026-05-11
 */
/**
 * Thin facade over the wasm-bindgen generated module.
 *
 * The real `init()` and `GPUMindEngine` constructor live in the wasm
 * package produced by `wasm-pack build`. To keep TypeScript happy *before*
 * the wasm package has been built we declare the surface we depend on here.
 */

export interface WasmEngine {
  rootId(): bigint;
  nodeCount(): number;
  addChild(parent: bigint, text: string): bigint;
  buildTreeFromJson(rootText: string, items: any[]): number;
  layout(): Float32Array;
  hitTest(x: number, y: number): bigint;
  selectNode(id: bigint): void;
  deselectNode(): void;
  clearSelection(): void;
  rebuildInstances(): void;
  nodeInstancesBytes(): Uint8Array;
  connectionInstancesBytes(): Uint8Array;
  nodeInstanceCount(): number;
  connectionInstanceCount(): number;
}

interface WasmModule {
  default: (input?: unknown) => Promise<unknown>;
  GPUMindEngine: new (rootText: string) => WasmEngine;
}

let cached: WasmModule | null = null;
let stubWarned = false;

async function loadModule(): Promise<WasmModule | null> {
  if (cached) return cached;
  try {
    // The path resolves at build time once `pnpm build:wasm` has produced
    // `../../wasm/gpu_mind_wasm.js` next to its `.wasm` blob.
    // @vite-ignore is necessary because the file may not exist yet during dev.
    const mod = (await import(/* @vite-ignore */ '../../wasm/gpu_mind_wasm.js')) as WasmModule;
    await mod.default();
    cached = mod;
    return mod;
  } catch (err) {
    if (!stubWarned) {
      stubWarned = true;
      // eslint-disable-next-line no-console
      console.warn(
        '[gpu-mind] WASM core not found, falling back to TS stub engine. ' +
          'Run `pnpm build:wasm` once the Rust toolchain is installed for full performance.',
        err,
      );
    }
    return null;
  }
}

export async function loadEngine(rootText: string): Promise<WasmEngine> {
  const mod = await loadModule();
  if (mod) {
    return new mod.GPUMindEngine(rootText);
  }
  const { StubEngine } = await import('./stub-engine');
  return new StubEngine(rootText);
}
