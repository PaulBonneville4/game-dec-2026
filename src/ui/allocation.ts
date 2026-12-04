import type { Allocation } from '../engine';

export type Role = keyof Allocation;
export const ROLES: readonly Role[] = ['foragers', 'builders', 'soldiers'];

/**
 * Sets one role to `value` (0..1) and shares the rest between the two other roles,
 * keeping their current ratio (equal split if both are at 0). Sum stays 1.
 */
export function redistribute(a: Allocation, role: Role, value: number): Allocation {
    const v = Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
    const others = ROLES.filter((r) => r !== role);
    const otherSum = others.reduce((s, r) => s + a[r], 0);
    const rest = 1 - v;
    const next: Allocation = { ...a, [role]: v };
    for (const r of others) next[r] = otherSum > 0 ? (a[r] / otherSum) * rest : rest / others.length;
    return next;
}
