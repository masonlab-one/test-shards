import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { formatSeconds } from '../src/format-seconds.js';
import { TestShardsError } from '../src/test-shards-error.js';
import { Timings } from '../src/timings.js';

describe('Timings', () => {
  it('parses a JSON object', () => {
    const timings = Timings.parse('\uFEFF { "src/a.test.ts": 12.5, "b.test.ts": 0 }');

    expect(timings.entries()).toEqual([
      ['src/a.test.ts', 12.5],
      ['b.test.ts', 0],
    ]);
  });

  it('parses seconds-path lines, with comments and paths that hold spaces', () => {
    const timings = Timings.parse('# timings\n\n12.5 src/a.test.ts\r\n0.25   e2e/with space.spec.ts\n');

    expect(timings.get('src/a.test.ts')).toBe(12.5);
    expect(timings.get('e2e/with space.spec.ts')).toBe(0.25);
  });

  it.each([
    ['12.5', "t.txt:2: expected 'seconds path', got '12.5'."],
    ['-1 a.test.ts', "t.txt:2: expected 'seconds path', got '-1 a.test.ts'."],
    ['abc a.test.ts', "t.txt:2: expected 'seconds path', got 'abc a.test.ts'."],
    ['{ "a.test.ts": "1" }', "t.txt: 'a.test.ts' must be a number of seconds, zero or more."],
    ['{ "a.test.ts": -1 }', "t.txt: 'a.test.ts' must be a number of seconds, zero or more."],
    ['{ "a": [1] ', 't.txt: not valid JSON:'],
  ])('rejects %j', (text, message) => {
    const run = (): Timings => Timings.parse(text.startsWith('{') ? text : `# first\n${text}`, 't.txt');
    expect(run).toThrow(TestShardsError);
    expect(run).toThrow(message);
  });

  it('reads an empty object or file as no timings', () => {
    expect(Timings.parse('{ }').size).toBe(0);
    expect(Timings.parse('').size).toBe(0);
  });

  it('finds a file by a recorded path that ends with it, or that it ends with', () => {
    const timings = new Timings({ 'e2e/cart.spec.ts': 3, 'login.spec.ts': 4, '/ci/work/shop/src/a.test.ts': 5 });

    expect(timings.get('cart.spec.ts')).toBe(3);
    expect(timings.get('e2e/login.spec.ts')).toBe(4);
    expect(timings.get('src/a.test.ts')).toBe(5);
    expect(timings.get('t.spec.ts')).toBeUndefined();
    expect(timings.get('art.spec.ts')).toBeUndefined();
  });

  it('prefers the exact path, then the longest match', () => {
    const timings = new Timings({ 'a.test.ts': 1, 'src/a.test.ts': 2, 'pkg/src/a.test.ts': 3 });

    expect(timings.get('a.test.ts')).toBe(1);
    expect(timings.get('lib/pkg/src/a.test.ts')).toBe(3);
    expect(timings.get('.\\src\\a.test.ts')).toBe(2);
  });

  it('merges, the newer value winning', () => {
    const merged = new Timings({ 'a.test.ts': 1, 'b.test.ts': 2 }).with(new Timings({ 'b.test.ts': 5 }));

    expect(merged.entries()).toEqual([
      ['b.test.ts', 5],
      ['a.test.ts', 1],
    ]);
  });

  it('writes JSON and text slowest first, then by path', () => {
    const timings = new Timings({ 'b.test.ts': 1.23456, 'a.test.ts': 1.23456, 'c.test.ts': 12 });

    expect(timings.toJson()).toBe('{\n  "c.test.ts": 12,\n  "a.test.ts": 1.235,\n  "b.test.ts": 1.235\n}\n');
    expect(timings.toText()).toBe('12.0 c.test.ts\n1.235 a.test.ts\n1.235 b.test.ts\n');
    expect(Timings.parse(timings.toText()).entries()).toEqual(Timings.parse(timings.toJson()).entries());
  });

  it('reads a file, and names a missing one', () => {
    const dir = mkdtempSync(join(tmpdir(), 'timings-'));
    writeFileSync(join(dir, 't.json'), '{ "a.test.ts": 2 }');

    expect(Timings.read(join(dir, 't.json')).get('a.test.ts')).toBe(2);
    expect(() => Timings.read(join(dir, 'missing.json'))).toThrow(
      `Timings file '${join(dir, 'missing.json')}' does not exist.`,
    );
  });

  it('rejects a negative value given in code', () => {
    expect(() => new Timings({ 'a.test.ts': -2 })).toThrow("'a.test.ts' must be a number of seconds, zero or more.");
  });
});

describe('formatSeconds', () => {
  it.each([
    [0, '0.0'],
    [12, '12.0'],
    [0.25, '0.25'],
    [3.125, '3.125'],
    [1.23456, '1.235'],
    [10.5, '10.5'],
  ])('writes %s as %s', (value, text) => {
    expect(formatSeconds(value)).toBe(text);
  });
});
