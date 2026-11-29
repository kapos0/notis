import type { MindMapData, MindMapEdge, MindMapNode, MindMapNodeColor } from '../types/vault';

export const NODE_WIDTH = 188;
export const NODE_HEIGHT = 56;

const generateId = (prefix: string): string => {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
};

export const createInitialMindMap = (title: string): MindMapData => {
  const rootId = generateId('node');
  const childAId = generateId('node');
  const childBId = generateId('node');

  return {
    version: 1,
    nodes: [
      {
        id: rootId,
        label: title || 'Ana Fikir',
        x: 120,
        y: 220,
        color: 'indigo',
        notes: 'Merkez konu',
      },
      {
        id: childAId,
        label: 'Alt Başlık 1',
        x: 410,
        y: 130,
        color: 'sky',
      },
      {
        id: childBId,
        label: 'Alt Başlık 2',
        x: 410,
        y: 310,
        color: 'emerald',
      },
    ],
    edges: [
      { id: generateId('edge'), source: rootId, target: childAId },
      { id: generateId('edge'), source: rootId, target: childBId },
    ],
    viewport: { x: 40, y: 40, zoom: 1 },
  };
};

export const parseMindMapJson = (raw: string, fallbackTitle = 'Zihin Haritası'): MindMapData => {
  try {
    const parsed = JSON.parse(raw) as Partial<MindMapData>;
    if (Array.isArray(parsed.nodes) && Array.isArray(parsed.edges)) {
      return {
        version: 1,
        nodes: parsed.nodes,
        edges: parsed.edges,
        viewport: parsed.viewport || { x: 40, y: 40, zoom: 1 },
      };
    }
  } catch {
    // Fallback below
  }
  return createInitialMindMap(fallbackTitle);
};

export const addStandaloneNode = (
  data: MindMapData,
  x: number,
  y: number,
  label = 'Yeni Düğüm',
  color: MindMapNodeColor = 'neutral'
): { data: MindMapData; newNodeId: string } => {
  const newNodeId = generateId('node');
  const node: MindMapNode = {
    id: newNodeId,
    label,
    x: Math.round(x),
    y: Math.round(y),
    color,
  };
  return {
    data: {
      ...data,
      nodes: [...data.nodes, node],
    },
    newNodeId,
  };
};

export const addChildNode = (
  data: MindMapData,
  parentId: string,
  label = 'Yeni Alt Dal'
): { data: MindMapData; newNodeId: string } => {
  const parent = data.nodes.find((n) => n.id === parentId);
  if (!parent) {
    return addStandaloneNode(data, 200, 200, label);
  }

  const existingChildren = data.edges.filter((e) => e.source === parentId);
  const offsetIndex = existingChildren.length;
  const verticalStep = 92;
  const direction = offsetIndex % 2 === 0 ? 1 : -1;
  const magnitude = Math.ceil(offsetIndex / 2);
  const targetY = parent.y + (offsetIndex === 0 ? 0 : direction * magnitude * verticalStep);
  const targetX = parent.x + 260;

  const newNodeId = generateId('node');
  const palette: MindMapNodeColor[] = ['sky', 'emerald', 'amber', 'indigo', 'rose'];
  const color: MindMapNodeColor =
    parent.color === 'indigo'
      ? palette[offsetIndex % palette.length]
      : parent.color;

  const newNode: MindMapNode = {
    id: newNodeId,
    label,
    x: Math.round(targetX),
    y: Math.round(targetY),
    color,
  };

  const newEdge: MindMapEdge = {
    id: generateId('edge'),
    source: parentId,
    target: newNodeId,
  };

  return {
    data: {
      ...data,
      nodes: [...data.nodes, newNode],
      edges: [...data.edges, newEdge],
    },
    newNodeId,
  };
};

export const addSiblingNode = (
  data: MindMapData,
  nodeId: string,
  label = 'Kardeş Düğüm'
): { data: MindMapData; newNodeId: string } => {
  const incomingEdge = data.edges.find((e) => e.target === nodeId);
  if (incomingEdge) {
    return addChildNode(data, incomingEdge.source, label);
  }
  const current = data.nodes.find((n) => n.id === nodeId);
  return addStandaloneNode(
    data,
    (current?.x ?? 120),
    (current?.y ?? 200) + 110,
    label,
    current?.color ?? 'neutral'
  );
};

export const deleteNodeAndEdges = (data: MindMapData, nodeId: string): MindMapData => {
  return {
    ...data,
    nodes: data.nodes.filter((n) => n.id !== nodeId),
    edges: data.edges.filter((e) => e.source !== nodeId && e.target !== nodeId),
  };
};

