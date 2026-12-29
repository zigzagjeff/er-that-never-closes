// One turn of the contest: the next model suggests a plan, the referee tests it, and random search keeps level.
// node run.js [data folder]. Needs OPENROUTER_KEY. Run it once an hour.
const fs = require('fs'), path = require('path'), C = require('./core.js'), TYPICAL = require('./typical.json');
const DIR = process.argv[2] || path.join(__dirname, 'data'), KEY = process.env.OPENROUTER_KEY, DAY_CAP = +(process.env.DAY_CAP || .25), MONTH_CAP = +(process.env.MONTH_CAP || 5);
const API = process.env.API || 'https://openrouter.ai/api/v1/chat/completions', now = +(process.env.NOW || Date.now()), began = Date.now(), done = () => now + Date.now() - began;
const file = f => path.join(DIR, f), load = (f, d) => fs.existsSync(file(f)) ? JSON.parse(fs.readFileSync(file(f), 'utf8')) : d;
const save = (f, x) => { fs.writeFileSync(file(f) + '.new', JSON.stringify(x, null, 1) + '\n'); fs.renameSync(file(f) + '.new', file(f)); };
const pad = w => 'ledger/week-' + String(w).padStart(3, '0') + '.jsonl', write = r => fs.appendFileSync(file(pad(r.week)), JSON.stringify(r) + '\n');

async function ask({model, effort}, text) {
  const t = Date.now(), res = await fetch(API, {method: 'POST', signal: AbortSignal.timeout(240000), headers: {Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json'},
    body: JSON.stringify({model, max_tokens: 24000, ...(effort ? {reasoning: {effort}} : {}), usage: {include: true}, messages: [{role: 'user', content: text}]})});
  const d = await res.json(); if (!res.ok || !d.choices) throw new Error(`${res.status} ${String(d.error?.message || 'no answer').slice(0, 160)}`);
  return {reply: d.choices[0].message.content || '', call: {id: d.id, model: d.model, provider: d.provider || '', effort, in: d.usage?.prompt_tokens || 0, out: d.usage?.completion_tokens || 0, cost: d.usage?.cost || 0, seconds: Math.round((Date.now() - t) / 1000)}};
}

// One turn's answer. A plan that can't be tested goes back once with the reason. The second answer is the one judged, and both stay on record.
// An error carries what it cost.
async function answer(state, who, wait = 20000) {
  const text = C.prompt(state.week, state.players[who.id]); let got, cost = 0;
  const hear = async t => { const g = await ask(who, t); cost += g.call.cost; if (!g.reply.trim()) throw Object.assign(new Error(`used ${g.call.out} tokens and gave no answer`), {call: g.call}); return g; };
  try { got = await hear(text).catch(async e => { if (e.call) throw e; await new Promise(r => setTimeout(r, wait)); return hear(text); }); }
  catch (e) { throw Object.assign(e, {cost, message: String(e.message).replaceAll(KEY || '\0', '***')}); }
  const idea = C.read(got.reply), {bad} = C.check(state, who.id, idea), first = {call: got.call, prompt: text, reply: got.reply}; if (!bad) return {idea, cost, extra: first};
  try { const g = await hear(C.again(text, idea, bad)); return {idea: C.read(g.reply), cost, extra: {call: g.call, prompt: text, reply: g.reply, before: {call: got.call, reply: got.reply, bad}}}; }
  catch { return {idea, cost, extra: first}; }
}

async function main() {
  fs.mkdirSync(file('ledger'), {recursive: true}); const week = C.weekOf(now), day = new Date(now).toISOString().slice(0, 10), month = day.slice(0, 7);
  let state = load('state.json', null); const weeks = load('weeks.json', []); let spend = load('spend.json', {});
  if (!state || state.week !== week) {
    if (state && state.count) { weeks.push({week: state.week, name: C.problemOf(state.week).name, start: state.start.score, players: C.PLAYERS.map(p => ({id: p.id, name: p.name, score: state.players[p.id].board.score, longest: state.players[p.id].board.longest, tries: state.players[p.id].tries}))}); save('weeks.json', weeks); }
    state = C.fresh(week);
  }
  const models = C.PLAYERS.filter(p => p.model), who = models[state.turn % models.length], today = spend[day] || 0, used = Object.entries(spend).reduce((a, [k, v]) => a + (k.startsWith(month) ? v : 0), 0); state.turn++;
  let note = '';
  if (today >= DAY_CAP || used >= MONTH_CAP) note = 'The spending cap is reached, so the models are resting.';
  else {
    try { const a = await answer(state, who, process.env.API ? 10 : 20000), r = C.play(state, who.id, a.idea, a.extra, done()); spend[day] = today + a.cost; write(r); console.log(`${who.name}: ${r.text}. ${r.result}`); }
    catch (e) { if (e.cost === undefined) throw e; spend[day] = today + e.cost; state.players[who.id].missed++; write({week, at: new Date(now).toISOString(), who: who.id, missed: e.message, cost: e.cost}); console.log(`${who.name} did not answer: ${e.message}`); }
  }
  const turns = Math.min(...models.map(p => state.players[p.id].tries + state.players[p.id].missed));   // random search never gets a turn that some model hasn't had
  while (state.players.random.tries < turns) { const seed = week * 1000 + state.players.random.tries + 1, r = C.play(state, 'random', C.randomIdea(state, seed), {seed}, done()); write(r); console.log(`Random search: ${r.text}. ${r.result}`); }
  const p = C.problemOf(week), lines = fs.existsSync(file(pad(week))) ? fs.readFileSync(file(pad(week)), 'utf8').trim().split('\n').map(l => JSON.parse(l)) : [];
  save('state.json', state); save('spend.json', spend);
  save('now.json', {updated: new Date(now).toISOString(), week, name: p.name, text: p.text, set: p.set, tail: p.tail, ends: C.startOf(week + 1), note, start: state.start, typical: TYPICAL[p.name], spent: +Object.values(spend).reduce((a, b) => a + b, 0).toFixed(4), ledger: pad(week),
    players: C.PLAYERS.map(q => { const m = state.players[q.id]; return {id: q.id, name: q.name, maker: q.maker, model: q.model, tries: m.tries, kept: m.kept, missed: m.missed, plan: m.best, plans: m.plans, steps: m.steps, ...m.board}; }),
    recent: lines.filter(l => !l.missed).slice(-40).reverse().map(l => ({at: l.at, who: l.who, idea: l.idea, text: l.text, why: l.why, kept: l.kept, result: l.result})), weeks: weeks.slice(-12).reverse()});
  if (!note && models.every(q => { const mine = lines.filter(l => l.who === q.id); return mine.length > 1 && mine.slice(-2).every(l => l.missed); })) { console.error('No model has answered in its last two turns.'); process.exitCode = 1; }
}
if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
module.exports = {answer};
