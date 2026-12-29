#!/usr/bin/env node
/**
 * Reproduzierbare Browser-E2E-Smoke-Suite für Meridian – Antike.
 * Keine externen npm-Abhängigkeiten: nutzt Node fetch + WebSocket + Edge/Chrome CDP.
 *
 * Verwendung:
 *   node tests/ui_e2e_smoke.mjs
 *   node tests/ui_e2e_smoke.mjs --port 8000 --cdp 9232 --json
 */
import {spawn} from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

const EXPECTED_TABS = [
  ['Inland', 'F1'],
  ['Handel', 'F2'],
  ['Militär', 'F3'],
  ['Ausland', 'F4'],
  ['Kultur', 'F5'],
  ['Wissenschaft', 'F6'],
  ['Gesundheit', 'F7'],
]

function parseArgs(argv) {
  const opts = {
    port: Number(process.env.MERIDIAN_PORT || 8000),
    cdp: Number(process.env.MERIDIAN_CDP || 9232),
    json: false,
  }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--json') opts.json = true
    else if (arg === '--port' && argv[i + 1]) opts.port = Number(argv[++i])
    else if (arg === '--cdp' && argv[i + 1]) opts.cdp = Number(argv[++i])
  }
  return opts
}

function findBrowser() {
  const candidates = [
    process.env.MERIDIAN_BROWSER,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
    '/usr/bin/microsoft-edge',
  ].filter(Boolean)
  return candidates.find(candidate => fs.existsSync(candidate)) || null
}

function findPython() {
  const candidates = [
    process.env.MERIDIAN_PYTHON,
    'C:\\Meridian\\.venv\\Scripts\\python.exe',
    path.join(repoRoot, '.venv', 'Scripts', 'python.exe'),
    path.join(repoRoot, '.venv', 'bin', 'python'),
    'python',
  ].filter(Boolean)
  return candidates.find(c => c === 'python' || fs.existsSync(c)) || 'python'
}

async function serverReachable(baseUrl) {
  try {
    const res = await fetch(baseUrl, {signal: AbortSignal.timeout(1500)})
    return res.ok
  } catch {
    return false
  }
}

async function ensureServer(port) {
  const baseUrl = `http://127.0.0.1:${port}/`
  if (await serverReachable(baseUrl)) {
    return {baseUrl, owned: false, stop: async () => {}}
  }
  const py = findPython()
  const proc = spawn(py, ['-m', 'uvicorn', 'app:app', '--host', '127.0.0.1', '--port', String(port)], {
    cwd: repoRoot,
    stdio: 'ignore',
  })
  for (let i = 0; i < 40; i += 1) {
    if (proc.exitCode !== null) {
      throw new Error(`Temporärer Server vorzeitig beendet (Exit ${proc.exitCode})`)
    }
    if (await serverReachable(baseUrl)) {
      return {
        baseUrl,
        owned: true,
        stop: async () => {
          proc.kill()
          await sleep(300)
        },
      }
    }
    await sleep(300)
  }
  proc.kill()
  throw new Error(`Temporärer Server unter ${baseUrl} wurde nicht rechtzeitig erreichbar.`)
}

