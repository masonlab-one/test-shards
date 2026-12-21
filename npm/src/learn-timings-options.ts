/**
 * How {@link learnTimings} reads reports.
 *
 * @public
 */
export interface LearnTimingsOptions {
  /**
   * The folder absolute paths in reports are made relative to: the folder `test-shards plan` runs in. Defaults to the
   * process's working folder.
   */
  readonly root?: string | undefined;
}
