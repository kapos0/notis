import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  Download,
  ExternalLink,
  FileText,
  GitBranchPlus,
  LayoutGrid,
  Link2,
  Maximize2,
  Minus,
  Plus,
  Trash2,
} from 'lucide-react';
import type {
  MindMapData,
  MindMapNode,
  MindMapNodeColor,
  VaultItem,
} from '../types/vault';
import {
  NODE_HEIGHT,
  NODE_WIDTH,
  addChildNode,
  addSiblingNode,
  addStandaloneNode,
  autoLayoutMindMap,
  connectNodes,
  deleteNodeAndEdges,
  getEdgePath,
  parseMindMapJson,
} from '../utils/mindMapUtils';
import { downloadFileLocally } from '../utils/vaultStorage';

interface MindMapWorkspaceProps {
  fileName: string;
  content: string;
  vaultMarkdownFiles: VaultItem[];
  onChangeContent: (nextJson: string) => void;
  onOpenNotePath: (notePath: string) => void;
  onExportToMarkdown: (data: MindMapData) => void;
}

const COLOR_STYLES: Record<
  MindMapNodeColor,
  { card: string; swatch: string; label: string }
> = {
  neutral: {
    card: 'border-zinc-300 bg-white text-zinc-900 dark:border-zinc-700 dark:bg-[#1E2025] dark:text-zinc-100',
    swatch: 'bg-zinc-400',
    label: 'Nötr',
  },
  indigo: {
    card: 'border-indigo-400/70 bg-indigo-50/90 text-indigo-950 dark:border-indigo-500/60 dark:bg-[#222338] dark:text-indigo-100',
    swatch: 'bg-indigo-500',
    label: 'İndigo',
  },
  sky: {
    card: 'border-sky-400/70 bg-sky-50/90 text-sky-950 dark:border-sky-500/60 dark:bg-[#1B2836] dark:text-sky-100',
    swatch: 'bg-sky-500',
    label: 'Gökyüzü',
  },
  emerald: {
    card: 'border-emerald-400/70 bg-emerald-50/90 text-emerald-950 dark:border-emerald-500/60 dark:bg-[#1A2B26] dark:text-emerald-100',
    swatch: 'bg-emerald-500',
    label: 'Zümrüt',
  },
  amber: {
    card: 'border-amber-400/70 bg-amber-50/90 text-amber-950 dark:border-amber-500/60 dark:bg-[#2E261A] dark:text-amber-100',
    swatch: 'bg-amber-500',
    label: 'Kehribar',
  },
  rose: {
    card: 'border-rose-400/70 bg-rose-50/90 text-rose-950 dark:border-rose-500/60 dark:bg-[#2F1D24] dark:text-rose-100',
    swatch: 'bg-rose-500',
    label: 'Gül',
  },
};

const COLOR_KEYS = Object.keys(COLOR_STYLES) as MindMapNodeColor[];

