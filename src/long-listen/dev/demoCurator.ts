import type {
  CompanionResponse, TagsResponse, CompareResponse, ConcertResponse, ContinuityResponse, CuratedItem, CuratorClient, ExplainResponse, BackgroundResponse, ProgrammeResponse, ResourcesResponse, SeasonResponse, TasteResponse, ThemesResponse, DefineResponse, PortraitResponse, PrepareResponse, SketchResponse, EveningsResponse,
} from '../curation/api'
import { CuratorUnavailable } from '../curation/api'

/**
 * DEVELOPMENT ONLY — a canned curator, so the app can be built and looked at
 * without an Anthropic key. It is reachable only when `import.meta.env.DEV` is
 * true (see app/settings.ts) and every screen shows a "demo" ribbon while it is
 * on. Nothing here is curation: the same few programmes come back whatever you
 * do. The recordings are real ones, so Spotify verification can be tried
 * against them, but they are not checked here.
 */
// Usual lengths, as the curator now gives them (programme@2026-12-11.1), so a demo evening can be timed.
const USUAL: Record<string, number> = { 'La mer': 24, 'Daphnis et Chloé': 55, "D'un matin de printemps": 5, 'Atmosphères': 9, 'Concerto for Orchestra': 28, 'Notations I–IV': 12 }
const it = (composer: string, workTitle: string, performers: Partial<CuratedItem>, extra: Partial<CuratedItem> = {}): CuratedItem => ({
  composer, workTitle, soloists: [], character: ['clear'], why: '', whyThisRecording: '', listenFor: [], minutes: USUAL[workTitle], ...performers, ...extra,
})

const COLOUR: ProgrammeResponse = {
  programme: {
    title: 'The orchestra becomes colour',
    dek: 'Around 1900, French composers stopped treating the orchestra as a machine for argument and began to use it as a palette.',
    introduction: 'Something shifted in Paris at the turn of the century. Where the German symphony built its meaning from themes and their development, Debussy and the composers who followed him asked a different question: what does this chord, on these instruments, at this dynamic, sound like — and what does it make you see?\n\nThis week moves from the sea to a ballet to a spring morning. None of these works argues. Each one paints, and each asks you to listen to the surface of the sound as if it were the subject.',
    whyNow: '',
    historicalPlace: '',
    howTheyRelate: '',
    sections: [
      { role: 'start', heading: 'Start here', items: [it('Claude Debussy', 'La mer', { conductor: 'Pierre Boulez', orchestra: 'The Cleveland Orchestra' }, {
        catalogue: 'L. 109', composed: '1903–05', form: 'symphonic sketches', workContext: 'Debussy called it “three symphonic sketches” and wrote much of it far from the sea, in Burgundy and in Eastbourne.',
        character: ['transparent', 'exact', 'cool'],
        why: 'The founding text of orchestral colour: three movements in which the sea is never described, only felt through changing light and motion.',
        whyThisRecording: 'Boulez makes every layer audible. You hear how the effects are built — which is the best way to hear how new they were.',
        listenFor: ['The cellos divided into four parts near the end of the first movement', 'How the second movement never settles on a downbeat', 'The chorale for brass that breaks through at the close'],
        listenForMovement: ['I', 'II', 'III'],
      })] },
      { role: 'then', heading: 'Where it leads', items: [it('Maurice Ravel', 'Daphnis et Chloé', { conductor: 'Pierre Monteux', orchestra: 'London Symphony Orchestra' }, {
        composed: '1909–12', form: 'ballet', workContext: 'Written for the Ballets Russes; Monteux conducted the premiere in 1912.',
        character: ['warm', 'theatrical'],
        why: 'Ravel’s largest score, and the one where colour becomes narrative. The dawn scene is the most famous sunrise in the repertoire.',
        whyThisRecording: 'Monteux conducted the first performance. His recording has the pacing of someone who knows where the dancers are.',
        listenFor: ['The murmuring flutes and harps that open Daybreak', 'The wordless chorus', 'How the final dance accelerates without losing clarity'],
      })] },
      { role: 'contrast', heading: 'A different perspective', items: [it('Lili Boulanger', "D'un matin de printemps", { conductor: 'Yan Pascal Tortelier', orchestra: 'BBC Philharmonic' }, {
        composed: '1918', form: 'orchestral piece',
        character: ['urgent', 'luminous'],
        why: 'Five minutes of spring written by a composer who knew she was dying. The palette is French; the energy is entirely her own.',
        whyThisRecording: 'Tortelier keeps it light on its feet, which makes the darker harmonies underneath more striking.',
        listenFor: ['The skipping opening rhythm', 'The sudden shadow in the middle section'],
      })] },
    ],
    comparisons: [{
      composer: 'Claude Debussy', workTitle: 'La mer', framing: 'Two ideas of what the sea should sound like.',
      whyBoth: 'If you want to hear how interpretation turns a seascape into a storm or a study, listen to both.',
      perspectives: [
        { conductor: 'Pierre Boulez', orchestra: 'The Cleveland Orchestra', soloists: [], character: 'Analytical, transparent, never sentimental.', listenFor: 'The balance of the divided strings.' },
        { conductor: 'Herbert von Karajan', orchestra: 'Berliner Philharmoniker', soloists: [], character: 'Sumptuous, blended, oceanic.', listenFor: 'The weight of the final climax.' },
      ],
    }],
  },
  removedRepeats: 0, promptVersion: 'demo', model: 'demo',
}

