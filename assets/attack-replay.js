/** The recorded attack on the SOC case study: a replay of every alarm, and six of them to judge yourself.
 *  Data: assets/soc-rules/attack-replay.json (written by scripts/build_attack_replay.py) and attack-shift.json. */
const MINUTES = 28, LENGTH = 4800, START = 175; // the clock starts at 02:55
const LANES = [96, 96, 26, 26], LABEL = 22, GAP = 8;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const clock = seconds => [START * 60 + seconds].map(t => [t / 3600, t / 60 % 60, t % 60].map(n => String(Math.floor(n)).padStart(2, '0')).join(':'))[0];
const count = number => number.toLocaleString('en-US');
const make = (tag, text, props = {}) => Object.assign(document.createElement(tag), { textContent: text, ...props });

const load = name => fetch(new URL(`./soc-rules/${name}`, import.meta.url)).then(response => {
  if (!response.ok) throw new Error(name);
  return response.json();
});
/** Nothing is fetched until the visitor is close to it. */
function whenNear(root, begin) {
  const watch = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    watch.disconnect();
    begin(root).catch(() => { root.querySelector('[data-loading]').textContent = 'This part could not load. Reload the page to try again.'; });
  }, { rootMargin: '500px' });
  watch.observe(root);
}

const replayRoot = document.querySelector('[data-attack-replay]'), shiftRoot = document.querySelector('[data-attack-shift]');
if (replayRoot) whenNear(replayRoot, replay);
if (shiftRoot) whenNear(shiftRoot, shift);

