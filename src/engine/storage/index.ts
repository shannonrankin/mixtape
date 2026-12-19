import type {
  CatalogComponent,
  ManagerProject,
  ManagerSubTask,
  SharingCode,
  WorkflowDefinition
} from '../../types/mixtape';
import { computeTopologicalOrder } from '../layout';
import { propagateSharingCode } from '../extensions';

export interface StudioStorageAdapter {
  readonly mode: 'static_local' | 'postgres_api';
  readonly label: string;
  loadProjects(): Promise<ManagerProject[]>;
  saveProjects(projects: ManagerProject[]): Promise<void>;
}

const LOCAL_FALLBACK_KEY = 'mixtape_v2_manager_projects_v1';

/**
 * 1. StaticLocalStorageAdapter — Persists Studio Manager projects in IndexedDB
 * (with synchronous localStorage mirror) for zero-backend static GitHub Pages deployments.
 */
export class StaticLocalStorageAdapter implements StudioStorageAdapter {
  readonly mode = 'static_local' as const;
  readonly label = 'Browser IndexedDB + Portable JSON Logs (Static Mode)';
  private dbName: string;

  constructor(dbName = 'mixtape_v2_studio_manager') {
    this.dbName = dbName;
  }

  private openDb(): Promise<IDBDatabase | null> {
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    return new Promise((resolve) => {
      try {
        const req = indexedDB.open(this.dbName, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('projects')) {
            db.createObjectStore('projects', { keyPath: 'id' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  async loadProjects(): Promise<ManagerProject[]> {
    const db = await this.openDb();
    if (db) {
      const fromIdb = await new Promise<ManagerProject[] | null>((resolve) => {
        try {
          const tx = db.transaction('projects', 'readonly');
          const store = tx.objectStore('projects');
          const req = store.getAll();
          req.onsuccess = () => resolve((req.result as ManagerProject[]) ?? []);
          req.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      });
      db.close();
      if (fromIdb && fromIdb.length > 0) return fromIdb;
    }

    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(LOCAL_FALLBACK_KEY);
      if (raw) {
        try {
          return JSON.parse(raw) as ManagerProject[];
        } catch {
          return [];
        }
      }
    }
    return [];
  }

  async saveProjects(projects: ManagerProject[]): Promise<void> {
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(LOCAL_FALLBACK_KEY, JSON.stringify(projects));
      } catch {
        // Ignore storage quota warning
      }
    }
    const db = await this.openDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction('projects', 'readwrite');
        const store = tx.objectStore('projects');
        store.clear();
        for (const p of projects) {
          store.put(p);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
    db.close();
  }
}

/**
 * 2. PostgresEnterpriseAdapter (`annomate_app` DML-only pattern) — Clean enterprise contract
 * for Cloud Run + IAP deployments backed by PostgreSQL RBAC tables (`app_roles`, `app_users`,
 * `app_user_org_permissions`, `app_audit_log`).
 *
 * Security & Honesty Guardrails:
 * - Enforces same-origin (or relative `/api/...`) endpoint before sending `credentials: 'include'` IAP cookies.
 * - Never writes plaintext `localStorage` copies when a live enterprise API is configured.
 * - Surfaces an explicit status notice (instead of silent pretension) when unconfigured in static mode.
 */
export class PostgresEnterpriseAdapter implements StudioStorageAdapter {
  readonly mode = 'postgres_api' as const;
  readonly label = 'Enterprise PostgreSQL + IAP RBAC Adapter (annomate_app Pattern)';
  private apiBaseUrl: string | null;
  private offlineFallback = new StaticLocalStorageAdapter();

  constructor(apiBaseUrl: string | null) {
    this.apiBaseUrl = apiBaseUrl;
  }

  private resolveSafeSameOriginEndpoint(): string | null {
    if (!this.apiBaseUrl || !this.apiBaseUrl.trim()) return null;
    const raw = this.apiBaseUrl.trim();
    if (raw.startsWith('/')) {
      return `${raw.replace(/\/$/, '')}/api/v1/manager/projects`;
    }
    if (typeof window !== 'undefined') {
      try {
        const parsed = new URL(raw);
        if (parsed.origin === window.location.origin) {
          return `${parsed.toString().replace(/\/$/, '')}/api/v1/manager/projects`;
        }
      } catch {
        return null;
      }
    }
    throw new Error(
      'Blocked cross-origin PostgresEnterpriseAdapter URL: credentials:"include" requires a same-origin IAP endpoint.'
    );
  }

  getStatusNotice(): string | null {
    if (!this.apiBaseUrl || !this.apiBaseUrl.trim()) {
      return 'Static Deployment Notice: No same-origin annomate_app PostgreSQL API is configured in mixtape.config.json; mirroring Studio Manager state to local IndexedDB.';
    }
    return null;
  }

  async loadProjects(): Promise<ManagerProject[]> {
    const endpoint = this.resolveSafeSameOriginEndpoint();
    if (!endpoint) {
      return this.offlineFallback.loadProjects();
    }
    const resp = await fetch(endpoint, {
      method: 'GET',
      credentials: 'include'
    });
    if (!resp.ok) throw new Error(`Enterprise adapter HTTP ${resp.status}`);
    return (await resp.json()) as ManagerProject[];
  }

  async saveProjects(projects: ManagerProject[]): Promise<void> {
    const endpoint = this.resolveSafeSameOriginEndpoint();
    if (!endpoint) {
      await this.offlineFallback.saveProjects(projects);
      return;
    }
    // Live enterprise mode: persist strictly to IAP-protected PostgreSQL (zero shared-workstation localStorage leak)
    const resp = await fetch(endpoint, {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projects })
    });
    if (!resp.ok) throw new Error(`Enterprise adapter save failed (HTTP ${resp.status})`);
  }
}

/**
 * Scaffolds a tracked Studio Manager Project mapping 1:1 to GitHub Issues & Sub-Issues
 * for the workflow, every component step, and every port wire linkage.
 */
export function buildProjectFromWorkflowTemplate(
  workflow: WorkflowDefinition,
  catalog: CatalogComponent[],
  options: {
    projectName: string;
    initialDatasetUri: string;
    ownerPoc: string;
    issueBaseNumber?: number;
  }
): ManagerProject {
  const catMap = new Map(catalog.map((c) => [c.id, c]));
  const ordered = computeTopologicalOrder(workflow);
  const now = new Date();
  const baseIssue = options.issueBaseNumber ?? Math.floor(100 + Math.random() * 800);
  const rootIssue = `#${baseIssue}`;

  const allSharing: (SharingCode | undefined)[] = ordered.map(
    ({ node }) => catMap.get(node.component_id)?.default_sharing_code
  );
  const projectSharing = propagateSharingCode(allSharing);

  const subTasks: ManagerSubTask[] = [];
  let subCounter = 1;

  ordered.forEach(({ stageIndex, node }, idx) => {
    const comp = catMap.get(node.component_id);
    const isEntry = stageIndex === 0;
    const expectedStart = new Date(now.getTime() + stageIndex * 3600 * 1000 * 6).toISOString();

    subTasks.push({
      id: `task-step-${node.node_id}-${Date.now().toString(36)}`,
      kind: 'component_step',
      githubIssueNumber: `#${baseIssue}.${subCounter++}`,
      parentIssueNumber: rootIssue,
      title: node.label_override || comp?.short_name || node.component_id,
      nodeId: node.node_id,
      poc: node.assigned_poc || options.ownerPoc || 'Lead Analyst',
      permission: 'manage',
      status: isEntry ? 'available' : 'queued',
      sharingCode: comp?.default_sharing_code ?? projectSharing,
      available_at: isEntry ? now.toISOString() : null,
      active_at: null,
      completed_at: null,
      expected_next_start: expectedStart,
      delay_notes: idx === 1 ? 'Awaiting calibration curve confirmation from cruise log.' : '',
      warnings: [],
      offline_run: false,
      qaqc_attached: null,
      prior_qaqc_attached_id: null
    });
  });

  workflow.edges.forEach((edge) => {
    const srcNode = workflow.nodes.find((n) => n.node_id === edge.source);
    const tgtNode = workflow.nodes.find((n) => n.node_id === edge.target);
    subTasks.push({
      id: `task-wire-${edge.id}-${Date.now().toString(36)}`,
      kind: 'wire_linkage',
      githubIssueNumber: `#${baseIssue}.${subCounter++}`,
      parentIssueNumber: rootIssue,
      title: `Wire: ${srcNode?.label_override || edge.source} (${edge.sourceHandle.replace(/^out:/, '')}) -> ${tgtNode?.label_override || edge.target} (${edge.targetHandle.replace(/^in:/, '')})`,
      edgeId: edge.id,
      poc: tgtNode?.assigned_poc || options.ownerPoc || 'Data Steward',
      permission: 'comment',
      status: 'queued',
      sharingCode: projectSharing,
      available_at: null,
      active_at: null,
      completed_at: null,
      expected_next_start: null,
      delay_notes: '',
      warnings: [],
      offline_run: false,
      qaqc_attached: null,
      prior_qaqc_attached_id: null
    });
  });

  return {
    id: `proj-${Date.now().toString(36)}`,
    name: options.projectName,
    templateWorkflowId: workflow.id,
    workflowSnapshot: {
      ...workflow,
      schema_mappings: workflow.schema_mappings.map((m, idx) =>
        idx === 0 && options.initialDatasetUri
          ? { ...m, dataset_variable: options.initialDatasetUri }
          : m
      )
    },
    initialDatasetUri: options.initialDatasetUri,
    githubRootIssueNumber: rootIssue,
    ownerPoc: options.ownerPoc,
    rolePermission: 'manage',
    sharingCode: projectSharing,
    created_at: now.toISOString(),
    updated_at: now.toISOString(),
    subTasks
  };
}

export interface ManagerQueryFilterResult {
  matchedSubTasks: { project: ManagerProject; subTask: ManagerSubTask; frictionHours: number }[];
  explanation: string;
}

/**
 * Deterministic Local "Manager Assistant" Query Engine (zero LLM API keys required).
 * Supports natural keywords & structured tokens: `delayed`, `bottlenecks`, `warnings`,
 * `offline`, `qaqc`, `wires`, `steps`, `poc:<name>`, `status:<status>`, `sharing:<code>`.
 */
export function queryManagerProjects(
  projects: ManagerProject[],
  rawQuery: string
): ManagerQueryFilterResult {
  const q = rawQuery.trim().toLowerCase();
  const rows: { project: ManagerProject; subTask: ManagerSubTask; frictionHours: number }[] = [];

  for (const project of projects) {
    for (const subTask of project.subTasks) {
      let frictionHours = 0;
      if (subTask.available_at) {
        const endRef = subTask.active_at
          ? new Date(subTask.active_at).getTime()
          : Date.now();
        frictionHours = Math.max(
          0,
          Math.round(((endRef - new Date(subTask.available_at).getTime()) / 3600000) * 10) / 10
        );
      }
      rows.push({ project, subTask, frictionHours });
    }
  }

  if (!q) {
    return {
      matchedSubTasks: rows,
      explanation: `Showing all ${rows.length} tracked steps and wire linkages across ${projects.length} project(s).`
    };
  }

  const tokens = q.split(/\s+/);
  const filtered = rows.filter(({ project, subTask, frictionHours }) => {
    return tokens.every((tok) => {
      if (tok === 'delayed' || tok === 'delays' || tok === 'bottleneck' || tok === 'bottlenecks') {
        const pastExpected =
          subTask.expected_next_start &&
          subTask.status !== 'done' &&
          new Date(subTask.expected_next_start).getTime() < Date.now();
        return Boolean(subTask.delay_notes.trim()) || frictionHours >= 4 || Boolean(pastExpected);
      }
      if (tok === 'warning' || tok === 'warnings' || tok === 'errors' || tok === 'blocked') {
        return subTask.warnings.length > 0 || subTask.status === 'blocked';
      }
      if (tok === 'offline') {
        return subTask.offline_run;
      }
      if (tok === 'wires' || tok === 'wire') {
        return subTask.kind === 'wire_linkage';
      }
      if (tok === 'steps' || tok === 'components') {
        return subTask.kind === 'component_step';
      }
      if (tok === 'qaqc') {
        return Boolean(subTask.qaqc_attached);
      }
      if (tok.startsWith('poc:')) {
        const val = tok.slice(4);
        return subTask.poc.toLowerCase().includes(val);
      }
      if (tok.startsWith('status:')) {
        const val = tok.slice(7);
        return subTask.status.toLowerCase().includes(val);
      }
      if (tok.startsWith('sharing:')) {
        const val = tok.slice(8);
        return subTask.sharingCode.toLowerCase().includes(val);
      }
      const haystack = `${project.name} ${subTask.title} ${subTask.poc} ${subTask.delay_notes} ${subTask.githubIssueNumber} ${subTask.sharingCode}`.toLowerCase();
      return haystack.includes(tok);
    });
  });

  return {
    matchedSubTasks: filtered,
    explanation: `Deterministic filter "${rawQuery}" matched ${filtered.length} of ${rows.length} items.`
  };
}
