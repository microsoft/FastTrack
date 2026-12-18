import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const toolDirectory = dirname(fileURLToPath(import.meta.url));
const catalogPath = join(toolDirectory, '..', '..', 'catalog.json');

// catalog.json is generated at publish time and is not committed. Scripts that read it
// call this first so they also work on a fresh checkout.
export function ensureCatalog() {
  if (existsSync(catalogPath)) return catalogPath;
  const result = spawnSync(process.execPath, [join(toolDirectory, 'index.js')], { cwd: toolDirectory, stdio: 'inherit' });
  if (result.status !== 0 || !existsSync(catalogPath)) {
    throw new Error('catalog.json could not be generated. Fix the errors above, then run npm run build.');
  }
  return catalogPath;
}
