/** Demos: "Approve this update?" (Eclipse), and the scam checker on the Chaukidar page and the homepage. */
const approval = document.querySelector('[data-approval]');
if (approval) {
  const result = approval.querySelector('[data-approval-result]');
  const lead = approval.querySelector('[data-approval-lead]');
  const buttons = [...approval.querySelectorAll('[data-choice]')];
  buttons.forEach(button => button.addEventListener('click', () => {
    buttons.forEach(other => other.setAttribute('aria-pressed', String(other === button)));
    lead.textContent = button.dataset.choice === 'block' ? 'You blocked it. So does Eclipse.' : 'You approved it. Eclipse would have stopped you.';
    result.hidden = false;
    lead.focus({ preventScroll: true });
  }));
}

const guard = document.querySelector('[data-scam-check]');
if (guard) startScamCheck(guard);

function startScamCheck(root) {
  const form = root.querySelector('form'), input = root.querySelector('textarea');
  const output = root.querySelector('[data-scam-output]'), title = root.querySelector('[data-scam-title]');
  const quote = root.querySelector('[data-scam-quote]'), list = root.querySelector('[data-scam-reasons]');
  const submit = form.querySelector('[type="submit"]'), beaten = root.querySelector('[data-scam-beaten]');
  const headings = { scam: 'Scam. Blocked.', suspicious: 'Suspicious. Warned.', safe: 'Nothing found. It gets through.' };
  let engine, latest = 0;

  // The engine is about 340 KB, so it loads when someone first shows interest.
  function loadEngine() {
    return engine ??= (async () => {
      await new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = new URL('./chaukidar/engine.js', import.meta.url); script.onload = resolve; script.onerror = () => reject(new Error('engine'));
        document.head.append(script);
      });
      const response = await fetch(new URL('./chaukidar/data.json', import.meta.url));
      if (!response.ok) throw new Error('data');
      globalThis.chaukidarLoad(await response.text());
    })().catch(error => { engine = null; throw error; });
  }
  input.addEventListener('focus', () => loadEngine().catch(() => {}), { once: true });
  root.querySelectorAll('[data-sample]').forEach(button => button.addEventListener('click', () => {
    input.value = button.dataset.sample; check();
  }));
  form.addEventListener('submit', event => { event.preventDefault(); check(); });
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); check(); }
  });

  async function check() {
    const text = input.value.trim(), run = ++latest;
    if (!text) { input.focus(); return; }
    submit.disabled = true;
    try {
      await loadEngine();
      const result = JSON.parse(await globalThis.chaukidarScan(text));
      if (run === latest) show(text, result);
    } catch {
      if (run !== latest) return;
      output.hidden = false; output.dataset.verdict = 'error';
      title.textContent = 'The checker could not load. Reload the page to try again.';
      quote.replaceChildren(); list.replaceChildren(); if (beaten) beaten.hidden = true;
    } finally { if (run === latest) submit.disabled = false; }
  }
  function show(text, { verdict, reasons }) {
    output.hidden = false; output.dataset.verdict = verdict;
    title.textContent = headings[verdict];
    if (beaten) beaten.hidden = verdict !== 'safe';
    const flagged = verdict === 'safe' ? [] : reasons;
    list.replaceChildren(...flagged.map(reason => {
      const item = document.createElement('li'); item.textContent = reason.text; return item;
    }));
    // Mark the words that gave it away. Text nodes only, so nothing typed is ever treated as HTML.
    const marked = new Uint8Array(text.length);
    flagged.forEach(reason => reason.spans.forEach(([start, end]) => marked.fill(1, start, end)));
    const parts = [];
    for (let i = 0, j; i < text.length; i = j) {
      for (j = i; j < text.length && marked[j] === marked[i]; j++);
      const node = document.createElement(marked[i] ? 'mark' : 'span'); node.textContent = text.slice(i, j); parts.push(node);
    }
    quote.replaceChildren(...parts);
  }
}
