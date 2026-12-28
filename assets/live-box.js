/** Homepage "Try to get past me" box, and the recorded Antivenom scans shown there and on the Antivenom case study.
 *  The scam tab is demos.js and the macro tab is soc-rules.js. scripts/record_antivenom_scans.py writes scans.json. */
document.querySelectorAll('[data-live-box]').forEach(box => {
  const tabs = [...box.querySelectorAll('[data-live-tab]')], panels = [...box.querySelectorAll('[data-live-panel]')];
  tabs.forEach(tab => tab.addEventListener('click', () => {
    tabs.forEach(other => other.setAttribute('aria-pressed', String(other === tab)));
    panels.forEach(panel => { panel.hidden = panel.dataset.livePanel !== tab.dataset.liveTab; });
    // Show a result straight away instead of an empty tab.
    const picker = box.querySelector(`[data-live-panel="${tab.dataset.liveTab}"] [data-live-picker]`);
    if (picker && !picker.querySelector('[aria-pressed="true"]')) picker.querySelector('button')?.click();
  }));
  // The box opens with an example in it. The first click selects it, so typing replaces it.
  box.querySelector('textarea')?.addEventListener('focus', event => event.target.select(), { once: true });
});

const scanDemos = [...document.querySelectorAll('[data-scan-demo]')];
if (scanDemos.length) {
  const data = fetch(new URL('./antivenom/scans.json', import.meta.url)).then(response => {
    if (!response.ok) throw new Error('scans');
    return response.json();
  });
  scanDemos.forEach(root => startScans(root, data));
}

async function startScans(root, data) {
  const picker = root.querySelector('[data-scan-picker]'), output = root.querySelector('[data-scan-output]');
  const code = root.querySelector('[data-scan-code]'), title = root.querySelector('[data-scan-title]');
  const plain = root.querySelector('[data-scan-plain]'), fields = root.querySelector('[data-scan-fields]');
  let scans;
  try { ({ scans } = await data); } catch {
    picker.textContent = 'The scans could not load. Reload the page to try again.';
    return;
  }
  picker.replaceChildren(...scans.map(scan => {
    const button = document.createElement('button');
    button.type = 'button'; button.textContent = scan.title; button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => show(scan, button));
    return button;
  }));
  if (root.hasAttribute('data-scan-open')) picker.querySelector('button').click();

  function show({ files, finding, status, plain: meaning }, pressed) {
    picker.querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed', String(button === pressed)));
    code.replaceChildren(...files.flatMap(({ name, text }) => {
      const head = document.createElement('div'); head.className = 'diff-file'; head.textContent = name;
      return [head, ...text.split('\n').map((line, index) => {
        const row = document.createElement('code'); row.textContent = line;
        if (finding && finding.file === name && Number(finding.line) === index + 1) row.className = 'hit';
        return row;
      })];
    }));
    output.hidden = false; output.dataset.verdict = finding ? 'scam' : 'safe';
    title.textContent = finding ? 'Suspicious. Install blocked.' : 'No indicators. It can install.';
    plain.textContent = meaning;
    const rows = finding ? { Severity: finding.severity, Rule: finding.category, Where: `${finding.file}, line ${finding.line}`, 'ATT&CK': finding.mitre_attack?.split(' (')[0] } : { Result: status };
    fields.replaceChildren(...Object.entries(rows).filter(([, value]) => value).map(([name, value]) => {
      const row = document.createElement('div'), term = document.createElement('dt'), text = document.createElement('dd');
      term.textContent = name; text.textContent = value; row.append(term, text); return row;
    }));
  }
}
