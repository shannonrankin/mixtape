#!/usr/bin/env python3
"""
MixTape v2 — Local Personal Sign-On & Cloud/VPN Database Companion Bridge
=========================================================================
Runs strictly on loopback (127.0.0.1:8765) alongside your local MixTape studio,
matching the `annomate` personal sign-on & VPN database architecture:

1. Strict Base-vs-User Separation:
   - Reads/writes non-secret user specifications in gitignored `.user-config/user-specifications.json`.
   - Reads/writes database passwords ONLY in gitignored `.secrets/cloud_db.env` (never returned to JS).
   - Zero hardcoded private IPs, internal Cloud Run URLs, buckets, or credentials in this script.
2. Personal Google Cloud Sign-On (`@noaa.gov` / Google Identity):
   - Detects active `gcloud` CLI / Application Default Credentials (`gcloud auth login`).
   - Launches interactive browser sign-in (`gcloud auth login`) on request with zero static keys.
   - Enforces the <= 12 object GCS Autoclass exploratory listing cap.
3. Read-Protected PostgreSQL Connectivity (over Organization VPN):
   - Checks database health (`5s` timeout) and executes strictly validated `READ ONLY` `SELECT`/`WITH`
     preview queries (`statement_timeout = '15s'`, capped at <= 250 rows).
"""

from __future__ import annotations

import datetime as dt
import decimal
import json
import mimetypes
import os
import pathlib
import re
import subprocess
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any

ROOT_DIR = pathlib.Path(__file__).resolve().parent.parent
DIST_DIR = (ROOT_DIR / "dist").resolve()
USER_CONFIG_DIR = ROOT_DIR / ".user-config"
USER_SPECS_PATH = USER_CONFIG_DIR / "user-specifications.json"
SECRETS_DIR = ROOT_DIR / ".secrets"
SECRETS_ENV_PATH = SECRETS_DIR / "cloud_db.env"

ALLOWED_LOOPBACK_ORIGINS = {
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
    "http://localhost:5174",
    "http://127.0.0.1:5174",
}

FORBIDDEN_SQL_KEYWORDS = re.compile(
    r"\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|CREATE|GRANT|REVOKE|COPY|VACUUM|CALL|DO)\b",
    re.IGNORECASE,
)


def _load_env_file(path: pathlib.Path) -> dict[str, str]:
    values: dict[str, str] = {}
    if not path.exists():
        return values
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        values[k.strip()] = v.strip().strip('"').strip("'")
    return values


def load_db_password() -> str:
    env_vals = _load_env_file(SECRETS_ENV_PATH)
    pw = (
        env_vals.get("MIXTAPE_DB_PASSWORD")
        or env_vals.get("ANNOMATE_DB_PASSWORD")
        or os.getenv("MIXTAPE_DB_PASSWORD")
        or os.getenv("ANNOMATE_DB_PASSWORD")
        or ""
    )
    if pw:
        return pw
    # Optional local sibling annomate `.env` convenience fallback if present on same workstation
    sibling_env = ROOT_DIR.parent / "annomate" / ".env"
    if sibling_env.exists():
        sib_vals = _load_env_file(sibling_env)
        return sib_vals.get("ANNOMATE_DB_PASSWORD", "")
    return ""


def save_db_password(password: str) -> None:
    SECRETS_DIR.mkdir(parents=True, exist_ok=True)
    existing = _load_env_file(SECRETS_ENV_PATH)
    existing["MIXTAPE_DB_PASSWORD"] = password
    lines = [
        "# MixTape v2 — Gitignored Local Database Credentials (.secrets/cloud_db.env)",
        "# NEVER commit this file to Git.",
    ]
    for k, v in existing.items():
        lines.append(f'{k}="{v}"')
    SECRETS_ENV_PATH.write_text("\n".join(lines) + "\n", encoding="utf-8")


def load_user_specs() -> dict[str, Any] | None:
    if not USER_SPECS_PATH.exists():
        return None
    try:
        return json.loads(USER_SPECS_PATH.read_text(encoding="utf-8"))
    except Exception:
        return None


def save_user_specs(specs: dict[str, Any]) -> str:
    USER_CONFIG_DIR.mkdir(parents=True, exist_ok=True)
    USER_SPECS_PATH.write_text(json.dumps(specs, indent=2) + "\n", encoding="utf-8")
    return str(USER_SPECS_PATH)


def _gcloud_candidates() -> list[str]:
    home = pathlib.Path.home()
    return [
        "gcloud",
        "gcloud.cmd",
        str(home / "AppData" / "Local" / "Google" / "Cloud SDK" / "google-cloud-sdk" / "bin" / "gcloud.cmd"),
        "/usr/bin/gcloud",
        "/opt/homebrew/bin/gcloud",
    ]


