/**
 * The back room's words on tap (26 December 2026, release eight): a closed list of its own, beside the main
 * hall's (glossary.ts) and the side room's (sideGlossary.ts), for the notes on records by bands and songwriters —
 * art pop, slowcore, post-punk, shoegaze, darkwave and the music around them. Kept and shown apart: the back
 * room's Words page lists these alone, and a term is underlined only in the room whose list holds it.
 *
 * A few terms belong to another room's book too (reverb is reverb in a studio or a cathedral): those are named in
 * BACK_SHARED_TERMS with the room whose definition they read, so one meaning is written once. Every other term is
 * defined here in the house style: what it is, and how to hear it, two sentences at most.
 *
 * Everyday words that are also terms here are left out, as the other books leave out tempo and loop: "chorus",
 * "verse", "bridge", "hook", "riff", "groove", "feedback", "intro", "single" and "indie" underlined in plain use would
 * be wrong, or would be underlined in every line. The dictionary-only words (BACK_MORE in dictionary.ts) are never
 * underlined.
 */

/** The back room's terms, in the groups its Words page shows them under. */
export const BACK_TERM_GROUPS = {
  guitars: [
    'jangle', 'power chord', 'open tuning', 'alternate tuning', 'tremolo arm', 'glide guitar', 'e-bow', 'fuzz', 'distortion',
    'wah-wah', 'phaser', 'flanger', 'chorus pedal', 'twelve-string guitar', 'baritone guitar', 'slide guitar', 'fretless bass',
    'wall of sound', 'reverb', 'tape delay', 'drone', 'harmonics',
  ],
  studio: [
    'overdubbing', 'multitracking', 'double tracking', 'four-track', 'lo-fi', 'gated reverb', 'drum machine', 'sampler',
    'sequencer', 'synthesiser', 'synthesizer', 'mellotron', 'vocoder', 'tape loop', 'field recording', 'dub mix', 'compression',
    'motorik', 'click track', 'live take',
  ],
  song: [
    'middle eight', 'falsetto', 'spoken word', 'sprechgesang', 'call and response', 'glossolalia', 'crooning', 'a cappella',
    'counter-melody', 'outro', 'coda', 'ostinato', 'syncopation', 'polyrhythm', 'modal', 'pentatonic', 'dissonance', 'tritone',
    'key change', 'odd time signature',
  ],
  scenes: [
    'post-punk', 'no wave', 'new wave', 'shoegaze', 'dream pop', 'slowcore', 'sadcore', 'darkwave', 'coldwave', 'gothic rock',
    'ethereal wave', 'synth-pop', 'minimal wave', 'krautrock', 'art pop', 'art rock', 'post-rock', 'math rock', 'noise rock',
    'noise pop', 'chamber pop', 'baroque pop', 'neo-psychedelia', 'industrial music', 'trip hop', 'paisley underground', 'c86',
    'madchester', 'riot grrrl', 'hypnagogic pop', 'post-hardcore', 'emo',
  ],
} as const satisfies Record<string, readonly string[]>

/** Terms the back room shares with another room's book, and whose definition it reads (written once, there). */
export const BACK_SHARED_TERMS: Readonly<Record<string, 'journal' | 'side'>> = {
  'reverb': 'side', 'tape delay': 'side', 'drone': 'side', 'overdubbing': 'side', 'multitracking': 'side', 'sampler': 'side',
  'sequencer': 'side', 'synthesiser': 'side', 'mellotron': 'side', 'vocoder': 'side', 'tape loop': 'side', 'field recording': 'side',
  'harmonics': 'journal', 'ostinato': 'journal', 'syncopation': 'journal', 'polyrhythm': 'journal', 'modal': 'journal',
  'pentatonic': 'journal', 'dissonance': 'journal', 'tritone': 'journal',
}

/** One thing, two names, in the back room's book. */
export const BACK_ALIASES: Record<string, string> = {
  'synthesizer': 'synthesiser',
}

