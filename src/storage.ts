import { del, get, keys, set } from 'idb-keyval';
import type { PrePlan } from './types';

// Local-only storage (IndexedDB) for the MVP. Swap this module for a synced
// backend later; the rest of the app only calls these four functions.
const PREFIX = 'preplan:';

export async function listPlans(): Promise<PrePlan[]> {
  const all = (await keys()).filter((k) => String(k).startsWith(PREFIX));
  const plans = await Promise.all(all.map((k) => get<PrePlan>(k)));
  return plans.filter(Boolean).sort((a, b) => a!.name.localeCompare(b!.name)) as PrePlan[];
}

export const getPlan = (id: string) => get<PrePlan>(PREFIX + id);

export const savePlan = (p: PrePlan) => set(PREFIX + p.id, { ...p, updatedAt: Date.now() });

export const deletePlan = (id: string) => del(PREFIX + id);