async function runViewportChecks(send, width, height, checkDetailToggle) {
  await send('Emulation.setDeviceMetricsOverride', {width, height, deviceScaleFactor: 1, mobile: false})
  await sleep(250)

  const evalJson = async expression => {
    const res = await send('Runtime.evaluate', {expression, awaitPromise: true, returnByValue: true})
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.text || 'CDP evaluate error')
    }
    return res.result?.result?.value
  }

  // Topbar & HUD layout check
  const hud = await evalJson(`(() => {
    const header = document.querySelector('header.masthead');
    const councilBtn = document.getElementById('council-button');
    const scienceBtn = document.getElementById('science-button');
    const turnActions = document.querySelector('.turn-actions');
    const items = [
      ['brand', header?.querySelector('.brand')],
      ['treasury', document.getElementById('treasury-button')],
      ['council', councilBtn],
      ['setup', header?.querySelector('.setup')],
    ].filter(([, el]) => el && el.offsetParent !== null).map(([name, el]) => {
      const r = el.getBoundingClientRect();
      return {name, l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom)};
    });
    const overlaps = [];
    for (let i = 0; i < items.length; i += 1) {
      for (let j = i + 1; j < items.length; j += 1) {
        const a = items[i], b = items[j];
        const ix = Math.min(a.r, b.r) - Math.max(a.l, b.l);
        const iy = Math.min(a.b, b.b) - Math.max(a.t, b.t);
        if (ix > 1 && iy > 1) overlaps.push([a.name, b.name, ix, iy]);
      }
    }
    const tRect = document.getElementById('treasury-button')?.getBoundingClientRect();
    return {
      docOverflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
      councilInMasthead: Boolean(header && councilBtn && header.contains(councilBtn)),
      councilVisible: Boolean(councilBtn && councilBtn.getBoundingClientRect().width > 0 && !councilBtn.hidden),
      expandedInitial: councilBtn?.getAttribute('aria-expanded') || null,
      scienceButtonExists: Boolean(scienceBtn),
      councilInTurnActions: Boolean(turnActions?.querySelector('#council-button')),
      scienceInTurnActions: Boolean(turnActions?.querySelector('#science-button')),
      overlaps,
      treasuryPoint: tRect ? {x: Math.round(tRect.left + tRect.width / 2), y: Math.round(tRect.top + tRect.height / 2)} : null,
      cityCount: document.querySelectorAll('#cities .city').length,
      unitSprites: [...document.querySelectorAll('#info img.unit-sprite')].map(img => ({
        alt: img.alt || '',
        complete: img.complete,
        naturalWidth: img.naturalWidth || 0,
      })),
    };
  })()`)

  // Treasury hover tooltip check with neutral move + polling against flicker
  await send('Input.dispatchMouseEvent', {type: 'mouseMoved', x: 8, y: 8, buttons: 0})
  await sleep(120)
  let hover = null
  if (hud.treasuryPoint) {
    await send('Input.dispatchMouseEvent', {type: 'mouseMoved', x: hud.treasuryPoint.x, y: hud.treasuryPoint.y, buttons: 0})
    hover = await evalJson(`(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const tip = document.getElementById('treasury-tip');
      let last = null;
      for (let i = 0; i < 20; i += 1) {
        const s = tip ? getComputedStyle(tip) : null;
        const r = tip ? tip.getBoundingClientRect() : {left: -1, top: -1, right: 99999, bottom: 99999};
        last = {
          visibility: s?.visibility || 'hidden',
          opacity: Number(s?.opacity || 0),
          textLen: (tip?.textContent || '').trim().length,
          inViewport: r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth && r.bottom <= window.innerHeight,
        };
        if (last.visibility === 'visible' && last.opacity >= 0.9 && last.textLen > 0) break;
        await wait(100);
      }
      return last;
    })()`)
  }

  // City menu open/close check
  const cityMenu = await evalJson(`(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const trigger = document.querySelector('#cities .city button.city-menu-trigger, #cities .city button');
    if (!trigger) return {found: false, overflowX: false, buildButtons: 0};
    trigger.click();
    await wait(450);
    const dlg = document.getElementById('city-menu');
    const shell = dlg?.querySelector('.city-menu-shell');
    const overflowX = shell ? shell.scrollWidth > shell.clientWidth + 2 : false;
    const buildButtons = document.querySelectorAll('#city-menu-options button').length;
    const closeBtn = document.getElementById('city-menu-close');
    if (closeBtn && !closeBtn.disabled) closeBtn.click();
    await wait(250);
    return {found: true, overflowX, buildButtons, closedCleanly: !dlg?.open};
  })()`)

  // Advisor council F1-F7, F6 tech tree, detail panel, and focus return check
  const council = await evalJson(`(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const opener = document.getElementById('council-button');
    opener?.click();
    await wait(450);
    const dlg = document.getElementById('science-menu');
    const expandedOpen = opener?.getAttribute('aria-expanded') || null;
    const tabs = [...document.querySelectorAll('#council-tabs button')].map(t => ({
      label: t.querySelector('strong')?.textContent?.trim() || '',
      key: t.querySelector('kbd')?.textContent?.trim() || '',
      title: t.getAttribute('title') || '',
      ariaDisabled: t.getAttribute('aria-disabled'),
      naturalWidth: t.querySelector('img')?.naturalWidth || 0,
    }));
    const gridCols = getComputedStyle(document.getElementById('council-tabs')).gridTemplateColumns.split(' ').length;
    document.getElementById('advisor-5')?.click();
    await wait(450);
    const sciBodyVisible = Boolean(document.getElementById('science-body') && !document.getElementById('science-body').hidden);
    const techCards = [...document.querySelectorAll('#science-body img.tech-art')].map(img => ({
      complete: img.complete,
      naturalWidth: img.naturalWidth || 0,
    }));
    const shell = document.querySelector('#science-menu .science-shell');
    const sciOverflowX = shell ? shell.scrollWidth > shell.clientWidth + 2 : false;
    let detailOpened = null;
    if (${checkDetailToggle ? 'true' : 'false'}) {
      const infoBtn = document.querySelector('#science-body button.tech-info-btn');
      if (infoBtn) {
        const wasExpanded = infoBtn.getAttribute('aria-expanded') === 'true';
        if (wasExpanded) { infoBtn.click(); await wait(200); }
        const freshBtn = document.querySelector('#science-body button.tech-info-btn');
        freshBtn?.click();
        await wait(250);
        detailOpened = Boolean(document.getElementById('science-detail-panel'));
      }
    }
    const closeBtn = document.getElementById('science-close');
    closeBtn?.click();
    await wait(250);
    return {
      opened: Boolean(dlg?.open || expandedOpen === 'true'),
      expandedOpen,
      expandedClosed: opener?.getAttribute('aria-expanded') || null,
      focusedAfterClose: document.activeElement?.id || null,
      tabCount: tabs.length,
      gridCols,
      tabs,
      sciBodyVisible,
      techCardCount: techCards.length,
      brokenTechCards: techCards.filter(c => !c.complete || c.naturalWidth === 0).length,
      sciOverflowX,
      detailOpened,
    };
  })()`)

  return {viewport: `${width}x${height}`, hud, hover, cityMenu, council}
}

