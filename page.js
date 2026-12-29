// Writes the live part of the repo's front page after every turn: the standings, the chart and the latest ideas.
// node page.js [data folder] [README.md]. Reads now.json, writes race.svg beside it, and replaces what is between the two LIVE marks.
const fs = require('fs'), path = require('path'), LIVE = ['<!-- LIVE -->', '<!-- /LIVE -->'];
const DIR = process.argv[2] || path.join(__dirname, 'data'), PAGE = process.argv[3] || path.join(__dirname, 'README.md');
const hm = m => (m = Math.round(m)) < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0');
// Everything in the record may be a model's words. As character codes they are only ever text: no links, pictures, tables or tags.
const plain = x => String(x ?? '').replace(/\s+/g, ' ').replace(/[^A-Za-z0-9 .,;'\u00A0-\uFFFF-]/g, c => `&#${c.charCodeAt(0)};`);
const iowa = (t, o) => new Date(t).toLocaleString('en-US', {timeZone: 'America/Chicago', ...o}), clock = {hour: 'numeric', minute: '2-digit'}, day = {weekday: 'long', month: 'long', day: 'numeric'};
const at = (w, p, n) => (p.steps.filter(s => s[0] <= n).pop() || [0, w.start.score])[1];
const NAME = p => plain(p.id === 'random' ? 'Random guessing' : p.name), share = x => (x * 100).toFixed(1) + '%';
const ranked = w => [...w.players].sort((a, b) => a.score - b.score || a.tries - b.tries);

function verdict(w) { const r = w.players.find(p => p.id === 'random'), m = ranked(w).find(p => p.id !== 'random'), d = r.score - m.score;
  if (!w.players.some(p => p.kept)) return 'No plan has beaten the opening one yet.';
  return d >= 2 ? `${NAME(m)} leads, ${d.toFixed(0)} minutes better than random guessing.` : d <= -2 ? `Random guessing leads. The best model, ${NAME(m)}, is ${(-d).toFixed(0)} minutes behind it.` : `${NAME(m)} and random guessing are about level.`; }

// Each player's best score after every idea, and the typical random week as a dashed line. It follows the reader's light or dark setting.
const COLOR = {glm: 'a', deepseek: 'b', inkling: 'c', random: 'r'};
function chart(w) {
  const W = 640, H = 340, l = 58, r = 14, t = 62, b = 48, T = w.typical, N = Math.max(10, ...w.players.map(p => p.tries)), all = [w.start.score, T[Math.min(N, T.length - 1)], ...w.players.map(p => p.score)];
  const lo = Math.floor(Math.min(...all) / 20) * 20, hi = Math.max(lo + 20, Math.ceil(Math.max(...all) / 20) * 20), gap = hi - lo > 80 ? 40 : hi - lo > 20 ? 20 : 10, x = n => +(l + n / N * (W - l - r)).toFixed(1), y = v => +(H - b - (v - lo) / (hi - lo) * (H - t - b)).toFixed(1); let s = '';
  for (let v = lo; v <= hi; v += gap) s += `<path class="g" d="M${l} ${y(v)}H${W - r}"/><text x="${l - 8}" y="${y(v) + 5}" text-anchor="end">${hm(v)}</text>`;
  for (let n = 0; n <= N; n += N > 24 ? 10 : 5) s += `<text x="${x(n)}" y="${H - 26}" text-anchor="middle">${n}</text>`; s += `<text x="${(l + W - r) / 2}" y="${H - 6}" text-anchor="middle">Ideas tried</text>`;
  s += `<path class="l t" d="M${T.slice(0, N + 1).map((v, n) => x(n) + ' ' + y(v)).join('L')}"/>`;
  for (const p of [...w.players].reverse()) s += `<path class="l ${COLOR[p.id]}" d="M${x(0)} ${y(w.start.score)}${p.steps.map(([n, v]) => `H${x(n)}V${y(v)}`).join('')}H${x(p.tries)}"/><circle class="${COLOR[p.id]}" cx="${x(p.tries)}" cy="${y(p.score)}" r="4.5"/>`;
  [...w.players.map(p => [COLOR[p.id], NAME(p)]), ['t', 'Typical random week']].forEach(([c, name], i) => { const X = l + i % 3 * 190, Y = 18 + Math.floor(i / 3) * 22; s += `<path class="l ${c}" d="M${X} ${Y - 5}h22"/><text class="k" x="${X + 28}" y="${Y}">${name}</text>`; });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Best wait score after each idea">
<style>svg{background:#fff}text{font:14px system-ui,-apple-system,"Segoe UI",Helvetica,Arial,sans-serif;fill:#59636e}.k{fill:#1f2328}.g{stroke:#d1d9e0}.l{fill:none;stroke-width:2.5;stroke-linejoin:round}.l.t{stroke-width:2;stroke-dasharray:6 4}
.l.a{stroke:#257de0}.l.b{stroke:#f47230}.l.c{stroke:#00b894}.l.r,.l.t{stroke:#7a828b}circle{stroke:#fff;stroke-width:2}circle.a{fill:#257de0}circle.b{fill:#f47230}circle.c{fill:#00b894}circle.r{fill:#7a828b}
@media(prefers-color-scheme:dark){svg{background:#0d1117}text{fill:#9198a1}.k{fill:#f0f6fc}.g{stroke:#3d444d}.l.a{stroke:#338ced}.l.b{stroke:#e76624}.l.c{stroke:#00a888}.l.r,.l.t{stroke:#8d96a0}circle{stroke:#0d1117}circle.a{fill:#338ced}circle.b{fill:#e76624}circle.c{fill:#00a888}circle.r{fill:#8d96a0}}</style>
${s}</svg>\n`;
}

function live(w) {
  const N = Math.max(...w.players.map(p => p.tries)), T = w.typical, name = id => NAME(w.players.find(p => p.id === id) || {}), five = N >= 5;   // a column of blanks looks broken
  const row = (n, s, at5, left, sick, long, tries) => `| ${[n, s, ...(five ? [at5] : []), left, sick, long, tries].join(' | ')} |`;
  const ideas = w.recent.filter(r => r.who !== 'random').slice(0, 6).map(r => `- **${name(r.who)}**, ${iowa(r.at, {weekday: 'long', ...clock})}. ${r.why ? `“${plain(r.why)}”<br>` : ''}${plain(r.text)}. **${r.kept ? 'Kept' + plain(r.result.slice(4)) : plain(r.result[0].toUpperCase() + r.result.slice(1))}.**`);
  const past = w.weeks.map(x => { const [a, c] = [...x.players].sort((p, q) => p.score - q.score); return `- ${plain(x.name)}: won by ${NAME(a)} (${hm(a.score)}), then ${NAME(c)} (${hm(c.score)})`; });
  return `## This week: ${plain(w.name)}

${plain(w.text)} A new problem starts ${iowa(w.ends, day)}.

**${verdict(w)}**${w.note ? ' ' + plain(w.note) : ''}

${row('Player', 'Wait score', 'After 5 ideas', 'Gave up', 'Very sick wait', 'Longest wait in a day', 'Ideas')}
|---${'|--:'.repeat(five ? 6 : 5)}|
${ranked(w).map(p => row(NAME(p), `**${hm(p.score)}**`, p.tries < 5 ? '' : hm(at(w, p, 5)), share(p.left), hm(p.sick), hm(p.longest), p.tries)).join('\n')}
${N ? row('Typical random week', hm(T[Math.min(N, T.length - 1)]), five ? hm(T[5]) : '', '', '', '', N) + '\n' : ''}${row('No changes', hm(w.start.score), '', share(w.start.left), hm(w.start.sick), hm(w.start.longest), '')}

Lower is better, except for ideas. **Wait score** is the average wait, where anyone who gives up counts as four hours, or as their real wait if that was longer. **Gave up** is the share who left before a doctor saw them. **Very sick wait** is the average for levels 1 and 2. **Longest wait in a day** is an average over 200 days.

![Best wait score after each idea, for every player. The table above has the current numbers.](${path.relative(path.dirname(PAGE), path.join(DIR, 'race.svg')).split(path.sep).join('/')})

The dashed line is the middle of 60 separate weeks of random guessing on this problem, because one week can be lucky or unlucky.

### Latest ideas

The quote is the model's own reason. The line under it is what its plan really changed. Sometimes the two disagree.

${ideas.join('\n') || 'The first idea is on its way.'}
${past.length ? `\n### Past weeks\n\n${past.join('\n')}\n` : ''}
_Updated ${iowa(w.updated, day)} at ${iowa(w.updated, clock)} in Iowa (${new Date(w.updated).toISOString().slice(11, 16)} UTC). A turn is planned every hour._`;
}

const w = JSON.parse(fs.readFileSync(path.join(DIR, 'now.json'), 'utf8')), page = fs.readFileSync(PAGE, 'utf8'), [a, b] = LIVE.map(m => page.indexOf(m));
if (a < 0 || b < a) throw new Error(`${PAGE} needs ${LIVE.join(' and ')}`);
const next = page.slice(0, a + LIVE[0].length) + '\n' + live(w) + '\n' + page.slice(b);   // both are made before either is written
const svg = chart(w); fs.writeFileSync(path.join(DIR, 'race.svg'), svg); fs.writeFileSync(PAGE, next);
