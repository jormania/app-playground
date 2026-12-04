// Journal of Delights — what the reminders worker decides, as plain functions. A classic
// script (the worker loads it with importScripts) so the same code is unit-tested
// (src/journal/reminders.test.js reads this file) and run.
//
// The app writes its state snapshot whenever its entries change, which may be days before
// the worker wakes. So the snapshot holds what stays true across days, and the worker
// works out "today" itself:
// - lastWritten: the newest date with a delight. Today is written iff it equals today.
//   (The old snapshot's todayLogged held the date it was taken on, and the worker read
//   it as a yes/no — a delight written on Monday silenced Tuesday's nudge.)
// - pastByDay: "MM-DD" -> the newest few {date, title} on that calendar day. The old
//   snapshot held only the matches for the day it was written, so a later evening
//   could announce another day's delights.
(function (root) {
  function todayKey(d) {
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function atLocalTime(now, hour) {
    var d = new Date(now);
    d.setHours(hour, 0, 0, 0);
    return d.getTime();
  }
  function writtenToday(state, today) {
    return state.lastWritten === today || state.todayLogged === today;
  }
  function onThisDay(state, today) {
    if (state.pastByDay) {
      return (state.pastByDay[today.slice(5)] || []).filter(function (m) { return m.date < today; });
    }
    // A snapshot from before pastByDay: trust its matches only on the day it was taken.
    return state.computedFor === today ? (state.onThisDay || []) : [];
  }
  function onThisDayBody(matches) {
    if (matches.length === 1) return 'On this day: ' + matches[0].title + ' (' + matches[0].date.slice(0, 4) + ').';
    return 'On this day, ' + matches.length + ' delights from years past are worth a look.';
  }
  // Which notifications are due now: [{ kind, body, tag }]. `sent` holds the date each kind
  // last went out ({ nudge, onThisDay }), so each fires at most once a day.
  function due(state, now, sent) {
    var out = [];
    if (!state || !state.enabled) return out;
    var today = todayKey(now), ms = now.getTime();
    sent = sent || {};
    if (state.wantNudge !== false && ms >= atLocalTime(now, 21) && !writtenToday(state, today) && sent.nudge !== today) {
      out.push({ kind: 'nudge', tag: 'jod-nudge', body: 'Anything catch your eye today? There’s still time to write it down.' });
    }
    var matches = onThisDay(state, today);
    if (state.wantOnThisDay !== false && ms >= atLocalTime(now, 19) && matches.length && sent.onThisDay !== today) {
      out.push({ kind: 'onThisDay', tag: 'jod-on-this-day', body: onThisDayBody(matches) });
    }
    return out;
  }
  root.jodRemindersCore = { todayKey: todayKey, due: due, onThisDay: onThisDay };
})(typeof self !== 'undefined' ? self : this);
