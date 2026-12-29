// The contest itself: what a model is told, how an answer is read, and what one turn does. No network and no files here.
let ER; try { ER = require('./engine.js'); } catch { ER = require('../engine.js'); }
const {PROBLEMS, weekOf, startOf, problemOf} = require('./problems.js');

// effort is how hard each model is told to think. Tried on 23 December 2026: at the default, DeepSeek used 24,000 tokens and never answered.
const PLAYERS = [
  {id: 'glm', name: 'GLM-5.3-Flash', maker: 'Z.ai', model: 'z-ai/glm-5.3-flash', effort: 'medium'},
  {id: 'deepseek', name: 'DeepSeek V4.1 Flash', maker: 'DeepSeek', model: 'deepseek/deepseek-v4.1-flash-1214', effort: 'low'},
  {id: 'inkling', name: 'Inkling 2 Mini', maker: 'Thinking Machines', model: 'thinkingmachines/inkling-2-mini', effort: 'low'},
  {id: 'random', name: 'Random search', maker: 'no model', model: null},
];
const settings = p => ({...ER.DEFAULTS, ...p.set});
const round = (x, d = 1) => +x.toFixed(d);

// Scores for the table: 200 days used for nothing else. No player is ever told these numbers.
const board = (s, plan) => { const m = ER.measure(s, plan, 20000, 200, 3); return {score: round(m.score), mean: round(m.mean), longest: round(m.longest, 0), left: round(m.left, 4), sick: round(m.sick)}; };

function fresh(week) {
  const s = settings(problemOf(week)), start = ER.rulesFor(s), b = board(s, start), players = {};
  for (const p of PLAYERS) players[p.id] = {best: start, plans: [{plan: start, since: null}], day: 5000, tries: 0, kept: 0, missed: 0, steps: [], board: b};
  return {week, turn: 0, count: 0, start: b, players};
}

// What a player may know about how its best plan behaves: 60 practice days, never used by the referee.
function practice(s, plan) {
  const d = new ER.Dept(s, plan, 3997, 2).run(3); d.run(60); const w = Array(6).fill(0), n = Array(6).fill(0), came = Array(6).fill(0);
  for (const p of [...d.done, ...d.rooms]) { if (!p || p.arr < 4000 * 1440) continue; const b = ER.blockOf(p.arr); came[b]++; if (p.at !== 'left' && !p.seen) continue; w[b] += (p.at === 'left' ? p.out : p.seen) - p.arr; n[b]++; }
  return ER.SHIFT.map((x, i) => `${x}: ${Math.round(came[i] / 60)} arrive, wait ${Math.round(w[i] / n[i])} min`).join('; ');
}
const REASON = {sick: 'the very sick waited longer', away: 'more ward patients had to go to another hospital', tail: "the day's longest wait grew"};
function outcome(r) {
  if (r.bad) return 'not a legal plan: ' + r.bad;
  const last = r.two || r.one, n = Math.abs(last.change).toFixed(1) + (last.change < 0 ? ' min better' : ' min worse');
  return r.kept ? 'KEPT, ' + n : `refused, ${n}${r.two ? ' on the second test' : ''}${last.why ? ', but ' + REASON[last.why] : last.change < 0 ? ', but not clearly' : ''}`;
}
const bare = c => ({nurses: c.nurses, doctors: c.doctors, beds: c.beds, hold: c.hold, head: Math.max(-1440, Math.min(1440, c.head)), rescue: c.rescue});
const K = n => ER.usd(n * 1460);                      // a year of one four-hour shift