function collectFailures(report) {
  const failures = []
  if (report.badResponses.length) failures.push(`HTTP>=400: ${JSON.stringify(report.badResponses)}`)
  if (report.badMimeWebps.length) failures.push(`Bad WebP MIME: ${JSON.stringify(report.badMimeWebps)}`)
  if (report.consoleErrors.length) failures.push(`Console errors: ${JSON.stringify(report.consoleErrors)}`)
  if (report.exceptions.length) failures.push(`Uncaught exceptions: ${JSON.stringify(report.exceptions)}`)

  for (const vp of report.viewports) {
    const tag = vp.viewport
    if (vp.hud.docOverflowX) failures.push(`${tag}: horizontaler Dokument-Überlauf`)
    if (!vp.hud.councilInMasthead || !vp.hud.councilVisible) failures.push(`${tag}: #council-button fehlt in header.masthead`)
    if (vp.hud.expandedInitial !== 'false') failures.push(`${tag}: #council-button aria-expanded initial=${vp.hud.expandedInitial}`)
    if (vp.hud.scienceButtonExists) failures.push(`${tag}: alter #science-button existiert noch`)
    if (vp.hud.councilInTurnActions || vp.hud.scienceInTurnActions) failures.push(`${tag}: Rest-Button in .turn-actions`)
    if (vp.hud.overlaps.length) failures.push(`${tag}: Masthead-Überlappung ${JSON.stringify(vp.hud.overlaps)}`)
    if (vp.hud.cityCount < 1) failures.push(`${tag}: keine Stadt im #cities-Panel`)
    if (vp.hud.unitSprites.some(s => !s.complete || s.naturalWidth === 0)) failures.push(`${tag}: defektes Einheiten-Sprite in #info`)

    if (!vp.hover || vp.hover.visibility !== 'visible' || vp.hover.opacity < 0.9 || vp.hover.textLen === 0 || !vp.hover.inViewport) {
      failures.push(`${tag}: #treasury-tip Hover fehlgeschlagen ${JSON.stringify(vp.hover)}`)
    }

    if (!vp.cityMenu.found || vp.cityMenu.overflowX || vp.cityMenu.buildButtons < 1 || !vp.cityMenu.closedCleanly) {
      failures.push(`${tag}: #city-menu Check fehlgeschlagen ${JSON.stringify(vp.cityMenu)}`)
    }

    const c = vp.council
    if (!c.opened || c.expandedOpen !== 'true' || c.expandedClosed !== 'false') {
      failures.push(`${tag}: Beraterrat aria-expanded Toggle fehlerhaft ${JSON.stringify({opened: c.opened, open: c.expandedOpen, closed: c.expandedClosed})}`)
    }
    if (c.focusedAfterClose !== 'council-button') {
      failures.push(`${tag}: Fokus nach Schließen ist '${c.focusedAfterClose}' statt 'council-button'`)
    }
    if (c.tabCount !== EXPECTED_TABS.length || c.gridCols !== EXPECTED_TABS.length) {
      failures.push(`${tag}: erwartet ${EXPECTED_TABS.length} Tabs/Spalten, erhalten ${c.tabCount}/${c.gridCols}`)
    }
    for (let i = 0; i < EXPECTED_TABS.length; i += 1) {
      const [label, key] = EXPECTED_TABS[i]
      const tab = c.tabs[i]
      if (!tab || tab.label !== label || tab.key !== key || tab.title !== `${label} (${key})` || tab.naturalWidth <= 0) {
        failures.push(`${tag}: Tab ${i} fehlerhaft ${JSON.stringify(tab)}`)
      }
    }
    if (!c.sciBodyVisible || c.techCardCount < 9 || c.brokenTechCards > 0 || c.sciOverflowX) {
      failures.push(`${tag}: F6 Techbaum fehlerhaft ${JSON.stringify({sciBodyVisible: c.sciBodyVisible, techCardCount: c.techCardCount, brokenTechCards: c.brokenTechCards, sciOverflowX: c.sciOverflowX})}`)
    }
    if (c.detailOpened === false) {
      failures.push(`${tag}: #science-detail-panel wurde per i-Button nicht geöffnet`)
    }
  }
  return failures
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  const browser = findBrowser()
  if (!browser) {
    console.error('Kein Chromium/Edge-Browser gefunden (setze MERIDIAN_BROWSER).')
    process.exit(2)
  }

  const server = await ensureServer(opts.port)
  const profile = path.join(os.tmpdir(), `meridian_e2e_${Date.now()}`)
  fs.mkdirSync(profile, {recursive: true})
  const proc = spawn(browser, [
    '--headless=new',
    `--remote-debugging-port=${opts.cdp}`,
    `--user-data-dir=${profile}`,
    '--window-size=1440,900',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    '--disable-extensions',
    server.baseUrl,
  ], {stdio: 'ignore'})

  let ws = null
  try {
    let target = null
    for (let i = 0; i < 40 && !target; i += 1) {
      await sleep(400)
      try {
        const list = await (await fetch(`http://127.0.0.1:${opts.cdp}/json`)).json()
        target = list.find(t => t.type === 'page' && t.url.includes(`127.0.0.1:${opts.port}`))
      } catch {}
    }
    if (!target) throw new Error('CDP-Zielseite nicht gefunden.')

    ws = new WebSocket(target.webSocketDebuggerUrl)
    let id = 0
    const pending = new Map()
    const badResponses = []
    const badMimeWebps = []
    const consoleErrors = []
    const exceptions = []
    let webpCount = 0

    const send = (method, params = {}) => new Promise(resolve => {
      id += 1
      pending.set(id, resolve)
      ws.send(JSON.stringify({id, method, params}))
    })

    ws.addEventListener('message', event => {
      const msg = JSON.parse(event.data)
      if (msg.id && pending.has(msg.id)) {
        pending.get(msg.id)(msg)
        pending.delete(msg.id)
        return
      }
      if (msg.method === 'Network.responseReceived') {
        const {url, status, mimeType} = msg.params.response
        if (url.startsWith(server.baseUrl) && !url.endsWith('/favicon.ico')) {
          if (status >= 400) badResponses.push({url, status, mimeType})
          if (url.toLowerCase().includes('.webp')) {
            webpCount += 1
            if (status === 200 && mimeType !== 'image/webp') badMimeWebps.push({url, mimeType})
          }
        }
      } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        consoleErrors.push(msg.params.args.map(a => a.value ?? a.description ?? '').join(' '))
      } else if (msg.method === 'Runtime.exceptionThrown') {
        exceptions.push(msg.params.exceptionDetails?.text || 'exception')
      }
    })

    await new Promise(resolve => ws.addEventListener('open', resolve))
    await send('Network.enable')
    await send('Runtime.enable')
    await send('Page.enable')
    await send('Page.reload', {ignoreCache: true})
    await sleep(1800)

    // Start new game and unlock Round 1 mandatory modals
    await send('Runtime.evaluate', {
      awaitPromise: true,
      expression: `(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms));
        const $ = id => document.getElementById(id);
        if ($('start-human') && !$('start-screen')?.hidden) $('start-human').click();
        for (let i = 0; i < 80; i += 1) {
          if ($('game-shell') && !$('game-shell').hidden && $('treasury-button') && !$('treasury-button').disabled && ($('cities')?.children.length || 0) > 0) break;
          await wait(300);
        }
        if ($('city-menu')?.open) {
          const b = $('city-menu-options')?.querySelector('button:not(:disabled)');
          if (b) { b.click(); await wait(500); }
          const c = $('city-menu-close');
          if (c && !c.disabled) { c.click(); await wait(350); }
        }
        if ($('science-menu')?.open) {
          const t = $('science-body')?.querySelector('button.tech-card-main:not(:disabled)');
          if (t) { t.click(); await wait(600); }
          const c = $('science-close');
          if (c && !c.hidden && $('science-menu')?.open) { c.click(); await wait(350); }
        }
      })()`,
    })

    const viewports = [
      await runViewportChecks(send, 1440, 900, true),
      await runViewportChecks(send, 1366, 768, true),
    ]

    const report = {
      baseUrl: server.baseUrl,
      serverOwned: server.owned,
      webpCount,
      badResponses,
      badMimeWebps,
      consoleErrors,
      exceptions,
      viewports,
    }
    const failures = collectFailures(report)

    if (opts.json) {
      console.log(JSON.stringify({ok: failures.length === 0, failures, report}, null, 2))
    } else if (failures.length === 0) {
      console.log(`PASS ui_e2e_smoke (${viewports.map(v => v.viewport).join(', ')}) · ${webpCount} WebP-Antworten · 0 Asset-404 · 0 Console-Errors`)
    } else {
      console.error('FAIL ui_e2e_smoke:')
      for (const f of failures) console.error('  -', f)
    }
    process.exitCode = failures.length === 0 ? 0 : 1
  } finally {
    try { ws?.close() } catch {}
    try { proc.kill() } catch {}
    await server.stop()
    await sleep(300)
    try { fs.rmSync(profile, {recursive: true, force: true}) } catch {}
  }
}

main().catch(err => {
  console.error('ERROR ui_e2e_smoke:', err.message)
  process.exit(1)
})
