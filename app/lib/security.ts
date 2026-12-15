'use client';

const AUTH_GUARD_KEY = 'horizon_auth_guard_v1';
const PIN_HASH_PREFIX = 'horizon_pin_hash_';
const MAX_AUTH_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 60 * 1000; // 60 segundos após 5 falhas

export interface AuthGuardState {
  attempts: number;
  lockedUntil: number;
}

export function getAuthGuardState(): AuthGuardState {
  if (typeof window === 'undefined') return { attempts: 0, lockedUntil: 0 };
  try {
    const raw = localStorage.getItem(AUTH_GUARD_KEY);
    if (!raw) return { attempts: 0, lockedUntil: 0 };
    const parsed = JSON.parse(raw) as AuthGuardState;
    if (parsed.lockedUntil && Date.now() >= parsed.lockedUntil) {
      localStorage.removeItem(AUTH_GUARD_KEY);
      return { attempts: 0, lockedUntil: 0 };
    }
    return {
      attempts: Number(parsed.attempts) || 0,
      lockedUntil: Number(parsed.lockedUntil) || 0,
    };
  } catch {
    return { attempts: 0, lockedUntil: 0 };
  }
}

export function recordFailedAuthAttempt(): AuthGuardState {
  const current = getAuthGuardState();
  const nextAttempts = current.attempts + 1;
  const lockedUntil =
    nextAttempts >= MAX_AUTH_ATTEMPTS ? Date.now() + LOCKOUT_DURATION_MS : 0;
  const next: AuthGuardState = { attempts: nextAttempts, lockedUntil };
  if (typeof window !== 'undefined') {
    localStorage.setItem(AUTH_GUARD_KEY, JSON.stringify(next));
  }
  return next;
}

export function resetAuthAttempts(): void {
  if (typeof window !== 'undefined') {
    localStorage.removeItem(AUTH_GUARD_KEY);
  }
}

export async function hashPin(pin: string, userId: string): Promise<string> {
  const data = new TextEncoder().encode(`horizon-sec:${userId}:${pin}`);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function getStoredPinHash(userId: string): string | null {
  if (typeof window === 'undefined' || !userId) return null;
  return localStorage.getItem(`${PIN_HASH_PREFIX}${userId}`);
}

export function saveStoredPinHash(userId: string, hash: string): void {
  if (typeof window === 'undefined' || !userId) return;
  localStorage.setItem(`${PIN_HASH_PREFIX}${userId}`, hash);
}

export function removeStoredPinHash(userId: string): void {
  if (typeof window === 'undefined' || !userId) return;
  localStorage.removeItem(`${PIN_HASH_PREFIX}${userId}`);
}
