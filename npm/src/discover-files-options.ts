/**
 * Where {@link discoverFiles} looks for test files.
 *
 * @public
 */
export interface DiscoverFilesOptions {
  /** Globs relative to `dir` (`**`, `*`, `?`, `[abc]`, `{a,b}` and `@(a|b)` work). */
  readonly patterns: readonly string[];
  /** Globs relative to `dir` to leave out. `node_modules` and `.git` folders are always left out. */
  readonly ignore?: readonly string[] | undefined;
  /** The folder to search, relative to `cwd`. Defaults to `cwd` itself. */
  readonly dir?: string | undefined;
  /** The working folder the returned paths are relative to. Defaults to the process's working folder. */
  readonly cwd?: string | undefined;
}
