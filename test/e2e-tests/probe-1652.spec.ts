// SPDX-FileCopyrightText: Harsh Bhanushali <bhanushaliharsh434@gmail.com>
// SPDX-License-Identifier: MIT

// Scratch probe for issue 1652. It only logs what happens, it does not assert anything.
import { execFile } from 'node:child_process';
import path from 'node:path';

import { expect, test, KandoApp, TEST_TCP_PORT } from './fixtures';
import { releaseDeferredTurboMode } from './interaction-menus';
import type { MenuV2 } from '../../src/common/settings-schemata';

const look = { icon: 'home', iconTheme: 'material-symbols-rounded' };
const send = (message: string) => ({
  type: 'send-tcp-message' as const,
  host: '127.0.0.1',
  port: TEST_TCP_PORT,
  message: `${message};`,
});
const close = { type: 'close-menu' as const };
const hotkey = (keys: string) => ({ type: 'simulate-hotkey' as const, hotkey: keys });

const children: MenuV2['root']['children'] = [
  {
    type: 'button',
    name: 'First',
    ...look,
    angle: 0,
    selectWorkflow: { actions: [send('first'), close] },
  },
  {
    type: 'button',
    name: 'Workspace',
    ...look,
    angle: 90,
    selectWorkflow: {
      actions: [send('workspace'), hotkey('ControlLeft+MetaLeft+ArrowRight'), close],
    },
  },
  {
    type: 'button',
    name: 'Digit',
    ...look,
    angle: 180,
    selectWorkflow: { actions: [send('digit'), hotkey('ControlLeft+Digit1'), close] },
  },
  {
    type: 'button',
    name: 'Macro',
    ...look,
    angle: 270,
    selectWorkflow: {
      actions: [
        send('macro'),
        {
          type: 'execute-macro',
          macro: [
            { type: 'keyDown', key: 'ControlLeft', delay: 10 },
            { type: 'keyDown', key: 'ArrowRight', delay: 10 },
            { type: 'keyUp', key: 'ControlLeft', delay: 500 },
            { type: 'keyUp', key: 'ArrowRight', delay: 100 },
          ],
        },
        close,
      ],
    },
  },
];

const menu = (name: string, extra: Partial<MenuV2>): MenuV2 => ({
  root: { type: 'root', name, ...look, children },
  ...extra,
});

const menus: MenuV2[] = [
  menu('Probe Pointer', { shortcut: 'Control+Space', useFixedPosition: false }),
  menu('Probe Center', {}),
  menu('Probe Hover', { hoverMode: true }),
];

const startLog = (kando: KandoApp) =>
  kando.menuWindow.evaluate(() => {
    const target = window as unknown as { probe: string[]; probing: boolean };
    target.probe = [];
    if (target.probing) {
      return;
    }
    target.probing = true;
    for (const type of ['keydown', 'keyup', 'pointermove']) {
      window.addEventListener(
        type,
        (event) => {
          const key = event as KeyboardEvent;
          const mouse = event as MouseEvent;
          const what = type === 'pointermove' ? `${mouse.clientX},${mouse.clientY}` : key.key;
          const hidden = document.getElementById('kando-menu').classList.contains('hidden');
          target.probe.push(
            `${Math.round(performance.now())} ${type} ${what} ctrl=${key.ctrlKey} meta=${key.metaKey} trusted=${event.isTrusted} hidden=${hidden}`
          );
        },
        true
      );
    }
  });

const report = async (kando: KandoApp, name: string, verbose: boolean) => {
  await kando.menuWindow.waitForTimeout(1200);
  const messages = kando.sideEffects.tcpMessages.join('');
  const log = await kando.menuWindow.evaluate(
    () => (window as unknown as { probe: string[] }).probe
  );
  console.log(`RESULT ${process.platform} | ${name} | ${messages}`);
  console.log(
    `KEYS   ${log.filter((line) => line.includes(' key')).length} key events, ${log.filter((line) => line.includes(' key') && line.includes('hidden=false')).length} while the menu was open`
  );
  if (verbose) {
    console.log(log.join('\n'));
  }
  kando.sideEffects.tcpMessages.length = 0;
};

const run = (command: string, arguments_: string[]) =>
  new Promise<string>((resolve, reject) => {
    execFile(command, arguments_, (error, stdout, stderr) =>
      error ? reject(new Error(`${error.message}\n${stdout}\n${stderr}`)) : resolve(stdout)
    );
  });

