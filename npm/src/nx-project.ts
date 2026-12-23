/** An Nx project as `test-shards` reads it from the workspace's project graph. */
export interface NxProject {
  /** The project name, as `nx run-many --projects` takes it. */
  readonly name: string;
  /** Its folder relative to the workspace root, with forward slashes; `.` for a project at the root. */
  readonly root: string;
  /** The names of its targets. */
  readonly targets: readonly string[];
}
