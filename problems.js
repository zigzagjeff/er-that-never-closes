// The weekly problems, in order. A new one starts every Monday, and the list repeats after the last.
// set: how this ER differs from the opening one. tail: a plan is refused if the day's longest wait is worse than under
// the opening plan. It is true for every problem since 28 December 2026.
const PROBLEMS = [
  {name: 'Flu season', text: '74 patients a day instead of 62, with the same nurses.', set: {volume: 74}, tail: true},
  {name: 'A budget cut', text: 'One nurse fewer by day and one fewer by night, for 56 patients a day instead of 62.', set: {day: 5, night: 3, volume: 56}, tail: true},
  {name: 'The Monday crush', text: 'Everyone who put it off over the weekend comes in on Monday.', set: {shape: 'monday', volume: 64}, tail: true},
  {name: 'Full wards', text: 'The wards take in twice as many patients from outside the ER, so admitted patients wait in ER rooms for a bed.', set: {other: 4.6}, tail: true},
  {name: 'Late nights', text: 'The whole day runs five hours later. The busiest time is now the late evening.', set: {shape: 'late'}, tail: true},
  {name: 'The burst pipe', text: 'Three of the fourteen rooms are closed for repairs.', set: {rooms: 11}, tail: true},
  {name: 'Full wards in flu season', text: '68 patients a day, and the wards are filling up from outside the ER too.', set: {other: 3.9, volume: 68}, tail: true},
  {name: 'Late nights in flu season', text: '72 patients a day, and the rush comes late.', set: {volume: 72, shape: 'late'}, tail: true},
  {name: 'All-day staff, no night cover', text: 'Seven nurses by day and only three by night.', set: {day: 7, night: 3}, tail: true},
];
// Weeks start on Monday at 12:00 UTC, morning in Iowa. Week 0 is the one that began on 21 December 2026.
const WEEK = 6048e5, FIRST = Date.UTC(2026, 11, 21, 12);
const weekOf = now => Math.floor((now - FIRST) / WEEK), startOf = week => FIRST + week * WEEK, problemOf = week => PROBLEMS[((week % PROBLEMS.length) + PROBLEMS.length) % PROBLEMS.length];
module.exports = {PROBLEMS, weekOf, startOf, problemOf};
