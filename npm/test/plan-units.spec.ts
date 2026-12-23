import { describe, expect, it } from 'vitest';
import { planUnits } from '../src/plan-units.js';
import { TestShardsError } from '../src/test-shards-error.js';
import { Timings } from '../src/timings.js';

const timings = new Timings({ web: 40, 'web-e2e': 30, api: 20, docs: 5 });
const shardsOf = (plan: ReturnType<typeof planUnits>): string[][] =>
  Array.from({ length: plan.total }, (_, index) => plan.filesOn(index + 1).map((file) => file.path));

describe('planUnits', () => {
  it('keeps names that contain one another together by default, as planShards does', () => {
    expect(shardsOf(planUnits(['web', 'web-e2e', 'api', 'docs'], { total: 2, timings }))).toEqual([
      ['web', 'web-e2e'],
      ['api', 'docs'],
    ]);
  });

  it('balances exact names one by one without grouping', () => {
    const plan = planUnits(['web', 'web-e2e', 'api', 'docs'], { total: 2, timings }, { groupContained: false });

    expect(shardsOf(plan)).toEqual([
      ['docs', 'web'],
      ['api', 'web-e2e'],
    ]);
  });

  it('puts the first units on shard 1 before balancing the rest', () => {
    const plan = planUnits(
      ['web', 'web-e2e', 'api', 'docs'],
      { total: 2, timings },
      { first: ['docs'], groupContained: false },
    );

    // docs (5 s) is placed first; then web (40) goes to the empty shard 2 and the rest fill shard 1.
    expect(shardsOf(plan)).toEqual([['api', 'docs', 'web-e2e'], ['web']]);
    expect(plan.files[0]?.path).toBe('docs');
    expect(
      shardsOf(
        planUnits(['web', 'api', 'docs'], { total: 3, timings }, { first: ['docs', 'api'], groupContained: false }),
      ),
    ).toEqual([['api', 'docs'], ['web'], []]);
  });

  it('refuses a first unit that is not in the plan', () => {
    expect(() => planUnits(['web', 'api'], { total: 2 }, { first: ['webb', 'api'] })).toThrow(
      new TestShardsError("Not in the plan, so it can't go first: webb."),
    );
  });

  it('looks project timings up by exact name, so one name ending with another takes none of its seconds', () => {
    const plan = planUnits(
      ['@shop/ui', 'ui'],
      { total: 2, timings: new Timings({ '@shop/ui': 30 }) },
      { exactNames: true },
    );

    expect(plan.files.map((file) => [file.path, file.seconds, file.measured])).toEqual([
      ['@shop/ui', 30, true],
      ['ui', 30, false],
    ]);
    expect(planUnits(['ui'], { total: 1, timings: new Timings({ '@shop/ui': 30 }) }).files[0]?.measured).toBe(true);
  });
});
