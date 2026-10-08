// A league's playoffs are "live" (draft is locked, playoff-only UI should
// show) for both ACTIVE and COMPLETED - the distinction between those two
// only matters to code that cares whether the bracket is still in progress.
// Centralized so the two call sites can't drift out of sync with each other
// or with the lifecycle states sync-playoff's live poller actually writes.
export function isPlayoffsLive(status: string | null | undefined): boolean {
  return status === "ACTIVE" || status === "COMPLETED";
}
