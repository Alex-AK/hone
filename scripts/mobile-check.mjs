// Opens every page of a running dev server at phone width and fails if any of them
// scrolls sideways or has a text field iOS will zoom into. Layout is the one thing
// the test suite cannot see, because jsdom does no layout.
//
//   pnpm dev                 in one terminal
//   pnpm check:mobile        in another
//
// Every problem and handbook page is visited, so revealing solutions and starting
// workouts first (in a scratch HONE_DATA_DIR) covers the states a fresh database
// never shows. Needs Chrome; set CHROME to its binary if it is not in /Applications.
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const WEB = process.env.WEB_URL ?? 'http://localhost:5173';
const API = process.env.API_URL ?? 'http://localhost:3001/api';
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9333;
// The narrowest phone still sold in numbers, and the 360px most Android phones report.
const WIDTHS = [375, 360];

const get = async (path) => {
  const response = await fetch(API + path).catch(() => null);
  if (!response?.ok) {
    console.error(`Could not reach ${API}${path}. Start the app with \`pnpm dev\` first.`);
    process.exit(2);
  }
  return response.json();
};

const [problems, handbook, workouts, modules, paths] = await Promise.all(
  ['/problems', '/handbook', '/workouts', '/modules', '/paths'].map(get)
);
const routes = [
  '/',
  '/session',
  '/practice',
  '/progress',
  '/library/problems',
  '/library/workouts',
  '/library/modules',
  '/library/essentials',
  '/cards',
  '/handbook',
  '/about',
  '/how-it-teaches',
  ...problems.map((p) => `/problems/${p.slug}`),
  ...handbook.flatMap((s) => s.pages.map((p) => `/handbook/${p.section}/${p.slug}`)),
  ...workouts.map((w) => `/workouts/${w.slug}`),
  ...modules.map((m) => `/modules/${m.slug}`),
  ...paths.map((p) => `/essentials/${p.slug}`),
];

const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${mkdtempSync(join(tmpdir(), 'hone-mobile-'))}`,
    '--no-first-run',
    '--hide-scrollbars',
    'about:blank',
  ],
  { stdio: 'ignore' }
);
chrome.on('error', () => {
  console.error(`Could not start Chrome at ${CHROME}. Set CHROME to its binary.`);
  process.exit(2);
});

let target;
for (let i = 0; i < 50 && !target; i++) {
  await new Promise((resolve) => setTimeout(resolve, 200));
  const list = await fetch(`http://127.0.0.1:${PORT}/json`)
    .then((r) => r.json())
    .catch(() => []);
  target = list.find((t) => t.type === 'page');
}
if (!target) {
  console.error('Chrome started but never offered a page to drive.');
  chrome.kill();
  process.exit(2);
}

const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve) => socket.addEventListener('open', resolve));
let nextId = 0;
const pending = new Map();
socket.addEventListener('message', (event) => {
  const message = JSON.parse(event.data);
  pending.get(message.id)?.(message);
  pending.delete(message.id);
});
const send = (method, params = {}) =>
  new Promise((resolve) => {
    const id = ++nextId;
    pending.set(id, resolve);
    socket.send(JSON.stringify({ id, method, params }));
  });

// Runs in the page. Reports the outermost element past the right edge that no
// scrolling ancestor contains, and every text field under 16px.
const probe = `(() => {
  const width = document.documentElement.clientWidth;
  const describe = (el) =>
    el.tagName.toLowerCase() +
    (typeof el.className === 'string' && el.className ? '.' + el.className.split(' ').slice(0, 4).join('.') : '') +
    ' "' + (el.textContent || '').trim().slice(0, 30).replace(/\\s+/g, ' ') + '"';
  const contained = (el) => {
    for (let a = el.parentElement; a && a !== document.body; a = a.parentElement)
      if (getComputedStyle(a).overflowX !== 'visible') return true;
    return false;
  };
  const wide = [];
  for (const el of document.body.querySelectorAll('*')) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.right <= width + 1 || contained(el)) continue;
    if (wide.some((w) => w.contains(el))) continue;
    wide.push(el);
  }
  const small = [...document.querySelectorAll('input, select, textarea, [contenteditable="true"]')]
    .filter((el) => !['checkbox', 'radio', 'range', 'hidden'].includes(el.type))
    .filter((el) => parseFloat(getComputedStyle(el).fontSize) < 16);
  const problems = [
    ...(document.documentElement.scrollWidth > width
      ? ['page is ' + document.documentElement.scrollWidth + 'px wide']
      : []),
    ...wide.slice(0, 3).map((el) => 'too wide: ' + describe(el)),
    ...small.map((el) => 'zooms on focus (' + getComputedStyle(el).fontSize + '): ' + describe(el)),
  ];
  return problems;
})()`;

await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
await send('Page.enable');

const failures = [];
for (const width of WIDTHS) {
  await send('Emulation.setDeviceMetricsOverride', {
    width,
    height: 812,
    deviceScaleFactor: 2,
    mobile: true,
  });
  for (const route of routes) {
    await send('Page.navigate', { url: WEB + route });
    await new Promise((resolve) => setTimeout(resolve, 900));
    const result = await send('Runtime.evaluate', { expression: probe, returnByValue: true });
    const found = result.result.result.value ?? ['probe failed'];
    if (found.length > 0) failures.push({ route: `${route} @${width}px`, found });
  }
}

socket.close();
chrome.kill();

for (const { route, found } of failures) console.log(`${route}\n  ${found.join('\n  ')}`);
console.log(
  `${routes.length} pages at ${WIDTHS.join(' and ')}px: ` +
    (failures.length === 0 ? 'none scroll sideways or zoom.' : `${failures.length} failed.`)
);
process.exit(failures.length === 0 ? 0 : 1);
