import React, { useCallback, useMemo } from 'react';
import {
  Background,
  BackgroundVariant,
  BaseEdge,
  Connection,
  Controls,
  Edge,
  EdgeLabelRenderer,
  EdgeProps,
  getBezierPath,
  Handle,
  MiniMap,
  Node,
  NodeChange,
  NodeProps,
  Position,
  ReactFlow,
  ReactFlowProvider,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  LayoutGrid,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { validateAllWorkflowEdges } from '../../engine/compatibility';
import { useMixStore } from '../../store/useMixStore';
import { CatalogComponent, EdgeValidationResult } from '../../types/mixtape';
import { InfoDrawerTrigger } from '../common/InfoToggle';
import { getCategoryIcon, StatusPill } from '../common/StatusAndCategoryBadges';

interface MixNodeData extends Record<string, unknown> {
  nodeId: string;
  component: CatalogComponent;
  onInspect: (nodeId: string) => void;
  onRemove: (nodeId: string) => void;
}

interface ValidatedEdgeData extends Record<string, unknown> {
  validation: EdgeValidationResult;
  onDeleteEdge: (edgeId: string) => void;
}

const MixWorkflowNodeCard: React.FC<NodeProps<Node<MixNodeData>>> = ({ data, selected }) => {
  const { component, nodeId, onInspect, onRemove } = data;
  const maxPorts = Math.max(component.inputs.length, component.outputs.length, 1);

  return (
    <div
      className={`w-[290px] rounded-2xl border bg-white/95 dark:bg-slate-900/95 backdrop-blur shadow-studio transition ${
        selected
          ? 'border-mix-500 ring-2 ring-mix-500/35'
          : 'border-slate-300 dark:border-slate-700/90 hover:border-mix-500/60'
      }`}
    >
      {/* Node Header */}
      <div className="px-3.5 py-2.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2 bg-gradient-to-r from-mix-500/10 via-transparent to-teal-500/10 rounded-t-2xl">
        <div className="flex items-center gap-2 min-w-0">
          <span className="p-1.5 rounded-lg bg-mix-500/15 text-mix-600 dark:text-mix-400 shrink-0">
            {getCategoryIcon(component.category, 'w-3.5 h-3.5')}
          </span>
          <div className="min-w-0">
            <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
              {component.short_name}
            </div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
              {component.category}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onInspect(nodeId);
            }}
            title="Inspect full spec in My Mix tab"
            className="p-1 rounded hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-500 hover:text-mix-500"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRemove(nodeId);
            }}
            title="Remove step from My Mix"
            className="p-1 rounded hover:bg-rose-500/15 text-slate-400 hover:text-rose-500"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Meta Subbar */}
      <div className="px-3.5 py-1.5 border-b border-slate-100 dark:border-slate-800/70 flex items-center justify-between text-[10px]">
        <StatusPill status={component.status} />
        <span className="font-mono text-slate-400">
          {component.schema_ref}@{component.schema_version}
        </span>
      </div>

      {/* Input / Output Patchbay Ports */}
      <div className="py-2 px-3 space-y-1.5">
        {Array.from({ length: maxPorts }).map((_, rowIdx) => {
          const inp = component.inputs[rowIdx];
          const out = component.outputs[rowIdx];
          return (
            <div
              key={rowIdx}
              className="relative flex items-center justify-between gap-2 min-h-[24px] text-[10px]"
            >
              {/* Left Input Port */}
              <div className="flex-1 min-w-0 pr-1">
                {inp && (
                  <div className="relative flex items-center">
                    <Handle
                      type="target"
                      position={Position.Left}
                      id={`in:${inp.name}`}
                      style={{ left: -18 }}
                      className="!bg-sky-400 !border-slate-950"
                    />
                    <div className="truncate" title={`${inp.schema_path} (${inp.data_type})`}>
                      <span className="font-mono font-medium text-slate-700 dark:text-slate-200">
                        {inp.name}
                      </span>
                      {inp.required && <span className="text-rose-400 ml-0.5">*</span>}
                    </div>
                  </div>
                )}
              </div>

              {/* Right Output Port */}
              <div className="flex-1 min-w-0 pl-1 text-right">
                {out && (
                  <div className="relative flex items-center justify-end">
                    <div className="truncate" title={`${out.schema_path} (${out.data_type})`}>
                      <span className="font-mono font-medium text-teal-700 dark:text-teal-300">
                        {out.name}
                      </span>
                    </div>
                    <Handle
                      type="source"
                      position={Position.Right}
                      id={`out:${out.name}`}
                      style={{ right: -18 }}
                      className="!bg-teal-400 !border-slate-950"
                    />
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const SchemaValidatedEdgeComponent: React.FC<EdgeProps<Edge<ValidatedEdgeData>>> = ({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
}) => {
  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  const isValid = data?.validation?.valid ?? true;
  const strokeColor = isValid ? '#10b981' : '#f43f5e';

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        style={{
          stroke: strokeColor,
          strokeWidth: isValid ? 2.4 : 2.8,
          strokeDasharray: isValid ? undefined : '6 4',
        }}
      />
      <EdgeLabelRenderer>
        <div
          style={{
            position: 'absolute',
            transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
            pointerEvents: 'all',
          }}
          className="nodrag nopan group"
        >
          <div
            className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium shadow-sm transition ${
              isValid
                ? 'bg-emerald-950/90 border-emerald-500/50 text-emerald-200 opacity-85 hover:opacity-100'
                : 'bg-rose-950 border-rose-500 text-rose-200 ring-2 ring-rose-500/30'
            }`}
          >
            {isValid ? (
              <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-3 h-3 text-rose-400 shrink-0" />
            )}
            <span className="font-mono max-w-[110px] truncate">
              {isValid ? data?.validation.sourcePort?.name ?? 'OK' : 'Schema Mismatch'}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                data?.onDeleteEdge(id);
              }}
              title="Detach wire"
              className="ml-0.5 rounded-full hover:bg-white/20 p-0.5"
            >
              <X className="w-2.5 h-2.5" />
            </button>
          </div>

          {/* Informative Hover Tooltip detailing exact schema/type compatibility or mismatch */}
          <div className="hidden group-hover:block absolute left-1/2 -translate-x-1/2 bottom-full mb-2 w-72 rounded-xl border border-slate-700 bg-slate-950 text-slate-100 p-2.5 text-[11px] shadow-xl z-50 pointer-events-none">
            <div
              className={`font-semibold mb-1 ${
                isValid ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {isValid ? 'Valid I/O Schema Match' : 'Unresolved Schema / Type Mismatch'}
            </div>
            <p className="text-slate-300 leading-snug">{data?.validation.summary}</p>
          </div>
        </div>
      </EdgeLabelRenderer>
    </>
  );
};

const nodeTypes = { mixNode: MixWorkflowNodeCard };
const edgeTypes = { validatedEdge: SchemaValidatedEdgeComponent };

const InnerWorkflowCanvas: React.FC = () => {
  const {
    myMix,
    catalog,
    schemas,
    activeSchemaRef,
    activeSchemaVersion,
    updateNodePosition,
    connectMixPorts,
    reconnectMixEdge,
    deleteMixEdge,
    removeNodeFromMix,
    openMixNodeTab,
    runAutoLayoutOnMix,
    openReviewAuditTab,
    openQaqcPickerModal,
    darkMode,
  } = useMixStore();

  const catalogMap = useMemo(() => new Map(catalog.map((c) => [c.id, c])), [catalog]);

  const activeSchema = useMemo(
    () =>
      schemas.find(
        (s) => s.schema_ref === activeSchemaRef && s.schema_version === activeSchemaVersion
      ) ?? schemas[0],
    [schemas, activeSchemaRef, activeSchemaVersion]
  );

  const validations = useMemo(
    () => validateAllWorkflowEdges(myMix, catalogMap, activeSchema),
    [myMix, catalogMap, activeSchema]
  );

  const validationByEdgeId = useMemo(
    () => new Map(validations.map((v) => [v.edgeId, v])),
    [validations]
  );

  const rfNodes: Node<MixNodeData>[] = useMemo(
    () =>
      myMix.nodes
        .map((n): Node<MixNodeData> | null => {
          const comp = catalogMap.get(n.component_id);
          if (!comp) return null;
          return {
            id: n.node_id,
            type: 'mixNode',
            position: n.position,
            data: {
              nodeId: n.node_id,
              component: comp,
              onInspect: openMixNodeTab,
              onRemove: removeNodeFromMix,
            },
          };
        })
        .filter((x): x is Node<MixNodeData> => x !== null),
    [myMix.nodes, catalogMap, openMixNodeTab, removeNodeFromMix]
  );

  const rfEdges: Edge<ValidatedEdgeData>[] = useMemo(
    () =>
      myMix.edges.map((e) => ({
        id: e.id,
        source: e.source,
        sourceHandle: e.sourceHandle,
        target: e.target,
        targetHandle: e.targetHandle,
        type: 'validatedEdge',
        reconnectable: true,
        data: {
          validation: validationByEdgeId.get(e.id) ?? {
            edgeId: e.id,
            valid: true,
            status: 'valid',
            reasons: [],
            summary: 'Compatible',
          },
          onDeleteEdge: deleteMixEdge,
        },
      })),
    [myMix.edges, validationByEdgeId, deleteMixEdge]
  );

  const onNodesChange = useCallback(
    (changes: NodeChange[]) => {
      for (const ch of changes) {
        if (ch.type === 'position' && ch.position) {
          updateNodePosition(ch.id, ch.position);
        }
      }
    },
    [updateNodePosition]
  );

  const onConnect = useCallback(
    (params: Connection) => {
      if (params.source && params.target && params.sourceHandle && params.targetHandle) {
        connectMixPorts(params.source, params.sourceHandle, params.target, params.targetHandle);
      }
    },
    [connectMixPorts]
  );

  const onReconnect = useCallback(
    (oldEdge: Edge, newConnection: Connection) => {
      if (
        newConnection.source &&
        newConnection.target &&
        newConnection.sourceHandle &&
        newConnection.targetHandle
      ) {
        reconnectMixEdge(
          oldEdge.id,
          newConnection.source,
          newConnection.sourceHandle,
          newConnection.target,
          newConnection.targetHandle
        );
      }
    },
    [reconnectMixEdge]
  );

  const invalidCount = validations.filter((v) => !v.valid).length;

  return (
    <div className="relative h-full w-full flex flex-col">
      {/* Studio Graph Floating Action Bar */}
      <div className="shrink-0 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 z-10">
        <div className="flex items-center gap-2">
          <span className="rounded-md bg-mix-500/20 text-mix-700 dark:text-mix-300 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider">
            Studio Graph
          </span>
          <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            {myMix.name}
          </span>
          <InfoDrawerTrigger>
            Drag nodes freely, draw wires from any right output port to any left input port, or drag existing wire endpoints to re-route. Green wires validate against your active schema; hover Red wires to inspect mismatches.
          </InfoDrawerTrigger>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium ${
              invalidCount === 0
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-300'
            }`}
          >
            {invalidCount === 0 ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                {validations.length}/{validations.length} Wires Valid
              </>
            ) : (
              <>
                <AlertTriangle className="w-3.5 h-3.5" />
                {invalidCount} Mismatched Wire{invalidCount > 1 ? 's' : ''}
              </>
            )}
          </span>

          <button
            onClick={openQaqcPickerModal}
            className="inline-flex items-center gap-1 rounded-lg border border-teal-500/35 bg-teal-500/10 hover:bg-teal-500/20 text-teal-700 dark:text-teal-300 px-2.5 py-1 text-xs font-medium transition"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            + QAQC Module
          </button>

          <button
            onClick={runAutoLayoutOnMix}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 px-2.5 py-1 text-xs font-medium transition"
            title="Auto-align linear chains, fan-out branches, and parallel tracks"
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            Auto-Layout
          </button>

          <button
            onClick={openReviewAuditTab}
            className="inline-flex items-center gap-1 rounded-lg bg-mix-500 hover:bg-mix-600 text-slate-950 font-semibold px-2.5 py-1 text-xs transition"
          >
            Audit &amp; Dry-Run
          </button>
        </div>
      </div>

      {/* Main Vector Diagramming Canvas */}
      <div className="flex-1 relative bg-slate-100/70 dark:bg-slate-950">
        {rfNodes.length === 0 ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-8 z-10 pointer-events-none">
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 p-6 max-w-md space-y-2">
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                Studio Patchbay is Empty
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Select tracks from the left Catalog (`+ Add to My Mix`) or load a Reference Community Mix to auto-align and wire your workflow graph.
              </p>
            </div>
          </div>
        ) : null}

        <ReactFlow
          nodes={rfNodes}
          edges={rfEdges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          onNodesChange={onNodesChange}
          onConnect={onConnect}
          onReconnect={onReconnect}
          edgesReconnectable
          fitView
          fitViewOptions={{ padding: 0.18 }}
          minZoom={0.25}
          maxZoom={1.75}
          defaultEdgeOptions={{ type: 'validatedEdge' }}
        >
          <Background
            variant={BackgroundVariant.Dots}
            gap={20}
            size={1.2}
            color={darkMode ? '#334155' : '#cbd5e1'}
          />
          <Controls showInteractive={false} />
          <MiniMap
            pannable
            zoomable
            nodeColor={() => '#f59e0b'}
            maskColor={darkMode ? 'rgba(2, 6, 23, 0.7)' : 'rgba(241, 245, 249, 0.7)'}
          />
        </ReactFlow>

        {/* Bottom-Left Studio Wire Legend */}
        <div className="hidden md:flex items-center gap-3 absolute left-14 bottom-4 z-10 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur px-3 py-1.5 text-[11px] text-slate-600 dark:text-slate-300 shadow-sm pointer-events-none">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-4 rounded-full bg-emerald-500" />
            <span>Schema Compatible</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 border-t-2 border-dashed border-rose-500" />
            <span>Type/Path Mismatch (hover wire)</span>
          </span>
          <span className="text-slate-400">• Drag port → port to wire</span>
        </div>
      </div>
    </div>
  );
};

export const WorkflowCanvasView: React.FC = () => (
  <ReactFlowProvider>
    <InnerWorkflowCanvas />
  </ReactFlowProvider>
);