export const connectNodes = (
  data: MindMapData,
  sourceId: string,
  targetId: string
): MindMapData => {
  if (sourceId === targetId) return data;
  const exists = data.edges.some(
    (e) =>
      (e.source === sourceId && e.target === targetId) ||
      (e.source === targetId && e.target === sourceId)
  );
  if (exists) return data;
  return {
    ...data,
    edges: [...data.edges, { id: generateId('edge'), source: sourceId, target: targetId }],
  };
};

export const autoLayoutMindMap = (data: MindMapData): MindMapData => {
  if (data.nodes.length === 0) return data;

  const childrenByParent = new Map<string, string[]>();
  const incomingCount = new Map<string, number>();

  for (const node of data.nodes) {
    childrenByParent.set(node.id, []);
    incomingCount.set(node.id, 0);
  }

  for (const edge of data.edges) {
    if (childrenByParent.has(edge.source) && incomingCount.has(edge.target)) {
      childrenByParent.get(edge.source)!.push(edge.target);
      incomingCount.set(edge.target, (incomingCount.get(edge.target) || 0) + 1);
    }
  }

  const roots = data.nodes
    .filter((n) => (incomingCount.get(n.id) || 0) === 0)
    .map((n) => n.id);

  if (roots.length === 0) {
    roots.push(data.nodes[0].id);
  }

  const visited = new Set<string>();
  const positions = new Map<string, { x: number; y: number }>();

  const HORIZONTAL_GAP = 265;
  const VERTICAL_GAP = 86;

  const countLeaves = (nodeId: string, stack: Set<string>): number => {
    if (stack.has(nodeId) || visited.has(nodeId)) return 0;
    stack.add(nodeId);
    const children = (childrenByParent.get(nodeId) || []).filter(
      (cid) => !stack.has(cid) && !visited.has(cid)
    );
    if (children.length === 0) {
      stack.delete(nodeId);
      return 1;
    }
    let total = 0;
    for (const cid of children) {
      total += Math.max(1, countLeaves(cid, stack));
    }
    stack.delete(nodeId);
    return Math.max(1, total);
  };

  let currentTopY = 80;

  const layoutSubtree = (nodeId: string, depth: number, topY: number): number => {
    if (visited.has(nodeId)) return 0;
    visited.add(nodeId);

    const rawChildren = (childrenByParent.get(nodeId) || []).filter((cid) => !visited.has(cid));
    if (rawChildren.length === 0) {
      positions.set(nodeId, {
        x: 80 + depth * HORIZONTAL_GAP,
        y: Math.round(topY),
      });
      return VERTICAL_GAP;
    }

    let childTop = topY;
    const childCenters: number[] = [];

    for (const cid of rawChildren) {
      const span = layoutSubtree(cid, depth + 1, childTop);
      const childPos = positions.get(cid);
      if (childPos) {
        childCenters.push(childPos.y);
      }
      childTop += Math.max(VERTICAL_GAP, span);
    }

    const totalSpan = Math.max(VERTICAL_GAP, childTop - topY);
    const centerY =
      childCenters.length > 0
        ? (childCenters[0] + childCenters[childCenters.length - 1]) / 2
        : topY;

    positions.set(nodeId, {
      x: 80 + depth * HORIZONTAL_GAP,
      y: Math.round(centerY),
    });

    return totalSpan;
  };

  for (const rootId of roots) {
    if (visited.has(rootId)) continue;
    const leaves = countLeaves(rootId, new Set());
    const span = layoutSubtree(rootId, 0, currentTopY);
    currentTopY += Math.max(leaves * VERTICAL_GAP, span) + 48;
  }

  // Handle any unvisited cyclic islands
  for (const node of data.nodes) {
    if (!visited.has(node.id)) {
      const span = layoutSubtree(node.id, 0, currentTopY);
      currentTopY += span + 48;
    }
  }

  return {
    ...data,
    nodes: data.nodes.map((node) => {
      const pos = positions.get(node.id);
      return pos ? { ...node, x: pos.x, y: pos.y } : node;
    }),
  };
};

export const getEdgePath = (source: MindMapNode, target: MindMapNode): string => {
  const sx = source.x + NODE_WIDTH;
  const sy = source.y + NODE_HEIGHT / 2;
  const tx = target.x;
  const ty = target.y + NODE_HEIGHT / 2;

  const dx = Math.abs(tx - sx);
  const ctrlOffset = Math.max(54, dx * 0.48);

  if (tx >= sx - 20) {
    return `M ${sx} ${sy} C ${sx + ctrlOffset} ${sy}, ${tx - ctrlOffset} ${ty}, ${tx} ${ty}`;
  }

  // Backward connection (target is to the left of source)
  const scx = source.x + NODE_WIDTH / 2;
  const tcx = target.x + NODE_WIDTH / 2;
  return `M ${scx} ${sy} C ${scx} ${sy + (ty > sy ? 80 : -80)}, ${tcx} ${ty + (ty > sy ? -80 : 80)}, ${tcx} ${ty}`;
};

