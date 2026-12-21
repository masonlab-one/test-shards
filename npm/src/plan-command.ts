import { appendFileSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { defaultPatterns } from './default-patterns.js';
import { discoverFiles } from './discover-files.js';
import { githubOutputs } from './github-outputs.js';
import type { CliIo } from './cli-io.js';
import type { PlanFormat } from './plan-format.js';
import { planOutput } from './plan-output.js';
import { planShards } from './plan-shards.js';
import { runners } from './runners.js';
import { TestShardsError } from './test-shards-error.js';
import { Timings } from './timings.js';
import { UsageError } from './usage-error.js';
import { oneOfOption } from './one-of-option.js';
import { wholeNumberOption } from './whole-number-option.js';

const formats: readonly PlanFormat[] = ['args', 'files', 'list', 'json'];

/** `test-shards plan`: finds the test files, splits them and prints one shard. */
export function planCommand(args: readonly string[], io: CliIo): void {
  const { values, positionals } = parseArgs({
    args: [...args],
    allowPositionals: true,
    strict: true,
    options: {
      shard: { type: 'string', short: 'i' },
      total: { type: 'string', short: 'n' },
      runner: { type: 'string', short: 'r', default: 'vitest' },
      dir: { type: 'string', short: 'd' },
      ignore: { type: 'string', multiple: true },
      'files-from': { type: 'string' },
      timings: { type: 'string', short: 't' },
      'seconds-per-file': { type: 'string' },
      format: { type: 'string', short: 'f', default: 'args' },
      'github-output': { type: 'string' },
    },
  });
  const total = wholeNumberOption(values.total, '--total', 1, 1000);
  const shard = wholeNumberOption(values.shard, '--shard', 1, total);
  const runner = oneOfOption(values.runner, runners, '--runner');
  const format = oneOfOption(values.format, formats, '--format');
  const secondsPerFile = values['seconds-per-file'] === undefined ? undefined : Number(values['seconds-per-file']);
  if (secondsPerFile !== undefined && (!Number.isFinite(secondsPerFile) || secondsPerFile < 0)) {
    throw new UsageError(
      `--seconds-per-file must be a number, zero or more, not '${values['seconds-per-file'] ?? ''}'.`,
    );
  }

  const files =
    values['files-from'] === undefined
      ? discoverFiles({
          patterns: positionals.length > 0 ? positionals : defaultPatterns(runner),
          ignore: values.ignore,
          dir: values.dir,
          cwd: io.cwd,
        })
      : readFileList(resolve(io.cwd, values['files-from']));
  if (files.length === 0) {
    throw new TestShardsError(
      `No test file matches ${(positionals.length > 0 ? positionals : defaultPatterns(runner)).join(', ')}` +
        `${values.dir === undefined ? '' : ` in '${values.dir}'`}.`,
    );
  }
  const timings = values.timings === undefined ? undefined : Timings.read(resolve(io.cwd, values.timings));
  const plan = planShards(files, { total, timings, secondsPerFile });
  io.stdout(planOutput(plan, shard, runner, format));
  if (values['github-output'] !== undefined) {
    appendFileSync(resolve(io.cwd, values['github-output']), githubOutputs(plan, shard, runner));
  }
}

function readFileList(path: string): string[] {
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch {
    throw new TestShardsError(`File list '${path}' does not exist.`);
  }
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'));
}
