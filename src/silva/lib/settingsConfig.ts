/**
 * Silva's own BYO-credentials config — one localStorage blob, same shape as
 * Fit Check's `lib/config.ts`. The four database ids are all empty or all
 * set: empty means the built-in ones (the owner's own live databases,
 * `store.ts`'s DEFAULT_*_DATABASE_ID constants), set means a forest of
 * someone else's.
 */

import { claudeKey } from '../../shared/claudeKey'
import { readJson, writeJson } from '../../shared/storage'

const STORAGE_KEY = 'silva_config'

/** Silva's four databases, by the config field that holds each one's id. */
export const SILVA_DATABASES = ['thingsDb', 'sourcesDb', 'lociDb', 'pathsDb'] as const

export interface SilvaConfig {
  notionToken: string
  thingsDb: string
  sourcesDb: string
  lociDb: string
  pathsDb: string
  /** The key every app here shares (src/shared/claudeKey.ts): read with these, never saved with them. */
  anthropicKey: string
  /**
   * Opt-in for the local embedding model (see lib/indexer.ts). Off by
   * default because the first run fetches ~25 MB — but it is what powers
   * the mycorrhiza, so Settings presents it as the thing that makes the
   * underground layer exist, not as an obscure toggle.
   */
  mycorrhizaEnabled: boolean
  /** Show the crossing (the whole-forest graph in Underground) *and* the
   *  small node-link drawing inside a plate's own Neighbourhood panel — the
   *  same picture at two scales, one setting for both. On by default; the
   *  toggle exists for the density the crossing can reach at real scale,
   *  not because either drawing is wrong at the sizes most forests start
   *  at. The path list, the make-a-path form, and paths themselves are
   *  unaffected either way — this hides the drawings, not the paths. */
  showGraph: boolean
  /** Show "the rootstock" at the head of Roots — the crossing's twin,
   *  grouping kept things by the source they came from. Its own toggle
   *  rather than sharing the crossing's: they answer different questions,
   *  and someone may well want one drawing and not the other. */
  showRootstock: boolean
  /** Show "the walk" above the Forest's scroll. On by default; some people
   *  would rather the Forest just be the list, with nothing above it
   *  claiming their attention first. */
  showWalk: boolean
  /** Master switch for every provocation kind, deterministic and
   *  mycorrhizal alike — distinct from `mycorrhizaEnabled`, which only
   *  gates the three kinds that need embeddings. Off means what SILVA.md
   *  calls the default state anyway: silence. On by default, since a
   *  provocation only ever appears at most once a session already. */
  provocationsEnabled: boolean
  /** Auto-transcribe a photographed page's text into its Body the moment
   *  it's added — see lib/ocr.ts. Off by default, and gated separately from
   *  merely having an Anthropic key set: sending a photograph to a third
   *  party is a different privacy trade than sending text for Tension, and
   *  deserves its own explicit opt-in rather than riding along on the key. */
  autoTranscribe: boolean
}

export const DEFAULT_CONFIG: SilvaConfig = {
  notionToken: '',
  thingsDb: '',
  sourcesDb: '',
  lociDb: '',
  pathsDb: '',
  anthropicKey: '',
  mycorrhizaEnabled: false,
  showGraph: true,
  showRootstock: true,
  showWalk: true,
  provocationsEnabled: true,
  autoTranscribe: false,
}

export function loadSilvaConfig(): SilvaConfig {
  return { ...DEFAULT_CONFIG, ...readJson(STORAGE_KEY, DEFAULT_CONFIG), anthropicKey: claudeKey('silva') }
}

export function saveSilvaConfig(config: SilvaConfig): void {
  const { anthropicKey: _shared, ...own } = config
  writeJson(STORAGE_KEY, own)
}

/**
 * Which forest this is, for the on-device copy of it: the token alone for the
 * built-in databases (as every copy made before was marked), and the token with
 * the ids for anyone's own, so pointing Silva elsewhere never shows the last one.
 */
export function forestKey(config: Pick<SilvaConfig, 'notionToken' | (typeof SILVA_DATABASES)[number]>): string {
  const own = SILVA_DATABASES.map((k) => config[k]).join('|')
  return own === '|||' ? config.notionToken : `${config.notionToken}|${own}`
}
