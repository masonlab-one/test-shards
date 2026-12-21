import type { ShardPlan } from './shard-plan.js';

/**
 * One shard of a plan, as {@link shardFiles} returns it.
 *
 * @public
 */
export interface ShardSelection {
  /** This shard, from 1. */
  readonly shard: number;
  /** The number of shards. */
  readonly total: number;
  /** `true` on the last shard, which also runs every test file the plan did not see. */
  readonly catchAll: boolean;
  /** The files placed on this shard, relative to the working folder. */
  readonly files: readonly string[];
  /** On the last shard, the files the other shards run; empty on the others. */
  readonly excluded: readonly string[];
  /** The expected seconds of this shard's files. */
  readonly seconds: number;
  /** The whole plan. */
  readonly plan: ShardPlan;
}
