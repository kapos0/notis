import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addChildNode,
  addSiblingNode,
  autoLayoutMindMap,
  connectNodes,
  createInitialMindMap,
  deleteNodeAndEdges,
  getEdgePath,
  markdownToMindMap,
  mindMapToMarkdown,
} from './mindMapUtils';

test('createInitialMindMap creates 3 connected nodes', () => {
  const map = createInitialMindMap('Proje');
  assert.equal(map.nodes.length, 3);
  assert.equal(map.edges.length, 2);
  assert.equal(map.nodes[0].label, 'Proje');
});

test('addChildNode and deleteNodeAndEdges maintain graph integrity', () => {
  const map = createInitialMindMap('Kök');
  const rootId = map.nodes[0].id;
  const { data: withChild, newNodeId } = addChildNode(map, rootId, 'Yeni Fikir');
  assert.equal(withChild.nodes.length, 4);
  assert.equal(withChild.edges.length, 3);

  const afterDelete = deleteNodeAndEdges(withChild, newNodeId);
  assert.equal(afterDelete.nodes.length, 3);
  assert.equal(afterDelete.edges.length, 2);
});

test('addSiblingNode attaches sibling to same parent', () => {
  const map = createInitialMindMap('Kök');
  const firstChildId = map.nodes[1].id;
  const { data: withSibling, newNodeId } = addSiblingNode(map, firstChildId, 'Kardeş');
  assert.equal(withSibling.nodes.length, 4);
  const edge = withSibling.edges.find((e) => e.target === newNodeId);
  assert.equal(edge?.source, map.nodes[0].id);
});

test('connectNodes prevents self-loops and duplicate edges', () => {
  const map = createInitialMindMap('Kök');
  const a = map.nodes[0].id;
  const b = map.nodes[1].id;
  const c = map.nodes[2].id;

  assert.equal(connectNodes(map, a, a).edges.length, 2);
  assert.equal(connectNodes(map, a, b).edges.length, 2);
  assert.equal(connectNodes(map, b, c).edges.length, 3);
});

test('autoLayoutMindMap assigns distinct non-NaN coordinates', () => {
  const map = createInitialMindMap('Kök');
  const laidOut = autoLayoutMindMap(map);
  for (const node of laidOut.nodes) {
    assert.ok(Number.isFinite(node.x));
    assert.ok(Number.isFinite(node.y));
  }
  const children = laidOut.nodes.slice(1);
  assert.notEqual(children[0].y, children[1].y);
});

test('mindMapToMarkdown and markdownToMindMap round-trip structure', () => {
  const map = createInitialMindMap('Mimari');
  const md = mindMapToMarkdown('Mimari', map);
  assert.match(md, /^# Mimari/m);
  assert.match(md, /- Alt Başlık 1/);

  const regenerated = markdownToMindMap('Mimari', md);
  assert.ok(regenerated.nodes.length >= 3);
  assert.ok(regenerated.edges.length >= 2);
});

test('getEdgePath produces valid SVG cubic bezier path', () => {
  const map = createInitialMindMap('Kök');
  const d = getEdgePath(map.nodes[0], map.nodes[1]);
  assert.match(d, /^M \d+/);
  assert.match(d, /C /);
});
