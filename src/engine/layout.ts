import dagre from 'dagre';
import { CatalogComponent, WorkflowEdgeInstance, WorkflowNodeInstance } from '../types/mixtape';

const NODE_WIDTH = 290;
const BASE_NODE_HEIGHT = 165;

export function autoLayoutWorkflowNodes(
  nodes: WorkflowNodeInstance[],
  edges: WorkflowEdgeInstance[],
  catalogMap: Map<string, CatalogComponent>
): WorkflowNodeInstance[] {
  if (nodes.length === 0) return [];

  const g = new dagre.graphlib.Graph();
  g.setGraph({
    rankdir: 'LR',
    nodesep: 64,
    ranksep: 110,
    marginx: 48,
    marginy: 48,
  });
  g.setDefaultEdgeLabel(() => ({}));

  for (const node of nodes) {
    const comp = catalogMap.get(node.component_id);
    const portRows = Math.max(comp?.inputs.length ?? 1, comp?.outputs.length ?? 1);
    const height = BASE_NODE_HEIGHT + portRows * 26;
    g.setNode(node.node_id, { width: NODE_WIDTH, height });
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
        y: Math.round(pos.y - pos.height / 2),
      },
    };
  });
}

/**
 * Computes topological execution order for workflow nodes (handling parallel tracks & cycles gracefully).
 */
export function topologicalSortNodes(
  nodes: WorkflowNodeInstance[],
  edges: WorkflowEdgeInstance[]
): WorkflowNodeInstance[] {
  const inDegree = new Map<string, number>();
  const adjacency = new Map<string, string[]>();
  const nodeMap = new Map(nodes.map((n) => [n.node_id, n]));

  for (const n of nodes) {
    inDegree.set(n.node_id, 0);
    adjacency.set(n.node_id, []);
  }

  for (const e of edges) {
    if (nodeMap.has(e.source) && nodeMap.has(e.target) && e.source !== e.target) {
      adjacency.get(e.source)!.push(e.target);
      inDegree.set(e.target, (inDegree.get(e.target) ?? 0) + 1);
    }
  }

  const queue: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }

  const ordered: WorkflowNodeInstance[] = [];
  const visited = new Set<string>();

  while (queue.length > 0) {
    // Stable sort by X then Y coordinate for deterministic parallel branch ordering
    queue.sort((a, b) => {
      const na = nodeMap.get(a)!;
      const nb = nodeMap.get(b)!;
      return na.position.x - nb.position.x || na.position.y - nb.position.y;
    });
    const current = queue.shift()!;
    if (visited.has(current)) continue;
    visited.add(current);
    ordered.push(nodeMap.get(current)!);

    for (const next of adjacency.get(current) ?? []) {
      const nextDeg = (inDegree.get(next) ?? 1) - 1;
      inDegree.set(next, nextDeg);
      if (nextDeg <= 0 && !visited.has(next)) {
        queue.push(next);
      }
    }
  }

  // Append any remaining nodes (in case of manual feedback loops)
  for (const n of nodes) {
    if (!visited.has(n.node_id)) {
      ordered.push(n);
    }
  }

  return ordered;
}
