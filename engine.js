// The ER that never closes: simulator core and the live search. Shared by the page and the node tests.
// One step is one minute. The same (settings, rules, start day) always gives the same result.
const ER = (() => {
  // Shape of a day, triage mix, time in a room and admission share: NHAMCS 2022, CDC's national ER survey
  // (public-use file, weighted). Everything marked "ours" is an assumption.
  const HOUR = [.02392,.02113,.01904,.01749,.01828,.01712,.01869,.02687,.04242,.05349,.06431,.06018,.06234,.06245,.05567,.05091,.05611,.05745,.05588,.05267,.0485,.0444,.04081,.02986];
  const WEEKDAY = [.8732,1.1825,1.0933,1.0011,1.015,.9594,.8755]; // Sunday first
  const MIX = [.0150,.1541,.5071,.2963,.0275];     // levels 1 to 5, among visits with a level recorded
  const ROOM = [[207,614],[226,566],[169,383],[88,232],[67,252]]; // median and 90th percentile, minutes
  const ADMIT = [.46,.305,.124,.018,.035];
  // Doctor minutes per patient by level: 11,716 patients watched in 11 Canadian ERs (Anderson, POWER study, CJEM 2009), whose
  // five-level scale is close to ours. The same study: patient care fills 84.2% of a doctor's shift. DOCSD, the spread, is ours.
  const DOCTOR = [73.6, 38.9, 26.3, 15.0, 10.9], ONTASK = .842, DOCSD = .5;
  // Ward stays: 4.1 days and 2,879 a year, the middle of the two real hospitals (CMS worksheet S-3, 2024). 9% of ER visits become a
  // stay here, as in the budget; the others who need a bed (LOCAL is the share who stay) are transferred, and wait as long to leave.
  const STAY = 98.4 * 60, STAYSD = .8, LOCAL = .73;     // STAYSD, the spread, is ours
  const NOBED = 1440;                                   // ours: after a day with no ward bed, a patient goes to another hospital
  const PATIENCE = [Infinity, Infinity, 900, 600, 480]; // ours: mean minutes before giving up
  const PER_NURSE = 4;                                  // ours: rooms one nurse can look after
  const TRIAGE = 1;                                     // ours: nurses in every block who run triage and have no rooms
  const FLOOR = 2, BORROW = 4;                          // fewest nurses in a block; most rooms that can be borrowed from clinics
  const DOCS = [2, 3, 2, 2, 1, 1], MAXDOC = 6;          // ours: the opening doctor schedule; the ledger pays for 43.2 hours a day, this is 44
  const AWAY = 12;                                      // ours: how many more ward patients a year a plan may send to other hospitals than the opening one
  const POD = 4, SHUT = 2, OPEN = 2;                    // ward beds open and close four at a time: at most two pods either way
  const LEAVER = 240;                                   // ours: what a patient who gives up adds to the score, or the real wait if that was longer
  const MAXVOL = 160;
  const BLOCKS = 6;                                     // four-hour blocks from 07:00
  // The model rural hospital in budget/: 14 rooms, 22,500 visits a year, five nurses on average, 45 ward beds. other: ward patients a
  // day who don't come through the ER. board: hours from deciding to admit to leaving, when a bed is free (handover and transport).
  const DEFAULTS = {rooms: 14, day: 6, night: 4, beds: 45, other: 2.3, board: 3.5, volume: 62, order: 0, shape: 'normal'};
  // Dollars, from budget/levers.json (national prices); test.js fails if they drift apart. locked is spending on things that
  // aren't simulated yet. Its money can't be moved, because nothing here would show the harm of cutting it.
  const MONEY = {nurse: 78.8, agency: 91.2, doctor: 300, wards: 14935644, openPod: 1524240, closePod: 925691, clinicRoom: [262000, 540000], walkout: 471,
    locked: {pcts: 581383, other: 1894143, ct: 1284130, cleaning: 784139}};
  // Ours: weeks that don't look like the national average. shift moves the whole day later, in hours.
  const SHAPE = {normal: {shift: 0, week: WEEKDAY}, late: {shift: 5, week: WEEKDAY}, monday: {shift: 0, week: [.75, 1.7, 1.15, .9, .9, .85, .75]}};

  const rng = seed => { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  const normal = r => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  const blockOf = minute => Math.floor(((minute % 1440 + 1440 - 420) % 1440) / 240);

  // Every possible patient of a day, drawn once at the largest volume; settings only choose who shows up.
  const cache = new Map();
  function patients(day, stream = 0, shape = 'normal') {
    const {shift, week: W} = SHAPE[shape], key = shape + stream + ':' + day; let list = cache.get(key); if (list) return list;
    const r = rng(Math.imul(day + 1, 2654435761) ^ Math.imul(stream + 7, 40503)), peak = .0645 * Math.max(1.19, ...W) * MAXVOL / 60; list = [];
    const week = W[((day % 7) + 7) % 7];
    for (let t = 0;;) {
      t += -Math.log(1 - r()) / peak; if (t >= 1440) break;
      if (r() > HOUR[(Math.floor(t / 60) - shift + 24) % 24] * week * MAXVOL / 60 / peak) continue;
      let u = r(), l = 0; while (l < 4 && u > MIX[l]) u -= MIX[l++];
      const [med, p90] = ROOM[l];
      list.push({arr: day * 1440 + Math.floor(t), level: l + 1, triage: 3 + Math.floor(r() * 6),
        room: Math.round(Math.min(1440, Math.max(10, med * Math.exp(normal(r) * Math.log(p90 / med) / 1.2816)))),
        admit: r() < ADMIT[l], patience: PATIENCE[l] === Infinity ? Infinity : Math.max(20, -PATIENCE[l] * Math.log(1 - r())),
        ward: Math.exp(normal(r) * .9 - .405), show: r(), local: r() < LOCAL,
        doc: Math.max(3, Math.round(DOCTOR[l] / ONTASK * Math.exp(normal(r) * DOCSD - DOCSD ** 2 / 2))), stay: stay(r)});
    }
    if (cache.size > 4000) cache.clear();
    cache.set(key, list); return list;
  }

  const MINUTES = DOCTOR.map(m => Math.round(m / ONTASK));   // what one patient takes out of a doctor's shift
  const stay = r => Math.max(240, Math.round(STAY * Math.exp(normal(r) * STAYSD - STAYSD ** 2 / 2)));
  // Ward patients who don't come through the ER. Ours: they arrive on weekdays between 7 am and 7 pm. Drawn at MAXOTHER a day.
  const MAXOTHER = 8, sent = new Map();
  function others(day, stream = 0) {
    const key = stream + ':' + day; let list = sent.get(key); if (list) return list; list = [];
    const r = rng(Math.imul(day + 1, 2246822519) ^ Math.imul(stream + 11, 3266489917)), wd = ((day % 7) + 7) % 7, per = MAXOTHER * 7 / 5;
    if (wd > 0 && wd < 6) for (let t = 420;;) { t += -Math.log(1 - r()) * 720 / per; if (t >= 1140) break; list.push({ready: day * 1440 + Math.floor(t), show: r(), stay: stay(r)}); }
    if (sent.size > 4000) sent.clear();
    sent.set(key, list); return list;
  }
  // Who is in the ward on the first day: the 60 days before it, played as one line for the beds.
  function ward(s, beds, start, stream) {
    const line = [], from = start * 1440, free = Array(beds).fill(0);
    for (let d = start - 60; d < start; d++) {
      for (const p of patients(d, stream, s.shape)) if (p.admit && p.local && p.show <= s.volume / MAXVOL) line.push({ready: p.arr + 30 + p.room + Math.round(p.ward * s.board * 60), stay: p.stay});
      for (const p of others(d, stream)) if (p.show <= s.other / MAXOTHER) line.push(p); }
    line.sort((a, b) => a.ready - b.ready); const wait = [];
    for (const p of line) { if (p.ready >= from) continue; let k = 0; for (let i = 1; i < beds; i++) if (free[i] < free[k]) k = i;
      const at = Math.max(p.ready, free[k]); if (at - p.ready >= NOBED) continue; if (at >= from) wait.push({ready: p.ready, stay: p.stay}); else free[k] = at + p.stay; }
    return {full: free.filter(x => x > from), wait};
  }

  // A plan: nurses and doctors in each block; beds, open in the wards; rooms, borrowed from clinics; hold, rooms kept for levels 4 and 5; and who is called next among levels 3 to 5.
  // Levels 1 and 2 always go first. Then: the longest wait (or the newest arrival), after giving level 3 a head start in
  // minutes (negative favours minor cases). rescue: anyone who has waited that many minutes goes ahead of the rest; 0 is off.
  const ORDER = ['sickest first, then longest wait', 'longest wait first', 'sickest first, then newest arrival', 'newest arrival first', 'minor cases first, then longest wait'];
  const FIRST = 1e5, CALL = [{head: FIRST, newest: false}, {head: 0, newest: false}, {head: FIRST, newest: true}, {head: 0, newest: true}, {head: -FIRST, newest: false}];
  const rulesFor = s => ({nurses: [s.day, s.day, s.day, s.night, s.night, s.night], doctors: [...DOCS], beds: s.beds, rooms: 0, hold: 0, ...CALL[s.order || 0], rescue: 0});
  function rank(r, p, t) {
    if (p.level <= 2) return 1e9 - p.level * 1e8 - p.arr / 1e3;
    const wait = t - p.arr; if (r.rescue && wait >= r.rescue) return 1e7 + wait;
    return (r.newest ? -wait : wait) + (p.level === 3 ? r.head : r.head >= FIRST && p.level === 5 ? -FIRST : r.head <= -FIRST && p.level === 5 ? FIRST : 0);
  }
  const total = a => a.reduce((x, y) => x + y, 0);
  // What a plan costs a year, by lever. Hours beyond the opening roster are agency hours. To add a lever: give it a field in the
  // plan, a line here and in pot(), a limit in legal() and an effect in Dept, then take its money out of MONEY.locked.
  const HOURS = 4 * 365, posts = s => total(rulesFor(s).nurses);
  function cost(s, c) { const n = total(c.nurses), own = Math.min(n, posts(s)), pods = (c.beds - s.beds) / POD;
    return {nurses: (own * MONEY.nurse + (n - own) * MONEY.agency) * HOURS, doctors: total(c.doctors) * MONEY.doctor * HOURS, wards: MONEY.wards + pods * (pods > 0 ? MONEY.openPod : MONEY.closePod)}; }
  const pot = s => cost(s, rulesFor(s));
  const spare = (s, c) => total(Object.values(pot(s))) - total(Object.values(cost(s, c)));   // below zero is over budget
  // Income is kept apart from the pot. a and b are the shares of patients who walk out before and after. Returns [worst, best].
  function income(s, c, a, b) { const kept = (a - b) * s.volume * 365 * MONEY.walkout; return [...MONEY.clinicRoom].reverse().map(x => kept - (c.rooms || 0) * x); }
  const usd = n => { const a = Math.abs(n); return (n < 0 ? '-$' : '$') + (a >= 999500 ? (a / 1e6).toFixed(2) + 'M' : Math.round(a / 1e3) + ',000').replace(/^0,000$/, '0'); };

  // What makes a plan legal for a given ER. Returns the plan, cleaned, or a sentence saying what is wrong.
  function legal(s, c) {
    const whole = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
    if (!c || typeof c !== 'object') return 'no plan';
    if (!Array.isArray(c.nurses) || c.nurses.length !== BLOCKS || !c.nurses.every(n => whole(n, FLOOR, 12))) return `nurses must be six whole numbers from ${FLOOR} to 12`;
    const rooms = c.rooms ?? 0; if (!whole(rooms, 0, BORROW)) return `rooms must be a whole number from 0 to ${BORROW}`;
    const doctors = c.doctors ?? DOCS, beds = c.beds ?? s.beds, plain = same({...c, doctors, beds}, {...c, doctors: DOCS, beds: s.beds});   // a plan that doesn't mention them keeps the opening ones
    if (!Array.isArray(doctors) || doctors.length !== BLOCKS || !doctors.every(n => whole(n, 1, MAXDOC))) return `doctors must be six whole numbers from 1 to ${MAXDOC}`;
    if (!whole(beds, s.beds - SHUT * POD, s.beds + OPEN * POD) || (beds - s.beds) % POD) return `beds must be ${s.beds}, or ${POD} or ${2 * POD} more or fewer`;
    const over = -spare(s, {...c, doctors, beds}); if (over > 1) return `over budget by ${usd(over)} a year${plain ? `: nurses may add up to ${posts(s)}, not ${total(c.nurses)}` : ''}`;
    if (!whole(c.hold, 0, 12)) return 'hold must be a whole number from 0 to 12';
    if (!whole(c.head, -1440, 1440) && Math.abs(c.head) !== FIRST) return 'head must be a whole number from -1440 to 1440';
    if (typeof c.newest !== 'boolean') return 'newest must be true or false';
    if (c.rescue !== 0 && !whole(c.rescue, 30, 1440)) return 'rescue must be 0 or a whole number from 30 to 1440';
    const head = Math.abs(c.head) >= 1440 ? Math.sign(c.head) * FIRST : c.head;   // a day's head start means always first
    return {nurses: [...c.nurses], doctors: [...doctors], beds, rooms, hold: c.hold, head, newest: c.newest, rescue: c.rescue};
  }

  // Everyone's floor starts from the same fixed fortnight, so two visitors see the same ER at the same moment.
  const anchor = day => Math.floor(day / 14) * 14 - 14;

  // Weeks run from Monday 7 am, when the day shift starts. A new plan waits in `next` until then, so a week is never half one
  // plan and half another. weeks keeps what happened in each whole week, counted when a patient's wait ends.
  const MONDAY = 1440 + 420, nextMonday = t => t + ((MONDAY - t) % 10080 + 10080) % 10080;
  class Dept {
    constructor(settings, rules, startDay, stream = 0) {
      this.s = settings; this.r = rules; this.stream = stream; this.t = startDay * 1440; this.queue = []; this.qi = 0; this.day = startDay - 1;
      this.lobby = []; this.desk = [null, null]; this.wait = []; this.rooms = []; this.done = []; this.id = 0; this.next = null; this.weeks = []; this.sum = null;
      const w = ward(settings, rules.beds, startDay, stream); this.ward = w.full; this.line = w.wait; this.sent = []; this.si = 0; this.free = 0; this.away = 0;   // ward: when each filled bed empties; free: the next of those; away: sent to another hospital for want of a bed; line: waiting for one
    }
    staffed() { return Math.min(this.s.rooms + (this.r.rooms || 0), Math.max(0, this.r.nurses[blockOf(this.t)] - TRIAGE) * PER_NURSE); }
    doctors() { return this.r.doctors[blockOf(this.t)]; }
    monday() {
      if (this.sum) { const {n, wait, left, longest} = this.sum; this.weeks.push({start: this.t - 10080, plan: this.r, n, mean: wait / n, left: left / n, longest}); if (this.weeks.length > 12) this.weeks.shift(); }
      if (this.next) { this.r = this.next; this.next = null; } this.sum = {n: 0, wait: 0, left: 0, longest: 0};
    }
    count(wait, left) { const c = this.sum; if (c) { c.n++; c.wait += wait; c.left += left; c.longest = Math.max(c.longest, wait); } }
    step() {
      const t = this.t, day = Math.floor(t / 1440); if (nextMonday(t) === t) this.monday();
      if (day !== this.day) { this.day = day; this.queue = patients(day, this.stream, this.s.shape); this.qi = 0; this.sent = others(day, this.stream); this.si = 0; }
      while (this.qi < this.queue.length && this.queue[this.qi].arr <= t) {
        const c = this.queue[this.qi++]; if (c.show > this.s.volume / MAXVOL) continue;
        const p = {...c, id: c.arr * 10 + (this.id++ % 10), at: 'lobby', in: 0, seen: 0, left: c.doc, out: 0, seat: -1};
        if (p.level === 1) { p.at = 'wait'; this.wait.push(p); } else this.lobby.push(p);
      }
      for (let i = 0; i < 2; i++) { const p = this.desk[i]; if (p && t >= p.triaged) { this.desk[i] = null; p.at = 'wait'; this.wait.push(p); } }
      for (const list of [this.lobby, this.wait]) for (let i = list.length - 1; i >= 0; i--) { const p = list[i];
        if (t - p.arr > p.patience) { list.splice(i, 1); p.at = 'left'; p.out = t; this.done.push(p); this.count(t - p.arr, 1); } }
      // The wards: beds empty, then go to whoever has waited longest. A closed bed stays shut once its patient leaves.
      if (t >= this.free) { this.ward = this.ward.filter(x => x > t); this.free = Math.min(...this.ward); }
      for (; this.si < this.sent.length && this.sent[this.si].ready <= t; this.si++) if (this.sent[this.si].show <= this.s.other / MAXOTHER) this.line.push({...this.sent[this.si]});
      for (const p of this.rooms) if (p && p.at === 'room' && p.left <= 0 && t >= p.until && p.admit) { p.at = 'board'; p.until = t + Math.max(1, Math.round(p.ward * this.s.board * 60)); }
        else if (p && p.at === 'board' && p.local && !p.asked && t >= p.until) { p.asked = true; p.ready = t; this.line.push(p); }
      while (this.line.length && t - this.line[0].ready >= NOBED) { this.line.shift().local = false; this.away++; }
      while (this.line.length && this.ward.length < this.r.beds) { const p = this.line.shift(); p.bed = true; this.ward.push(t + p.stay); this.free = Math.min(this.free, t + p.stay); }
      for (let i = 0; i < this.rooms.length; i++) { const p = this.rooms[i]; if (!p || p.left > 0 || t < p.until || (p.admit && (p.at === 'room' || (p.local && !p.bed)))) continue;
        p.at = p.admit ? 'ward' : 'home'; p.out = t; this.rooms[i] = null; this.done.push(p); }
      for (let i = 0; i < 2; i++) if (!this.desk[i] && this.lobby.length) {
        let k = this.lobby.findIndex(p => p.level === 2); if (k < 0) k = 0;
        const p = this.lobby.splice(k, 1)[0]; p.at = 'desk'; p.triaged = t + p.triage; this.desk[i] = p; }
      let used = 0; if (this.wait.length) for (const p of this.rooms) if (p) used++;
      const cap = this.staffed();
      while (this.wait.length && used < cap) {
        let quick = 0; for (const p of this.rooms) if (p && p.quick) quick++;
        const keep = Math.max(0, this.r.hold - quick), open = cap - used;   // rooms still held for levels 4 and 5
        let best = -1, score = -Infinity;
        for (let i = 0; i < this.wait.length; i++) { const p = this.wait[i];
          if (p.level === 3 && open <= keep) continue;                       // level 1 and 2 may take a held room
          const v = rank(this.r, p, t); if (v > score) { score = v; best = i; } }
        if (best < 0) break;
        const p = this.wait.splice(best, 1)[0]; let i = 0; while (this.rooms[i]) i++;
        p.at = 'room'; p.in = t; p.until = Infinity; p.quick = p.level >= 4 && quick < this.r.hold; p.seat = i; this.rooms[i] = p; used++;
      }
      // Doctors: each works on one patient at a time. The very sick interrupt; then whoever has been started; then the longest in a room.
      // A wait ends when a doctor starts, and the time in the room runs from then, as the survey counts both.
      const need = []; for (const p of this.rooms) if (p && p.left > 0) need.push(p); const turn = p => p.level <= 2 ? p.level - 3 : p.seen ? 0 : 1, docs = this.doctors();
      if (need.length > docs) need.sort((a, b) => turn(a) - turn(b) || a.in - b.in);
      for (let i = 0; i < need.length && i < docs; i++) { const p = need[i]; if (!p.seen) { p.seen = t; p.until = t + p.room; this.count(t - p.arr, 0); } p.left--; }
      this.t++;
    }
    run(days) { const end = this.t + days * 1440; while (this.t < end) this.step(); return this; }
  }

  // Score `days` whole days after a short warm-up. Everyone who arrives counts, once their wait has ended.
  function measure(settings, rules, startDay, days, stream = 1, warm = 3) {
    const d = new Dept(settings, rules, startDay - warm, stream).run(warm), from = d.t, to = from + days * 1440, sent = d.away; d.run(days); const away = (d.away - sent) / days;
    const cut = d.t; for (let i = 0; i < 2880 && [...d.lobby, ...d.wait, ...d.desk, ...d.rooms].some(p => p && !p.seen && p.arr < to); i++) d.step();
    const sum = new Float64Array(days), n = new Float64Array(days), top = new Float64Array(days), waits = []; let left = 0, sick = 0, sn = 0, over = 0, board = 0;
    for (const p of [...d.done, ...d.rooms, ...d.lobby, ...d.wait, ...d.desk]) { if (!p || p.arr < from || p.arr >= to) continue;
      const k = Math.floor((p.arr - from) / 1440), gone = p.at === 'left', w = gone ? p.out - p.arr : (p.seen || d.t) - p.arr;
      sum[k] += gone ? Math.max(LEAVER, w) : w; n[k]++; waits.push(w); if (w > top[k]) top[k] = w; if (w > 240) over++;
      if (gone) left++; if (p.level <= 2) { sick += w; sn++; } }
    waits.sort((a, b) => a - b); const N = waits.length, tot = a => a.reduce((x, y) => x + y, 0);
    return {n: N, score: tot(sum) / N, mean: tot(waits) / N, median: waits[N >> 1], p90: waits[Math.floor(N * .9)], longest: tot(top) / days, over: over / days,
      left: left / N, sick: sick / sn, away, sums: sum, tops: top, cut};
  }
  function paired(a, b, field) { // mean daily change b - a, and its standard error
    const x = a[field], y = b[field], n = x.length; let m = 0, v = 0; for (let i = 0; i < n; i++) m += (y[i] - x[i]) / n;
    for (let i = 0; i < n; i++) v += (y[i] - x[i] - m) ** 2 / (n - 1); return [m, Math.sqrt(v / n)]; }

  // The referee: a change is kept only if it is clearly better on days nobody has seen, and a second, larger set agrees.
  // The very sick, ward patients sent to other hospitals and, with guard, the day's longest wait must do no worse than under the opening plan.
  // Every contestant faces the same days in the same order. state is {best, day}, and is changed when a plan is kept.
  // Ward patients sent to other hospitals, a year. They come in clumps, so a short test is mostly luck: this is always the same three years.
  const yearly = new Map();
  function sentAway(s, c) { const k = JSON.stringify([s, c]); if (!yearly.has(k)) { if (yearly.size > 500) yearly.clear(); yearly.set(k, measure(s, c, 60000, 1095, 5).away * 365); } return yearly.get(k); }
  function trial(s, guard, state, c, days) {
    const from = state.day; state.day += days + 4; const a = measure(s, state.best, from, days, 2), b = measure(s, c, from, days, 2);
    const [m, se] = paired(a, b, 'sums'), first = measure(s, {...rulesFor(s), rooms: c.rooms}, from, days, 2), [tail, tse] = paired(first, b, 'tops'), out = {change: b.score - a.score, tail, ok: m < -2 * se, why: ''}; if (!out.ok) return out;
    if (b.sick > first.sick + 3) return {...out, ok: false, why: 'sick'};
    if (guard && tail > tse) return {...out, ok: false, why: 'tail'};
    return out;
  }
  function judge(s, guard, state, c) {
    const one = trial(s, guard, state, c, 28); if (!one.ok) return {one, kept: false};
    const two = trial(s, guard, state, c, 84); if (two.ok && sentAway(s, c) > sentAway(s, rulesFor(s)) + AWAY) Object.assign(two, {ok: false, why: 'away'}); if (two.ok) state.best = c; return {one, two, kept: two.ok};
  }
  const same = (a, b) => (a.rooms || 0) === (b.rooms || 0) && a.beds === b.beds && a.doctors.every((n, i) => n === b.doctors[i]) && ['hold', 'head', 'newest', 'rescue'].every(k => a[k] === b[k]) && a.nurses.every((n, i) => n === b.nurses[i]);

  // The difference between two plans, in words.
  const SHIFT = ['7 am', '11 am', '3 pm', '7 pm', '11 pm', '3 am'];
  const span = m => m % 60 ? `${m} minutes` : `${m / 60} hour${m === 60 ? '' : 's'}`;
  function calls(c) { const i = CALL.findIndex(k => k.head === c.head && k.newest === c.newest); if (i >= 0) return ORDER[i];
    return `${c.newest ? 'newest arrival' : 'longest wait'} first, with ${c.head > 0 ? 'sick patients' : 'minor cases'} ${span(Math.abs(c.head))} ahead`; }
  function tell(a, b) {
    const out = [];
    for (const [who, one] of [['nurses', 'a nurse'], ['doctors', 'a doctor']]) { const less = [], more = [], moves = new Map(), some = n => n === 1 ? one : (['', '', 'two', 'three', 'four'][n] || n) + ' ' + who;
      b[who].forEach((n, i) => { for (let k = a[who][i]; k < n; k++) more.push(SHIFT[i]); for (let k = n; k < a[who][i]; k++) less.push(SHIFT[i]); });
      const gone = less.splice(more.length); less.forEach((x, i) => { const k = `from ${x} to ${more[i]}`; moves.set(k, (moves.get(k) || 0) + 1); });
      for (const [k, n] of moves) out.push(`move ${some(n)} ${k}`);
      for (const [word, list] of [['drop', gone], ['add', more.slice(less.length)]]) for (const x of new Set(list)) out.push(`${word} ${some(list.filter(y => y === x).length)} at ${x}`); }
    const w = b.beds - a.beds; if (w) out.push(`${w > 0 ? 'open' : 'close'} ${Math.abs(w)} ward beds`);
    const r = (b.rooms || 0) - (a.rooms || 0); if (r) out.push(`${r > 0 ? 'borrow' : 'give back'} ${Math.abs(r)} clinic room${Math.abs(r) > 1 ? 's' : ''}`);
    if (a.hold !== b.hold) out.push(b.hold ? `hold ${b.hold} room${b.hold > 1 ? 's' : ''} for minor cases` : 'stop holding rooms for minor cases');
    if (a.head !== b.head || a.newest !== b.newest) out.push('call ' + calls(b));
    if (a.rescue !== b.rescue) out.push(b.rescue ? `anyone waiting ${span(b.rescue)} goes next` : 'drop the rule for long waits');
    const x = out.join('; '); return x ? x[0].toUpperCase() + x.slice(1) : 'No change';
  }

  // The random search: change one to three things about the best plan, stay inside the budget, and let the referee decide. No model
  // involved. It never borrows clinic rooms: they cost the pot nothing and its score can't see the lost income, so it would always take all four.
  function guess(b, r, s = DEFAULTS, newest = true) {
    const c = {...b, nurses: [...b.nurses], doctors: [...b.doctors]}, pick = n => Math.floor(r() * n), calls = CALL.filter(k => newest || !k.newest);
    // Every way to spend a little more or a little less: a nurse or a doctor in one block, or four ward beds.
    const step = (d, staff) => { const u = pick(BLOCKS * 2 + (staff ? 0 : 2)), i = u % BLOCKS;
      if (u >= BLOCKS * 2) { const n = c.beds + d * POD; if (n >= s.beds - SHUT * POD && n <= s.beds + OPEN * POD) c.beds = n; }
      else if (u >= BLOCKS) { const n = c.doctors[i] + d; if (n >= 1 && n <= MAXDOC) c.doctors[i] = n; }
      else { const n = c.nurses[i] + d; if (n >= FLOOR && n <= 12) c.nurses[i] = n; } };
    const move = (list, lo, hi) => { const i = pick(BLOCKS), j = pick(BLOCKS); if (i !== j && list[i] > lo && list[j] < hi) { list[i]--; list[j]++; } };
    let k = 1 + pick(3);
    while (k--) { const u = r();
      if (u < .3) move(c.nurses, FLOOR, 12);
      else if (u < .4) move(c.doctors, 1, MAXDOC);
      else if (u < .6) step(r() < .5 ? -1 : 1);
      else if (u < .7) c.hold = Math.max(0, Math.min(12, c.hold + (r() < .5 ? -1 : 1) * (1 + pick(2))));
      else if (u < .82) Object.assign(c, calls[pick(calls.length)]);
      else if (u < .91) c.head = r() < .5 ? (pick(17) - 8) * 30 : (pick(97) - 48) * 30;   // half the time near the middle, else anywhere legal
      else c.rescue = r() < .3 ? 0 : r() < .5 ? 60 + 30 * pick(9) : 30 + 30 * pick(48); }
    while (spare(s, c) < -1) step(-1, c.beds > b.beds);   // beds just opened are paid for with staff, or this would only close them again
    if (r() < .5) for (let i = 0; i < 8; i++) { const was = {nurses: [...c.nurses], doctors: [...c.doctors], beds: c.beds}; step(1); if (spare(s, c) < -1) Object.assign(c, was); }   // half the time, spend what is left over
    return c;
  }
  class Search {
    constructor(settings, guard, seed = 1, from = rulesFor(settings)) { this.s = settings; this.guard = guard; this.r = rng(seed); this.start = from; this.best = this.start; this.tries = 0; this.kept = 0; this.day = 5000; }
    try() { let c; do c = guess(this.best, this.r, this.s); while (same(c, this.best)); this.tries++;
      const from = this.best, res = judge(this.s, this.guard, this, c); if (res.kept) this.kept++; return {c, from, ...res}; }
  }
  return {Dept, Search, measure, patients, rulesFor, legal, judge, guess, same, rng, blockOf, anchor, paired, total, tell, calls, span, SHIFT, ORDER, CALL, FIRST, SHAPE, DEFAULTS, MONEY, sentAway, cost, pot, spare, income, usd, posts, nextMonday, PER_NURSE, TRIAGE, FLOOR, DOCS, MAXDOC, POD, SHUT, OPEN, AWAY, MINUTES, BORROW, LEAVER, HOUR};
})();
if (typeof module !== 'undefined') module.exports = ER;
