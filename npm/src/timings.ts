import { readFileSync } from 'node:fs';
import { compareOrdinal } from './compare-ordinal.js';
import { formatSeconds } from './format-seconds.js';
import { normalisePath } from './normalise-path.js';
import { TestShardsError } from './test-shards-error.js';

/**
 * Seconds per test file. A timings file is either a JSON object, `{ "src/cart.test.ts": 12.5 }`, or text with one
 * `seconds path` pair per line (`#` starts a comment; the path is the rest of the line, so it may hold spaces).
 *
 * Paths are kept with forward slashes. A file is found by its exact path first, then by a path that ends with the
 * other at a folder boundary, so timings learned relative to a Playwright `testDir` (`cart.spec.ts`) still apply to
 * `e2e/cart.spec.ts`, and absolute paths from another machine still apply to the relative ones.
 *
 * @public
 */
export class Timings {
  /** Timings with no files. */
  static readonly empty: Timings = new Timings({});

  readonly #seconds: ReadonlyMap<string, number>;
  readonly #byName = new Map<string, string[]>();

  /**
   * @param seconds - Seconds per file path, zero or more each.
   * @throws {@link TestShardsError} when a value is negative or not a finite number.
   */
  constructor(seconds: Readonly<Record<string, number>> | Iterable<readonly [string, number]>) {
    const map = new Map<string, number>();
    const entries = Symbol.iterator in seconds ? seconds : Object.entries(seconds);
    for (const [path, value] of entries) {
      if (!Number.isFinite(value) || value < 0) {
        throw new TestShardsError(`'${path}' must be a number of seconds, zero or more.`);
      }
      const key = normalisePath(path);
      map.set(key, value);
      const name = baseName(key);
      const keys = this.#byName.get(name);
      if (keys === undefined) {
        this.#byName.set(name, [key]);
      } else if (!keys.includes(key)) {
        keys.push(key);
      }
    }
    this.#seconds = map;
  }

  /** The number of files these timings name. */
  get size(): number {
    return this.#seconds.size;
  }

  /**
   * Reads a timings file.
   *
   * @throws {@link TestShardsError} when the file is missing or malformed.
   */
  static read(path: string): Timings {
    let text: string;
    try {
      text = readFileSync(path, 'utf8');
    } catch {
      throw new TestShardsError(`Timings file '${path}' does not exist.`);
    }
    return Timings.parse(text, path);
  }

  /**
   * Parses the text of a timings file, JSON or `seconds path` lines.
   *
   * @param source - The name used in error messages.
   * @throws {@link TestShardsError} when the text is malformed.
   */
  static parse(text: string, source = 'timings'): Timings {
    const content = text.replace(/^\uFEFF/, '');
    return content.trimStart().startsWith('{') ? parseJson(content, source) : parseText(content, source);
  }

  /**
   * The seconds recorded for a file, or `undefined` when these timings don't name it. Tries the exact path, then the
   * longest recorded path that ends with this one, or that this one ends with, at a folder boundary.
   */
  get(path: string): number | undefined {
    const file = normalisePath(path);
    const exact = this.#seconds.get(file);
    if (exact !== undefined) {
      return exact;
    }
    const match = (this.#byName.get(baseName(file)) ?? [])
      .filter((key) => key.endsWith(`/${file}`) || file.endsWith(`/${key}`))
      .sort((a, b) => b.length - a.length || compareOrdinal(a, b))[0];
    return match === undefined ? undefined : this.#seconds.get(match);
  }

  /** These timings, with every file in `newer` taking its newer value. */
  with(newer: Timings): Timings {
    return new Timings([...this.#seconds, ...newer.#seconds]);
  }

  /** The timings as `[path, seconds]` pairs, slowest first, then by path. */
  entries(): [string, number][] {
    return [...this.#seconds]
      .map(([path, value]): [string, number] => [path, Math.round(value * 1000) / 1000])
      .sort((a, b) => b[1] - a[1] || compareOrdinal(a[0], b[0]));
  }

  /** The timings as an indented JSON object, slowest first, then by path, with a final new line. */
  toJson(): string {
    return `${JSON.stringify(Object.fromEntries(this.entries()), undefined, 2)}\n`;
  }

  /** The timings as `seconds path` lines, slowest first, then by path. */
  toText(): string {
    return this.entries()
      .map(([path, value]) => `${formatSeconds(value)} ${path}\n`)
      .join('');
  }
}

function baseName(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1);
}

function parseJson(text: string, source: string): Timings {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    throw new TestShardsError(`${source}: not valid JSON: ${(error as Error).message}`);
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new TestShardsError(`${source}: expected a JSON object of seconds per file.`);
  }
  const seconds = new Map<string, number>();
  for (const [path, entry] of Object.entries(value)) {
    if (typeof entry !== 'number' || !Number.isFinite(entry) || entry < 0) {
      throw new TestShardsError(`${source}: '${path}' must be a number of seconds, zero or more.`);
    }
    seconds.set(path, entry);
  }
  return new Timings(seconds);
}

function parseText(text: string, source: string): Timings {
  const seconds = new Map<string, number>();
  text.split('\n').forEach((raw, index) => {
    const line = raw.trim();
    if (line.length === 0 || line.startsWith('#')) {
      return;
    }
    const match = /^(\S+)\s+(.+)$/.exec(line);
    const value = match?.[1] === undefined ? Number.NaN : Number(match[1]);
    if (match?.[2] === undefined || !/^\d+(\.\d+)?([eE][+-]?\d+)?$/.test(match[1] ?? '') || !Number.isFinite(value)) {
      throw new TestShardsError(`${source}:${String(index + 1)}: expected 'seconds path', got '${line}'.`);
    }
    seconds.set(match[2], value);
  });
  return new Timings(seconds);
}
