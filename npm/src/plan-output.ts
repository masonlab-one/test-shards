import { formatSeconds } from './format-seconds.js';
import type { PlanFormat } from './plan-format.js';
import type { Runner } from './runner.js';
import { runnerArgs } from './runner-args.js';
import type { ShardPlan } from './shard-plan.js';
import { shellLine } from './shell-line.js';

/** One shard of a plan in a {@link PlanFormat}, ending with a new line unless it is empty. */
export function planOutput(plan: ShardPlan, shard: number, runner: Runner, format: PlanFormat): string {
  switch (format) {
    case 'args': {
      const line = shellLine(runnerArgs(plan, shard, runner));
      return line.length === 0 ? '' : `${line}\n`;
    }
    case 'files':
      return plan
        .filesOn(shard)
        .map((file) => `${file.path}\n`)
        .join('');
    case 'list':
      return list(plan, runner === 'nx' ? ['project', 'projects'] : ['file', 'files']);
    case 'json':
      return `${JSON.stringify(
        {
          shard,
          total: plan.total,
          runner,
          catchAll: plan.isCatchAll(shard),
          seconds: Math.round(plan.secondsOn(shard) * 1000) / 1000,
          args: runnerArgs(plan, shard, runner),
          files: plan.filesOn(shard).map((file) => ({
            path: file.path,
            seconds: Math.round(file.seconds * 1000) / 1000,
            measured: file.measured,
          })),
          excluded: plan.isCatchAll(shard) ? plan.filesNotOn(shard).map((file) => file.path) : [],
        },
        undefined,
        2,
      )}\n`;
  }
}

function list(plan: ShardPlan, [one, many]: readonly [string, string]): string {
  const lines = plan.files.map(
    (file) => `${String(file.shard)} ${formatSeconds(file.seconds)}${file.measured ? '' : '*'} ${file.path}`,
  );
  for (let shard = 1; shard <= plan.total; shard++) {
    const count = plan.filesOn(shard).length;
    lines.push(
      `# shard ${String(shard)}: ${formatSeconds(plan.secondsOn(shard))} s, ${String(count)} ${count === 1 ? one : many}` +
        (plan.isCatchAll(shard) ? ' (catch-all)' : ''),
    );
  }
  if (plan.files.some((file) => !file.measured)) {
    lines.push('# * = no timing; estimated');
  }
  return `${lines.join('\n')}\n`;
}