def check_gcloud_status(configured_project: str = "") -> dict[str, Any]:
    for gcloud_bin in _gcloud_candidates():
        try:
            acct = subprocess.check_output(
                [gcloud_bin, "config", "get-value", "account"],
                text=True,
                stderr=subprocess.PIPE,
                timeout=5,
            ).strip()
            if acct and acct != "(unset)":
                tok = subprocess.check_output(
                    [gcloud_bin, "auth", "print-access-token"],
                    text=True,
                    stderr=subprocess.PIPE,
                    timeout=6,
                ).strip()
                proj = configured_project
                if not proj:
                    try:
                        p_out = subprocess.check_output(
                            [gcloud_bin, "config", "get-value", "project"],
                            text=True,
                            stderr=subprocess.PIPE,
                            timeout=4,
                        ).strip()
                        if p_out and p_out != "(unset)":
                            proj = p_out
                    except Exception:
                        pass
                if tok:
                    return {
                        "signedIn": True,
                        "account": acct,
                        "project": proj or None,
                        "message": f"Signed in as {acct} via personal gcloud session.",
                    }
        except Exception:
            continue

    return {
        "signedIn": False,
        "account": None,
        "project": configured_project or None,
        "message": "Not signed in — click 'Sign In with Personal Google Account' or run `gcloud auth login`.",
    }


def launch_gcloud_login(include_adc: bool = False) -> dict[str, Any]:
    for gcloud_bin in _gcloud_candidates():
        try:
            subprocess.check_output([gcloud_bin, "--version"], text=True, stderr=subprocess.PIPE, timeout=4)
            flags = getattr(subprocess, "CREATE_NEW_CONSOLE", 0) if os.name == "nt" else 0
            cmd = [gcloud_bin, "auth", "application-default", "login"] if include_adc else [gcloud_bin, "auth", "login"]
            subprocess.Popen(cmd, creationflags=flags)
            return {
                "ok": True,
                "message": "Opened Google Sign-In in your browser. Select your personal/agency account, then click Refresh Status.",
            }
        except Exception:
            continue
    return {
        "ok": False,
        "message": "Google Cloud SDK (`gcloud`) was not found on PATH. Install Google Cloud SDK or run `gcloud auth login` in PowerShell.",
    }


def _serialize_cell(val: Any) -> str:
    if val is None:
        return ""
    if isinstance(val, dt.datetime):
        if val.tzinfo is None:
            val = val.replace(tzinfo=dt.timezone.utc)
        return val.astimezone(dt.timezone.utc).isoformat().replace("+00:00", "Z")
    if isinstance(val, decimal.Decimal):
        return str(float(val))
    if hasattr(val, "lower") and hasattr(val, "upper"):
        return f"[{_serialize_cell(val.lower)}, {_serialize_cell(val.upper)})"
    return str(val)


def _build_conninfo(specs: dict[str, Any] | None) -> tuple[str | None, dict[str, Any]]:
    cloud_db = (specs or {}).get("cloudAndDb") or {}
    host = str(cloud_db.get("dbHost") or os.getenv("ANNOMATE_DB_HOST") or "").strip()
    port = int(cloud_db.get("dbPort") or os.getenv("ANNOMATE_DB_PORT") or 5432)
    dbname = str(cloud_db.get("dbName") or os.getenv("ANNOMATE_DB_NAME") or "").strip()
    user = str(cloud_db.get("dbUser") or os.getenv("ANNOMATE_DB_USER") or "").strip()
    password = load_db_password()

    meta = {
        "host": host or None,
        "database": dbname or None,
        "user": user or None,
        "hasSecretPassword": bool(password),
    }
    if not host or not dbname or not user:
        return None, meta
    conn = f"host={host} port={port} dbname={dbname} user={user} password='{password}' connect_timeout=5"
    return conn, meta


