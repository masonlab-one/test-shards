import { readFileSync } from 'node:fs';
import type { CliIo } from './cli-io.js';
import { learnCommand } from './learn-command.js';
import { planCommand } from './plan-command.js';
import { TestShardsError } from './test-shards-error.js';
import { UsageError } from './usage-error.js';

const help = `Usage: test-shards <command> [options]

Splits test files across parallel CI jobs by how long each took last time.

Commands:
  plan [<pattern>...]   Find test files, split them over --total shards and print one shard.
    -i, --shard <k>            This shard, 1 to --total. Required.
    -n, --total <n>            Number of shards, 1 to 1000. Required.
    -r, --runner <runner>      vitest (default), jest, playwright, angular (ng test) or nx (nx run-many,
                               whole projects): the argument form and default patterns.
    -d, --dir <dir>            Folder to search (for Playwright, its testDir). Default: the working folder.
        --ignore <glob>        Leave out matching files (repeatable). node_modules and .git are always left out.
        --files-from <file>    Split the files listed in <file>, one per line, instead of searching.
    -t, --timings <file>       Seconds per file, from 'test-shards learn'.
        --seconds-per-file <s> Estimate for a file with no timing. Default: the median of the timed files, else 1.
    -f, --format <format>      args (default), files, list or json.
        --github-output <file> Also append GitHub Actions outputs to <file> (pass "$GITHUB_OUTPUT").
        --target <target>      nx: split the projects that have this target. Default: test.
        --first <a,b>          nx: put these projects on shard 1 (repeatable).

  learn <report>...     Sum seconds per test file from JUnit XML, Playwright JSON, Vitest JSON or Jest JSON reports.
    -p, --previous <file>      Earlier timings to merge with; newer values win. A missing file is fine.
    -o, --output <file>        Write here instead of standard output.
    -f, --format <format>      json (default) or text ('seconds path' lines).
        --root <dir>           Make absolute paths in reports relative to <dir>. Default: the working folder.
        --nx                   Sum the seconds per Nx project of the workspace at --root, for --runner nx.

Options:
  -h, --help     Show this help.
  -v, --version  Show the version.

Docs: https://docs.masonlab.one/packages/test-shards/
`;

/**
 * Runs the command line. Exit codes: 0 done, 1 an expected failure (a missing file, a malformed report), 2 a usage
 * error.
 */
export function runCli(args: readonly string[], io: CliIo): number {
  const [command, ...rest] = args;
  try {
    switch (command) {
      case 'plan':
        planCommand(rest, io);
        return 0;
      case 'learn':
        learnCommand(rest, io);
        return 0;
      case undefined:
      case '-h':
      case '--help':
      case 'help':
        io.stdout(help);
        return command === undefined ? 2 : 0;
      case '-v':
      case '--version':
        io.stdout(`${version()}\n`);
        return 0;
      default:
        throw new UsageError(`Unknown command '${command}'.`);
    }
  } catch (error) {
    if (error instanceof TestShardsError) {
      io.stderr(`test-shards: ${error.message}\n`);
      return 1;
    }
    if (error instanceof UsageError || isParseArgsError(error)) {
      io.stderr(`test-shards: ${(error as Error).message}\nRun 'test-shards --help' for usage.\n`);
      return 2;
    }
    throw error;
  }
}

function isParseArgsError(error: unknown): boolean {
  return error instanceof TypeError && 'code' in error && String(error.code).startsWith('ERR_PARSE_ARGS_');
}

function version(): string {
  const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };
  return manifest.version;
}