const AFTER_THE_WAR: ProgrammeResponse = {
  programme: {
    title: 'The orchestra after the war',
    dek: 'After 1945, composers took the orchestra apart and rebuilt it as texture, cloud and mass.',
    introduction: 'The war left a generation of composers suspicious of the grand gesture. Some turned to strict systems; others, especially in the 1960s, discovered that an orchestra could be used like a single instrument of enormous complexity, its individual lines dissolved into a sound.\n\nThis week begins with that dissolution and moves towards composers who found new ways to make the orchestra speak again.',
    whyNow: '',
    historicalPlace: '',
    howTheyRelate: '',
    sections: [
      { role: 'start', heading: 'Start here', items: [it('György Ligeti', 'Atmosphères', { conductor: 'Claudio Abbado', orchestra: 'Wiener Philharmoniker' }, {
        composed: '1961', character: ['vast', 'still'],
        why: 'No melody, no rhythm, no harmony in the usual sense — just slowly shifting clusters. It changed what an orchestra could be.',
        whyThisRecording: 'From Abbado’s Wien Modern album: the Vienna strings make the clusters glow rather than buzz.',
        listenFor: ['The opening cluster of every chromatic note at once', 'The moment the sound seems to drain upwards'],
      })] },
      { role: 'then', heading: 'Where it leads', items: [it('Witold Lutosławski', 'Concerto for Orchestra', { conductor: 'Edward Gardner', orchestra: 'BBC Symphony Orchestra' }, {
        composed: '1950–54', form: 'concerto for orchestra', character: ['muscular', 'bright'],
        why: 'Folk melodies from Mazovia, transformed into a showpiece that every section of the orchestra has to earn.',
        whyThisRecording: 'Gardner is fleet and precise; the passacaglia builds without bluster.',
        listenFor: ['The pedal note in the timpani that opens the work', 'The passacaglia theme in the basses at the start of the finale'],
      })] },
      { role: 'deeper', heading: 'Go deeper', items: [it('Pierre Boulez', 'Notations I–IV', { conductor: 'Daniel Barenboim', orchestra: 'Chicago Symphony Orchestra' }, {
        composed: '1945/1978', character: ['brilliant', 'compressed'],
        why: 'Twelve-bar piano pieces from a twenty-year-old Boulez, re-imagined decades later for an enormous orchestra.',
        whyThisRecording: 'Barenboim gives them a Romantic sweep Boulez himself would not — useful for hearing their drama.',
        listenFor: ['How fast the second Notation flies', 'The tolling bass of the third'],
      })] },
    ],
    comparisons: [],
  },
  removedRepeats: 0, promptVersion: 'demo', model: 'demo',
}

// The side room's demo (12 December 2026): albums and scores, so its pages show what it is for — a whole
// album as the work, tracks for movements, "This album" — rather than the main hall's Debussy. Real records;
// their facts kept to what is well known (year, how they were made), as the brief asks of the curator.
const album = (composer: string, title: string, soloists: CuratedItem['soloists'], extra: Partial<CuratedItem>): CuratedItem =>
  it(composer, title, { soloists }, { album: title, ...extra })

