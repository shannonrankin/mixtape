import React, { useMemo, useState } from 'react';
import {
  Background,
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  type Connection,
  type Edge,
  type Node,
  type NodeChange,
  type NodeProps
} from '@xyflow/react';
import {
  AlertTriangle,
  Database,
  Download,
  FileCode2,
  LayoutGrid,
  Link2,
  Map as MapIcon,
  Redo2,
  ShieldCheck,
  Trash2,
  Undo2,
  X
} from 'lucide-react';
import { useMixStore } from '../../store/useMixStore';
import { exportWorkflowDrawioSvg, triggerFileDownload } from '../../engine/exporters';
import { propagateSharingCode } from '../../engine/extensions';
import type { ComponentStatus, SharingCode } from '../../types/mixtape';
import { LifecycleBadge, SharingCodeBadge, StatusPill } from '../common/Badges';
import { InfoDrawer } from '../common/InfoDrawer';

interface MixNodeData extends Record<string, unknown> {
  nodeId: string;
  title: string;
  category: string;
  version: string;
  status: ComponentStatus;
  lifecycle: 'Local Draft' | 'Under Review' | 'Community Verified';
  sharingCode?: 'PUBLIC' | 'PUBLIC_DATA_ONLY' | 'PACM_SUMMARY_ONLY' | 'ORG_INTERNAL' | 'NOAA_INTERNAL';
  isQaqc: boolean;
  submixName?: string;
  storageMode: 'temporary_file' | 'official_database';
  dbIncomplete: boolean;
  inputs: { name: string; dataType: string; boundUri?: string; isWired: boolean }[];
  outputs: { name: string; dataType: string }[];
  onQuickBindPort: (nodeId: string, portName: string) => void;
}

const MixStepFlowNode: React.FC<NodeProps<Node<MixNodeData>>> = ({ data, selected }) => {
  const accentSpine = data.isQaqc ? 'border-l-tertiary' : 'border-l-primary';
  return (
    <div
      className={`w-[284px] rounded-2xl bg-surface text-ink shadow-studio transition-all border-l-4 ${accentSpine} ${
        selected
          ? 'ring-2 ring-primary border-y border-r border-primary shadow-elevated'
          : 'border-y border-r border-bordercol'
      }`}
    >
      {/* Header */}
      <div className="px-3.5 py-2 rounded-tr-2xl bg-subtle/60 border-b border-bordercol flex items-center justify-between gap-1.5">
        <span
          className={`text-[10px] font-extrabold uppercase tracking-wider truncate ${
            data.isQaqc ? 'text-tertiary' : 'text-primary'
          }`}
        >
          {data.category}
        </span>
        <div className="flex items-center gap-1 shrink-0">
          {data.submixName && (
            <span className="px-1.5 py-0.5 rounded bg-tertiary/15 text-tertiary text-[9px] font-bold border border-tertiary/30">
              Sub-Mix
            </span>
          )}
          <LifecycleBadge lifecycle={data.lifecycle} />
        </div>
      </div>

      {/* Title & Governance Row */}
      <div className="px-3.5 py-2.5 space-y-1.5">
        <div className="font-display font-extrabold text-xs text-ink flex items-center gap-1.5">
          {data.isQaqc && <ShieldCheck className="w-4 h-4 text-tertiary shrink-0" />}
          <span className="truncate">{data.title}</span>
        </div>
        <div className="flex items-center justify-between text-[10px] text-muted">
          <div className="flex items-center gap-1">
            <span className="font-mono px-1.5 py-0.5 rounded bg-subtle">v{data.version}</span>
            {data.status === 'retired' && <StatusPill status="retired" />}
          </div>
          {data.sharingCode && <SharingCodeBadge code={data.sharingCode} />}
        </div>
      </div>

      {/* Recessed Patchbay Input & Output Sockets (Handles cleanly anchored on outer rim) */}
      <div className="py-2 border-t border-bordercol/70 space-y-1.5 bg-subtle/35">
        {data.inputs.map((inp) => (
          <div
            key={inp.name}
            className="relative flex items-center justify-between gap-1.5 text-[10px] pl-4 pr-3 py-0.5"
          >
            <Handle
              type="target"
              position={Position.Left}
              id={`in:${inp.name}`}
              className="!w-3.5 !h-3.5 !-left-[8px] !bg-primary !border-2 !border-white shadow-sm"
            />
            <div className="min-w-0">
              <div className="font-mono font-bold text-ink truncate" title={inp.dataType}>
                in:{inp.name}
              </div>
              <div className="font-mono text-[9px] text-muted truncate">{inp.dataType}</div>
            </div>
            {!inp.isWired && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  data.onQuickBindPort(data.nodeId, inp.name);
                }}
                className={`shrink-0 px-1.5 py-0.5 rounded-md text-[9px] font-bold border transition-colors ${
                  inp.boundUri
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                    : 'bg-surface text-primary border-primary/40 hover:bg-primary/10'
                }`}
                title={inp.boundUri ? `Bound to ${inp.boundUri}` : 'Click to bind dataset URI inline'}
              >
                <Link2 className="w-2.5 h-2.5 inline mr-0.5" />
                {inp.boundUri ? 'Bound' : 'Bind URI'}
              </button>
            )}
          </div>
        ))}

        {data.outputs.map((out) => (
          <div
            key={out.name}
            className="relative flex items-center justify-end text-[10px] pl-3 pr-4 py-0.5 text-right"
          >
            <div className="min-w-0">
              <div className="font-mono font-bold text-tertiary truncate" title={out.dataType}>
                out:{out.name}
              </div>
              <div className="font-mono text-[9px] text-muted truncate">{out.dataType}</div>
            </div>
            <Handle
              type="source"
              position={Position.Right}
              id={`out:${out.name}`}
              className="!w-3.5 !h-3.5 !-right-[8px] !bg-tertiary !border-2 !border-white shadow-sm"
            />
          </div>
        ))}
      </div>

      {/* Footer Intermediary Storage Indicator */}
      <div className="px-3.5 py-1.5 rounded-br-2xl border-t border-bordercol/70 flex items-center justify-between text-[10px] bg-surface">
        <span className="inline-flex items-center gap-1 font-semibold text-muted">
          {data.storageMode === 'official_database' ? (
            <>
              <Database className="w-3 h-3 text-primary" />
              Official Database
            </>
          ) : (
            <>
              <FileCode2 className="w-3 h-3 text-muted" />
              Temporary File
            </>
          )}
        </span>
        {data.dbIncomplete && (
          <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 font-bold text-[9px]">
            Needs Std Units/Def
          </span>
        )}
      </div>
    </div>
  );
};

