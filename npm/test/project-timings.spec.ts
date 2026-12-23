import { describe, expect, it } from 'vitest';
import { projectTimings } from '../src/project-timings.js';
import { Timings } from '../src/timings.js';

const projects = [
  { name: 'shop', root: 'apps/shop', targets: ['test'] },
  { name: 'shop-admin', root: 'apps/shop-admin', targets: ['test'] },
  { name: 'ui', root: 'libs/ui', targets: ['test'] },
  { name: 'ui-icons', root: 'libs/ui/icons', targets: ['test'] },
];

describe('projectTimings', () => {
  it('sums each file into the deepest project root that holds it', () => {
    const files = new Timings({
      'apps/shop/src/cart.spec.ts': 10,
      'apps/shop/src/search.spec.ts': 5.5,
      'apps/shop-admin/src/users.spec.ts': 3,
      'libs/ui/src/button.spec.ts': 2,
      'libs/ui/icons/src/icon.spec.ts': 1,
      'tools/check.spec.ts': 4,
    });

    const { timings, unattributed } = projectTimings(files, projects);

    expect(Object.fromEntries(timings.entries())).toEqual({ shop: 15.5, 'shop-admin': 3, ui: 2, 'ui-icons': 1 });
    expect(unattributed).toEqual(['tools/check.spec.ts']);
  });

  it('gives a project at the workspace root what no other project holds', () => {
    const { timings, unattributed } = projectTimings(
      new Timings({ 'tools/check.spec.ts': 4, 'apps/shop/a.spec.ts': 1 }),
      [...projects, { name: 'workspace', root: '.', targets: ['test'] }],
    );

    expect(Object.fromEntries(timings.entries())).toEqual({ workspace: 4, shop: 1 });
    expect(unattributed).toEqual([]);
  });
});
