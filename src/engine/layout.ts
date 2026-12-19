import dagre from 'dagre';
import type { WorkflowDefinition, WorkflowEdge, WorkflowNode } from '../types/mixtape';

const NODE_WIDTH = 280;
const NODE_HEIGHT = 175;

/**
 * Deterministic Left-to-Right Dagre layout supporting linear sequences,
 * one-to-many fan-outs, and parallel QAQC/processing branches.
 */
export function autoLayoutWorkflowNodes(
  nodes: WorkflowNode[],
  edges: WorkflowEdge[]
): WorkflowNode[] {
  if (nodes.length === 0) return [];

  const g = new dagre.graphlib.Graph();
  g.setGraph({
    rankdir: 'LR',
    nodesep: 65,
    ranksep: 110,
    marginx: 50,
    marginy: 50
  });
  g.setDefaultEdgeLabel(() => ({}));

  for (const node of nodes) {
    g.setNode(node.node_id, { width: NODE_WIDTH, height: NODE_HEIGHT });
  }

  for (const edge of edges) {
    if (g.hasNode(edge.source) && g.hasNode(edge.target)) {
      g.setEdge(edge.source, edge.target);
    }
  }

  dagre.layout(g);

  return nodes.map((node) => {
    const pos = g.node(node.node_id);
    if (!pos) return node;
    return {
      ...node,
      position: {
        x: Math.round(pos.x - NODE_WIDTH / 2),
        y: Math.round(pos.y - NODE_HEIGHT / 2)
      }
    };
  });
}

export interface TopologicalNodeStage {
  stageIndex: number;
  node: WorkflowNode;
  upstreamNodeIds: string[];
}

/**
 * Deterministic Kahn topological ordering returning stage depth so parallel branches
 * are clearly grouped and downstream steps always appear after dependencies.
 */
export function computeTopologicalOrder(workflow: WorkflowDefinition): TopologicalNodeStage[] {
  const nodesById = new Map(workflow.nodes.map((n) => [n.node_id, n]));
  const inDegree = new Map<string, number>();
  const upstreamMap = new Map<string, string[]>();
  const adjacency = new Map<string, string[]>();

  for (const n of workflow.nodes) {
    inDegree.set(n.node_id, 0);
    upstreamMap.set(n.node_id, []);
    adjacency.set(n.node_id, []);
  }

  for (const e of workflow.edges) {
    if (!nodesById.has(e.source) || !nodesById.has(e.target)) continue;
    if (e.source === e.target) continue;
    const ups = upstreamMap.get(e.target) ?? [];
    if (!ups.includes(e.source)) {
      ups.push(e.source);
      upstreamMap.set(e.target, ups);
      inDegree.set(e.target, (inDegree.get(e.target) ?? 0) + 1);
      adjacency.get(e.source)?.push(e.target);
    }
  }

  const stageMap = new Map<string, number>();
  const queue: string[] = [];

  for (const n of workflow.nodes) {
    if ((inDegree.get(n.node_id) ?? 0) === 0) {
      queue.push(n.node_id);
      stageMap.set(n.node_id, 0);
    }
  }

  const orderedIds: string[] = [];
  while (queue.length > 0) {
    queue.sort((a, b) => {
      const na = nodesById.get(a)!;
      const nb = nodesById.get(b)!;
      return na.position.x - nb.position.x || na.position.y - nb.position.y;
    });
    const current = queue.shift()!;
    orderedIds.push(current);
    const curStage = stageMap.get(current) ?? 0;

    for (const next of adjacency.get(current) ?? []) {
      stageMap.set(next, Math.max(stageMap.get(next) ?? 0, curStage + 1));
      const nextDeg = (inDegree.get(next) ?? 1) - 1;
      inDegree.set(next, nextDeg);
      if (nextDeg === 0) {
        queue.push(next);
      }
    }
  }

  // Append any cycle participants safely without crashing
  for (const n of workflow.nodes) {
    if (!orderedIds.includes(n.node_id)) {
      orderedIds.push(n.node_id);
      stageMap.set(n.node_id, 0);
    }
  }

  return orderedIds.map((id) => ({
    stageIndex: stageMap.get(id) ?? 0,
    node: nodesById.get(id)!,
    upstreamNodeIds: upstreamMap.get(id) ?? []
  }));
}

/**
 * Detects whether the workflow contains circular wire loops (violating DAG ordering
 * and causing upstream deadlocks in Play Mode). Returns node IDs involved in cycles.
 */
export function detectWorkflowCycleNodeIds(workflow: WorkflowDefinition): string[] {
  const nodesById = new Set(workflow.nodes.map((n) => n.node_id));
  const inDegree = new Map<string, number>();
  const adjacency = new Map<string, string[]>();

  for (const n of workflow.nodes) {
    inDegree.set(n.node_id, 0);
    adjacency.set(n.node_id, []);
  }

  for (const e of workflow.edges) {
    if (!nodesById.has(e.source) || !nodesById.has(e.target)) continue;
    if (e.source === e.target) return [e.source];
    const adj = adjacency.get(e.source) ?? [];
    if (!adj.includes(e.target)) {
      adj.push(e.target);
      adjacency.set(e.source, adj);
      inDegree.set(e.target, (inDegree.get(e.target) ?? 0) + 1);
    }
  }

  const queue: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }

  let visitedCount = 0;
  const visited = new Set<string>();
  while (queue.length > 0) {
    const cur = queue.shift()!;
    visited.add(cur);
    visitedCount += 1;
    for (const next of adjacency.get(cur) ?? []) {
      const nextDeg = (inDegree.get(next) ?? 1) - 1;
      inDegree.set(next, nextDeg);
      if (nextDeg === 0) queue.push(next);
    }
  }

  if (visitedCount === workflow.nodes.length) return [];
  return workflow.nodes.filter((n) => !visited.has(n.node_id)).map((n) => n.node_id);
}