interface SubMixMacroData extends Record<string, unknown> {
  submixId: string;
  submixName: string;
  stepCount: number;
  qaqcCount: number;
  sharingCode: SharingCode;
  internalIssueCount: number;
  onExpand: (submixId: string) => void;
}

const SubMixMacroFlowNode: React.FC<NodeProps<Node<SubMixMacroData>>> = ({ data }) => {
  return (
    <div
      className={`w-[300px] rounded-2xl bg-tertiary/10 border-2 ${
        data.internalIssueCount > 0 ? 'border-rose-500' : 'border-tertiary'
      } text-ink shadow-lg p-3.5 space-y-2 relative`}
    >
      <Handle
        type="target"
        position={Position.Left}
        id="in:submix"
        className="!w-3.5 !h-3.5 !bg-primary !border-2 !border-white"
      />
      <div className="flex items-center justify-between gap-2">
        <span className="px-2 py-0.5 rounded-full bg-tertiary text-white text-[10px] font-extrabold uppercase tracking-wider">
          Collapsed Sub-Mix
        </span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            data.onExpand(data.submixId);
          }}
          className="mt-spring-btn px-2 py-0.5 rounded bg-surface border border-tertiary text-tertiary text-[10px] font-bold"
        >
          Expand ({data.stepCount})
        </button>
      </div>
      <div className="font-extrabold text-xs text-ink">{data.submixName}</div>
      <div className="text-[11px] text-muted flex items-center justify-between">
        <span>{data.stepCount} nested steps</span>
        <span className="text-tertiary font-semibold">{data.qaqcCount} QAQC gate(s)</span>
      </div>
      <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-bordercol/60">
        <SharingCodeBadge code={data.sharingCode} />
        {data.internalIssueCount > 0 ? (
          <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-900 border border-rose-300 text-[10px] font-bold">
            ⚠ {data.internalIssueCount} Internal Check(s)
          </span>
        ) : (
          <span className="text-[10px] font-semibold text-emerald-700">Internal Ports OK</span>
        )}
      </div>
      <Handle
        type="source"
        position={Position.Right}
        id="out:submix"
        className="!w-3.5 !h-3.5 !bg-tertiary !border-2 !border-white"
      />
    </div>
  );
};