const moves = (count: number, dx: number) =>
  Array.from({ length: count }, () => [
    'mousemove_relative',
    '--',
    String(dx),
    '0',
    'sleep',
    '0.008',
  ]).flat();

const flick = (mode: string) =>
  process.platform === 'win32'
    ? run('powershell', [
        '-NoProfile',
        '-ExecutionPolicy',
        'Bypass',
        '-File',
        path.join(__dirname, 'probe-1652.ps1'),
        '-Mode',
        mode,
      ])
    : run('xdotool', [
        ...['mousemove', '200', '380', 'sleep', '0.3'],
        ...['keydown', 'ctrl', 'keydown', 'space', 'sleep', '0.8'],
        ...moves(12, 25),
        ...['keyup', 'space', 'keyup', 'ctrl'],
        ...moves(20, 25),
      ]);

test.use({ seed: { menus, config: { showIntroductionDialog: false } } });
test.setTimeout(480_000);

for (const mode of process.platform === 'win32' ? ['relative', 'absolute'] : ['relative']) {
  test(`A real gesture with real input, default settings, ${mode}`, async ({ kando }) => {
    for (let attempt = 1; attempt <= 20; attempt++) {
      await startLog(kando);
      const driver = await flick(mode);
      await report(kando, `A gesture ${mode} attempt ${attempt}`, attempt <= 3);
      if (attempt <= 3) {
        console.log(`DRIVER ${driver.trim()}`);
      }
    }
  });
}

test('B click on an item which simulates Ctrl+1', async ({ kando }) => {
  for (let attempt = 1; attempt <= 40; attempt++) {
    await kando.openMenu('Probe Center');
    await startLog(kando);
    await kando.selectItem([2]);
    await report(kando, `B ctrl+1 attempt ${attempt}`, attempt === 1);
  }
});

const measure = async (kando: KandoApp, name: string) => {
  const container = kando.menuWindow.locator('#kando-menu');
  const center = async (selector: string) => {
    const box = await container
      .locator(`${selector} > .icon-layer > .icon-container`)
      .boundingBox();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  return {
    container,
    start: await center('.type-root'),
    end: await center(`.type-button[data-name="${name}"]`),
  };
};

test.describe('hover', () => {
  test.use({
    seed: {
      menus,
      config: {
        showIntroductionDialog: false,
        maxSelectionRadius: 400,
        gestureMinStrokeLength: 0,
      },
    },
  });

  test('C hover mode without any further movement', async ({ kando }) => {
  for (let attempt = 1; attempt <= 10; attempt++) {
    await kando.openMenu('Probe Hover');
    await startLog(kando);
    await releaseDeferredTurboMode(kando);
    const { container, start, end } = await measure(kando, 'Workspace');
    await container.dispatchEvent('pointermove', { clientX: start.x, clientY: start.y });
    await container.dispatchEvent('pointermove', { clientX: start.x, clientY: start.y });
    for (let step = 1; step <= 10; step++) {
      await container.dispatchEvent('pointermove', {
        clientX: start.x + ((end.x - start.x) * step) / 10,
        clientY: start.y,
      });
      await kando.menuWindow.waitForTimeout(20);
    }
    await report(kando, `C hover attempt ${attempt}`, attempt === 1);
  }
  });
});

test('D turbo mode with dispatched movement while a macro holds Ctrl', async ({ kando }) => {
  for (let attempt = 1; attempt <= 10; attempt++) {
    await kando.openMenu('Probe Center');
    await startLog(kando);
    await releaseDeferredTurboMode(kando);
    const { container, start, end } = await measure(kando, 'Macro');
    await container.dispatchEvent('pointermove', { clientX: 1, clientY: 1 });
    await container.dispatchEvent('pointermove', { clientX: 2, clientY: 2 });
    await kando.menuWindow.keyboard.down('Control');
    for (let step = 1; step <= 8; step++) {
      await container.dispatchEvent('pointermove', {
        clientX: start.x + ((end.x - start.x) * step) / 8,
        clientY: start.y,
        ctrlKey: true,
      });
      await kando.menuWindow.waitForTimeout(20);
    }
    await kando.menuWindow.keyboard.up('Control');
    await expect.poll(() => kando.sideEffects.tcpMessages.join('')).toContain('macro');
    for (let step = 1; step <= 8; step++) {
      await kando.menuWindow.waitForTimeout(20);
      await container.dispatchEvent('pointermove', {
        clientX: end.x - step * 5,
        clientY: end.y,
        ctrlKey: true,
      });
    }
    await report(kando, `D macro attempt ${attempt}`, attempt === 1);
  }
});