/** The back room's own definitions, in English: every term on its list but the shared ones and the aliases. */
export const BACK_DEFINITIONS_EN: Record<string, string> = {
  // guitars and the sound of a band
  'jangle': 'A bright, ringing guitar sound made by strumming open chords clean, often on a twelve-string, so the notes chime into each other. Listen for a shimmer that sounds more like bells than like rock guitar.',
  'power chord': 'A chord of just two notes, a root and its fifth, played loud and distorted: it carries weight without saying major or minor. Listen for a thick, blunt chord that drives a song rather than colouring it.',
  'open tuning': 'Tuning a guitar’s strings to a chord, so strumming them unfretted already sounds one. Listen for strings that ring on together, open and resonant, under whatever the hand is playing.',
  'alternate tuning': 'Any tuning of the guitar other than the standard one, chosen to make chords and drones the usual shapes can’t reach. Listen for chords that sound strange and full at once, with open strings droning beside the melody.',
  'tremolo arm': 'A lever on the guitar’s bridge that bends every string’s pitch up or down at once. Listen for whole chords that sag, waver and slide back, as if the music were seasick.',
  'glide guitar': 'A way of playing chords while bending them continuously with the tremolo arm, so they never sit still; it is the sound of my bloody valentine’s Loveless. Listen for a blurred, warping wash in which no chord quite lands.',
  'e-bow': 'A small handheld device that sets a guitar string vibrating with a magnetic field, without picking it. Listen for a note that swells in from nothing and sustains like a bowed string or a voice.',
  'fuzz': 'A heavy distortion that squares off the guitar’s sound into a buzzing, saturated tone, first from small effect boxes in the 1960s. Listen for a sound like torn paper or a hornet, thicker than plain overdrive.',
  'distortion': 'The guitar’s signal pushed past what the amplifier or a pedal can cleanly carry, so it clips into a harder, harmonically richer sound. Listen for notes that crunch and sustain rather than ring and fade.',
  'wah-wah': 'A pedal that sweeps a filter across the guitar’s sound as the foot rocks it, so the tone opens and closes like a mouth. Listen for a vocal, talking quality in the guitar.',
  'phaser': 'An effect that sends a copy of the sound slightly out of phase with itself and sweeps it, cutting moving notches into the tone. Listen for a slow, swirling whoosh passing through a guitar or keyboard.',
  'flanger': 'An effect that mixes a sound with a copy delayed by a few changing milliseconds, giving a metallic, jet-like sweep. Listen for a hollow sound rising and falling, sharper than a phaser’s.',
  'chorus pedal': 'An effect that thickens a sound by adding slightly delayed, slightly detuned copies of it, as if several players played at once. Listen for a shimmering, watery guitar, the clean sound of much 1980s post-punk.',
  'twelve-string guitar': 'A guitar with its strings in six pairs, the lower pairs an octave apart, so every note sounds doubled. Listen for a full, chiming, slightly out-of-step ring.',
  'baritone guitar': 'A guitar with a longer neck tuned several notes lower than the usual one, between a guitar and a bass. Listen for twangy guitar lines in a deep, dark register.',
  'slide guitar': 'Playing the guitar with a glass or metal tube pressed lightly on the strings, so notes glide into each other instead of stepping. Listen for a crying, continuous line that bends between pitches.',
  'fretless bass': 'A bass guitar with a smooth fingerboard, so the player can slide between notes and shade them like a voice. Listen for a singing, slightly blurred bass line that moans rather than thumps.',
  'wall of sound': 'A dense production in which many instruments are layered and drenched in echo until they merge into one roar; the phrase comes from Phil Spector’s records of the early 1960s. Listen for a sound that fills every corner with no single instrument quite in front.',
  // the studio
  'double tracking': 'Recording the same part twice, usually a voice, and playing both together, so it sounds fuller and faintly doubled. Listen for a voice that seems slightly wider than one singer, with tiny differences between the two takes.',
  'four-track': 'A cheap cassette recorder with four tracks, on which many records were made at home from the late 1970s on. Listen for hiss, a close, roomy sound and parts bounced together until they blur.',
  'lo-fi': 'Recording that keeps, or seeks, the marks of cheap equipment and home rooms: hiss, distortion, imperfect takes. Listen for intimacy and grain where a studio would have polished them away.',
  'gated reverb': 'A large reverb cut off abruptly after a moment, so a drum sounds huge and then stops dead; it was found by engineers around 1980 and became the sound of that decade’s drums. Listen for a snare that explodes and vanishes.',
  'drum machine': 'An electronic instrument that plays programmed drum patterns, from early rhythm boxes to the Roland TR-808 and later samplers. Listen for beats exactly the same each time, cold or hypnotic, never tiring.',
  'dub mix': 'A version of a track remixed with parts dropped out and the rest soaked in echo and reverb, a technique from Jamaican reggae taken up by post-punk. Listen for instruments vanishing and returning, and echoes trailing off into space.',
  'compression': 'Narrowing the gap between a sound’s loudest and quietest moments, so it sits close and steady in the mix. Listen for a voice or drum that seems pressed right up against the ear, its swells flattened.',
  'motorik': 'The steady, driving four-beat rhythm of German bands of the early 1970s, Neu! and Kraftwerk above all: straight, unswung, endless, like a road. Listen for a drumbeat that never fills or varies, and carries the song forward like an engine.',
  'live take': 'A recording made with the band playing together in the room, rather than built up part by part. Listen for the players breathing together: slight pushes in tempo and sounds bleeding into each other’s microphones.',
  // the song and the voice
  'middle eight': 'A contrasting section in the middle of a song, traditionally eight bars, that steps away from the verse and chorus before they return. Listen for new chords and a change of light before the familiar part comes back.',
  'falsetto': 'Singing above the voice’s natural range in a lighter, breathier register, often by a male singer. Listen for a sudden lift into a thinner, fragile, floating tone.',
  'spoken word': 'Words spoken rather than sung over music, as recitation, monologue or poem. Listen for speech rhythm against the band’s rhythm, and the words coming to the front.',
  'sprechgesang': 'A delivery halfway between speech and song, the pitch touched and then let go; the word comes from early twentieth-century German music. Listen for a voice that half sings, half declaims.',
  'call and response': 'One voice or instrument states a phrase and another answers it, back and forth. Listen for a line and its reply, between a singer and a choir, or a voice and a guitar.',
  'glossolalia': 'Singing in sounds that are not words, or not quite words, so the voice becomes pure sound; Elizabeth Fraser of Cocteau Twins is its best-known modern example. Listen for syllables you almost understand, carried by melody alone.',
  'crooning': 'A soft, close, intimate way of singing made possible by the microphone, the voice low and smooth rather than projected. Listen for a voice that seems to be singing into your ear.',
  'a cappella': 'Singing with no instruments at all. Listen for the voices carrying the harmony and the rhythm on their own.',
  'counter-melody': 'A second melody set against the main one, heard at the same time. Listen for a line in the bass, the strings or a second voice that has a tune of its own.',
  'coda': 'A closing section added after a song has said its last verse or chorus, often on new music of its own. Listen for the song changing course just as it seems to be over.',
  'click track': 'A metronome heard only by the band through headphones while recording, holding every take to one tempo. Listen for a song that never speeds up or drags, for better or worse.',
  'outro': 'The closing section of a song, after its last verse or chorus: a fade, a long instrumental passage, a coda. Listen for the song unwinding, or refusing to end.',
  'key change': 'A move of the whole song into a new key, often near its end, raising or darkening it in one step. Listen for the floor shifting under a familiar melody.',
  'odd time signature': 'A metre other than the usual four or three beats to the bar, such as five or seven, so the rhythm limps or lurches. Listen for a pattern that comes round a beat early or late, never quite where the body expects.',
  // scenes and kinds
  'post-punk': 'The music that came after punk from about 1978, keeping its urgency and independence but reaching for dub, funk, electronics, art and strangeness. Listen for prominent bass, sharp angular guitar and space in the sound.',
  'no wave': 'A short-lived New York scene of the late 1970s that rejected even punk’s rules, with atonal guitars, free rhythm and noise. Listen for abrasion, dissonance and songs that refuse to resolve.',
  'new wave': 'A broad name, from the late 1970s, for the more melodic and often electronic music that followed punk into the charts. Listen for synthesisers, clipped rhythms and pop hooks with an edge.',
  'shoegaze': 'British music of about 1988 to 1993 in which guitars were layered with effects into a blurred, roaring wash, voices sunk inside it; the name mocked players staring at their pedals. Listen for melody inside noise, and a sound like weather.',
  'dream pop': 'Pop drawn out into haze: reverb, chiming guitars, breathy voices and slow pulses, from Cocteau Twins on. Listen for a song softened at every edge, sweet rather than loud.',
  'slowcore': 'American music of the 1990s played very slowly and quietly, with space between the notes and plain, sad songs; Low, Codeine and Red House Painters are its models. Listen for how much weight a single sustained chord can carry.',
  'sadcore': 'A name, often used beside slowcore, for slow and melancholy songwriting of the 1990s with the words in front. Listen for plain sorrow sung without drama.',
  'darkwave': 'Dark, melancholy music from the late 1970s on, built on synthesisers, drum machines and cold voices, between post-punk and goth. Listen for minor keys, drum-machine pulse and a nocturnal mood.',
  'coldwave': 'The French and Belgian strand of early-1980s post-punk, cold, minimal and synthesiser-led. Listen for stark machine rhythms and voices held at a distance.',
  'gothic rock': 'Post-punk turned towards darkness and the romantic macabre, from the early 1980s: deep voices, reverb, tom-tom drums and minor keys. Listen for drama and gloom held in a steady, hypnotic pulse.',
  'ethereal wave': 'A softer branch of darkwave, much of it on the 4AD label in the 1980s, with soaring voices and atmospheric guitars. Listen for a voice floating high over a misty, reverberant ground.',
  'synth-pop': 'Pop music built mainly on synthesisers and drum machines, from the late 1970s on. Listen for electronic melodies and rhythms carrying the whole song.',
  'minimal wave': 'Home-made electronic music of the late 1970s and early 1980s, often on cassette: cheap synthesisers, drum machines and few parts. Listen for bare, repetitive patterns and a cold, intimate sound.',
  'krautrock': 'The experimental German music of the late 1960s and 1970s, Can, Neu!, Faust and Cluster among it, built on repetition, improvisation and electronics. Listen for long pulses, hypnotic grooves and sounds that drift outside rock’s forms.',
  'art pop': 'Pop that uses the song as a medium for art: odd structures, ideas from other arts, invented sounds, while keeping melody. Listen for a song that sounds familiar and strange at once.',
  'art rock': 'Rock with an artistic ambition beyond the song: concepts, unusual forms, studio experiment, ideas from art and literature. Listen for a band using the rock form to do something it wasn’t built for.',
  'post-rock': 'Music played on rock instruments but not in rock’s shapes, from the 1990s: long instrumental builds, texture and dynamics instead of verses and choruses. Listen for slow accumulation towards a climax, or a refusal of one.',
  'math rock': 'Rock built on complex rhythms, odd metres and interlocking, angular guitar lines. Listen for patterns that shift and lock together like clockwork.',
  'noise rock': 'Rock that puts noise, dissonance and abrasion at its centre, from the 1980s on. Listen for feedback and distortion used as material, not ornament.',
  'noise pop': 'Sweet pop melodies buried in loud, fuzzy guitars, from the Jesus and Mary Chain on. Listen for a pretty tune through a storm of distortion.',
  'chamber pop': 'Pop and rock arranged with strings, horns, piano and woodwind, small orchestral colours in place of a band’s usual sound. Listen for a song dressed in a chamber ensemble.',
  'baroque pop': 'Pop of the mid-1960s on that borrows classical instruments and harmonies, harpsichord, strings and counterpoint. Listen for ornate arrangements around a simple song.',
  'neo-psychedelia': 'Later music, from the 1980s on, that returns to the sound of 1960s psychedelia: drones, effects, swirling guitars and altered states. Listen for an old trip made new.',
  'industrial music': 'Music from the late 1970s that took the sounds of machines and factories, noise, tape and harsh electronics, as its material; the name comes from Throbbing Gristle’s label. Listen for mechanical rhythm and abrasive textures.',
  'trip hop': 'A slow, dark Bristol music of the 1990s mixing hip-hop beats, samples, dub and soul voices. Listen for heavy, slow beats under a smoky, cinematic atmosphere.',
  'paisley underground': 'Los Angeles bands of the early 1980s who revived the sound of 1960s psychedelia and folk-rock. Listen for chiming guitars and harmonies with a 1960s glow.',
  'c86': 'A cassette given away by the NME in 1986, and the name for the jangling, independent British guitar pop it gathered. Listen for bright, scratchy guitars and earnest, amateur charm.',
  'madchester': 'The Manchester scene of the late 1980s and early 1990s that mixed indie guitar music with dance beats and psychedelia. Listen for loose, baggy grooves under the guitars.',
  'riot grrrl': 'A feminist punk movement from the American north-west in the early 1990s, music, fanzines and politics together. Listen for raw, direct songs with the politics in the words.',
  'hypnagogic pop': 'Music from the late 2000s that summons half-remembered pop of the 1980s through haze, tape wear and lo-fi. Listen for something familiar heard as if from a dream or an old television.',
  'post-hardcore': 'The music that grew out of 1980s American hardcore punk towards more complex, dynamic and experimental forms. Listen for punk’s intensity in longer, stranger shapes.',
  'emo': 'Originally, Washington DC’s mid-1980s turn of hardcore towards emotional, confessional songs; later a much broader name. Listen for loud-quiet dynamics and words close to the bone.',
}

