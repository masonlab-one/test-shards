import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { compareOrdinal } from './compare-ordinal.js';
import { normalisePath } from './normalise-path.js';
import type { NxProject } from './nx-project.js';
import { TestShardsError } from './test-shards-error.js';

/**
 * The projects of the Nx workspace at `cwd`, from `nx graph --file=stdout`, run with the workspace's own `nx`
 * package. One call gives every project's name, root and targets.
 *
 * @throws {@link TestShardsError} when the workspace has no `nx` package or `nx graph` fails.
 */
export function nxProjects(cwd: string): NxProject[] {
  let nxBin: string;
  try {
    const manifestPath = createRequire(join(resolve(cwd), 'package.json')).resolve('nx/package.json');
    const manifest = createRequire(manifestPath)('./package.json') as { bin?: string | Record<string, string> };
    const bin = typeof manifest.bin === 'string' ? manifest.bin : manifest.bin?.['nx'];
    if (bin === undefined) {
      throw new Error('no nx bin');
    }
    nxBin = join(dirname(manifestPath), bin);
  } catch {
    throw new TestShardsError(`No 'nx' package found from '${cwd}'. Run in the Nx workspace, after installing it.`);
  }

  let output: string;
  try {
    output = execFileSync(process.execPath, [nxBin, 'graph', '--file=stdout'], {
      cwd,
      encoding: 'utf8',
      maxBuffer: 256 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (error) {
    const { stderr } = error as { stderr?: string | Buffer };
    const detail = (typeof stderr === 'string' ? stderr : (stderr?.toString('utf8') ?? '')).trim();
    throw new TestShardsError(`'nx graph --file=stdout' failed${detail.length > 0 ? `: ${detail}` : '.'}`);
  }

  // Nx can print notices before the JSON; the graph starts at the first brace.
  const start = output.indexOf('{');
  let graph: unknown;
  try {
    graph = JSON.parse(start < 0 ? output : output.slice(start));
  } catch {
    throw new TestShardsError("'nx graph --file=stdout' did not print a project graph.");
  }
  const nodes = (graph as { graph?: { nodes?: Record<string, unknown> } }).graph?.nodes ?? {};
  return Object.entries(nodes)
    .map(([key, node]): NxProject => {
      const data = (node as { name?: string; data?: { root?: string; targets?: Record<string, unknown> } }).data;
      const root = normalisePath(data?.root ?? '.').replace(/\/$/, '');
      return {
        name: (node as { name?: string }).name ?? key,
        root: root === '' ? '.' : root,
        targets: Object.keys(data?.targets ?? {}).sort(compareOrdinal),
      };
    })
    .sort((a, b) => compareOrdinal(a.name, b.name));
}
