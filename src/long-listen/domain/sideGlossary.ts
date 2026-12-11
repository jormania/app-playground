/**
 * The side room's words on tap (12 December 2026): a closed list of its own, beside the main hall's
 * (glossary.ts), for the notes on film scores, post-minimal and ambient music, and acoustic music with
 * electronics in the writing. Kept and shown apart: the side room's Words page lists these, the main
 * hall's lists its own, and a term is underlined only in the room whose list holds it.
 *
 * A few terms belong to both rooms (an ostinato is an ostinato anywhere): those are named in
 * SIDE_SHARED_TERMS and read the main hall's definition, so one meaning is written once. Every other
 * term here is defined here, in the house style: what it is, and how to hear it, two sentences at most.
 * Everyday words that are also terms here (loop, delay, sample, layer, texture, feedback) are left out,
 * as the main list leaves out tempo and development: underlined in plain use they would be wrong.
 */

/** The side room's terms, in the groups its Words page shows them under. */
export const SIDE_TERM_GROUPS = {
  electronics: [
    'synthesiser', 'synthesizer', 'modular synthesiser', 'tape loop', 'tape delay', 'reverb', 'granular synthesis',
    'field recording', 'sine tone', 'live electronics', 'electroacoustic', 'musique concrète', 'overdubbing', 'multitracking',
    'ondes martenot',
  ],
  process: [
    'drone', 'phasing', 'additive process', 'generative music', 'process music', 'just intonation', 'holy minimalism',
    'post-minimalism', 'ambient music', 'minimalism', 'ostinato', 'pedal point', 'tone cluster', 'microtonal', 'spectralism',
    'motif', 'polyrhythm', 'pentatonic', 'counterpoint', 'chorale', 'canon',
  ],
  instruments: [
    'prepared piano', 'felt piano', 'disklavier', 'mellotron', 'celesta', 'tremolo', 'glissando', 'arpeggio', 'timbre',
  ],
  film: [
    'cue', 'main title', 'end titles', 'diegetic', 'source music', 'temp track', 'spotting session', 'leitmotif',
  ],
} as const satisfies Record<string, readonly string[]>

/** Terms the side room shares with the main hall, defined once there (glossaryDefinitions.ts). */
export const SIDE_SHARED_TERMS: readonly string[] = [
  'minimalism', 'ostinato', 'pedal point', 'tone cluster', 'microtonal', 'spectralism', 'motif', 'polyrhythm', 'pentatonic',
  'counterpoint', 'chorale', 'canon', 'celesta', 'tremolo', 'glissando', 'arpeggio', 'timbre', 'leitmotif', 'ondes martenot',
]

/** One thing, two names, in the side room's book. */
export const SIDE_ALIASES: Record<string, string> = {
  'synthesizer': 'synthesiser',
}

