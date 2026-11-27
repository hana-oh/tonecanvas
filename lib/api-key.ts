/**
 * OpenAI API key lookup.
 * Uses VITE_OPENAI_API_KEY when it is set. Otherwise falls back to a key the user
 * entered in the app, which is kept only in this browser's localStorage.
 */

const STORAGE_KEY = 'tonecanvas-openai-api-key';
export const API_KEY_CHANGE_EVENT = 'tonecanvas-api-key-change';
export const MISSING_KEY_MESSAGE =
  'OpenAI API Key missing. Add it in Settings (gear icon), or set VITE_OPENAI_API_KEY in .env.local';

/** Key from VITE_OPENAI_API_KEY, if the developer set one in .env.local. */
export function getEnvOpenAIKey(): string {
  return (import.meta.env.VITE_OPENAI_API_KEY as string | undefined) ?? '';
}

/** Key the user entered in Settings (kept in this browser only). */
export function getStoredOpenAIKey(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function getOpenAIKey(): string {
  return getEnvOpenAIKey() || getStoredOpenAIKey();
}

/** "sk-…abcd" style mask for showing which key is active. */
export function maskKey(key: string): string {
  if (key.length <= 8) return '•'.repeat(key.length);
  return `${key.slice(0, 3)}…${key.slice(-4)}`;
}

export function hasOpenAIKey(): boolean {
  return getOpenAIKey().length > 0;
}

export function setOpenAIKey(key: string): void {
  const trimmed = key.trim();
  try {
    if (trimmed) localStorage.setItem(STORAGE_KEY, trimmed);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // storage unavailable (private mode etc.): key only lives for this call
  }
  window.dispatchEvent(new Event(API_KEY_CHANGE_EVENT));
}

export function isMissingKeyError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error ?? '');
  return msg.includes('API Key missing');
}
