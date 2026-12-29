// Types for connections.js, so the strict-TS apps can use it (same pattern as share.d.ts).
export interface Connectable { id: string; date: string; title?: string; entry?: string; tags?: string[]; people?: string[] }
export interface Reason { kind: 'people' | 'tags' | 'words' | 'day'; values: string[] }
export interface Echo<E> { older: E; newer: E; score: number; reasons: Reason[] }
export interface ConnectionIndex<E extends Connectable> { days: boolean; docs: { entry: E }[]; n: number }
export function terms(text: string): string[]
export function buildIndex<E extends Connectable>(entries: E[], options?: { days?: boolean }): ConnectionIndex<E>
export function related<E extends Connectable>(index: ConnectionIndex<E>, id: string, options?: { limit?: number }): { entry: E; score: number; reasons: Reason[]; gapDays: number }[]
export function describeReason(r: Reason): string
export function echoes<E extends Connectable>(index: ConnectionIndex<E>, options?: { minGapDays?: number; limit?: number }): Echo<E>[]
export function echoesInSlices<E extends Connectable>(index: ConnectionIndex<E>, options?: { minGapDays?: number; limit?: number; chunk?: number; least?: number; may?: (a: E, b: E) => boolean; signal?: { aborted: boolean }; yieldFn?: () => Promise<unknown> }): Promise<Echo<E>[] | null>
