/**
 * An expected failure: a missing or malformed timings file or report, or an option out of range. The command line
 * prints its message and exits with code 1.
 *
 * @public
 */
export class TestShardsError extends Error {
  /** @param message - What went wrong, ready to show to a person. */
  constructor(message: string) {
    super(message);
    this.name = 'TestShardsError';
  }
}
