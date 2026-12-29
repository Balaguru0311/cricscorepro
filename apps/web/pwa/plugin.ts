import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

/** Writes sw.js with the list of files this build produced. */
export function serviceWorker(): Plugin {
  const root = join(import.meta.dirname, '..');
  return {
    name: 'cricscore-service-worker',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const publicFiles = readdirSync(join(root, 'public'));
      // The page is listed as "/": Cloudflare redirects /index.html there, which would break offline.
      const built = [...Object.keys(bundle), ...publicFiles].filter((f) => f !== 'index.html');
      const files = ['/', ...new Set(built.map((f) => `/${f}`))];
      // A new cache name whenever any file changes, so phones pick up the new version.
      const hash = createHash('sha256').update(files.join());
      for (const item of Object.values(bundle)) hash.update(item.type === 'chunk' ? item.code : item.source);
      for (const file of publicFiles) hash.update(readFileSync(join(root, 'public', file)));
      const source = readFileSync(join(root, 'pwa', 'sw.js'), 'utf8')
        .replace("'__CACHE__'", JSON.stringify(`cricscore-${hash.digest('hex').slice(0, 10)}`))
        .replace('= __FILES__', `= ${JSON.stringify(files)}`);
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}
