/** Independent demo build channel. Never consumes production update payloads. */
import { showOsd } from './osd.svelte';
export interface Waiting { version: string; body?: string | null }
class Updater {
  available = $state<Waiting | null>(null);
  percent = $state<number | null>(null);
}
export const updater = new Updater();
export async function checkForUpdate() { updater.available = null; }
export async function installUpdate() { showOsd('Install a separate Dialogue Demo build to update this app.'); }