// It shows the best plan so far but none of the past ideas: tried with Inkling on 28 and 29 December 2026, no way of showing them beat showing none.
function prompt(week, me) {
  const p = problemOf(week), s = settings(p);
  return `You run a simulated emergency room and are trying to shorten its waits. Suggest ONE new plan.

THIS WEEK'S PROBLEM: ${p.name}. ${p.text}

THE ER
- About ${s.volume} patients a day. A nurse sorts each one on arrival. They wait for a room, then in the room for a doctor. The wait ends when a doctor starts.
- ${s.rooms} rooms. In every shift one nurse runs triage. Each other nurse can look after ${ER.PER_NURSE} rooms, and a room without a nurse is shut. Nurses beyond ${Math.ceil(s.rooms / ER.PER_NURSE) + ER.TRIAGE} in a shift have nothing to do.
- A doctor works on one patient at a time: about ${ER.MINUTES.join(', ')} minutes for levels 1 to 5. After that patients stay in the room for tests and treatment, one to six hours in all.
- Levels 1 and 2 are very sick and always go first. Level 3 is sick. Levels 4 and 5 are minor cases, which leave sooner. Your plan decides among levels 3 to 5.
- About one in eleven is admitted to the wards here, and one in thirty is transferred to a bigger hospital. The wards have ${s.beds} beds and also take ${s.other} patients a day from outside the ER. A patient stays four days on average. Either kind keeps the ER room for ${s.board} hours on average, and an admitted patient longer if no bed is free. After a day with no bed, a patient goes to another hospital.
- Patients who wait too long give up and leave.
- A new plan starts on a Monday at 7 am and holds for the whole week, so it has to work on every day of the week.

THE MONEY
Nurses, doctors and ward beds share one fixed budget, and the opening plan spends all of it: ${JSON.stringify(bare(ER.rulesFor(s)))}. To add anything, cut something else. A year of each costs:
- one nurse in one shift: ${K(ER.MONEY.nurse)}, or ${K(ER.MONEY.agency)} for each one beyond ${ER.posts(s)} in all
- one doctor in one shift: ${K(ER.MONEY.doctor)}
- opening ${ER.POD} more ward beds: ${ER.usd(ER.MONEY.openPod)}. Closing ${ER.POD} frees ${ER.usd(ER.MONEY.closePod)}.

A PLAN
- nurses: six whole numbers for the four-hour shifts starting ${ER.SHIFT.join(', ')}. Each from ${ER.FLOOR} to 12.
- doctors: six whole numbers for the same shifts. Each from 1 to ${ER.MAXDOC}.
- beds: ward beds open: ${[-2, -1, 0, 1, 2].map(k => s.beds + k * ER.POD).join(', ')}.
- hold: rooms kept free for minor cases, 0 to 12.
- head: the longest wait is called first, after giving sick patients this head start in minutes over minor cases, -1440 to 1440. Negative favours minor cases. 1440 or -1440 means one group practically always goes first.
- rescue: anyone who has waited this many minutes goes next, 30 to 1440, or 0 for no such rule.

THE GOAL
The lowest average wait, where a patient who gives up counts as ${ER.LEAVER} minutes, or the real wait if that was longer. A new plan is kept only if it is clearly better than your best one on days you have not seen, twice. It is refused if, compared with the opening plan, the very sick wait longer, the day's longest wait grows, or more than ${ER.AWAY} more ward patients a year go to other hospitals.

YOUR BEST PLAN SO FAR: ${JSON.stringify(bare(me.best))}
How it does on practice days, by time of arrival: ${practice(s, me.best)}.


Do not work the ER out by hand: a simulator tests your idea next, and you will get many more turns. Pick the most promising change, think briefly, and answer.
Answer with only this JSON:
{"nurses":[n,n,n,n,n,n],"doctors":[n,n,n,n,n,n],"beds":n,"hold":n,"head":n,"rescue":n,"why":"your reason in one plain sentence of at most 25 words"}`;
}

// Read an answer. The words end up on a public page, so they are cut down to one short line of plain text.
function read(text) {
  const all = String(text || '').match(/\{[^{}]*"nurses"[^{}]*\}/g); if (!all) return null;
  try { const o = JSON.parse(all[all.length - 1]), why = String(o.why || '').replace(/[^\x20-\x7E\u2018-\u201D\u2013\u2014\u00C0-\u017F]/g, ' ').replace(/\s+/g, ' ').trim();
    return {plan: {nurses: o.nurses, doctors: o.doctors, beds: o.beds, hold: o.hold, head: o.head, newest: o.newest ?? false, rescue: o.rescue ?? 0}, why: /https?:|www\.|[<>]/i.test(why) ? '' : why.length > 220 ? why.slice(0, 217) + '...' : why}; } catch { return null; }
}

// The plan as the referee will run it, and what is wrong with it if it can't be tested.
function check(state, id, idea) {
  if (!idea) return {c: null, bad: 'the answer was not readable'};
  const c = id === 'random' ? idea.plan : ER.legal(settings(problemOf(state.week)), idea.plan);
  if (typeof c === 'string') return {c: null, bad: c};
  return {c, bad: c.newest ? 'calling the newest arrival first is not allowed' : ER.same(c, state.players[id].best) ? 'the same as the best plan' : ''};
}
// The question again, after an answer that can't be tested. A model gets this once per turn.
const again = (text, idea, bad) => `${text}

YOU JUST ANSWERED ${idea ? JSON.stringify({...idea.plan, newest: undefined}).slice(0, 300) : 'without a readable plan'}. It can't be tested: ${bad}. Fix that and answer again with only the JSON.`;

// Judge one idea for one player and write it down. Returns the public record of the attempt.
function play(state, id, idea, extra, now) {
  const p = problemOf(state.week), s = settings(p), me = state.players[id], from = me.best, {c, bad} = check(state, id, idea), r = bad ? {bad} : ER.judge(s, p.tail, me, c); me.tries++; state.count++;
  // steps is what the page needs to draw how fast each player got there: [idea number, wait score] for every kept idea.
  // plans is what the page needs to start each kept idea on a Monday: the last few plans and when each was kept.
  if (r.kept) { me.kept++; me.board = board(s, me.best); me.steps.push([me.tries, me.board.score]); me.plans = [...me.plans, {plan: me.best, since: new Date(now).toISOString()}].slice(-4); }
  const slim = t => t && {change: round(t.change, 3), longest: round(t.tail, 1), ok: t.ok, why: t.why}, result = outcome(r);
  return {n: state.count, week: state.week, at: new Date(now).toISOString(), who: id, idea: me.tries, plan: c || (idea && idea.plan) || null, from, text: c ? ER.tell(from, c) : 'No usable plan', why: (idea && idea.why) || '', kept: !!r.kept, result, first: slim(r.one), second: slim(r.two), ...extra};
}
const randomIdea = (state, seed) => { const me = state.players.random, r = ER.rng(seed); let c; do c = ER.guess(me.best, r, settings(problemOf(state.week)), false); while (ER.same(c, me.best)); return {plan: c, why: ''}; };

module.exports = {ER, PLAYERS, PROBLEMS, weekOf, startOf, problemOf, settings, board, fresh, prompt, read, check, again, play, randomIdea, outcome};