export const mindMapToMarkdown = (title: string, data: MindMapData): string => {
  const lines: string[] = [`# ${title}`, ''];
  const childrenByParent = new Map<string, string[]>();
  const incomingCount = new Map<string, number>();
  const nodeMap = new Map<string, MindMapNode>();

  for (const n of data.nodes) {
    nodeMap.set(n.id, n);
    childrenByParent.set(n.id, []);
    incomingCount.set(n.id, 0);
  }

  for (const e of data.edges) {
    if (childrenByParent.has(e.source) && incomingCount.has(e.target)) {
      childrenByParent.get(e.source)!.push(e.target);
      incomingCount.set(e.target, (incomingCount.get(e.target) || 0) + 1);
    }
  }

  const roots = data.nodes.filter((n) => (incomingCount.get(n.id) || 0) === 0);
  if (roots.length === 0 && data.nodes.length > 0) {
    roots.push(data.nodes[0]);
  }

  const visited = new Set<string>();

  const walk = (nodeId: string, depth: number) => {
    if (visited.has(nodeId)) return;
    visited.add(nodeId);
    const node = nodeMap.get(nodeId);
    if (!node) return;

    const noteSuffix = node.notePath
      ? ` — [[${node.notePath.replace(/\.md$/i, '')}]]`
      : '';
    const extraNote = node.notes ? ` *(${node.notes})*` : '';

    if (depth === 0) {
      lines.push(`## ${node.label}${noteSuffix}`);
      if (node.notes) {
        lines.push('', node.notes);
      }
      lines.push('');
    } else {
      const indent = '  '.repeat(depth - 1);
      lines.push(`${indent}- ${node.label}${noteSuffix}${extraNote}`);
    }

    const children = childrenByParent.get(nodeId) || [];
    for (const cid of children) {
      walk(cid, depth + 1);
    }
  };

  for (const root of roots) {
    walk(root.id, 0);
    lines.push('');
  }

  for (const n of data.nodes) {
    if (!visited.has(n.id)) {
      walk(n.id, 1);
    }
  }

  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
};

export const markdownToMindMap = (title: string, markdown: string): MindMapData => {
  const rootId = generateId('node');
  const nodes: MindMapNode[] = [
    {
      id: rootId,
      label: title || 'Not Özeti',
      x: 80,
      y: 200,
      color: 'indigo',
    },
  ];
  const edges: MindMapEdge[] = [];

  const lines = markdown.split(/\r?\n/);
  let currentHeadingId = rootId;
  let lastLevel2Id = rootId;
  const palette: MindMapNodeColor[] = ['sky', 'emerald', 'amber', 'rose'];
  let headingIdx = 0;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const hMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (hMatch) {
      const level = hMatch[1].length;
      const text = hMatch[2].replace(/\[\[([^[\]|]+)(?:\|[^[\]]+)?\]\]/g, '$1').trim();
      if (!text || text.toLowerCase() === title.toLowerCase()) continue;

      const nodeId = generateId('node');
      const parentId = level === 3 ? lastLevel2Id : rootId;
      nodes.push({
        id: nodeId,
        label: text.slice(0, 60),
        x: 340,
        y: 120,
        color: palette[headingIdx % palette.length],
      });
      edges.push({ id: generateId('edge'), source: parentId, target: nodeId });
      currentHeadingId = nodeId;
      if (level <= 2) {
        lastLevel2Id = nodeId;
      }
      headingIdx++;
      continue;
    }

    const bMatch = rawLine.match(/^(\s*)[-*+]\s+(?:\[[ xX]\]\s+)?(.+)$/);
    if (bMatch && nodes.length < 36) {
      const text = bMatch[2].replace(/\[\[([^[\]|]+)(?:\|[^[\]]+)?\]\]/g, '$1').trim();
      if (!text) continue;
      const nodeId = generateId('node');
      nodes.push({
        id: nodeId,
        label: text.slice(0, 60),
        x: 600,
        y: 120,
        color: 'neutral',
      });
      edges.push({ id: generateId('edge'), source: currentHeadingId, target: nodeId });
    }
  }

  return autoLayoutMindMap({
    version: 1,
    nodes,
    edges,
    viewport: { x: 40, y: 40, zoom: 1 },
  });
};
