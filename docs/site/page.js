// The same seven stops the app watches (latenote/config.py).
const STOPS = {
  900100003: 'S+U Alexanderplatz', 900077106: 'S Sonnenallee', 900077110: 'S Sonnenallee/Saalestr.', 900078101: 'U Hermannplatz',
  900100001: 'S+U Friedrichstr.', 900023201: 'S+U Zoologischer Garten', 900003201: 'S+U Hauptbahnhof',
};
const KINDS = { subway: 'U-Bahn', suburban: 'S-Bahn', tram: 'tram', bus: 'bus', regional: 'train', express: 'train', ferry: 'ferry' };

// A board the app really recorded at S Sonnenallee, shown only when the feed doesn't answer.
const SAVED = {
  stop: '900077106', day: '2026-11-20',
  rows: [
    ['M41', 'bus', 'S+U Hauptbahnhof', '05:21', 0], ['S41', 'suburban', 'Ringbahn S41 ⟳', '05:25', null], ['S42', 'suburban', 'Ringbahn S42 ⟲', '05:25', 0], ['S42', 'suburban', 'Ringbahn S42 ⟲', '05:30', 0],
    ['171', 'bus', 'S Schönefeld', '05:30', 1], ['M41', 'bus', 'S+U Hauptbahnhof', '05:31', 1], ['171', 'bus', 'U Hermannplatz', '05:32', -1],
    ['S41', 'suburban', 'Ringbahn S41 ⟳', '05:35', 0], ['S42', 'suburban', 'Ringbahn S42 ⟲', '05:35', 0], ['M41', 'bus', 'Sonnenallee/Baumschulenstr.', '05:39', 1],
    ['S41', 'suburban', 'Ringbahn S41 ⟳', '05:40', null], ['S42', 'suburban', 'Ringbahn S42 ⟲', '05:40', 0],
  ].map(([line, kind, to, time, late]) => {
    const planned = new Date(`2026-11-20T${time}:00+01:00`);
    return { line, kind, to, planned, late, left: late === null ? null : new Date(+planned + late * 60000), cancelled: false };
  }),
};

const $ = (id) => document.getElementById(id);
const el = (tag, className, ...children) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
};
const berlin = (options) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', ...options });
const clock = berlin({ hour: '2-digit', minute: '2-digit' });
const day = berlin({ weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const mins = (n) => `${n} ${n === 1 ? 'minute' : 'minutes'}`;

async function departures(stop) {
  const from = new Date(Date.now() - 15 * 60000).toISOString();
  const query = new URLSearchParams({ when: from, duration: 30, results: 60, remarks: false });
  const answer = await fetch(`https://v6.bvg.transport.rest/stops/${stop}/departures?${query}`, { signal: AbortSignal.timeout(12000) });
  if (!answer.ok) throw new Error(answer.status);
  return (await answer.json()).departures.filter((d) => d.plannedWhen).map((d) => ({
    line: d.line?.name ?? '?', kind: d.line?.product ?? 'other', to: (d.direction ?? '').replace(' (Berlin)', ''), planned: new Date(d.plannedWhen),
    left: d.when ? new Date(d.when) : null, late: d.delay == null ? null : Math.round(d.delay / 60), cancelled: Boolean(d.cancelled),
  }));
}

function message(d, stop) {
  const trip = `my ${KINDS[d.kind] ?? 'train'} ${d.line} to ${d.to.replace(/ [⟲⟳]/, '')} from ${stop}`;
  const planned = clock.format(d.planned);
  if (d.cancelled) return `Sorry, I’m running late: ${trip} (${planned}) was cancelled.`;
  if (d.late === null) return `I’m on my way: ${trip} is planned for ${planned}. BVG has no live time for it.`;
  const gone = d.left <= new Date();
  if (d.late <= 0) return `For the record: ${trip} ${gone ? 'left' : 'is'} on time (${planned}).`;
  return `Sorry, I’m running late: ${trip} ${gone ? 'was' : 'is'} ${mins(d.late)} late (planned ${planned}, ${gone ? 'left' : 'now expected'} ${clock.format(d.left)}, ${day.format(d.planned)}).`;
}

function showNote(d, stop) {
  const gone = d.left && d.left <= new Date();
  const facts = { Stop: stop, Date: day.format(d.planned), Planned: clock.format(d.planned), [gone ? 'Left' : 'Expected']: d.cancelled ? 'did not run' : d.left && d.late !== null ? clock.format(d.left) : 'not known' };
  const text = d.cancelled ? 'Cancelled' : d.late === null ? 'No live time' : d.late > 0 ? `+${d.late} min` : 'On time';
  const box = el('textarea');
  box.id = 'message';
  box.rows = 5;
  box.value = message(d, stop);
  const label = el('label', '', 'Your message');
  label.htmlFor = 'message';
  const copy = el('button', '', 'Copy message');
  copy.type = 'button';
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(box.value); copy.textContent = 'Copied'; } catch { box.select(); copy.textContent = 'Press Ctrl+C or Cmd+C'; }
  });
  const whatsapp = el('a', '', 'Send with WhatsApp');
  const link = () => { whatsapp.href = `https://wa.me/?text=${encodeURIComponent(box.value)}`; };
  link();
  box.addEventListener('input', link);
  $('side').replaceChildren(
    el('article', 'slip', el('h2', '', 'Late note'), el('p', 'line', el('span', `badge ${d.kind}`, d.line), ` to ${d.to}`),
      el('dl', '', ...Object.entries(facts).map(([k, v]) => el('div', '', el('dt', '', k), el('dd', '', v)))), el('p', 'stamp', text)),
    label, box, el('div', 'send', copy, whatsapp));
}