/** The side room's own definitions, in English: every term on its list but the shared ones and the aliases. */
export const SIDE_DEFINITIONS_EN: Record<string, string> = {
  // electronics and the studio
  'synthesiser': 'An electronic instrument that makes its sound from scratch, shaping simple waves into tones no acoustic instrument has. Listen for sounds that swell, glide or shimmer without the attack of a string or a breath.',
  'modular synthesiser': 'A synthesiser built from separate units patched together with cables, so the player wires the instrument anew for each sound. Listen for tones that keep slowly changing, as if the instrument were alive.',
  'tape loop': 'A length of recording tape spliced into a ring, so the same few seconds play over and over. Listen for the repetition, and for the slight wear, wobble or hiss that makes each pass not quite the same.',
  'tape delay': 'An echo made by recording a sound and playing it back a moment later, often several times, each fainter. Listen for a phrase answering itself and dissolving into the distance.',
  'reverb': 'The lingering reflections of a sound in a space, real or made electronically, that tell the ear how large the room is. Listen for notes that hang in the air after they stop, as in a church or a cave.',
  'granular synthesis': 'A technique that cuts a recorded sound into tiny grains and reassembles them, stretched, frozen or scattered. Listen for a familiar sound, a voice or a violin, smeared into a slowly moving cloud.',
  'field recording': 'Sound recorded outside the studio, in a place: rain, birds, a city, an old machine. Listen for the world entering the music, and for where the composed sound and the found one meet.',
  'sine tone': 'The purest electronic tone, a single frequency with no overtones, like a tuning fork without its ring. Listen for a smooth, colourless note that seems to sit inside the head.',
  'live electronics': 'Electronics played or transformed in real time alongside acoustic instruments, rather than prepared beforehand. Listen for the instrument’s sound being caught, altered and sent back while it is still playing.',
  'electroacoustic': 'Music made with recorded and electronically transformed sound, often played back through loudspeakers rather than by performers. Listen for sounds you can’t trace to an instrument, placed and moved in space.',
  'musique concrète': 'Music composed from recorded sounds, cut, slowed, reversed and layered on tape, begun in Paris around 1948. Listen for everyday noises turned into material for music.',
  'overdubbing': 'Recording a new part over one already recorded, so a single player can build up a whole ensemble alone. Listen for many lines with one touch, one piano or one voice answering itself.',
  'multitracking': 'Recording each part on its own track to be balanced and shaped afterwards, so a piece is built in the studio rather than played in one go. Listen for a sound too finely layered for any room to hold at once.',
  // process and harmony
  'drone': 'A note or chord held continuously, sometimes for a whole piece, while everything else moves slowly above or within it. Listen for the overtones inside the held sound, which shift as you keep listening.',
  'phasing': 'Two identical patterns played at very slightly different speeds, so they drift apart and back together, as in Steve Reich’s early tape pieces. Listen for new rhythms and echoes appearing between the two as they slide.',
  'additive process': 'A pattern that grows by adding one note or beat at a time, or shrinks by taking them away. Listen for the shape changing by small, audible steps.',
  'generative music': 'Music made by setting up rules or systems that produce the sound, so it is never quite the same twice, as Brian Eno called it. Listen for a piece that seems to unfold by itself rather than follow a plan.',
  'process music': 'Music whose form is a single gradual process you can hear happening, from start to finish. Listen for the process itself as the story of the piece.',
  'just intonation': 'Tuning by the pure ratios of the natural harmonic series rather than the evenly spaced steps of a piano. Listen for chords that ring and beat less, unusually still and bright, and some intervals that sound strange.',
  'holy minimalism': 'A name for the slow, spare, often devotional music of Arvo Pärt, Henryk Górecki and John Tavener from the 1970s on. Listen for simple chords, long silences and a feeling of stillness and prayer.',
  'post-minimalism': 'Music after minimalism that keeps its steady pulse and repetition but adds melody, harmony that moves and a wider palette. Listen for patterns that carry a tune, and for feeling as much as process.',
  'ambient music': 'Music meant to colour a space and reward attention without demanding it, a term Brian Eno gave to his records from 1978. Listen closely and it turns out to be full of slow detail.',
  // instruments and how they are played
  'prepared piano': 'A piano with screws, rubber or paper placed between its strings, turning it into a small percussion orchestra, as John Cage first did. Listen for notes that thud, buzz or chime like bells.',
  'felt piano': 'A piano with a strip of felt between the hammers and strings, giving a soft, muffled, intimate sound, much used by Nils Frahm and others. Listen for the hammers and the mechanism, close up, almost under the hands.',
  'disklavier': 'A real acoustic piano that can play itself from a recording or a computer, its keys moving with no one there. Listen for a second piano answering the first, or for playing no human hands could manage.',
  'mellotron': 'A keyboard from the 1960s in which each key plays a short tape recording of real strings, flutes or choir. Listen for a slightly wobbly, ghostly orchestra that fades after a few seconds.',
  // film
  'cue': 'A single piece of music in a film score, written for one scene or stretch of the film and usually named after it. On a soundtrack album, each track is generally a cue.',
  'main title': 'The music over a film’s opening credits, which often sets out its main theme. Listen for the idea the rest of the score keeps returning to.',
  'end titles': 'The music over a film’s closing credits, often the score’s fullest statement of its themes, written to be heard on its own. Listen for the score gathered into one piece.',
  'diegetic': 'Music that exists inside the film’s world, heard by its characters, as from a radio or a band in the scene. A score is usually the opposite: music only the audience hears.',
  'source music': 'Music placed in a film as coming from a source within the scene, often existing songs or pieces rather than the composer’s score. The score is written around it.',
  'temp track': 'Existing music laid on a film while it is edited, before the score is written, which the composer is often asked to echo. Listen for when a score breaks free of it.',
  'spotting session': 'The meeting where director and composer watch the film and decide where music begins and ends. Each cue is born there.',
}