const MADE_IN_THE_ROOM: ProgrammeResponse = {
  programme: {
    title: 'Music made in the room',
    dek: 'Three albums where the place they were recorded, and the hands on the instruments, are part of the writing.',
    introduction: 'Each of these records was made by its composer at the instrument: a piano heard close enough to catch the hammers, a second piano answering by itself, a few synthesisers in a concert hall.\n\nListen for the room as much as the notes. These are pieces that could only exist as recordings.',
    whyNow: '',
    historicalPlace: '',
    howTheyRelate: '',
    sections: [
      { role: 'start', heading: 'Start here', items: [album('Max Richter', 'The Blue Notebooks', [{ name: 'Max Richter', instrument: 'piano' }], {
        composed: '2004', form: 'album', character: ['spare', 'grave', 'intimate'],
        why: 'A record written as a protest, with readings from Kafka set over strings, piano and electronics. Its short pieces read as one long thought.',
        whyThisRecording: 'The composer’s own recording, as released.',
        listenFor: ['How each piece stops rather than ends', 'The typewriter under the spoken voice'],
      })] },
      { role: 'then', heading: 'Where it leads', items: [album('Nils Frahm', 'Spaces', [{ name: 'Nils Frahm', instrument: 'piano, synthesisers' }], {
        composed: '2013', form: 'album', character: ['live', 'restless', 'warm'],
        why: 'Gathered from concert recordings over two years: the room, the audience and the wear on the instruments are all in it.',
        whyThisRecording: 'There is only this one: the record is the work.',
        listenFor: ['The audience going quiet before a piece begins', 'A synthesiser pattern the piano slowly takes over'],
      })] },
      { role: 'contrast', heading: 'A different perspective', items: [album('Ólafur Arnalds', 're:member', [{ name: 'Ólafur Arnalds', instrument: 'piano' }], {
        composed: '2018', form: 'album', character: ['bright', 'pulsing'],
        why: 'Arnalds plays one piano while software answers him on two others, so every note he plays starts a reply.',
        whyThisRecording: 'The composer’s own recording, as released.',
        listenFor: ['The second and third pianos answering the first', 'Strings entering under the patterns'],
      })] },
    ],
    comparisons: [],
  },
  removedRepeats: 0, promptVersion: 'demo', model: 'demo',
}

const SCORES_ON_THEIR_OWN: ProgrammeResponse = {
  programme: {
    title: 'Scores that stand on their own',
    dek: 'Film music that holds without the pictures: written as sound first, story second.',
    introduction: 'A score earns its place here when you can follow it with your eyes closed. These three were written by composers who treat the film as a reason to make a sound world, and the sound world as the thing itself.\n\nNothing here retells a plot. Listen for what the instruments are made to do.',
    whyNow: '',
    historicalPlace: '',
    howTheyRelate: '',
    sections: [
      { role: 'start', heading: 'Start here', items: [album('Brian Eno', 'Ambient 1: Music for Airports', [], {
        composed: '1978', form: 'album', character: ['still', 'open'],
        why: 'Four pieces built from tape loops of different lengths, so their parts never meet the same way twice.',
        whyThisRecording: 'The original album.',
        listenFor: ['The same few piano notes returning out of step with the voices'],
      })] },
      { role: 'then', heading: 'Where it leads', items: [album('Jóhann Jóhannsson', 'Arrival (Original Motion Picture Soundtrack)', [], {
        composed: '2016', form: 'film score', character: ['vast', 'strange'],
        why: 'Voices and strings treated as one material, looped and layered until they sound like a language you don’t know.',
        whyThisRecording: 'The composer’s own recording of his score, as released.',
        listenFor: ['Voices breathing and clicking rather than singing'],
      })] },
      { role: 'deeper', heading: 'Go deeper', items: [album('Hildur Guðnadóttir', 'Chernobyl (Music from the Original TV Series)', [], {
        composed: '2019', form: 'film score', character: ['dark', 'industrial'],
        why: 'A score made from sounds recorded in a decommissioned nuclear plant, shaped into music.',
        whyThisRecording: 'The composer’s own recording, as released.',
        listenFor: ['Machines that turn into pulses', 'A voice surfacing near the end'],
      })] },
    ],
    comparisons: [],
  },
  removedRepeats: 0, promptVersion: 'demo', model: 'demo',
}


