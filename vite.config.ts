import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Copies domain configuration files (mixtape.config.json, /catalog, /schemas,
 * /workflows, /review-rules, /examples) to dist/ on build and serves them directly
 * in dev so adopters can fork the repo and edit root JSON files with zero code changes.
 */
function domainConfigAssetsPlugin(): Plugin {
  const rootDirs = ['catalog', 'schemas', 'workflows', 'review-rules', 'examples'];
  const rootFiles = ['mixtape.config.json'];

  const copyRecursive = (src: string, dest: string) => {
    if (!fs.existsSync(src)) return;
    const stat = fs.statSync(src);
    if (stat.isDirectory()) {
      fs.mkdirSync(dest, { recursive: true });
      for (const entry of fs.readdirSync(src)) {
        copyRecursive(path.join(src, entry), path.join(dest, entry));
      }
    } else {
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(src, dest);
    }
  };

  return {
    name: 'mixtape-domain-assets',
    closeBundle() {
      const outDir = path.resolve(process.cwd(), 'dist');
      for (const file of rootFiles) {
        copyRecursive(path.resolve(process.cwd(), file), path.join(outDir, file));
      }
      for (const dir of rootDirs) {
        copyRecursive(path.resolve(process.cwd(), dir), path.join(outDir, dir));
      }
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), domainConfigAssetsPlugin()],
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'zustand'],
          'vendor-graph': ['@xyflow/react', 'dagre'],
          'vendor-icons': ['lucide-react'],
        },
      },
    },
  },
});
