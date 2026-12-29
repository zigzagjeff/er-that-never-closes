// Check the public record. node replay.js data/ledger/week-000.jsonl
// Plays every idea again through the same referee and compares the numbers. Needs no key and no network.
const fs = require('fs'), C = require('./core.js'); let bad = 0, n = 0, state;
for (const line of fs.readFileSync(process.argv[2], 'utf8').trim().split('\n')) {
  const l = JSON.parse(line); if (l.missed) continue; state ??= C.fresh(l.week); n++;
  const idea = l.who === 'random' ? C.randomIdea(state, l.seed) : C.read(l.reply), r = C.play(state, l.who, idea, {}, Date.parse(l.at));
  for (const k of ['plan', 'from', 'text', 'why', 'kept', 'result', 'first', 'second']) if (JSON.stringify(r[k]) !== JSON.stringify(l[k])) { bad++; console.log(`idea ${l.n} (${l.who}): ${k} differs`); }
}
console.log(`${n} ideas replayed, ${bad} differences`); process.exit(bad ? 1 : 0);