// The back room's (26 December 2026): records by bands, the album the work and its tracks the movements; no
// performers named apart from the band, no reason for the recording when there is only the original.
const AFTER_PUNK: ProgrammeResponse = {
  programme: {
    title: 'After punk, the bass in front',
    dek: 'Three records from 1978 to 1980 that kept punk’s nerve and turned the band inside out.',
    introduction: 'Punk cleared the ground; these bands built something stranger on it. The bass moves to the front, the guitar cuts across it in shards, and the space between the instruments becomes part of the song.\n\nListen for what each band leaves out.',
    whyNow: '',
    historicalPlace: '',
    howTheyRelate: '',
    sections: [
      { role: 'start', heading: 'Start here', items: [album('Joy Division', 'Unknown Pleasures', [], {
        composed: '1979', form: 'album', character: ['stark', 'cold', 'urgent'],
        why: 'Martin Hannett produced the band into a cavern: the drums dry and close, the guitar far away, the bass carrying every melody.',
        whyThisRecording: '',
        listenFor: ['The bass playing the tune while the guitar plays texture', 'Drums recorded so dry they sound like a machine'],
      })] },
      { role: 'then', heading: 'Where it leads', items: [album('Wire', 'Chairs Missing', [], {
        composed: '1978', form: 'album', character: ['angular', 'curious'],
        why: 'Wire’s second record keeps the first one’s brevity and adds keyboards, space and a taste for the oblique.',
        whyThisRecording: '',
        listenFor: ['Songs that stop the moment they have said their piece', 'A synthesiser drone under the guitars'],
      })] },
      { role: 'contrast', heading: 'A different perspective', items: [album('The Cure', 'Seventeen Seconds', [], {
        composed: '1980', form: 'album', character: ['spare', 'grey', 'still'],
        why: 'Robert Smith pared the band back to a few notes each, so the record moves slowly through a fog of its own.',
        whyThisRecording: '',
        listenFor: ['Long instrumental openings before the voice arrives', 'A chorus pedal turning the guitar to water'],
      })] },
    ],
    comparisons: [],
  },
  removedRepeats: 0, promptVersion: 'demo', model: 'demo',
}

const GUITARS_AS_WEATHER: ProgrammeResponse = {
  programme: {
    title: 'Guitars as weather',
    dek: 'Cocteau Twins, Slowdive and Low: the guitar band slowed and blurred until it becomes a climate.',
    introduction: 'Three ways of making a rock band sound like something other than a rock band: a voice used as an instrument, guitars layered into a wash, and a trio playing so slowly that every chord is an event.',
    whyNow: '',
    historicalPlace: '',
    howTheyRelate: '',
    sections: [
      { role: 'start', heading: 'Start here', items: [album('Cocteau Twins', 'Heaven or Las Vegas', [], {
        composed: '1990', form: 'album', character: ['luminous', 'warm'],
        why: 'The band’s brightest record: Elizabeth Fraser’s words almost surfacing for once, Robin Guthrie’s guitars glittering behind her.',
        whyThisRecording: '',
        listenFor: ['Words you almost understand', 'A drum machine under all the shimmer'],
      })] },
      { role: 'then', heading: 'Where it leads', items: [album('Slowdive', 'Souvlaki', [], {
        composed: '1993', form: 'album', character: ['hazy', 'tender'],
        why: 'Shoegaze at its most song-shaped, with Brian Eno sitting in on two tracks and the guitars drawn out into reverb.',
        whyThisRecording: '',
        listenFor: ['Two voices blending into the guitars', 'The ambient piece Eno helped to make'],
      })] },
      { role: 'deeper', heading: 'Go deeper', items: [album('Low', 'I Could Live in Hope', [], {
        composed: '1994', form: 'album', character: ['slow', 'grave', 'bare'],
        why: 'A trio in Duluth playing as slowly and quietly as a band can: one of the records the word slowcore was made for.',
        whyThisRecording: '',
        listenFor: ['How much a single cymbal can carry', 'Two voices in close harmony'],
      })] },
    ],
    comparisons: [],
  },
  removedRepeats: 0, promptVersion: 'demo', model: 'demo',
}