export const MindMapWorkspace: React.FC<MindMapWorkspaceProps> = React.memo(({
  fileName,
  content,
  vaultMarkdownFiles,
  onChangeContent,
  onOpenNotePath,
  onExportToMarkdown,
}) => {
  const data = useMemo(() => parseMindMapJson(content, fileName), [content, fileName]);

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    data.nodes[0]?.id ?? null
  );
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [connectMode, setConnectMode] = useState(false);
  const [connectSourceId, setConnectSourceId] = useState<string | null>(null);

  const [viewport, setViewport] = useState(
    data.viewport || { x: 40, y: 40, zoom: 1 }
  );
  const [draggingNodePos, setDraggingNodePos] = useState<{
    id: string;
    x: number;
    y: number;
  } | null>(null);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<
    | {
        kind: 'node';
        nodeId: string;
        startX: number;
        startY: number;
        origX: number;
        origY: number;
        hasMoved: boolean;
      }
    | {
        kind: 'pan';
        startX: number;
        startY: number;
        origPanX: number;
        origPanY: number;
      }
    | null
  >(null);
  const draggingPosRef = useRef<{ id: string; x: number; y: number } | null>(null);

  const commitData = useCallback(
    (next: MindMapData) => {
      onChangeContent(
        JSON.stringify(
          {
            ...next,
            viewport,
          },
          null,
          2
        )
      );
    },
    [onChangeContent, viewport]
  );

  const dataRef = useRef(data);
  dataRef.current = data;
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;
  const commitDataRef = useRef(commitData);
  commitDataRef.current = commitData;

  // Sync selection if nodes change
  useEffect(() => {
    if (selectedNodeId && !data.nodes.some((n) => n.id === selectedNodeId)) {
      setSelectedNodeId(data.nodes[0]?.id ?? null);
    }
  }, [data.nodes, selectedNodeId]);

  const displayNodes = useMemo(() => {
    if (!draggingNodePos) return data.nodes;
    return data.nodes.map((n) =>
      n.id === draggingNodePos.id
        ? { ...n, x: draggingNodePos.x, y: draggingNodePos.y }
        : n
    );
  }, [data.nodes, draggingNodePos]);

  const selectedNode = useMemo(
    () => displayNodes.find((n) => n.id === selectedNodeId) ?? null,
    [displayNodes, selectedNodeId]
  );

  const nodeMap = useMemo(() => {
    const map = new Map<string, MindMapNode>();
    displayNodes.forEach((n) => map.set(n.id, n));
    return map;
  }, [displayNodes]);

  const handleAddStandalone = useCallback(() => {
    const rect = canvasRef.current?.getBoundingClientRect();
    const cx = rect ? (rect.width / 2 - viewport.x) / viewport.zoom - NODE_WIDTH / 2 : 240;
    const cy = rect ? (rect.height / 2 - viewport.y) / viewport.zoom - NODE_HEIGHT / 2 : 220;
    const { data: next, newNodeId } = addStandaloneNode(data, cx, cy, 'Yeni Düğüm');
    commitData(next);
    setSelectedNodeId(newNodeId);
    setSelectedEdgeId(null);
  }, [commitData, data, viewport.x, viewport.y, viewport.zoom]);

  const handleAddChild = useCallback(() => {
    const parentId = selectedNodeId || data.nodes[0]?.id;
    if (!parentId) {
      handleAddStandalone();
      return;
    }
    const { data: next, newNodeId } = addChildNode(data, parentId, 'Yeni Alt Dal');
    commitData(next);
    setSelectedNodeId(newNodeId);
    setSelectedEdgeId(null);
    setEditingNodeId(newNodeId);
    setEditingText('Yeni Alt Dal');
  }, [commitData, data, handleAddStandalone, selectedNodeId]);

  const handleAddSibling = useCallback(() => {
    if (!selectedNodeId) return;
    const { data: next, newNodeId } = addSiblingNode(data, selectedNodeId, 'Yeni Dal');
    commitData(next);
    setSelectedNodeId(newNodeId);
    setSelectedEdgeId(null);
    setEditingNodeId(newNodeId);
    setEditingText('Yeni Dal');
  }, [commitData, data, selectedNodeId]);

  const handleDeleteSelected = useCallback(() => {
    if (selectedEdgeId) {
      commitData({
        ...data,
        edges: data.edges.filter((e) => e.id !== selectedEdgeId),
      });
      setSelectedEdgeId(null);
      return;
    }
    if (selectedNodeId) {
      const next = deleteNodeAndEdges(data, selectedNodeId);
      commitData(next);
      setSelectedNodeId(next.nodes[0]?.id ?? null);
    }
  }, [commitData, data, selectedEdgeId, selectedNodeId]);

  const handleAutoLayout = () => {
    const laid = autoLayoutMindMap(data);
    commitData(laid);
    setViewport({ x: 48, y: 48, zoom: 1 });
  };

  const handleCenterView = () => {
    if (data.nodes.length === 0 || !canvasRef.current) {
      setViewport({ x: 40, y: 40, zoom: 1 });
      return;
    }
    const rect = canvasRef.current.getBoundingClientRect();
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const n of data.nodes) {
      minX = Math.min(minX, n.x);
      maxX = Math.max(maxX, n.x + NODE_WIDTH);
      minY = Math.min(minY, n.y);
      maxY = Math.max(maxY, n.y + NODE_HEIGHT);
    }
    const graphW = maxX - minX;
    const graphH = maxY - minY;
    const zoom = Math.min(
      1.1,
      Math.max(0.55, Math.min((rect.width - 120) / Math.max(graphW, 1), (rect.height - 120) / Math.max(graphH, 1)))
    );
    const panX = rect.width / 2 - ((minX + maxX) / 2) * zoom;
    const panY = rect.height / 2 - ((minY + maxY) / 2) * zoom;
    setViewport({ x: Math.round(panX), y: Math.round(panY), zoom: Number(zoom.toFixed(2)) });
  };

  // Global keyboard shortcuts when canvas has focus / not editing input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const activeTag = (document.activeElement as HTMLElement | null)?.tagName;
      if (
        activeTag === 'INPUT' ||
        activeTag === 'TEXTAREA' ||
        activeTag === 'SELECT' ||
        editingNodeId
      ) {
        return;
      }

      if (e.key === 'Tab' && selectedNodeId) {
        e.preventDefault();
        handleAddChild();
      } else if (e.key === 'Enter' && selectedNodeId) {
        e.preventDefault();
        handleAddSibling();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && (selectedNodeId || selectedEdgeId)) {
        e.preventDefault();
        handleDeleteSelected();
      } else if (e.key === 'Escape') {
        setConnectMode(false);
        setConnectSourceId(null);
        setSelectedEdgeId(null);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    editingNodeId,
    handleAddChild,
    handleAddSibling,
    handleDeleteSelected,
    selectedEdgeId,
    selectedNodeId,
  ]);

  // Smooth pointer drag & pan (registered once; commits node coordinates on pointerup)
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const drag = dragStateRef.current;
      if (!drag) return;

      if (drag.kind === 'pan') {
        const dx = e.clientX - drag.startX;
        const dy = e.clientY - drag.startY;
        setViewport((prev) => ({
          ...prev,
          x: Math.round(drag.origPanX + dx),
          y: Math.round(drag.origPanY + dy),
        }));
      } else if (drag.kind === 'node') {
        const zoom = viewportRef.current.zoom || 1;
        const dx = (e.clientX - drag.startX) / zoom;
        const dy = (e.clientY - drag.startY) / zoom;
        if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
          drag.hasMoved = true;
        }
        const nextPos = {
          id: drag.nodeId,
          x: Math.round(drag.origX + dx),
          y: Math.round(drag.origY + dy),
        };
        draggingPosRef.current = nextPos;
        setDraggingNodePos(nextPos);
      }
    };

    const handlePointerUp = () => {
      const drag = dragStateRef.current;
      const finalPos = draggingPosRef.current;
      dragStateRef.current = null;
      draggingPosRef.current = null;

      if (drag?.kind === 'node' && drag.hasMoved && finalPos) {
        const latestData = dataRef.current;
        commitDataRef.current({
          ...latestData,
          nodes: latestData.nodes.map((n) =>
            n.id === finalPos.id ? { ...n, x: finalPos.x, y: finalPos.y } : n
          ),
        });
      }
      setDraggingNodePos(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, []);

  const handleNodeClick = (node: MindMapNode, e: React.MouseEvent) => {
    e.stopPropagation();
    if (connectMode) {
      if (!connectSourceId) {
        setConnectSourceId(node.id);
        setSelectedNodeId(node.id);
      } else if (connectSourceId === node.id) {
        setConnectSourceId(null);
      } else {
        const next = connectNodes(data, connectSourceId, node.id);
        commitData(next);
        setConnectSourceId(null);
        setConnectMode(false);
        setSelectedNodeId(node.id);
      }
      return;
    }
    setSelectedNodeId(node.id);
    setSelectedEdgeId(null);
  };

  const commitInlineLabel = () => {
    if (!editingNodeId) return;
    const trimmed = editingText.trim() || 'Düğüm';
    const next = {
      ...data,
      nodes: data.nodes.map((n) =>
        n.id === editingNodeId ? { ...n, label: trimmed } : n
      ),
    };
    commitData(next);
    setEditingNodeId(null);
  };

  const updateSelectedNode = (patch: Partial<MindMapNode>) => {
    if (!selectedNodeId) return;
    commitData({
      ...data,
      nodes: data.nodes.map((n) => (n.id === selectedNodeId ? { ...n, ...patch } : n)),
    });
  };

  return (
    <div className="relative flex h-full flex-col overflow-hidden bg-[#F4F5F7] dark:bg-[#111215]">
      {/* Mind Map Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-[#FAFAFB] px-3.5 py-1.5 dark:border-zinc-800/90 dark:bg-[#16171A]">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleAddStandalone}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-indigo-500 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Düğüm Ekle</span>
          </button>
          <button
            type="button"
            onClick={handleAddChild}
            disabled={!selectedNodeId && data.nodes.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-800 dark:bg-[#1E2025] dark:text-zinc-200 dark:hover:bg-[#272A31] whitespace-nowrap"
          >
            <GitBranchPlus className="h-3.5 w-3.5" />
            <span>Alt Dal (Tab)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setConnectMode((prev) => !prev);
              setConnectSourceId(null);
            }}
            aria-pressed={connectMode}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
              connectMode
                ? 'border-indigo-500 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-[#1E2025] dark:text-zinc-200 dark:hover:bg-[#272A31]'
            }`}
          >
            <Link2 className="h-3.5 w-3.5" />
            <span>{connectMode ? (connectSourceId ? 'Hedef Seçin...' : 'Kaynak Seçin...') : 'Bağla'}</span>
          </button>
          <button
            type="button"
            onClick={handleAutoLayout}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:bg-[#1E2025] dark:text-zinc-200 dark:hover:bg-[#272A31] whitespace-nowrap"
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            <span>Otomatik Düzenle</span>
          </button>
          <button
            type="button"
            onClick={handleCenterView}
            aria-label="Haritayı merkeze al"
            title="Merkeze Al"
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:bg-[#1E2025] dark:text-zinc-200 dark:hover:bg-[#272A31] whitespace-nowrap"
          >
            <Crosshair className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Zoom Controls */}
          <div className="flex items-center rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#1E2025]">
            <button
              type="button"
              onClick={() =>
                setViewport((v) => ({ ...v, zoom: Math.max(0.4, Number((v.zoom - 0.1).toFixed(2))) }))
              }
              aria-label="Uzaklaştır"
              className="p-1 text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span className="px-1.5 text-[11px] font-medium tabular-nums text-zinc-600 dark:text-zinc-300">
              {Math.round(viewport.zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() =>
                setViewport((v) => ({ ...v, zoom: Math.min(1.8, Number((v.zoom + 0.1).toFixed(2))) }))
              }
              aria-label="Yakınlaştır"
              className="p-1 text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => onExportToMarkdown(data)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 transition-colors hover:border-indigo-500/50 hover:text-indigo-600 dark:border-zinc-800 dark:bg-[#1E2025] dark:text-zinc-200 dark:hover:border-indigo-400/50 dark:hover:text-indigo-300 whitespace-nowrap"
          >
            <FileText className="h-3.5 w-3.5 text-indigo-500" />
            <span>Markdown&apos;a Aktar</span>
          </button>

          <button
            type="button"
            onClick={() =>
              downloadFileLocally(`${fileName}.mindmap.json`, JSON.stringify(data, null, 2))
            }
            aria-label="Zihin haritasını indir"
            title=".mindmap.json İndir"
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1 text-xs font-medium text-zinc-600 hover:text-zinc-900 dark:border-zinc-800 dark:bg-[#1E2025] dark:text-zinc-300 dark:hover:text-white"
          >
            <Download className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Infinite Pan & Zoom Canvas */}
      <div
        ref={canvasRef}
        data-testid="mindmap-canvas"
        onPointerDown={(e) => {
          if (e.target === e.currentTarget || (e.target as HTMLElement).dataset.canvasBg === 'true') {
            setSelectedNodeId(null);
            setSelectedEdgeId(null);
            dragStateRef.current = {
              kind: 'pan',
              startX: e.clientX,
              startY: e.clientY,
              origPanX: viewport.x,
              origPanY: viewport.y,
            };
          }
        }}
        onDoubleClick={(e) => {
          if (e.target !== e.currentTarget && (e.target as HTMLElement).dataset.canvasBg !== 'true') {
            return;
          }
          const rect = canvasRef.current?.getBoundingClientRect();
          if (!rect) return;
          const x = (e.clientX - rect.left - viewport.x) / viewport.zoom - NODE_WIDTH / 2;
          const y = (e.clientY - rect.top - viewport.y) / viewport.zoom - NODE_HEIGHT / 2;
          const { data: next, newNodeId } = addStandaloneNode(data, x, y, 'Yeni Fikir');
          commitData(next);
          setSelectedNodeId(newNodeId);
          setEditingNodeId(newNodeId);
          setEditingText('Yeni Fikir');
        }}
        onWheel={(e) => {
          if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) > 0) {
            const delta = e.deltaY < 0 ? 0.06 : -0.06;
            setViewport((v) => ({
              ...v,
              zoom: Math.min(1.8, Math.max(0.4, Number((v.zoom + delta).toFixed(2)))),
            }));
          }
        }}
        style={{
          backgroundImage:
            'radial-gradient(circle, rgba(130, 134, 148, 0.24) 1px, transparent 1px)',
          backgroundSize: `${Math.round(22 * viewport.zoom)}px ${Math.round(
            22 * viewport.zoom
          )}px`,
          backgroundPosition: `${viewport.x}px ${viewport.y}px`,
        }}
        className="relative flex-1 cursor-grab overflow-hidden select-none active:cursor-grabbing"
      >
        <div
          data-canvas-bg="true"
          style={{
            transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
            transformOrigin: '0 0',
          }}
          className="absolute inset-0"
        >
          {/* SVG Connections */}
          <svg
            width="4000"
            height="4000"
            className="pointer-events-none absolute left-0 top-0 overflow-visible"
          >
            {data.edges.map((edge) => {
              const source = nodeMap.get(edge.source);
              const target = nodeMap.get(edge.target);
              if (!source || !target) return null;
              const d = getEdgePath(source, target);
              const isSelected = selectedEdgeId === edge.id;
              return (
                <g key={edge.id} className="pointer-events-auto cursor-pointer">
                  <path
                    d={d}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={14}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedEdgeId(edge.id);
                      setSelectedNodeId(null);
                    }}
                  />
                  <path
                    d={d}
                    fill="none"
                    stroke={isSelected ? '#6366F1' : 'rgba(130, 136, 154, 0.55)'}
                    strokeWidth={isSelected ? 2.6 : 1.8}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedEdgeId(edge.id);
                      setSelectedNodeId(null);
                    }}
                  />
                </g>
              );
            })}
          </svg>

          {/* Interactive Nodes */}
          {displayNodes.map((node) => {
            const isSelected = selectedNodeId === node.id;
            const isConnectSource = connectSourceId === node.id;
            const isEditing = editingNodeId === node.id;
            const style = COLOR_STYLES[node.color] || COLOR_STYLES.neutral;

            return (
              <div
                key={node.id}
                data-testid={`mindmap-node-${node.id}`}
                style={{
                  left: node.x,
                  top: node.y,
                  width: NODE_WIDTH,
                  minHeight: NODE_HEIGHT,
                }}
                onPointerDown={(e) => {
                  if (isEditing) return;
                  if ((e.target as HTMLElement).closest('button, input')) return;
                  e.stopPropagation();
                  dragStateRef.current = {
                    kind: 'node',
                    nodeId: node.id,
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: node.x,
                    origY: node.y,
                    hasMoved: false,
                  };
                }}
                onClick={(e) => handleNodeClick(node, e)}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  setEditingNodeId(node.id);
                  setEditingText(node.label);
                }}
                className={`group absolute flex flex-col justify-center rounded-xl border px-3 py-2 shadow-sm transition-shadow ${
                  style.card
                } ${
                  isSelected
                    ? 'ring-2 ring-indigo-500 ring-offset-2 ring-offset-[#F4F5F7] dark:ring-offset-[#111215]'
                    : 'hover:shadow-md'
                } ${isConnectSource ? 'ring-2 ring-amber-500' : ''}`}
              >
                {isEditing ? (
                  <input
                    type="text"
                    autoFocus
                    aria-label="Düğüm başlığını düzenle"
                    value={editingText}
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) => setEditingText(e.target.value)}
                    onBlur={commitInlineLabel}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitInlineLabel();
                      if (e.key === 'Escape') setEditingNodeId(null);
                    }}
                    className="w-full rounded bg-white/90 px-1.5 py-0.5 text-xs font-semibold text-zinc-900 outline-none dark:bg-black/40 dark:text-white"
                  />
                ) : (
                  <div className="flex items-start justify-between gap-1.5">
                    <span className="text-[13px] font-semibold leading-snug break-words">
                      {node.label}
                    </span>
                    {node.notePath && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenNotePath(node.notePath!);
                        }}
                        aria-label={`${node.label} bağlı notunu aç`}
                        title={`Bağlı notu aç: ${node.notePath}`}
                        className="mt-0.5 shrink-0 rounded p-0.5 text-indigo-600 hover:bg-indigo-500/15 dark:text-indigo-300"
                      >
                        <ExternalLink className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                )}

                {node.notes && !isEditing && (
                  <p className="mt-0.5 line-clamp-1 text-[11px] opacity-70">{node.notes}</p>
                )}

                {/* Quick Add Child Port on Right Edge */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    const { data: next, newNodeId } = addChildNode(
                      data,
                      node.id,
                      'Yeni Alt Dal'
                    );
                    commitData(next);
                    setSelectedNodeId(newNodeId);
                    setEditingNodeId(newNodeId);
                    setEditingText('Yeni Alt Dal');
                  }}
                  aria-label={`${node.label} altına dal ekle`}
                  title="Alt dal ekle"
                  className="absolute -right-2.5 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full border border-zinc-300 bg-white text-zinc-600 opacity-0 shadow-xs transition-opacity group-hover:opacity-100 hover:border-indigo-500 hover:text-indigo-600 dark:border-zinc-600 dark:bg-[#23252C] dark:text-zinc-300"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>
            );
          })}
        </div>

        {/* Bottom-Left Helpful Shortcut Hint */}
        <div className="pointer-events-none absolute bottom-3 left-3 rounded-lg border border-zinc-200/80 bg-white/85 px-2.5 py-1 text-[11px] text-zinc-500 backdrop-blur-xs dark:border-zinc-800 dark:bg-[#18191C]/85 dark:text-zinc-400">
          Çift tıkla: Düğüm ekle/düzenle · Tab: Alt dal · Enter: Kardeş dal · Delete: Sil
        </div>

        {/* Selected Edge Delete Bar */}
        {selectedEdgeId && (
          <div className="absolute bottom-3 right-3 flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-zinc-800 dark:bg-[#1B1C20]">
            <span className="text-zinc-600 dark:text-zinc-300">Bağlantı seçildi</span>
            <button
              type="button"
              onClick={handleDeleteSelected}
              className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2 py-1 font-medium text-white hover:bg-rose-500"
            >
              <Trash2 className="h-3 w-3" />
              Bağlantıyı Sil
            </button>
          </div>
        )}

        {/* Selected Node Floating Inspector */}
        {selectedNode && (
          <div
            aria-label="Seçili Düğüm Özellikleri"
            className="absolute bottom-3 right-3 z-20 w-72 rounded-xl border border-zinc-200 bg-white/95 p-3.5 shadow-xl backdrop-blur-xs dark:border-zinc-800 dark:bg-[#1A1B20]/95"
          >
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                Düğüm Ayarları
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleAddChild}
                  aria-label="Seçili düğüme alt dal ekle"
                  title="Alt Dal Ekle"
                  className="rounded p-1 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-white/10 dark:hover:text-white"
                >
                  <GitBranchPlus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleDeleteSelected}
                  aria-label="Seçili düğümü sil"
                  title="Düğümü Sil"
                  className="rounded p-1 text-zinc-500 hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              <div>
                <label
                  htmlFor="node-label-input"
                  className="mb-1 block text-[11px] font-medium text-zinc-500 dark:text-zinc-400"
                >
                  Başlık
                </label>
                <input
                  id="node-label-input"
                  type="text"
                  value={selectedNode.label}
                  onChange={(e) => updateSelectedNode({ label: e.target.value })}
                  className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-[#121317] dark:text-zinc-100"
                />
              </div>

              <div>
                <label
                  htmlFor="node-notes-input"
                  className="mb-1 block text-[11px] font-medium text-zinc-500 dark:text-zinc-400"
                >
                  Kısa Açıklama
                </label>
                <input
                  id="node-notes-input"
                  type="text"
                  value={selectedNode.notes || ''}
                  placeholder="Opsiyonel not..."
                  onChange={(e) => updateSelectedNode({ notes: e.target.value })}
                  className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-[#121317] dark:text-zinc-100"
                />
              </div>

              <div>
                <span className="mb-1 block text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Renk
                </span>
                <div className="flex items-center gap-1.5">
                  {COLOR_KEYS.map((colorKey) => (
                    <button
                      key={colorKey}
                      type="button"
                      aria-label={`Renk: ${COLOR_STYLES[colorKey].label}`}
                      onClick={() => updateSelectedNode({ color: colorKey })}
                      className={`h-5 w-5 rounded-full ${COLOR_STYLES[colorKey].swatch} ${
                        selectedNode.color === colorKey
                          ? 'ring-2 ring-indigo-500 ring-offset-2 ring-offset-white dark:ring-offset-[#1A1B20]'
                          : 'opacity-75 hover:opacity-100'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="node-link-note"
                  className="mb-1 block text-[11px] font-medium text-zinc-500 dark:text-zinc-400"
                >
                  Bağlı Markdown Notu
                </label>
                <div className="flex items-center gap-1.5">
                  <select
                    id="node-link-note"
                    value={selectedNode.notePath || ''}
                    onChange={(e) =>
                      updateSelectedNode({
                        notePath: e.target.value || undefined,
                      })
                    }
                    className="w-full min-w-0 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1.5 text-xs text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-[#121317] dark:text-zinc-100"
                  >
                    <option value="">Not bağlı değil</option>
                    {vaultMarkdownFiles.map((f) => (
                      <option key={f.path} value={f.path}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                  {selectedNode.notePath && (
                    <button
                      type="button"
                      onClick={() => onOpenNotePath(selectedNode.notePath!)}
                      aria-label="Bağlı notu aç"
                      title="Bağlı notu aç"
                      className="shrink-0 rounded-lg border border-zinc-200 bg-zinc-50 p-1.5 text-indigo-600 hover:bg-indigo-50 dark:border-zinc-700 dark:bg-[#121317] dark:text-indigo-300"
                    >
                      <Maximize2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
});