function showBoard(rows, stop) {
  const pick = (button, d) => {
    document.querySelectorAll('.board button').forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
    showNote(d, stop);
  };
  const buttons = rows.map((d) => {
    const bad = d.cancelled || d.late >= 3;
    const late = d.cancelled ? 'off' : d.late === null ? '–' : d.late > 0 ? `+${d.late}` : String(d.late);
    const b = el('button', '', el('span', `badge ${d.kind}`, d.line), el('span', 'to', d.to), el('span', 'time', clock.format(d.planned)), el('span', bad ? 'late bad' : 'late', late));
    b.type = 'button';
    b.setAttribute('aria-label', `${d.line} to ${d.to}, planned ${clock.format(d.planned)}, ${d.cancelled ? 'cancelled' : d.late === null ? 'no live time' : `${mins(d.late)} late`}`);
    b.addEventListener('click', () => { pick(b, d); if (matchMedia('(max-width: 860px)').matches) $('side').scrollIntoView({ block: 'start' }); });
    return b;
  });
  $('board').replaceChildren(...buttons.map((b) => el('li', '', b)));
  if (!rows.length) return $('side').replaceChildren();
  // Open with the latest one, so the first thing you see is a real delay if there is one.
  const worst = rows.reduce((best, d, i) => ((d.late ?? -99) > (rows[best].late ?? -99) ? i : best), 0);
  pick(buttons[worst], rows[worst]);
}

let turn = 0;
async function load() {
  const mine = ++turn;
  const id = $('stop').value;
  $('fresh').textContent = 'Asking BVG for the latest times';
  try {
    const rows = await departures(id);
    if (mine !== turn) return;
    $('fresh').textContent = rows.length ? `Live from BVG at ${clock.format(new Date())}. The last column is minutes late.` : 'Nothing leaves here in the next 15 minutes. Try another stop.';
    showBoard(rows, STOPS[id]);
  } catch {
    if (mine !== turn) return;
    $('stop').value = SAVED.stop;
    $('fresh').textContent = `BVG’s feed isn’t answering right now. This is a saved board from ${STOPS[SAVED.stop]} on ${day.format(SAVED.rows[0].planned)}. The last column is minutes late.`;
    showBoard(SAVED.rows, STOPS[SAVED.stop]);
  }
}
Object.entries(STOPS).forEach(([id, name]) => $('stop').append(new Option(name, id)));
$('stop').value = '900100003';
$('stop').addEventListener('change', load);
load();