const delay = (ms: number) => new Promise((r) => setTimeout(r, ms))

export function demoCurator(): CuratorClient {
  return {
    async call<T>(op: string, payload: any): Promise<T> {
      await delay(op === 'programme' ? 900 : 400)
      switch (op) {
        case 'ping':
          return { ok: true, model: 'demo' } as T
        case 'themes': {
          if (payload?.line === 'back') {
            return {
              options: [
                { mood: 'immersive', title: 'Guitars as weather', pitch: 'Cocteau Twins, Slowdive and Low: the guitar band slowed and blurred until it becomes a climate.', character: ['dream pop', 'shoegaze', 'slowcore'], why: 'A gentle first week here.', angle: 'Sound before song.' },
                { mood: 'curious', title: 'After punk, the bass in front', pitch: 'Joy Division, Wire and the Cure, 1978 to 1980: punk’s nerve, the band turned inside out.', character: ['post-punk', 'stark'], why: 'Where much of this room begins.', angle: 'What a band leaves out.' },
                { mood: 'adventurous', title: 'Krautrock’s long road', pitch: 'Neu!, Can and the bands who took the motorik beat somewhere else.', character: ['krautrock', 'repetition'], why: 'A root, heard from its far end.', angle: 'Lineage.' },
              ],
              promptVersion: 'demo', model: 'demo',
            } satisfies ThemesResponse as T
          }
          if (payload?.line === 'side') {
            return {
              options: [
                { mood: 'immersive', title: 'Music made in the room', pitch: 'Richter, Frahm and Arnalds: albums where the room and the hands on the instruments are part of the writing.', character: ['intimate', 'piano', 'recorded'], why: 'A gentle first week here.', angle: 'The record as the work.' },
                { mood: 'curious', title: 'Process you can hear', pitch: 'Pieces whose form is a slow process: loops drifting out of step, a pattern growing by one note at a time.', character: ['minimal', 'patient'], why: 'Listening for change itself.', angle: 'Process as the subject.' },
                { mood: 'adventurous', title: 'Scores that stand on their own', pitch: 'Eno, Jóhannsson and Guðnadóttir: music for screens and spaces that holds without them.', character: ['film', 'electronics', 'texture'], why: 'From the room to the screen.', angle: 'Sound world over story.' },
              ],
              promptVersion: 'demo', model: 'demo',
            } satisfies ThemesResponse as T
          }
          const thread = payload?.context?.threads?.[0]
          const res: ThemesResponse = {
            options: [
              { mood: 'immersive', title: 'The orchestra becomes colour', pitch: 'French orchestral colour around 1900: Debussy, Ravel and Lili Boulanger, and what it means for an orchestra to paint rather than argue.', character: ['atmospheric', 'luminous', 'early 20th century'], why: 'A gentle way in, and a foundation for much that came later.', angle: 'Colour as the subject.' },
              thread
                ? { mood: 'curious', title: `${thread.title}, by another door`, pitch: 'A return to an earlier thread through composers and recordings it did not reach last time.', character: ['continuity', 'depth'], why: 'The thread left questions open.', angle: 'The composers who came after.', returning: { themeId: thread.themeId, note: `We first explored this ${thread.since}. This time we go where it pointed next.` } }
                : { mood: 'curious', title: 'One work, several interpretations', pitch: 'A single symphony heard through three conductors who disagree about what it means.', character: ['comparative', 'focused'], why: 'A way to hear interpretation itself.', angle: 'Interpretation as the subject.' },
              { mood: 'adventurous', title: 'The orchestra after the war', pitch: 'Ligeti, Lutosławski and Boulez rebuild the orchestra as texture, cloud and mass.', character: ['textural', 'post-1945', 'bracing'], why: 'New ground, approached from what you already like about colour.', angle: 'Texture over theme.' },
            ],
            promptVersion: 'demo', model: 'demo',
          }
          // Shaped beforehand: a sketched slot is written from its sketch, as the real curator is asked to.
          for (const s of payload?.shaped?.sketches ?? []) {
            const at = res.options.findIndex((o) => o.mood === s.mood)
            if (at >= 0) res.options[at] = { ...res.options[at], title: s.title, pitch: `${s.line} Demo: written out in full from your sketch.`, shapedFrom: s.title }
          }
          return res as T
        }
        case 'programme': {
          // "More of this theme" in the demo: the other canned programme, as a continuation.
          // A sitting for tonight in the demo: the canned colour programme, named for the evening.
          if (payload?.line === 'back') {
            if (payload?.sitting) return { ...GUITARS_AS_WEATHER, programme: { ...GUITARS_AS_WEATHER.programme, title: 'A slow hour', dek: `Asked for: ${payload.sitting.request || 'an evening'}.`, sections: GUITARS_AS_WEATHER.programme.sections.slice(2) } } as T
            return (payload?.extension || /punk/i.test(payload?.option?.title ?? '') ? AFTER_PUNK : GUITARS_AS_WEATHER) as T
          }
          if (payload?.line === 'side') {
            if (payload?.sitting) return { ...MADE_IN_THE_ROOM, programme: { ...MADE_IN_THE_ROOM.programme, title: 'A late hour of pianos', dek: `Asked for: ${payload.sitting.request || 'an evening'}.`, sections: MADE_IN_THE_ROOM.programme.sections.slice(0, 2) } } as T
            return (payload?.extension || /score/i.test(payload?.option?.title ?? '') ? SCORES_ON_THEIR_OWN : MADE_IN_THE_ROOM) as T
          }
          if (payload?.sitting) return { ...COLOUR, programme: { ...COLOUR.programme, title: 'A quiet evening of colour', dek: `Asked for: ${payload.sitting.request || 'an evening'}.`, comparisons: [] } } as T
          const base = payload?.extension
            ? { ...AFTER_THE_WAR, programme: { ...AFTER_THE_WAR.programme, title: `More: ${AFTER_THE_WAR.programme.title}`, continuityNote: 'Carrying on from where the week began.' } }
            : /war/i.test(payload?.option?.title ?? '') ? AFTER_THE_WAR : COLOUR
          // Like the real curator: a side-by-side pair only when the listener asked for them.
          return (payload?.preferences?.pairs ? base : { ...base, programme: { ...base.programme, comparisons: [] } }) as T
        }
        case 'taste':
          return { observations: payload.feedback.filter((f: any) => f.note).slice(0, 1).map((f: any) => ({ facet: 'orchestral-sound', subject: 'colour', statement: 'Drawn to orchestral colour and texture.', stance: 'drawn-to', confidence: 'tentative', evidence: [f.id] })), questions: [], promptVersion: 'demo' } satisfies TasteResponse as T
        case 'continuity':
          return { reaction: 'A good first visit.', openQuestions: ['Where does colour go after Debussy?'], adjacentTopics: ['Spectral music'], nextDirections: ['Roussel and Dutilleux carry the palette into the mid-century'], closingNote: 'You listened for the light.', promptVersion: 'demo' } satisfies ContinuityResponse as T
        case 'background':
          return { whyNow: 'Demo mode: why this theme, now, for you.', historicalPlace: 'Where these works sit in their time, in two to four sentences.', howTheyRelate: 'How the works speak to each other.', promptVersion: 'demo' } satisfies BackgroundResponse as T
        case 'explain':
          return { heading: 'Where it came from', body: 'Demo mode: the curator would write a short note here, pitched to what it knows of you.\n\nConnect the real curator to read one.', promptVersion: 'demo' } satisfies ExplainResponse as T
        case 'compare':
          return { framing: 'A conductor who knew the composer, set beside a modern analyst.', whyBoth: 'If you want to hear what tradition adds, listen to both.', current: { character: 'Analytical', listenFor: 'Balance' }, other: { conductor: 'Jean Martinon', orchestra: "Orchestre National de l'ORTF", soloists: [], character: 'Idiomatic, airy', listenFor: 'The woodwind phrasing' }, promptVersion: 'demo' } satisfies CompareResponse as T
        case 'resources':
          return { resources: [], dropped: 0, promptVersion: 'demo' } satisfies ResourcesResponse as T
        case 'concert':
          return {
            venue: 'Filarmonica George Enescu', hall: 'Sala Mare', date: `${payload?.year ?? 2026}-10-16`, time: '19:00',
            orchestra: 'Orchestra Filarmonicii George Enescu', conductor: 'Gabriel Bebeșelea',
            soloists: [{ name: 'Alexandra Conunova', instrument: 'violin' }, { name: 'Andrei Ioniță', instrument: 'cello' }],
            works: [
              { composer: 'George Enescu', title: 'Romanian Rhapsody No. 1', catalogue: 'Op. 11', soloists: [] },
              { composer: 'Johannes Brahms', title: 'Double Concerto in A minor', catalogue: 'Op. 102', soloists: ['Alexandra Conunova', 'Andrei Ioniță'] },
              { composer: 'Jean Sibelius', title: 'Symphony No. 2', catalogue: 'Op. 43', soloists: [] },
            ],
            promptVersion: 'demo',
          } satisfies ConcertResponse as T
        case 'companion':
          return {
            works: (payload?.works ?? []).map((w: { key: string; tracks: string[] }) => ({
              key: w.key,
              movements: w.tracks.map((name, i) => `Demo note for ${name}: ${i === 0 ? 'listen for how the opening gathers itself before the first theme arrives.' : 'notice what returns from the movement before, and what has changed in it.'}`),
            })),
            promptVersion: 'demo',
          } satisfies CompanionResponse as T
        case 'tags':
          return {
            works: (payload?.works ?? []).map((w: { key: string; listenFor: string[] }) => ({ key: w.key, movements: w.listenFor.map((_, i) => ['I', 'II', 'III'][i] ?? '') })),
            promptVersion: 'demo',
          } satisfies TagsResponse as T
        case 'season':
          return {
            title: 'A season of colour',
            opening: 'Demo: these weeks began with the orchestra as a painter’s palette, and kept returning to it — the French first, then the Russians who learned from them.',
            threads: [{ title: 'Colour as form', body: 'Demo: from Debussy’s La mer to Ravel’s Daphnis, the thread asked whether colour can carry an argument on its own. You leaned towards yes.' }],
            taste: 'Demo: transparent, analytical recordings held you more than the sumptuous ones.',
            open: 'Demo: the Russians are waiting — Rimsky-Korsakov taught Stravinsky most of this.',
            again: (payload?.heard ?? []).slice(0, 2).map((h: { composer: string; work: string }) => ({ composer: h.composer, work: h.work, why: 'Demo: it will sound different after everything since.' })),
            closing: 'Demo: a season of listening for the surface, and finding it went all the way down.',
            promptVersion: 'demo',
          } satisfies SeasonResponse as T
        case 'define':
          return { definition: `Demo: ${payload?.term ?? 'this term'} — a short, plain definition, and how to hear it in the music.`, promptVersion: 'demo' } satisfies DefineResponse as T
        case 'sketch': {
          // Shape next week in the demo: canned sketches per slot; a nudge or a swap gets a variant, never one passed over.
          const CANNED: Record<string, [string, string, string][]> = {
            immersive: [['Night music, slowly', 'Nocturnes and slow movements from Bartók to Saariaho, music that lets the dark in.', 'something new'], ['The long adagio', 'Bruckner, Mahler and Pärt at their slowest and widest.', 'your listening']],
            curious: [['How a theme is built', 'Four ways composers make a whole work from a handful of notes.', 'this thread’s open question'], ['The orchestra as a city', 'Paris, Vienna and Leningrad heard through the halls that shaped them.', 'a path left open']],
            adventurous: [['Spectral light', 'Grisey, Murail and Haas: music built from the inside of a single sound.', 'something new'], ['Music from the edge of Europe', 'Composers from the Baltic to the Caucasus most listeners never meet.', 'something new']],
          }
          const avoid = new Set<string>((payload?.avoid ?? []).map((a: string) => a.toLowerCase()))
          const pick = (mood: string) => {
            const c = CANNED[mood].find(([title]) => !avoid.has(title.toLowerCase())) ?? [`${CANNED[mood][0][0]}, again`, CANNED[mood][0][1], 'something new']
            return { mood, title: c[0], line: c[1], from: c[2] }
          }
          const sketches = payload?.nudge
            ? [{ ...payload.nudge.sketch, line: `${payload.nudge.sketch.line} (moved: ${payload.nudge.words})` }]
            : (payload?.slots ?? []).map(pick)
          return { sketches, promptVersion: 'demo' } satisfies SketchResponse as T
        }
        case 'evenings': {
          // Three evenings in the demo: canned, each in the shape asked for (or its own when free).
          const asked = payload?.shape && payload.shape !== 'free' ? payload.shape : undefined
          const evenings = payload?.line === 'back' ? [
            { title: 'A slow hour', line: 'Low’s I Could Live in Hope, whole: a trio playing as slowly as a band can.', shape: asked ?? 'one-work' },
            { title: 'Two Manchesters', line: 'Joy Division beside a record from the city ten years on.', shape: asked ?? 'free' },
            { title: 'The Cure, early and late', line: 'Seventeen Seconds beside Disintegration, nine years apart.', shape: asked ?? 'young-old' },
          ] : payload?.line === 'side' ? [
            { title: 'A late hour of pianos', line: 'Richter’s The Blue Notebooks, then Frahm’s Spaces: two pianos close up.', shape: asked ?? 'free' },
            { title: 'One score, whole', line: 'Jóhannsson’s Arrival from its first cue to its last.', shape: asked ?? 'one-work' },
            { title: 'Eno, early and late', line: 'Music for Airports beside a record from forty years on.', shape: asked ?? 'young-old' },
          ] : [
            { title: 'Light after dark', line: 'Debussy’s Nocturnes, then Ravel’s Mother Goose: two Frenchmen at their quietest.', shape: asked ?? 'free' },
            { title: 'Brahms, young and old', line: 'The First Serenade beside the Fourth Symphony: thirty years of one composer.', shape: asked ?? 'young-old' },
            { title: 'A night at the Ateneu', line: 'Weber’s Oberon overture, Sibelius’s Violin Concerto, then Dvořák’s Seventh.', shape: asked ?? 'concert' },
          ]
          return { evenings, promptVersion: 'demo' } satisfies EveningsResponse as T
        }
        case 'portrait':
          return {
            lifespan: payload?.line === 'back' ? 'since 1979' : '1862–1918',
            portrait: `Demo: a short portrait of ${payload?.composer ?? 'the composer'} — who they were and where they stood in their time.\n\nDemo: what their ${payload?.line === 'back' ? 'records sound' : 'orchestral music sounds'} like, and what to listen for in it.`,
            promptVersion: 'demo',
          } satisfies PortraitResponse as T
        case 'prepare':
          return {
            intro: 'Demo: three works that each treat the orchestra as a colour box. Hear the Brahms first; leave the Sibelius fresh for the hall.',
            inTheHall: 'Demo: the Ateneu’s dome rounds the brass — sit far enough back to hear it blend.',
            orchestra: 'Orchestra Filarmonicii George Enescu', conductor: 'Gabriel Bebeșelea',
            soloists: [{ name: 'Andrei Ioniță', instrument: 'cello' }],
            works: [
              { composer: 'Johannes Brahms', title: 'Double Concerto in A minor', catalogue: 'Op. 102', soloists: ['Andrei Ioniță'], about: 'Demo: Brahms’s last orchestral work, a peace offering to Joachim.', listenFor: 'Demo: how the two soloists sit side by side on the stage.', recording: { conductor: 'Claudio Abbado', orchestra: 'Berliner Philharmoniker', soloists: [{ name: 'Gil Shaham', instrument: 'violin' }, { name: 'Jian Wang', instrument: 'cello' }], year: '1993' } },
              { composer: 'Jean Sibelius', title: 'Symphony No. 2', catalogue: 'Op. 43', soloists: [], about: 'Demo: the symphony Finland heard as its own.', listenFor: 'Demo: the finale’s long build, felt in the floor.', recording: { conductor: 'Paavo Berglund', orchestra: 'Chamber Orchestra of Europe', soloists: [], year: '1997' } },
            ],
            promptVersion: 'demo',
          } satisfies PrepareResponse as T
        default:
          throw new CuratorUnavailable('failed', 'The demo curator doesn’t know that request.')
      }
    },
  }
}
