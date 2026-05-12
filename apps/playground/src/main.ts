/**
 * @generated-by AI: edenxpzhang
 * @generated-date 2026-05-12
 *
 * Playground entry – auto-loads /xmind-tree.json and builds the tree in one
 * batch call (`buildTree`), then layouts and renders.
 */
import { GPUMind } from '@gpu-mind/core';

const stage = document.getElementById('stage') as HTMLElement;
const status = document.getElementById('status') as HTMLElement;
const addBtn = document.getElementById('add') as HTMLButtonElement;
const renderBtn = document.getElementById('render') as HTMLButtonElement;

interface TreeItem {
  text: string;
  children?: TreeItem[];
}

interface FlatItem {
  parentIdx: number;
  text: string;
}

/** Flatten a tree into a flat array of { parentIdx, text }. */
function flattenTree(root: TreeItem): { rootText: string; items: FlatItem[] } {
  const items: FlatItem[] = [];
  // root is index 0, but its parentIdx is ignored by the engine
  items.push({ parentIdx: -1, text: root.text });

  // BFS/DFS to assign indices
  const queue: { node: TreeItem; idx: number }[] = [{ node: root, idx: 0 }];
  while (queue.length > 0) {
    const { node, idx } = queue.shift()!;
    for (const child of node.children ?? []) {
      const childIdx = items.length;
      items.push({ parentIdx: idx, text: child.text });
      queue.push({ node: child, idx: childIdx });
    }
  }
  return { rootText: root.text, items: items.slice(1) }; // drop the synthetic root entry
}

async function bootstrap(): Promise<void> {
  try {
    status.textContent = 'Loading XMind tree data…';
    const resp = await fetch('/xmind-tree.json');
    if (!resp.ok) throw new Error(`Failed to load xmind-tree.json: ${resp.status}`);
    const tree: TreeItem = await resp.json();

    status.textContent = `Loaded "${tree.text}" – initialising renderer…`;
    const mc = await GPUMind.create({
      container: stage,
      rootText: tree.text ?? 'Central Topic',
    });

    addBtn.disabled = true;
    status.textContent = 'Flattening tree…';

    const { rootText, items } = flattenTree(tree);
    status.textContent = `Building ${items.length + 1} nodes (batch)…`;

    const t0 = performance.now();
    const count = await mc.buildTree(rootText, items);
    const t1 = performance.now();

    status.textContent = `Built ${count} nodes in ${Math.round(t1 - t0)}ms – laying out…`;
    await mc.layout();

    status.textContent = 'Rendering…';
    await mc.render();

    status.textContent = `✓ Ready – ${count} nodes rendered in ${Math.round(t1 - t0)}ms`;
    addBtn.disabled = false;

    let n = 0;
    addBtn.addEventListener('click', async () => {
      const node = await mc.addChild(`Topic ${++n}`);
      status.textContent = `Last added: ${node.id}`;
      await mc.layout();
      await mc.render();
    });
    renderBtn.addEventListener('click', () => mc.render());
  } catch (e) {
    status.textContent = `error: ${(e as Error).message}`;
    console.error(e);
  }
}

void bootstrap();
