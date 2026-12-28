/** "Fire the rule" on the SOC case study: runs the published Wazuh rule file against sample events.
 *  scripts/test_soc_rules.py replays the same two files with the same matching steps. */
const root = document.querySelector('[data-soc-rules-demo]');
if (root) start(root);

async function start(root) {
  const output = root.querySelector('[data-rule-output]'), title = root.querySelector('[data-rule-title]');
  const detail = root.querySelector('[data-rule-detail]'), next = root.querySelector('[data-rule-next]');
  const fields = root.querySelector('[data-rule-fields]'), picker = root.querySelector('[data-rule-events]');
  const load = async (name, read) => {
    const response = await fetch(new URL(`./soc-rules/${name}`, import.meta.url));
    if (!response.ok) throw new Error(name);
    return response[read]();
  };
  let rules, events;
  try {
    const [xml, data] = await Promise.all([load('office-powershell.xml', 'text'), load('test-events.json', 'json')]);
    rules = readRules(xml);
    const only = root.dataset.only?.split(' ');
    events = data.events.filter(item => item.next && (!only || only.includes(item.id)));
  } catch {
    picker.textContent = 'The rules could not load. Reload the page to try again.';
    return;
  }
  picker.replaceChildren(...events.map(item => {
    const button = document.createElement('button');
    button.type = 'button'; button.textContent = item.title; button.dataset.event = item.id;
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => show(item));
    return button;
  }));

  function show(item) {
    picker.querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.event === item.id)));
    const { parentImage, image, commandLine } = item.event.win.eventdata, rule = evaluate(rules, item.event);
    fields.replaceChildren(...Object.entries({ ParentImage: parentImage, Image: image, CommandLine: commandLine }).map(([name, value]) => {
      const row = document.createElement('div'), term = document.createElement('dt'), text = document.createElement('dd');
      term.textContent = name; text.textContent = value; row.append(term, text); return row;
    }));
    output.hidden = false;
    output.dataset.verdict = !rule ? 'safe' : rule.level > 12 ? 'scam' : 'suspicious';
    title.textContent = rule ? `Rule ${rule.id} fires, level ${rule.level}.` : 'No alert.';
    detail.textContent = rule ? `${rule.description.replace(/: \$\(.*\)$/, '')}. ATT&CK ${rule.techniques.join(', ')}.` : 'None of the three rules match.';
    next.textContent = item.next;
  }
}

export function readRules(xml) {
  return [...new DOMParser().parseFromString(xml, 'text/xml').querySelectorAll('rule')].map(readRule);
}

function readRule(node) {
  const text = name => node.querySelector(name)?.textContent ?? '';
  return {
    id: node.getAttribute('id'), level: Number(node.getAttribute('level')), group: text('if_group'), parent: text('if_sid'),
    description: text('description'), techniques: [...node.querySelectorAll('mitre id')].map(id => id.textContent),
    fields: [...node.querySelectorAll('field')].map(item => {
      const pattern = item.textContent, ignoreCase = pattern.startsWith('(?i)');
      return { path: item.getAttribute('name').split('.'), test: new RegExp(ignoreCase ? pattern.slice(4) : pattern, ignoreCase ? 'i' : '') };
    }),
  };
}

export function evaluate(rules, event) {
  // Wazuh keeps Windows event values JSON-escaped, so \ arrives as \\ and " as \".
  const value = path => JSON.stringify(path.reduce((part, key) => part?.[key], event) ?? '').slice(1, -1);
  const matches = rule => rule.fields.every(({ path, test }) => test.test(value(path)));
  const strongest = list => list.reduce((best, rule) => (!best || rule.level > best.level ? rule : best), null);
  let found = strongest(rules.filter(rule => rule.group === 'sysmon_event1' && event.win.system.eventID === '1' && matches(rule)));
  for (let child = found; child; child = strongest(rules.filter(rule => rule.parent === found.id && matches(rule)))) found = child;
  return found;
}
