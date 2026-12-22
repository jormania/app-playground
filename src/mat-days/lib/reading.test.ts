import { describe, expect, it } from 'vitest'
import type { Session } from '../domain/types'
import { matchesIntention } from './filter'
import { retidy } from './migrations'
import { readVideoBefore13 } from './readerBefore13'
import { aboutThisVideo, readVideo } from './reading'

/** Real titles with the telling words of their descriptions: [title, description, in, out]. */
const CASES: [string, string, string[], string[]][] = [
  // Strength: plainly so, by title or by description
  ['Yoga For Abdominal Strength', '', ['strength', 'area:Core'], ['flexibility']],
  ['12-Minute Core Conditioning', '', ['strength', 'area:Core'], ['relax']],
  ['Power Yoga Break | Yoga For Weight Loss', 'Builds strength in the core, glutes, arms, and legs. A stress-free power yoga.', ['strength', 'energise', 'area:Core', 'area:Glutes'], ['relax']],
  ['Dedicate - Day 22 - Steady', 'A strength building yoga session.', ['strength', 'balance'], ['flexibility']],
  ['Day 21 - Joyful Home Practice - 30 Days of Yoga', 'Invites you to strengthen all major muscle groups.', ['strength'], []],
  ['Yoga Flow | 20 Minute Vinyasa Sequence', 'Vinyasa: linking breath and building strength and flexibility.', ['strength'], []],
  // Strength: only mentioned
  ['Yoga For Tight Hamstrings & Lower Back', 'Postures to activate, lengthen, and strengthen the hamstrings.', ['flexibility', 'area:Hamstrings', 'area:Back', 'area:Lower back'], ['strength']],
  ['Find Your Flexibility | Full Body Yoga', 'Lengthen, strengthen, and stretch your full body.', ['flexibility', 'area:Full body'], ['strength']],
  ['Gentle Yoga For Tight Hips', 'A beautiful way to build strength and stability.', ['restore', 'mobility', 'area:Hips'], ['strength']],
  ['Center - Day 27 - Yin', 'Not always the hardest, fastest, strongest practice. The power of ease.', ['flexibility', 'restore'], ['strength', 'energise']],
  ['Meditation For Humility', 'The route to inner strength is connecting to a higher power.', ['relax'], ['strength', 'balance']],
  ['Yoga For Brain Power | 12-Minute Home Yoga Practice', '', [], ['strength']],
  // Flexibility: a stretch in passing isn't the point
  ['Day 5 - Deepen | MOVE - A 30 Day Yoga Journey', '', [], ['flexibility']],
  ['Dedicate - Day 28 - Dedicate', 'Here on the home stretch!', [], ['flexibility']],
  ['Office Break Yoga', 'No yoga mat or stretchy pants required.', [], ['flexibility']],
  ['Yoga for Golfers', 'Increase flexibility in the spine.', ['flexibility', 'area:Back'], []],
  // Energise, relax, restore
  ['Flow - Day 10 - Align', 'All about moving any stagnant energy.', [], ['energise']],
  ['Yoga For Healthy Blood Flow', 'Boost circulation and healthy blood flow.', ['energise'], ['restore']],
  ['Yoga For Gut Health', '', [], ['restore']],
  ['Yoga For Runners: 7 Minute Pre-Run Yoga', '', [], ['restore']],
  ['Yoga For Runners: 7 Minute Post-Run Yoga', '', ['restore'], []],
  ['Yoga in Bed | 15-Minute Yoga Practice', 'A slow, restorative practice. Releasing any last bits of energy.', ['relax', 'restore'], ['energise']],
  ['Date Night Yoga | Full Yoga Practice', '', [], ['relax']],
  ['Yoga To Heal Stress', '', ['relax', 'restore'], []],
  // Balance is of the body
  ['Meditation For Balancing The Nervous System', 'Invite balance to your nervous system.', ['relax'], ['balance', 'energise']],
  ['Balancing Flow', '', ['balance'], []],
  ['Yoga For Climbers | Flexibility & Balance', '', ['balance', 'flexibility'], []],
  // Posture is how you stand, not a pose
  ['Sleep Better Tonight', 'We will move through restorative postures to calm the nervous system.', ['relax'], ['posture']],
  ['Yoga For Musicians', 'For anyone seeking to improve posture.', ['posture'], []],
  // Body areas
  ['Lower Back Mobility', '', ['area:Back', 'area:Lower back', 'mobility', 'posture'], []],
  ['Keep - Home - Day 26', 'Invites you to pull back another layer.', [], ['area:Back']],
  ['Center - Day 13 - Trust', 'Are you able to relax your shoulders?', [], ['area:Shoulders']],
  ['Yoga For Gratitude', 'Tap into your core - work into the hips.', ['area:Hips'], ['area:Core', 'strength']],
]

const session = (title: string, description: string, over: Partial<Session> = {}): Session => ({
  id: title, title, description, instructor: 'Yoga With Adriene', youtubeUrl: '', youtubeVideoId: '', durationMinutes: 20,
  energy: [], equipment: [], tags: ['from-channel'], classificationConfidence: 'low', classificationSource: 'inferred',
  dateAdded: '2026-01-01T00:00:00Z', ...readVideo(title, description), ...over,
})

describe('what each filter holds', () => {
  it.each(CASES)('%s', (title, description, into, out) => {
    const s = session(title, description)
    expect(into.filter((i) => !matchesIntention(s, i)), 'missing from').toEqual([])
    expect(out.filter((i) => matchesIntention(s, i)), 'wrongly in').toEqual([])
  })

  it('never calls a practice challenging for the word power', () => {
    expect(readVideo('Center - Day 5 - Hug', 'Ponder the power of what it is like to feel held.').intensity).toBe(0)
    expect(readVideo('Power Yoga - with Adriene').intensity).toBe(4)
  })

  it('ignores links to other videos and what comes tomorrow', () => {
    const d = aboutThisVideo('A slow morning.\nFor more videos like this, check out:\nCore Strength Ritual: https://youtu.be/x')
    expect(d).not.toMatch(/core|strength/)
    expect(readVideo('TRUE - Day 13', 'Tomorrow is a relaxing, easy-breezy day.').objectives).toEqual([])
  })
})

describe('tidying a saved library', () => {
  const title = 'Yoga For Tight Hamstrings & Lower Back'
  const text = 'Postures to activate, lengthen, and strengthen the hamstrings.'
  const saved = (over: Partial<Session> = {}) => session(title, text, { ...readVideoBefore13(title, text), ...over })

  it('takes back a loose guess and keeps the rest', () => {
    expect(saved().objectives).toContain('Strength')
    const [s] = retidy([saved()], [])
    expect(s.objectives).not.toContain('Strength')
    expect(s.physicalFocus).toEqual(expect.arrayContaining(['Hamstrings', 'Lower back']))
    expect(retidy([s], [])).toEqual([])
  })

  it('keeps what you added, how it felt, and sessions you reviewed', () => {
    const [s] = retidy([saved({ objectives: ['Strength', 'Energy'] })], [])
    expect(s.objectives).toEqual(['Energy'])
    expect(retidy([saved({ classificationSource: 'manual' })], [])).toEqual([])
    const power = session('Dedicate - Day 27 - Power', '', { intensity: 4 })
    expect(retidy([power], [])[0].intensity).toBe(0)
    const felt = { id: 'h', sessionId: power.id, date: '2026-12-01', minutes: 20, feel: 4, createdAt: '' }
    expect(retidy([power], [felt]).every((x) => x.intensity === 4)).toBe(true)
  })
})