/** The back room's words of the trade, defined but never underlined: everyday in a note about a record. */
export const BACK_MORE_EN: Record<string, Record<string, string>> = {
  studio: {
    'producer': 'The person who shapes a record in the studio: the sound, the arrangements, the takes chosen, sometimes as much as the band.',
    'engineer': 'The person who records and mixes the sound itself: where the microphones go, how the parts sit together.',
    'session musician': 'A player hired to play on a record rather than a member of the band.',
    'demo': 'A rough first recording of a song, made to try it out or to send to a label; sometimes released later.',
    'remaster': 'An old recording’s sound reworked from the original tapes for a new release, the music itself unchanged.',
  },
  song: {
    'cover version': 'A band’s own recording of a song first recorded by someone else.',
  },
  scenes: {
    'album': 'A collection of songs released as one record, conceived to be heard together and in order.',
    'ep': 'An extended play: a record longer than a single and shorter than an album, usually four to six songs.',
    'lp': 'A long-playing vinyl record, and by extension an album; its two sides once shaped how albums were ordered.',
    'b-side': 'The second song on a single, often a stranger or rougher one than the A-side.',
    'independent label': 'A record company outside the major labels, such as Factory, 4AD, Rough Trade, Creation, Sub Pop or Kranky.',
    'peel session': 'A short session recorded live for John Peel’s BBC radio show, from 1967 to 2004, often a band’s rawest record.',
  },
}
