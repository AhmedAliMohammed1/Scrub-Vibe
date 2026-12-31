"use client";

import { useMemo, useSyncExternalStore } from "react";
import type { Audience, FitProfile } from "./size-guide-types";

/** What the shopper typed once, kept on their own device for the next product. */
export type SavedFit = FitProfile & { audience?: Audience };

const storageKey = "scrubvibe-fit";
const empty: SavedFit = { preference: "regular" };
const listeners = new Set<() => void>();
// Used when the browser blocks storage.
let memory: string | null = null;

function read(): string {
  if (memory !== null) return memory;
  try {
    return window.localStorage.getItem(storageKey) ?? "";
  } catch {
    return "";
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function saveFit(next: SavedFit) {
  memory = JSON.stringify(next);
  try {
    window.localStorage.setItem(storageKey, memory);
  } catch {}
  listeners.forEach((listener) => listener());
}

export function useSavedFit(): SavedFit {
  const raw = useSyncExternalStore(subscribe, read, () => "");
  return useMemo(() => {
    try {
      return raw ? { ...empty, ...(JSON.parse(raw) as SavedFit) } : empty;
    } catch {
      return empty;
    }
  }, [raw]);
}
