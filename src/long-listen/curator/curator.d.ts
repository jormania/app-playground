import type { CuratorClient } from '../curation/api'

export type Send = (body: Record<string, unknown>) => Promise<Record<string, any>>

export declare const MODEL: string
export declare function modelFor(op: string): string
export declare function buildUserContent(op: string, payload: unknown): string
export declare function curatorBody(op: string, userContent: string | unknown[]): Record<string, unknown>
export declare function resourcesBody(userContent: string, priorTurns?: unknown[]): Record<string, unknown>
export declare function pingBody(): Record<string, unknown>
/** Every job the curator runs, by its op name. */
export declare const JOBS: Record<string, (send: Send, payload: unknown) => Promise<unknown>>
export declare function looksLikeAnthropicKey(key: string): boolean
export declare const REQUEST_TIMEOUT_MS: number
export declare function anthropicSender(apiKey: string, fetchImpl?: typeof fetch, timeoutMs?: number): Send
export declare function directCurator(getKey: () => string, opts?: { fetchImpl?: typeof fetch; send?: Send; onUsage?: (op: string, model: string, usage: unknown) => void; onProgress?: (op: string, phase: 'start' | 'retry' | 'end') => void }): CuratorClient
export declare function inSideRoom<T extends { system?: { type: string; text: string }[] }>(body: T): T
export declare function inBackRoom<T extends { system?: { type: string; text: string }[] }>(body: T): T
export declare function promptVersions(): Record<string, string>
/** The journal's brief and the side room's, at the head of every job's prompt (curator/prompts.js). */
export declare const VOICE: string
export declare const SIDE_VOICE: string
export declare const BACK_VOICE: string
/** The longest a side-room work may run, in minutes. */
export declare const SIDE_MAX_MINUTES: number
/** The longest a back-room work may run, in minutes. */
export declare const BACK_MAX_MINUTES: number
/** Leave out every work said to run longer than `max` minutes, and any section left empty. */
export declare function dropTooLong<T extends { sections: { items: { minutes?: number }[] }[] }>(value: T, max: number): T