def check_database_health(specs: dict[str, Any] | None) -> dict[str, Any]:
    conninfo, meta = _build_conninfo(specs)
    if not conninfo:
        return {
            **meta,
            "connected": False,
            "counts": None,
            "error": "Database host, name, or user not configured yet in User Specifications.",
        }
    try:
        import psycopg  # type: ignore

        with psycopg.connect(conninfo, autocommit=True) as conn, conn.cursor() as cur:
            cur.execute("SET statement_timeout = '5s'")
            schemas = (specs or {}).get("cloudAndDb", {}).get("dbSchemas") or []
            if "makara" in schemas and "core" in schemas:
                cur.execute(
                    """
                    SELECT
                        (SELECT count(*) FROM core.annotations) AS annotations_count,
                        (SELECT count(*) FROM core.effort) AS effort_count,
                        (SELECT count(*) FROM makara.deployments) AS deployments_count,
                        (SELECT count(*) FROM makara.recordings) AS recordings_count,
                        GREATEST(0, (SELECT reltuples::bigint FROM pg_class WHERE oid = 'reconcile.findings'::regclass)) AS active_findings_count
                    """
                )
                row = cur.fetchone()
                counts = {
                    "annotations": int(row[0] or 0),
                    "efforts": int(row[1] or 0),
                    "deployments": int(row[2] or 0),
                    "recordings": int(row[3] or 0),
                    "findings": int(row[4] or 0),
                }
            else:
                cur.execute("SELECT 1")
                counts = {"ok": 1}
        return {
            **meta,
            "connected": True,
            "counts": counts,
            "error": None,
        }
    except ImportError:
        return {
            **meta,
            "connected": False,
            "counts": None,
            "error": "Python `psycopg` driver not installed in active interpreter (use Start_MixTape_Bridge.bat).",
        }
    except Exception as exc:
        return {
            **meta,
            "connected": False,
            "counts": None,
            "error": f"VPN / DB unreachable: {exc}",
        }


def execute_readonly_preview(specs: dict[str, Any] | None, sql: str, max_rows: int = 100) -> dict[str, Any]:
    cleaned = (sql or "").strip().rstrip(";").strip()
    no_comments = re.sub(r"--[^\n]*", " ", cleaned)
    no_comments = re.sub(r"/\*.*?\*/", " ", no_comments, flags=re.DOTALL).strip()
    if not re.match(r"^(SELECT|WITH)\b", no_comments, re.IGNORECASE):
        return {"ok": False, "error": "Only read-only SELECT or WITH queries are permitted."}
    if FORBIDDEN_SQL_KEYWORDS.search(no_comments):
        return {"ok": False, "error": "Mutating or DDL SQL keywords are blocked in read-only bridge mode."}

    conninfo, _ = _build_conninfo(specs)
    if not conninfo:
        return {"ok": False, "error": "Configure database host, name, and user in User Specifications first."}

    safe_limit = max(5, min(250, int(max_rows or 100)))
    try:
        import psycopg  # type: ignore

        with psycopg.connect(conninfo, autocommit=False) as conn, conn.cursor() as cur:
            cur.execute("SET TRANSACTION READ ONLY")
            cur.execute("SET LOCAL statement_timeout = '15s'")
            cur.execute(cleaned)
            cols = [d.name for d in (cur.description or [])]
            raw_rows = cur.fetchmany(safe_limit + 1)
            truncated = len(raw_rows) > safe_limit
            sliced = raw_rows[:safe_limit]
            rows = [
                {cols[idx]: _serialize_cell(val) for idx, val in enumerate(r)}
                for r in sliced
            ]
        return {
            "ok": True,
            "columns": cols,
            "rows": rows,
            "rowCount": len(rows),
            "truncated": truncated,
        }
    except Exception as exc:
        return {"ok": False, "error": str(exc)}


def list_gcs_prefix(specs: dict[str, Any] | None, gs_uri: str, max_objects: int = 6) -> dict[str, Any]:
    if not gs_uri.startswith("gs://"):
        return {"ok": False, "error": "GCS URI must start with gs://"}
    without = gs_uri[5:]
    parts = without.split("/", 1)
    bucket_name = parts[0].strip()
    prefix = parts[1] if len(parts) > 1 else ""
    safe_cap = max(1, min(12, int(max_objects or 6)))
    project = str(((specs or {}).get("cloudAndDb") or {}).get("gcpProjectId") or "").strip() or None

    try:
        from google.cloud import storage  # type: ignore

        client = storage.Client(project=project) if project else storage.Client()
        blobs = client.list_blobs(bucket_name, prefix=prefix, max_results=safe_cap)
        items = [
            {
                "uri": f"gs://{bucket_name}/{b.name}",
                "sizeBytes": int(b.size or 0),
                "storageClass": str(b.storage_class or "STANDARD"),
            }
            for b in blobs
        ]
        return {"ok": True, "objects": items}
    except Exception as exc:
        return {"ok": False, "error": f"GCS listing failed (verify `gcloud auth login` / bucket ACL): {exc}"}