async function replay(root) {
  const data = await load('attack-replay.json'), find = name => root.querySelector(`[data-replay-${name}]`);
  const canvas = find('canvas'), pen = canvas.getContext('2d'), number = find('number'), noun = find('noun'), note = find('note'), detail = find('detail');
  const tabs = [...root.querySelectorAll('[data-view]')], again = find('again');
  const views = { before: alarms(data.before), after: alarms(data.after), cases: signals() };
  let view = 'before', now = Infinity, picked = null, frame = 0, width = 0, places = [];

  function alarms(rows) {
    // A fixed pattern spreads the alarms over their lane, so a dot stays in the same place on every visit.
    return rows.map(([time, computer, level, rule, text, attack, step], index) => ({
      time, computer, attack, y: 6 + (LANES[computer] - 12) * (index * .618034 % 1),
      title: attack ? data.steps[step] ?? 'Part of the attack' : 'Normal Windows activity',
      text: `Level ${level}: ${data.texts[text]}`,
    }));
  }
  function signals() {
    const seen = {};
    return data.signals.map(([time, computer, name, stage, risk]) => {
      const row = seen[computer] = (seen[computer] ?? -1) + 1;
      return { time, computer, attack: 1, risk, y: 14 + 20 * (row % 3), title: name, text: `Stage: ${stage}. Adds ${risk} points to ${data.computers[computer]}.` };
    });
  }
  const top = lane => LANES.slice(0, lane).reduce((sum, height) => sum + height + LABEL + GAP, LABEL);
  const x = seconds => 8 + (width - 16) * seconds / (MINUTES * 60);
  const shown = () => views[view].filter(item => item.time <= now);
  const points = computer => shown().filter(item => item.computer === computer).reduce((sum, item) => sum + item.risk, 0);

  function draw() {
    const style = getComputedStyle(root), color = name => style.getPropertyValue(name).trim();
    const [plate, ink, muted, grey, attack, hop] = ['--bg', '--text', '--muted', '--line-strong', '--acid-ink', '--accent'].map(color);
    const ratio = Math.min(devicePixelRatio || 1, 2), height = top(4) + 4;
    width = canvas.clientWidth;
    if (canvas.width !== Math.round(width * ratio)) { canvas.width = Math.round(width * ratio); canvas.height = height * ratio; canvas.style.height = `${height}px`; }
    pen.setTransform(ratio, 0, 0, ratio, 0, 0); pen.clearRect(0, 0, width, height);
    pen.textBaseline = 'middle';
    const write = (text, left, y, fill, weight = 600, align = 'left') => { pen.font = `${weight} 13px Inter,Arial,sans-serif`; pen.textAlign = align; pen.fillStyle = fill; pen.fillText(text, left, y); };
    const cases = view === 'cases' ? data.computers.map((_, computer) => points(computer)) : [];
    data.computers.forEach((name, lane) => {
      const y = top(lane);
      write(name, 0, y - 11, cases[lane] >= 100 ? ink : muted);
      if (view === 'cases') write(cases[lane] >= 100 ? `risk ${cases[lane]}: ${width < 480 ? 'case' : 'open a case'}` : `risk ${cases[lane]}`, width, y - 11, cases[lane] >= 100 ? attack : muted, cases[lane] >= 100 ? 700 : 400, 'right');
      pen.fillStyle = plate; pen.fillRect(0, y, width, LANES[lane]);
    });
    for (let minute = 0; minute < MINUTES; minute += width < 480 ? 10 : 5) write(clock(minute * 60).slice(0, 5), Math.max(x(minute * 60), 18), top(4) - 8, muted, 400, 'center');
    const visible = shown();
    places = visible.map(item => ({ item, x: x(item.time), y: top(item.computer) + item.y }));
    const dot = ({ x, y }, size) => { pen.beginPath(); pen.arc(x, y, size, 0, 7); pen.fill(); };
    pen.fillStyle = grey; pen.globalAlpha = .75; places.filter(place => !place.item.attack).forEach(place => dot(place, 1.7)); pen.globalAlpha = 1;
    if (view === 'cases') cases.forEach((risk, lane) => {
      if (risk < 100) return;
      const times = visible.filter(item => item.computer === lane).map(item => x(item.time)), left = Math.max(1, Math.min(...times) - 9);
      pen.strokeStyle = attack; pen.lineWidth = 2; pen.strokeRect(left, top(lane) + 1, Math.max(...times) + 9 - left, LANES[lane] - 2);
    });
    pen.fillStyle = attack; places.filter(place => place.item.attack).forEach(place => dot(place, view === 'cases' ? 5.5 : 3.4));
    const moved = 1000; // 03:11:40, the attacker's program starts on the second computer
    if (view === 'cases' && now >= moved) {
      const from = top(0) + LANES[0] - 16, to = top(1) + 4;
      pen.strokeStyle = pen.fillStyle = hop; pen.lineWidth = 3;
      pen.beginPath(); pen.moveTo(x(moved), from); pen.lineTo(x(moved), to); pen.stroke();
      pen.beginPath(); pen.moveTo(x(moved) - 7, to - 2); pen.lineTo(x(moved) + 7, to - 2); pen.lineTo(x(moved), to + 8); pen.fill();
      write('stolen password', x(moved) - 10, top(0) + LANES[0] - 10, hop, 600, 'right');
    }
    if (now < MINUTES * 60) { pen.fillStyle = ink; pen.fillRect(x(now), LABEL, 1.5, top(4) - LABEL * 2); }
    const place = places.find(entry => entry.item === picked);
    if (place) { pen.strokeStyle = ink; pen.lineWidth = 2; pen.beginPath(); pen.arc(place.x, place.y, 9, 0, 7); pen.stroke(); }
    const attacks = visible.filter(item => item.attack).length, open = cases.filter(risk => risk >= 100).length, total = view === 'cases' ? open : visible.length;
    number.textContent = count(total);
    noun.textContent = view === 'cases' ? (total === 1 ? 'case' : 'cases') : 'alarms';
    note.textContent = view === 'cases' ? `${visible.length} weak signals, added up per computer. A case opens at 100 points.` : `${count(attacks)} are the attack. ${count(total - attacks)} are normal Windows activity.`;
  }

  function play() {
    cancelAnimationFrame(frame);
    const begin = performance.now();
    const tick = time => {
      now = Math.max(0, time - begin) / LENGTH * MINUTES * 60;
      if (now >= MINUTES * 60) now = Infinity; else frame = requestAnimationFrame(tick);
      draw();
    };
    if (calm.matches) { now = Infinity; draw(); } else frame = requestAnimationFrame(tick);
  }
  function pick(item) {
    cancelAnimationFrame(frame); now = Infinity; picked = item;
    detail.replaceChildren(make('strong', item.title), make('span', `${clock(item.time)} on ${data.computers[item.computer]}. ${item.text}`));
    detail.dataset.kind = item.attack ? 'attack' : 'normal';
    draw();
  }
  function walk(step) {
    const list = views[view].filter(item => item.attack), at = list.indexOf(picked);
    pick(list[at < 0 ? (step > 0 ? 0 : list.length - 1) : (at + step + list.length) % list.length]);
  }
  function hint() { picked = null; delete detail.dataset.kind; detail.textContent = 'Press a dot to read it, or follow the attack with the arrows.'; }

  tabs.forEach(tab => tab.addEventListener('click', () => {
    view = tab.dataset.view; hint(); play();
    tabs.forEach(other => other.setAttribute('aria-pressed', String(other === tab)));
  }));
  again.addEventListener('click', () => { hint(); play(); });
  find('back').addEventListener('click', () => walk(-1));
  find('next').addEventListener('click', () => walk(1));
  canvas.addEventListener('click', event => {
    const box = canvas.getBoundingClientRect(), px = event.clientX - box.left, py = event.clientY - box.top;
    // An attack dot wins over a grey one next to it, because the grey ones often hide it.
    const best = places.map(place => ({ item: place.item, far: Math.hypot(place.x - px, place.y - py) - (place.item.attack ? 6 : 0) })).sort((a, b) => a.far - b.far)[0];
    if (best && best.far < 16) pick(best.item);
  });
  new ResizeObserver(() => { if (canvas.clientWidth !== width) draw(); }).observe(canvas);
  new MutationObserver(draw).observe(document.documentElement, { attributeFilter: ['data-theme'] });
  root.querySelector('[data-loading]').remove(); find('stage').hidden = false; hint(); draw();
  new IntersectionObserver((entries, watch) => { if (entries.some(entry => entry.isIntersecting)) { watch.disconnect(); if (view === 'before' && !picked) play(); } }, { threshold: .6 }).observe(canvas);
}

