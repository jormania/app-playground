// Reads and writes go through src/shared/storage; the key prefix is this app's own.
import { readJson, writeJson } from '../../shared/storage'

const PREFIX = 'lawofday:'

const read = (key, fallback) => readJson(PREFIX + key, fallback)
const write = (key, value) => { writeJson(PREFIX + key, value) }

// ── Season rotation (shuffled law-id order + current position) ─────────────
export function loadSeason() {
  return read('season', null)
}

export function saveSeason(season) {
  write('season', season)
}

// ── Last calendar date the day's law was shown ──────────────────────────────
export function loadLastShownDate() {
  return read('lastShownDate', null)
}

export function saveLastShownDate(dateKey) {
  write('lastShownDate', dateKey)
}

// ── Last calendar date the user answered ────────────────────────────────────
export function loadLastAnsweredDate() {
  return read('lastAnsweredDate', null)
}

export function saveLastAnsweredDate(dateKey) {
  write('lastAnsweredDate', dateKey)
}

// ── Consecutive-day-answered streak ─────────────────────────────────────────
export function loadStreak() {
  return read('streak', 0)
}

export function saveStreak(streak) {
  write('streak', streak)
}

// ── All-time best streak (a high-water mark, never decreases) ──────────────
export function loadBestStreak() {
  return read('bestStreak', 0)
}

export function saveBestStreak(bestStreak) {
  write('bestStreak', bestStreak)
}

// ── Per-law answer history, for a future stats view ─────────────────────────
export function loadHistory() {
  return read('history', {})
}

export function saveHistory(history) {
  write('history', history)
}

// ── Difficulty tier preference (see lib/difficulty.js) ──────────────────────
export function loadDifficulty() {
  return read('difficulty', 'standard')
}

export function saveDifficulty(difficulty) {
  write('difficulty', difficulty)
}

// ── Completed seasons (a season = one full shuffled rotation reshuffling —
// see rotation.js's getDailyLawId) — incremented there, not derived from
// answer counts, since a season advances on days the app was merely OPENED,
// not just days actually answered. ─────────────────────────────────────────
export function loadSeasonsCompleted() {
  return read('seasonsCompleted', 0)
}

export function saveSeasonsCompleted(count) {
  write('seasonsCompleted', count)
}

// ── Anthropic key (Settings) — on this device only, never in a backup or on a
// server. With one set, today's scenario is written fresh (lib/generate.js). ──
export function loadAnthropicKey() {
  return read('anthropicKey', '')
}

export function saveAnthropicKey(key) {
  write('anthropicKey', key)
}

// ── Today's fresh scenario, kept for the day it was written so reopening the
// app never pays for it twice. One entry: yesterday's is simply replaced. ────
export function loadFreshContent(dateKey, lawId) {
  const entry = read('fresh', null)
  return entry && entry.dateKey === dateKey && entry.lawId === lawId ? entry : null
}

// How often today's scenario has been asked for. A request cut off (the app closed
// while it was being written, no answer in time) may still be paid for, so a day that
// goes wrong stops asking after two and keeps the built-in scenario.
const FRESH_TRIES = 2

export function mayAskFresh(dateKey) {
  const tries = read('freshTries', null)
  return tries?.dateKey !== dateKey || tries.count < FRESH_TRIES
}

export function countFreshTry(dateKey) {
  const tries = read('freshTries', null)
  write('freshTries', { dateKey, count: (tries?.dateKey === dateKey ? tries.count : 0) + 1 })
}

/** A new key deserves its own tries. */
export function clearFreshTries() {
  write('freshTries', null)
}

export function saveFreshContent(dateKey, lawId, content) {
  write('fresh', { dateKey, lawId, scenarioText: content.scenarioText, explanationText: content.explanationText })
}
