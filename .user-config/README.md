# Local User Settings & Credentials Isolation (`.user-config/` & `.secrets/`)

MixTape v2 strictly separates **global repository defaults** (`mixtape.config.json`, `profiles/*`, `themes/themes.json`) from **personal user settings and credentials**:

1. **Personal User Preferences (`user-settings.json` / `.yaml`):**
   - Theme customizations, Day/Night mode, working environment (`Sandbox` / `Local` / `Cloud`), default GitHub repository handle, and custom category order are persisted in your browser's isolated `mixtape_v2_user_settings_v1` store (never mutating shared repository files).
   - Exported personal config files (`mixtape-user-settings.json` / `.yaml`) can be saved locally into this `.user-config/` directory, which is protected by `.gitignore`.

2. **Passwords, Tokens & Database Secrets (`.secrets/`):**
   - Any enterprise database connection strings, OAuth tokens, or private keys must live strictly in `.secrets/` or `.env.local` (both gitignored) and are **never** written into browser `localStorage`, exported Mix JSONs, or Git-tracked files.
   - `scripts/security-audit.mjs` and `scripts/verify-offline.ps1` verify both zero secrets in tracked files and active `.gitignore` protection.