async function shift(root) {
  const { rounds } = await load('attack-shift.json'), stage = root.querySelector('[data-shift-stage]');
  let right = 0;
  root.querySelector('[data-loading]').remove(); stage.hidden = false; ask(0);

  function ask(index, focus) {
    const round = rounds[index], title = make('strong', round.alarm, { className: 'shift-alarm', tabIndex: -1 }), fields = make('dl', '', { className: 'event-fields' });
    fields.append(...Object.entries(round.fields).map(([name, value]) => { const row = make('div', ''); row.append(make('dt', name), make('dd', value)); return row; }));
    const answers = make('div', '', { className: 'demo-actions' }), result = make('div', '', { className: 'scam-output', hidden: true });
    answers.append(...round.choices.map((label, choice) => {
      const button = make('button', label, { type: 'button', className: 'btn' });
      button.dataset.choice = choice; button.setAttribute('aria-pressed', 'false');
      button.addEventListener('click', () => {
        const good = choice === round.answer, more = make('button', index + 1 < rounds.length ? 'Next alarm' : 'See my result', { type: 'button', className: 'btn' }), verdict = make('strong', good ? `Right. ${round.choices[round.answer]}.` : `Not quite. The answer: ${round.choices[round.answer].replace(/^./, letter => letter.toLowerCase())}.`, { tabIndex: -1 });
        right += good; button.setAttribute('aria-pressed', 'true');
        answers.querySelectorAll('button').forEach(other => { other.disabled = true; });
        result.dataset.verdict = good ? 'safe' : 'suspicious'; result.hidden = false;
        const next = make('div', '', { className: 'demo-actions' }); next.append(more);
        result.replaceChildren(verdict, make('p', round.why), next);
        more.addEventListener('click', () => index + 1 < rounds.length ? ask(index + 1, true) : finish());
        verdict.focus({ preventScroll: true });
      });
      return button;
    }));
    stage.replaceChildren(make('p', `Alarm ${index + 1} of ${rounds.length}. ${round.time} on ${round.computer}, level ${round.level} of 15`, { className: 'shift-meta' }), title, fields, make('p', round.ask, { className: 'shift-ask' }), answers, result);
    if (focus) title.focus({ preventScroll: true });
  }

  function finish() {
    const title = make('strong', `${right} of ${rounds.length} right.`, { className: 'shift-score', tabIndex: -1 }), list = make('ul', '', { className: 'shift-cost' });
    for (const [amount, name, time] of [['2,099', 'alarms from Wazuh alone', '17 hours'], ['105', 'alarms with my rules', '53 minutes'], ['2', 'cases in Splunk', 'one story per computer']]) {
      const row = make('li', ''); row.append(make('b', amount), make('span', name), make('span', time)); list.append(row);
    }
    const again = make('button', 'Play again', { type: 'button', className: 'btn' }), actions = make('div', '', { className: 'demo-actions' });
    again.addEventListener('click', () => { right = 0; ask(0, true); }); actions.append(again);
    stage.replaceChildren(title, make('p', 'That was six. This is what the same half hour hands an analyst, at 30 seconds an alarm:'), list, actions);
    title.focus({ preventScroll: true });
  }
}
