/**
 * @generated-by AI: edenxpzhang
 * @generated-date 2026-05-12
 *
 * Convert XMind content.json to a simple tree JSON for GPUMind playground.
 *
 * Usage:
 *   node scripts/convert-xmind.js <path-to-content.json> [output.json]
 *
 * Output format:
 *   { text: string, children?: [{ text, children? }] }
 */
const fs = require('fs');
const path = require('path');

function convertTopic(topic) {
  const node = { text: topic.title ?? '(无标题)' };
  const children = topic.children?.attached ?? [];
  if (children.length > 0) {
    node.children = children.map(convertTopic);
  }
  return node;
}

function main() {
  const inputPath = process.argv[2];
  const outputPath = process.argv[3] ?? inputPath.replace(/\.json$/i, '.tree.json');

  if (!inputPath) {
    console.error('Usage: node convert-xmind.js <content.json> [output.tree.json]');
    process.exit(1);
  }

  const raw = fs.readFileSync(inputPath, 'utf8');
  const sheets = JSON.parse(raw);
  const rootSheet = sheets[0];
  if (!rootSheet) throw new Error('No sheet found in content.json');

  const tree = convertTopic(rootSheet.rootTopic);

  fs.writeFileSync(outputPath, JSON.stringify(tree, null, 2), 'utf8');
  const count = countNodes(tree);
  console.log(`✓ Converted: "${tree.text}" (${count} nodes) → ${outputPath}`);
}

function countNodes(node) {
  let n = 1;
  for (const c of node.children ?? []) n += countNodes(c);
  return n;
}

main();
