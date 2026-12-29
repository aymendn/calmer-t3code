import * as Schema from "effect/Schema";
import { readLocalStorageValue, subscribeLocalStorageKey, useLocalStorage } from "../hooks/useLocalStorage";

/* How big messages are, next to the interface's own size. Kept beside T3's settings rather than in
 * them, because the desktop app drops settings it does not know. */
const KEY = "calmer:reading-size";
const Size = Schema.Literals(["small", "default", "large", "larger"]);
export type ReadingSize = typeof Size.Type;
export const DEFAULT_READING_SIZE: ReadingSize = "default";

/** In rem, so messages still follow the interface size: 14, 15, 16 and 17px at its default. */
const REM: Record<ReadingSize, number> = { small: 0.875, default: 0.9375, large: 1, larger: 1.0625 };

export const useReadingSize = () => useLocalStorage(KEY, DEFAULT_READING_SIZE, Size);

export function installReadingSize(): () => void {
  const apply = () => {
    const size = readLocalStorageValue(KEY, DEFAULT_READING_SIZE, Size);
    document.documentElement.style.setProperty("--cal-reading", `${REM[size]}rem`);
  };
  apply();
  return subscribeLocalStorageKey(KEY, apply);
}
