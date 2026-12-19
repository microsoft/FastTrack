import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const toolDirectory = dirname(fileURLToPath(import.meta.url));
const catalogPath = join(toolDirectory, '..', '..', 'catalog.json');

// catalog.json and the pages under r/ are generated and not committed. Scripts that read
// them call this first, so they always see the current resource files rather than a
// leftover local build. A build takes about a second.
export function freshCatalog() {
  const result = spawnSync(process.execPath, [join(toolDirectory, 'index.js')], { cwd: toolDirectory, encoding: 'utf8' });
  if (result.status !== 0) {
    process.stderr.write(`${result.stdout}${result.stderr}`);
    throw new Error('The catalog could not be built. Fix the errors above, then run npm run build.');
  }
  return catalogPath;
}