class MixTapeBridgeHandler(BaseHTTPRequestHandler):
    def log_message(self, fmt: str, *args: Any) -> None:
        return  # Keep console clean and never log request payloads

    def _cors_origin(self) -> str | None:
        origin = self.headers.get("Origin", "")
        if origin in ALLOWED_LOOPBACK_ORIGINS:
            return origin
        if origin.startswith("http://localhost:") or origin.startswith("http://127.0.0.1:"):
            return origin
        return None

    def _send_json(self, status_code: int, payload: dict[str, Any]) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        origin = self._cors_origin()
        if origin:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Access-Control-Allow-Headers", "Content-Type, X-MixTape-Local-Bridge")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.end_headers()
        self.wfile.write(body)

    def _check_csrf_guard(self) -> bool:
        return self.headers.get("X-MixTape-Local-Bridge") == "1"

    def do_OPTIONS(self) -> None:
        self._send_json(200, {"ok": True})

    def do_GET(self) -> None:
        if self.path.startswith("/api/"):
            if not self._check_csrf_guard():
                self._send_json(403, {"ok": False, "error": "Missing X-MixTape-Local-Bridge header."})
                return

            if self.path.startswith("/api/health"):
                specs = load_user_specs()
                gcp_proj = str(((specs or {}).get("cloudAndDb") or {}).get("gcpProjectId") or "")
                gcloud_info = check_gcloud_status(gcp_proj)
                db_info = check_database_health(specs)
                self._send_json(
                    200,
                    {
                        "ok": True,
                        "bridge": "online",
                        "gcloud": gcloud_info,
                        "database": db_info,
                        "userSpecs": specs,
                    },
                )
                return

            self._send_json(404, {"ok": False, "error": "Unknown API endpoint."})
            return

        # Static fallback server for pre-built ./dist when Node/Vite is unavailable on a workstation
        if DIST_DIR.exists():
            clean_rel = urllib.parse.unquote(self.path.split("?", 1)[0]).lstrip("/") or "index.html"
            candidate = (DIST_DIR / clean_rel).resolve()
            if not str(candidate).startswith(str(DIST_DIR)):
                self._send_json(403, {"ok": False, "error": "Forbidden path."})
                return
            if not candidate.is_file():
                candidate = DIST_DIR / "index.html"
            if candidate.is_file():
                raw = candidate.read_bytes()
                mime, _ = mimetypes.guess_type(str(candidate))
                self.send_response(200)
                self.send_header("Content-Type", mime or "application/octet-stream")
                self.send_header("Content-Length", str(len(raw)))
                self.end_headers()
                self.wfile.write(raw)
                return

        self._send_json(
            200,
            {
                "ok": True,
                "service": "MixTape v2 Local Cloud & VPN DB Bridge",
                "hint": "Open MixTape at http://localhost:5173 (or double-click Start_MixTape.bat).",
            },
        )

    def do_POST(self) -> None:
        if not self._check_csrf_guard():
            self._send_json(403, {"ok": False, "error": "Missing X-MixTape-Local-Bridge header."})
            return

        length = int(self.headers.get("Content-Length", "0") or 0)
        if length > 512 * 1024:
            self._send_json(413, {"ok": False, "error": "Payload exceeds 512 KB cap."})
            return

        raw_body = self.rfile.read(length).decode("utf-8") if length > 0 else "{}"
        try:
            data = json.loads(raw_body)
        except Exception:
            self._send_json(400, {"ok": False, "error": "Invalid JSON body."})
            return

        if self.path == "/api/user-specs":
            user_specs = data.get("userSpecs")
            if not isinstance(user_specs, dict):
                self._send_json(400, {"ok": False, "error": "Missing userSpecs object."})
                return
            saved_path = save_user_specs(user_specs)
            pw = str(data.get("dbPasswordForSecretsEnv") or "").strip()
            if pw:
                save_db_password(pw)
            self._send_json(200, {"ok": True, "savedPath": saved_path})
            return

        if self.path == "/api/auth/gcloud-login":
            include_adc = bool(data.get("includeAdc", False))
            self._send_json(200, launch_gcloud_login(include_adc=include_adc))
            return

        if self.path == "/api/db/query-preview":
            specs = load_user_specs()
            sql = str(data.get("sql") or "")
            max_rows = int(data.get("maxRows") or 100)
            self._send_json(200, execute_readonly_preview(specs, sql, max_rows))
            return

        if self.path == "/api/gcs/list-prefix":
            specs = load_user_specs()
            gs_uri = str(data.get("gsUri") or "")
            max_objs = int(data.get("maxObjects") or 6)
            self._send_json(200, list_gcs_prefix(specs, gs_uri, max_objs))
            return

        self._send_json(404, {"ok": False, "error": "Unknown endpoint."})


def main() -> None:
    port = int(os.getenv("MIXTAPE_BRIDGE_PORT", "8765"))
    server = ThreadingHTTPServer(("127.0.0.1", port), MixTapeBridgeHandler)
    print("==================================================================")
    print(f" MixTape v2 Local Cloud & VPN DB Bridge running on 127.0.0.1:{port}")
    print(" - User Specs : .user-config/user-specifications.json (gitignored)")
    print(" - DB Secrets : .secrets/cloud_db.env (gitignored)")
    print(" - Keep this window open (minimize) while using MixTape locally.")
    print("==================================================================")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down MixTape Bridge.")
        server.server_close()


if __name__ == "__main__":
    main()
