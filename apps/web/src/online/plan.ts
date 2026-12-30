// Decides what to send and fetch. No network or storage here, so it can be tested.
export interface Stamp { id: string; updatedAt: number }
export interface LocalStamp extends Stamp { syncedAt?: number }

export function planSync(local: LocalStamp[], remote: Stamp[], deleted: string[], currentId: string) {
  const upload = local.filter((m) => m.syncedAt !== m.updatedAt).map((m) => m.id);
  const download = remote
    .filter((r) => {
      // Never replace the match on the scoring screen, or bring back a deleted one.
      if (r.id === currentId || deleted.includes(r.id)) return false;
      const mine = local.find((m) => m.id === r.id);
      return !mine || (r.updatedAt > mine.updatedAt && mine.syncedAt === mine.updatedAt);
    })
    .map((r) => r.id);
  return { upload, download };
}
