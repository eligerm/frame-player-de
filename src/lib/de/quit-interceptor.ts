// A leaf: chrome must not import the cleanup orchestration (which reads chrome).
let handler: (() => Promise<void>) | null = null;
export function setQuitHandler(next: (() => Promise<void>) | null) { handler = next; }
export function interceptQuit(): boolean {
  if (!handler) return false;
  void handler();
  return true;
}