const nodeTypes = { mixStep: MixStepFlowNode, subMixMacro: SubMixMacroFlowNode };

export const WorkflowCanvasView: React.FC = () => {
  const {
    myMix,
    catalog,
    schemas,
    activeSchemaRef,
    activeSchemaVersion,
    edgeValidations,
    selectedCanvasNodeId,
    setSelectedCanvasNodeId,
    updateNodePosition,
    updateNodeDetails,
    updateNodeIntermediaryStorage,
    bindPortDatasetInline,
    removeNodeFromMix,
    connectMixPorts,
    reconnectMixEdge,
    removeEdgeFromMix,
    runAutoLayout,
    updateMixMetadata,
    pastMixes,
    futureMixes,
    undoMix,
    redoMix
  } = useMixStore();

  const [quickBindModal, setQuickBindModal] = useState<{ nodeId: string; portName: string } | null>(
    null
  );
  const [quickBindValue, setQuickBindValue] = useState('');
  const [collapsedSubmixIds, setCollapsedSubmixIds] = useState<string[]>([]);
  const [showMiniMap, setShowMiniMap] = useState<boolean>(false);

  const catMap = useMemo(() => new Map(catalog.map((c) => [c.id, c])), [catalog]);

  const distinctSubmixes = useMemo(() => {
    const map = new Map<string, string>();
    for (const n of myMix.nodes) {
      if (n.submix_id) {
        map.set(n.submix_id, n.submix_name || n.submix_id);
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [myMix.nodes]);

  const rfNodes: Node[] = useMemo(() => {
    const wiredTargets = new Set(myMix.edges.map((e) => `${e.target}::${e.targetHandle}`));
    const collapsedSet = new Set(collapsedSubmixIds);
    const result: Node[] = [];
    const emittedSubmixMacros = new Set<string>();

    for (const n of myMix.nodes) {
      if (n.submix_id && collapsedSet.has(n.submix_id)) {
        if (emittedSubmixMacros.has(n.submix_id)) continue;
        emittedSubmixMacros.add(n.submix_id);
        const members = myMix.nodes.filter((m) => m.submix_id === n.submix_id);
        const memberIds = new Set(members.map((m) => m.node_id));
        const qaqcCount = members.filter((m) => catMap.get(m.component_id)?.is_qaqc).length;
        const submixSharing = propagateSharingCode(
          members.map((m) => catMap.get(m.component_id)?.default_sharing_code)
        );
        const internalWireIssues = myMix.edges.filter(
          (e) =>
            memberIds.has(e.source) &&
            memberIds.has(e.target) &&
            edgeValidations[e.id] &&
            !edgeValidations[e.id].valid
        ).length;
        const internalDbIssues = members.filter((m) => {
          const st = m.intermediary_storage;
          return (
            st?.mode === 'official_database' &&
            (!st.standardized_name.trim() ||
              !st.standardized_units.trim() ||
              !st.standardized_definition.trim())
          );
        }).length;

        result.push({
          id: `macro-${n.submix_id}`,
          type: 'subMixMacro',
          position: n.position,
          data: {
            submixId: n.submix_id,
            submixName: n.submix_name || n.submix_id,
            stepCount: members.length,
            qaqcCount,
            sharingCode: submixSharing,
            internalIssueCount: internalWireIssues + internalDbIssues,
            onExpand: (sid: string) =>
              setCollapsedSubmixIds((prev) => prev.filter((id) => id !== sid))
          }
        });
        continue;
      }

      const comp = catMap.get(n.component_id);
      const st = n.intermediary_storage;
      const isDb = st?.mode === 'official_database';
      const dbIncomplete = Boolean(
        isDb &&
          (!st?.standardized_name.trim() ||
            !st?.standardized_units.trim() ||
            !st?.standardized_definition.trim())
      );

      result.push({
        id: n.node_id,
        type: 'mixStep',
        position: n.position,
        selected: n.node_id === selectedCanvasNodeId,
        data: {
          nodeId: n.node_id,
          title: n.label_override || comp?.short_name || n.component_id,
          category: comp?.category || 'Track',
          version: comp?.version || '1.0.0',
          status: comp?.status || 'draft',
          lifecycle: comp?.lifecycle || 'Local Draft',
          sharingCode: comp?.default_sharing_code,
          isQaqc: Boolean(comp?.is_qaqc),
          submixName: n.submix_name,
          storageMode: st?.mode || 'temporary_file',
          dbIncomplete,
          inputs: (comp?.inputs ?? []).map((p) => ({
            name: p.name,
            dataType: p.data_type,
            boundUri: n.port_bindings?.[p.name],
            isWired: wiredTargets.has(`${n.node_id}::in:${p.name}`)
          })),
          outputs: (comp?.outputs ?? []).map((p) => ({
            name: p.name,
            dataType: p.data_type
          })),
          onQuickBindPort: (nid: string, pName: string) => {
            const existing = n.port_bindings?.[pName] || '';
            setQuickBindValue(existing);
            setQuickBindModal({ nodeId: nid, portName: pName });
          }
        }
      });
    }
    return result;
  }, [myMix.nodes, myMix.edges, catMap, selectedCanvasNodeId, collapsedSubmixIds, edgeValidations]);

  const rfEdges: Edge[] = useMemo(() => {
    const collapsedSet = new Set(collapsedSubmixIds);
    const nodeToSubmix = new Map(
      myMix.nodes.map((n) => [n.node_id, n.submix_id && collapsedSet.has(n.submix_id) ? n.submix_id : null])
    );

    const mapped: Edge[] = [];
    for (const e of myMix.edges) {
      const srcSub = nodeToSubmix.get(e.source);
      const tgtSub = nodeToSubmix.get(e.target);
      if (srcSub && tgtSub && srcSub === tgtSub) continue; // Internal to collapsed macro

      const val = edgeValidations[e.id];
      const isValid = val ? val.valid : true;
      mapped.push({
        id: e.id,
        source: srcSub ? `macro-${srcSub}` : e.source,
        sourceHandle: srcSub ? 'out:submix' : e.sourceHandle,
        target: tgtSub ? `macro-${tgtSub}` : e.target,
        targetHandle: tgtSub ? 'in:submix' : e.targetHandle,
        animated: !isValid,
        label: isValid ? undefined : 'Schema Check',
        style: {
          stroke: isValid ? '#16a34a' : '#dc2626',
          strokeWidth: 2.5,
          strokeDasharray: isValid ? undefined : '6 4'
        }
      });
    }
    return mapped;
  }, [myMix.edges, myMix.nodes, edgeValidations, collapsedSubmixIds]);

  const handleNodesChange = (changes: NodeChange[]) => {
    for (const ch of changes) {
      if (ch.type === 'position' && ch.position) {
        updateNodePosition(ch.id, ch.position);
      }
      if (ch.type === 'select' && ch.selected) {
        setSelectedCanvasNodeId(ch.id);
      }
    }
  };

  const handleConnect = (conn: Connection) => {
    if (!conn.source || !conn.target || !conn.sourceHandle || !conn.targetHandle) return;
    connectMixPorts({
      source: conn.source,
      sourceHandle: conn.sourceHandle,
      target: conn.target,
      targetHandle: conn.targetHandle
    });
  };

  const selectedNode = myMix.nodes.find((n) => n.node_id === selectedCanvasNodeId);
  const selectedComp = selectedNode ? catMap.get(selectedNode.component_id) : undefined;
  const activeSchema = schemas.find(
    (s) => s.schema_ref === activeSchemaRef && s.schema_version === activeSchemaVersion
  );
  const canonicalSchemaUnits =
    activeSchema?.fields.find((f) => f.path === selectedComp?.outputs[0]?.schema_path)?.units ??
    null;
  const mismatchedEdges = myMix.edges.filter(
    (e) => edgeValidations[e.id] && !edgeValidations[e.id].valid
  );

  return (
    <div className="flex flex-col h-full">
      {/* Canvas Toolbar */}
      <div className="px-4 py-2.5 border-b border-bordercol bg-surface flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={myMix.name}
            onChange={(e) => updateMixMetadata({ name: e.target.value })}
            className="font-bold text-sm text-ink bg-subtle/70 px-2.5 py-1 rounded-lg border border-bordercol focus:outline-none focus:border-primary"
            aria-label="Workflow Title"
          />
          <InfoDrawer title="Branching Graph & Intermediary Storage" compact>
            <p>
              Drag between <code>out:*</code> and <code>in:*</code> handles to wire linear chains, fan-outs, or parallel QAQC branches. Click any node to configure whether its output is a <strong>Temporary File</strong> or an <strong>Official Database</strong> product.
            </p>
          </InfoDrawer>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-lg border border-bordercol bg-surface overflow-hidden">
            <button
              type="button"
              disabled={pastMixes.length === 0}
              onClick={undoMix}
              title="Undo (Ctrl+Z)"
              className="px-2 py-1.5 text-xs font-semibold hover:bg-subtle disabled:opacity-35 border-r border-bordercol"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={futureMixes.length === 0}
              onClick={redoMix}
              title="Redo (Ctrl+Y)"
              className="px-2 py-1.5 text-xs font-semibold hover:bg-subtle disabled:opacity-35"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>
          {distinctSubmixes.length > 0 && (
            <button
              type="button"
              onClick={() =>
                setCollapsedSubmixIds((prev) =>
                  prev.length === distinctSubmixes.length
                    ? []
                    : distinctSubmixes.map((s) => s.id)
                )
              }
              className="mt-spring-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-tertiary text-tertiary bg-tertiary/5 text-xs font-bold"
              title="Collapse or expand nested Sub-Mix macro clusters"
            >
              {collapsedSubmixIds.length === distinctSubmixes.length
                ? `Expand Sub-Mixes (${distinctSubmixes.length})`
                : `Collapse Sub-Mixes (${distinctSubmixes.length})`}
            </button>
          )}
          <button
            type="button"
            onClick={runAutoLayout}
            className="mt-spring-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-bordercol bg-surface hover:border-primary text-xs font-semibold"
          >
            <LayoutGrid className="w-3.5 h-3.5 text-primary" />
            Auto-Layout
          </button>
          <button
            type="button"
            onClick={() => setShowMiniMap((v) => !v)}
            className={`mt-spring-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold ${
              showMiniMap
                ? 'border-primary bg-primary/15 text-primary'
                : 'border-bordercol bg-surface text-ink hover:border-primary'
            }`}
            title="Show or hide the Workflow Mini-Map overview"
          >
            <MapIcon className="w-3.5 h-3.5 text-primary" />
            <span>{showMiniMap ? 'Hide Mini-Map' : 'Mini-Map'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const svg = exportWorkflowDrawioSvg(myMix, catalog, edgeValidations);
              triggerFileDownload(`${myMix.id}.drawio.svg`, svg, 'image/svg+xml;charset=utf-8');
            }}
            className="mt-spring-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-bordercol bg-surface hover:border-tertiary text-xs font-semibold"
            title="Download editable .drawio.svg vector diagram"
          >
            <Download className="w-3.5 h-3.5 text-tertiary" />
            .drawio.svg
          </button>
        </div>
      </div>

      {/* Non-blocking Red Wire Diagnostics Bar */}
      {mismatchedEdges.length > 0 && (
        <div className="px-4 py-2 bg-rose-500/12 border-b border-rose-400/40 text-xs text-ink space-y-1">
          <div className="font-bold flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-rose-500" />
            <span>
              {mismatchedEdges.length} Port Mismatch Diagnostic(s) (Saving & Exploration Unlocked):
            </span>
          </div>
          {mismatchedEdges.map((edge) => (
            <div key={edge.id} className="flex items-center justify-between gap-2 pl-5 text-[11px] text-muted">
              <span>{edgeValidations[edge.id]?.reasons.join(' | ')}</span>
              <button
                type="button"
                onClick={() => removeEdgeFromMix(edge.id)}
                className="text-rose-600 dark:text-rose-400 underline font-semibold shrink-0"
              >
                Detach Wire
              </button>
            </div>
          ))}
        </div>
      )}

      {/* React Flow Interactive Patchbay */}
      <div className="flex-1 min-h-[340px] relative bg-canvas">
        <ReactFlow
          nodes={rfNodes}
          edges={rfEdges}
          nodeTypes={nodeTypes}
          edgesReconnectable
          onNodesChange={handleNodesChange}
          onConnect={handleConnect}
          onReconnect={(oldEdge, newConn) => {
            if (!newConn.source || !newConn.target || !newConn.sourceHandle || !newConn.targetHandle) {
              return;
            }
            reconnectMixEdge(oldEdge.id, {
              source: newConn.source,
              sourceHandle: newConn.sourceHandle,
              target: newConn.target,
              targetHandle: newConn.targetHandle
            });
          }}
          onEdgeDoubleClick={(_e, edge) => removeEdgeFromMix(edge.id)}
          fitView
        >
          <Background gap={18} size={1} />
          <Controls />
          {showMiniMap && (
            <MiniMap
              pannable
              zoomable
              nodeColor={(n) => ((n.data as { isQaqc?: boolean })?.isQaqc ? '#0d9488' : '#0284c7')}
              nodeStrokeWidth={3}
              maskColor="rgba(15, 23, 42, 0.14)"
              className="!bg-surface !border-2 !border-primary/40 !bottom-4 !right-4 !pt-5"
            />
          )}
        </ReactFlow>

        {showMiniMap && (
          <div className="absolute bottom-[138px] right-5 z-20 inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-surface/95 border border-primary/40 shadow-sm text-[10px] font-extrabold text-ink">
            <MapIcon className="w-3 h-3 text-primary" />
            <span>Workflow Mini-Map</span>
            <button
              type="button"
              onClick={() => setShowMiniMap(false)}
              className="p-0.5 rounded-full hover:bg-subtle text-muted hover:text-ink"
              title="Hide Mini-Map"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}

        {/* Inline Port Dataset Binding Popover */}
        {quickBindModal && (
          <div className="absolute top-4 left-4 z-20 w-80 p-3.5 rounded-2xl bg-surface border-2 border-primary shadow-xl space-y-2 text-xs">
            <div className="font-bold text-ink">
              Bind Dataset URI to <code>in:{quickBindModal.portName}</code>
            </div>
            <p className="text-[11px] text-muted">
              Binds an input file/URI directly on this step and syncs automatically with Schema Mapper.
            </p>
            <input
              type="text"
              value={quickBindValue}
              onChange={(e) => setQuickBindValue(e.target.value)}
              placeholder="e.g., ./datasets/survey_01/primary_inputs/*"
              className="w-full px-2.5 py-1.5 rounded-lg border border-bordercol bg-canvas font-mono text-xs"
            />
            <div className="flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setQuickBindModal(null)}
                className="px-2.5 py-1 rounded-lg border border-bordercol"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  bindPortDatasetInline(quickBindModal.nodeId, quickBindModal.portName, quickBindValue);
                  setQuickBindModal(null);
                }}
                className="px-3 py-1 rounded-lg bg-primary text-white font-bold"
              >
                Save Binding
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Selected Step & Intermediary Data Product Path Picker */}
      {selectedNode && (
        <div className="p-4 border-t border-bordercol bg-surface space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-sm text-ink">
                {selectedNode.label_override || selectedComp?.long_name || selectedNode.component_id}
              </h3>
              <InfoDrawer title="Step Inspector & Storage Destination" compact>
                <p>
                  Configure step label, point of contact (POC), and whether outputs save as a <strong>Temporary File</strong> or an <strong>Official Database</strong> product with standardized units and definitions.
                </p>
              </InfoDrawer>
            </div>
            <button
              type="button"
              onClick={() => removeNodeFromMix(selectedNode.node_id)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-300 text-rose-700 hover:bg-rose-50 font-semibold"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Remove Step
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-muted mb-1">Step Label</label>
              <input
                type="text"
                value={selectedNode.label_override ?? ''}
                onChange={(e) =>
                  updateNodeDetails(selectedNode.node_id, { label_override: e.target.value })
                }
                className="w-full px-2.5 py-1.5 rounded-lg border border-bordercol bg-canvas"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-muted mb-1">Assigned POC</label>
              <input
                type="text"
                value={selectedNode.assigned_poc ?? ''}
                onChange={(e) =>
                  updateNodeDetails(selectedNode.node_id, { assigned_poc: e.target.value })
                }
                placeholder="e.g., Lead Domain Analyst"
                className="w-full px-2.5 py-1.5 rounded-lg border border-bordercol bg-canvas"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-muted mb-1">
                Output Storage Destination Mode
              </label>
              <select
                value={selectedNode.intermediary_storage?.mode ?? 'temporary_file'}
                onChange={(e) => {
                  const prev = selectedNode.intermediary_storage ?? {
                    mode: 'temporary_file',
                    target_uri: './scratch/out',
                    standardized_name: '',
                    standardized_units: '',
                    standardized_definition: ''
                  };
                  updateNodeIntermediaryStorage(selectedNode.node_id, {
                    ...prev,
                    mode: e.target.value as 'temporary_file' | 'official_database'
                  });
                }}
                className="w-full px-2.5 py-1.5 rounded-lg border border-bordercol bg-canvas font-semibold"
              >
                <option value="temporary_file">Temporary Scratch File (Intermediary)</option>
                <option value="official_database">Official Database / Standardized Product</option>
              </select>
            </div>
          </div>

          {/* Official Database Standardized Metadata Fields */}
          {selectedNode.intermediary_storage?.mode === 'official_database' ? (
            <div className="p-3 rounded-xl bg-primary/5 border border-primary/30 grid grid-cols-1 md:grid-cols-4 gap-2.5">
              <div>
                <label className="block text-[10px] font-bold text-primary mb-1">
                  Target DB Table / URI *
                </label>
                <input
                  type="text"
                  value={selectedNode.intermediary_storage.target_uri}
                  onChange={(e) =>
                    updateNodeIntermediaryStorage(selectedNode.node_id, {
                      ...selectedNode.intermediary_storage!,
                      target_uri: e.target.value
                    })
                  }
                  placeholder="e.g., core.annotations"
                  className="w-full px-2 py-1 rounded border border-bordercol bg-surface font-mono"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-primary mb-1">
                  Standardized Product Name *
                </label>
                <input
                  type="text"
                  value={selectedNode.intermediary_storage.standardized_name}
                  onChange={(e) =>
                    updateNodeIntermediaryStorage(selectedNode.node_id, {
                      ...selectedNode.intermediary_storage!,
                      standardized_name: e.target.value
                    })
                  }
                  placeholder="e.g., standardized_verified_observations"
                  className="w-full px-2 py-1 rounded border border-bordercol bg-surface"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[10px] font-bold text-primary">
                    Standardized Units *
                  </label>
                  {canonicalSchemaUnits && (
                    <button
                      type="button"
                      onClick={() =>
                        updateNodeIntermediaryStorage(selectedNode.node_id, {
                          ...selectedNode.intermediary_storage!,
                          standardized_units: canonicalSchemaUnits
                        })
                      }
                      className="text-[9px] font-bold text-tertiary hover:underline"
                      title={`Fill schema-declared units: ${canonicalSchemaUnits}`}
                    >
                      + Use Schema Units
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={selectedNode.intermediary_storage.standardized_units}
                  onChange={(e) =>
                    updateNodeIntermediaryStorage(selectedNode.node_id, {
                      ...selectedNode.intermediary_storage!,
                      standardized_units: e.target.value
                    })
                  }
                  placeholder="e.g., UTC tstzrange, Hz, prob [0-1]"
                  className="w-full px-2 py-1 rounded border border-bordercol bg-surface"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-primary mb-1">
                  Standardized Definition *
                </label>
                <input
                  type="text"
                  value={selectedNode.intermediary_storage.standardized_definition}
                  onChange={(e) =>
                    updateNodeIntermediaryStorage(selectedNode.node_id, {
                      ...selectedNode.intermediary_storage!,
                      standardized_definition: e.target.value
                    })
                  }
                  placeholder="Concise FAIR data product definition..."
                  className="w-full px-2 py-1 rounded border border-bordercol bg-surface"
                />
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <label className="text-[11px] font-semibold text-muted shrink-0">
                Temporary File Path:
              </label>
              <input
                type="text"
                value={selectedNode.intermediary_storage?.target_uri ?? './scratch/output'}
                onChange={(e) =>
                  updateNodeIntermediaryStorage(selectedNode.node_id, {
                    mode: 'temporary_file',
                    target_uri: e.target.value,
                    standardized_name: '',
                    standardized_units: '',
                    standardized_definition: ''
                  })
                }
                className="flex-1 px-2.5 py-1 rounded-lg border border-bordercol bg-canvas font-mono"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};
