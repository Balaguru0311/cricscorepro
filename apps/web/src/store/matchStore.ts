// The live match: every ball and action after the openers. The score is never stored.
import type { MatchEvent } from '@cricscore/engine';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface MatchStore {
  events: MatchEvent[];
  add: (event: MatchEvent) => void;
  undo: () => void;
  clear: () => void;
  load: (events: MatchEvent[]) => void;
}

export const useMatchStore = create<MatchStore>()(
  persist(
    (set) => ({
      events: [],
      add: (event) => set((s) => ({ events: [...s.events, event] })),
      undo: () => set((s) => ({ events: s.events.slice(0, -1) })),
      clear: () => set({ events: [] }),
      load: (events) => set({ events }),
    }),
    // The live match stays in localStorage: it is saved the instant a button is tapped.
    { name: 'cricscore2_match' },
  ),
);
