#!/usr/bin/env node
/**
 * Reproduzierbare Browser-E2E-Smoke-Suite für Meridian – Antike.
 * Keine externen npm-Abhängigkeiten: nutzt Node fetch + WebSocket + Edge/Chrome CDP.
 *
 * Isoliert sich auf einem eigenen temporären Uvicorn-Port (Standard: 8019) mit
 * temporärer SQLite-Datenbank (saves/antike.db bleibt unberührt) und beendet
 * Server- sowie Browser-Prozesse beim Beenden zuverlässig.
 *
 * Verwendung:
 *   node tests/ui_e2e_smoke.mjs
 *   node tests/ui_e2e_smoke.mjs --port 8019 --cdp 9232 --json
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
    port: Number(process.env.MERIDIAN_E2E_PORT || 8019),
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

function killTree(proc) {
  if (!proc || proc.killed || proc.exitCode !== null) return
  try {
    if (process.platform === 'win32' && proc.pid) {
      spawn('taskkill', ['/PID', String(proc.pid), '/T', '/F'], {stdio: 'ignore'})
    } else {
      proc.kill('SIGTERM')
    }
  } catch {}
}

async function serverReachable(baseUrl) {
  try {
    const res = await fetch(baseUrl, {signal: AbortSignal.timeout(1500)})
    return res.ok
  } catch {
    return false
  }
}

async function startIsolatedServer(port, dbPath) {
  const baseUrl = `http://127.0.0.1:${port}/`
  const py = findPython()
  const bootstrap = `
from pathlib import Path
import uvicorn
import app
from engine.game import new_hex, legal, spawn
from rules.catalog import base_terrain

app.DB = Path(${JSON.stringify(dbPath)})
w = new_hex(19, difficulty="serf", culture=True)
w["round"] = 18
civ = w["civs"]["A"]
civ.setdefault("deficit_rounds", 0)
civ.setdefault("bankruptcy_level", 0)
civ["gold"] = 35
civ["science"] = 12
civ["goal"] = "Optik"
if "Bogen" not in civ["tech"]:
    civ["tech"].append("Bogen")
if "Archiv" not in civ["tech"]:
    civ["tech"].append("Archiv")

# Add two deterministic own cities for Egypt (A) to verify 3+ city HUD & cycling.
width = int(w["grid"]["width"])
city_positions = [c["p"] for c in w["cities"].values()]
extra_names = ["Theben", "Alexandria"]
used = set(city_positions)
candidates = []
for p, t in enumerate(w["tiles"]):
    terrain = base_terrain(t) if isinstance(t, (list, tuple)) else t
    if terrain in ("Aue", "Wald", "Fluss", "Wüste") and p not in used:
        if all(abs((p % width) - (u % width)) + abs((p // width) - (u // width)) >= 3 for u in used):
            candidates.append(p)
            used.add(p)
            if len(candidates) == len(extra_names):
                break
for idx, (name, pos) in enumerate(zip(extra_names, candidates)):
    w["cities"][str(pos)] = {
        "c": "A",
        "p": pos,
        "name": name,
        "hp": 14,
        "pop": 2 + idx,
        "food": 4,
        "work": 3,
        "build": None if idx == 0 else "Markt",
        "buildings": ["Brunnen"] if idx == 0 else [],
        "wonders": [],
    }
w["active"] = "A"
app.save("e2e-multicity", 0, "human", w, {})
battle = new_hex(19, human_player="E", culture=True)
battle.update(player="E", active="E", wars=["BE"], units={})
battle["civs"]["E"]["goal"] = "Archiv"
for city in battle["cities"].values():
    city["build"] = "Wache"
spawn(battle, "E", 48, "Holkan")
battle["cities"]["31"].update(hp=3, pop=5)
app.save("e2e-battle", 0, "human", battle, {})
from engine.game import finish
loss = new_hex(19, human_player="E", culture=True)
loss.update(player="E", active="D", round=17)
loss["civs"]["D"].update(tech=["Bogen","Archiv","Optik","Gilde"], goal="Signal", science=85)
finish(loss, "D")
app.save("e2e-loss", 0, "human", loss, {})
uvicorn.run(app.app, host="127.0.0.1", port=${port}, log_level="warning")
`
  let stderrBuf = ''
  const proc = spawn(py, ['-c', bootstrap], {cwd: repoRoot, stdio: ['ignore', 'ignore', 'pipe']})
  proc.stderr.on('data', chunk => { stderrBuf = (stderrBuf + chunk).slice(-1200) })
  for (let i = 0; i < 60; i += 1) {
    if (proc.exitCode !== null) {
      throw new Error(`Isolierter E2E-Server vorzeitig beendet (Exit ${proc.exitCode}): ${stderrBuf.trim()}`)
    }
    if (await serverReachable(baseUrl)) {
      return {
        baseUrl,
        stop: async () => {
          killTree(proc)
          await sleep(400)
        },
      }
    }
    await sleep(300)
  }
  killTree(proc)
  throw new Error(`Isolierter E2E-Server unter ${baseUrl} wurde nicht rechtzeitig erreichbar.`)
}

async function dispatchKey(send, key, code, vkCode) {
  await send('Input.dispatchKeyEvent', {
    type: 'rawKeyDown',
    key,
    code,
    windowsVirtualKeyCode: vkCode,
    nativeVirtualKeyCode: vkCode,
  })
  await sleep(60)
  await send('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key,
    code,
    windowsVirtualKeyCode: vkCode,
    nativeVirtualKeyCode: vkCode,
  })
  await sleep(180)
}

async function runViewportChecks(send, width, height, {expectMultiCity = false, checkKeyboard = false} = {}) {
  await send('Emulation.setDeviceMetricsOverride', {width, height, deviceScaleFactor: 1, mobile: false})
  await sleep(250)

  const evalJson = async expression => {
    const res = await send('Runtime.evaluate', {expression, awaitPromise: true, returnByValue: true})
    if (res.exceptionDetails) throw new Error(res.exceptionDetails.text || 'CDP evaluate error')
    return res.result?.result?.value
  }

  // Native dialog close events can arrive several frames later on software WebGL.
  const waitForCouncilClose = () => evalJson(`(async () => {
    for (let i=0; i<60 && document.getElementById('council-button')?.getAttribute('aria-expanded') !== 'false'; i++) {
      await new Promise(resolve=>setTimeout(resolve,80))
    }
    return true
  })()`)
  await waitForCouncilClose()
  // Topbar, cities panel & HUD check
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
    const mRect = document.querySelector('#map canvas')?.getBoundingClientRect();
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
      mapPoint: mRect ? {x: Math.round(mRect.left + mRect.width / 2), y: Math.round(mRect.top + mRect.height / 2)} : null,
      cityCount: document.querySelectorAll('#cities .city').length,
      cityNames: [...document.querySelectorAll('#cities .city strong')].map(el => el.textContent.trim()),
      msgLive: document.getElementById('msg')?.getAttribute('aria-live') || null,
      unitSprites: [...document.querySelectorAll('#info img.unit-sprite')].map(img => ({
        alt: img.alt || '',
        complete: img.complete,
        naturalWidth: img.naturalWidth || 0,
      })),
    };
  })()`)

  // Treasury hover tooltip check (neutral move + polling against flicker)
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

  // Map canvas hover tooltip check (only assert output text exists or canvas is interactive)
  let mapHoverText = ''
  if (hud.mapPoint) {
    await send('Input.dispatchMouseEvent', {type: 'mouseMoved', x: hud.mapPoint.x, y: hud.mapPoint.y, buttons: 0})
    await sleep(250)
    mapHoverText = await evalJson(`(document.querySelector('#map output')?.textContent || '').trim()`)
  }

  // City menu open, scroll-free build choice visibility + 1-click live switch, cycle next/prev when multi-city, and close check
  const cityMenu = await evalJson(`(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const trigger = document.querySelector('#cities .city button.city-menu-trigger, #cities .city button');
    if (!trigger) return {found: false, overflowX: false, buildButtons: 0, visibleWithoutScroll: 0, switchedLive: false, visited: []};
    trigger.click();
    await wait(450);
    const dlg = document.getElementById('city-menu');
    const shell = dlg?.querySelector('.city-menu-shell');
    const overflowX = shell ? shell.scrollWidth > shell.clientWidth + 2 : false;
    const shellRect = shell?.getBoundingClientRect() || {top: 0, bottom: window.innerHeight};
    const buttons = [...document.querySelectorAll('#city-menu-options button.city-chip-btn')];
    const buildButtons = buttons.length;
    const visibleButtons = buttons.filter(btn => {
      const r = btn.getBoundingClientRect();
      return r.width > 0 && r.height > 0 &&
        r.top >= Math.max(0, shellRect.top - 2) &&
        r.bottom <= Math.min(window.innerHeight + 2, shellRect.bottom + 2);
    });
    const visibleWithoutScroll = visibleButtons.length;
    const scrollTopBefore = shell?.scrollTop || 0;
    // Regression check: global #msg 409 unit-queue error must never leak into #city-menu while switching filter tabs.
    const msgEl = document.getElementById('msg');
    const savedMsgText = msgEl?.textContent || '';
    const savedMsgErr = Boolean(msgEl?.classList.contains('is-error'));
    if (msgEl) { msgEl.textContent = 'HTTP 409: MOVE unit A1 to 17 (ROUND_CYCLE)'; msgEl.classList.add('is-error'); }
    let leaked409 = false;
    for (const label of ['Einheiten', 'Gebäude', 'Verfügbar']) {
      const fBtn = [...document.querySelectorAll('#catalog-filter button')].find(b => b.textContent.trim() === label);
      if (fBtn) {
        fBtn.click();
        await wait(60);
        if (/409|ROUND_CYCLE/.test(document.getElementById('city-pages')?.textContent || '')) leaked409 = true;
      }
    }
    if (msgEl) { msgEl.textContent = savedMsgText; msgEl.classList.toggle('is-error', savedMsgErr); }
    let switchedLive = false;
    let switchInfo = null;
    if (visibleButtons.length > 0) {
      const activeEl = document.getElementById('city-menu-active');
      const beforeText = (activeEl?.textContent || '').trim();
      const targetBtn = visibleButtons.find(b => {
        const name = (b.querySelector('.city-chip-name')?.textContent || '').replace(/^[^A-Za-zÄÖÜäöüß]+/, '').trim();
        return name && !beforeText.includes(name);
      }) || visibleButtons[0];
      const clickedName = (targetBtn.querySelector('.city-chip-name')?.textContent || '').replace(/^[^A-Za-zÄÖÜäöüß]+/, '').replace(/★/g, '').trim();
      // Click inner child element (meta text) to prove full-surface card button delegation.
      const childTarget = targetBtn.querySelector('.city-chip-meta') || targetBtn;
      childTarget.dispatchEvent(new MouseEvent('click', {bubbles: true, cancelable: true}));
      let afterText = beforeText;
      for (let i = 0; i < 20; i += 1) {
        await wait(120);
        afterText = (document.getElementById('city-menu-active')?.textContent || '').trim();
        if (afterText !== beforeText && clickedName && afterText.includes(clickedName)) break;
      }
      const turnsText = (document.querySelector('#city-menu-active .city-active-turns')?.textContent || '').trim();
      const hasTurns = /^(\\d+R|fertig|∞)$/.test(turnsText);
      switchedLive = Boolean(clickedName && afterText.includes(clickedName) && hasTurns);
      switchInfo = {clickedName, beforeText, afterText, turnsText, hasTurns, scrollTopBefore};
    }
    // Verify locked build cards are strictly disabled with aria-disabled="true"
    const lockedCards = [...document.querySelectorAll('#city-menu-options button.city-quick-chip.is-locked')];
    const lockedAllDisabled = lockedCards.every(b => b.disabled && b.getAttribute('aria-disabled') === 'true');
    // Verify scroll overflow cues when "Alle" tab has overflow
    const allTab = [...document.querySelectorAll('#catalog-filter button')].find(b => b.textContent.trim() === 'Alle');
    if (allTab) { allTab.click(); await wait(120); }
    const optList = document.getElementById('city-menu-options');
    const cueDown = document.getElementById('city-options-scroll-down');
    const cueUp = document.getElementById('city-options-scroll-up');
    const hasListOverflow = Boolean(optList && optList.scrollHeight > optList.clientHeight + 2);
    let cueCheck = {hasListOverflow, downVisible: Boolean(cueDown && !cueDown.hidden), scrolledDown: true, upVisibleAfterScroll: true};
    if (hasListOverflow && cueDown && !cueDown.hidden) {
      cueDown.click();
      for (let i = 0; i < 75; i += 1) {
        await wait(80);
        if (optList.scrollTop > 2 && cueUp && !cueUp.hidden) break;
      }
      cueCheck.scrolledDown = optList.scrollTop > 0;
      cueCheck.upVisibleAfterScroll = Boolean(cueUp && !cueUp.hidden);
    }
    const availTab = [...document.querySelectorAll('#catalog-filter button')].find(b => b.textContent.trim() === 'Verfügbar');
    if (availTab) { availTab.click(); await wait(80); }
    const visited = [];
    const readTitle = () => document.getElementById('city-menu-title')?.textContent?.trim() || '';
    visited.push(readTitle());
    if (${expectMultiCity ? 'true' : 'false'}) {
      const nextBtn = document.getElementById('city-next');
      for (let i = 0; i < 2; i += 1) {
        if (nextBtn && !nextBtn.disabled) { nextBtn.click(); await wait(300); visited.push(readTitle()); }
      }
      const prevBtn = document.getElementById('city-prev');
      if (prevBtn && !prevBtn.disabled) { prevBtn.click(); await wait(300); }
      const backTitle = readTitle();
      if (backTitle !== visited[1]) {
        return {found: true, overflowX, buildButtons, visibleWithoutScroll, leaked409, lockedAllDisabled, cueCheck, switchedLive, switchInfo, visited, prevMismatch: [backTitle, visited[1]], closedCleanly: false};
      }
    }
    const closeBtn = document.getElementById('city-menu-close');
    if (closeBtn && !closeBtn.disabled) closeBtn.click();
    await wait(250);
    return {found: true, overflowX, buildButtons, visibleWithoutScroll, leaked409, lockedAllDisabled, cueCheck, switchedLive, switchInfo, visited, closedCleanly: !dlg?.open};
  })()`)

  // Keyboard navigation check for F1-F7, ArrowRight/Left, Home/End, i-detail focus return, and Escape
  let keyboard = null
  if (checkKeyboard) {
    await evalJson(`document.getElementById('council-button')?.blur(); document.body.focus?.();`)
    await sleep(100)
    await dispatchKey(send, 'F1', 'F1', 112)
    const afterF1 = await evalJson(`({open: Boolean(document.getElementById('science-menu')?.open), expanded: document.getElementById('council-button')?.getAttribute('aria-expanded'), activeId: document.activeElement?.id || null})`)
    await dispatchKey(send, 'ArrowRight', 'ArrowRight', 39)
    const afterRight = await evalJson(`document.activeElement?.id || null`)
    await dispatchKey(send, 'ArrowLeft', 'ArrowLeft', 37)
    const afterLeft = await evalJson(`document.activeElement?.id || null`)
    await dispatchKey(send, 'End', 'End', 35)
    const afterEnd = await evalJson(`document.activeElement?.id || null`)
    await dispatchKey(send, 'Home', 'Home', 36)
    const afterHome = await evalJson(`document.activeElement?.id || null`)
    await dispatchKey(send, 'F6', 'F6', 117)
    const afterF6 = await evalJson(`({activeId: document.activeElement?.id || null, sciVisible: !document.getElementById('science-body')?.hidden})`)
    // Test i-button open & close focus restoration
    const detailFocus = await evalJson(`(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const infoBtn = document.querySelector('#science-body .tech-card[data-tech="Optik"] .tech-info-btn, #science-body button.tech-info-btn');
      if (!infoBtn) return {found: false};
      const techName = infoBtn.closest('.tech-card')?.dataset?.tech || '';
      if (infoBtn.getAttribute('aria-expanded') === 'true') { infoBtn.click(); await wait(200); }
      const fresh = document.querySelector('#science-body .tech-card[data-tech="' + techName + '"] .tech-info-btn');
      fresh?.click();
      await wait(250);
      const opened = Boolean(document.getElementById('science-detail-panel'));
      const closeDetail = document.querySelector('#science-detail-panel .science-detail-close');
      closeDetail?.click();
      await wait(200);
      return {
        found: true,
        techName,
        opened,
        restoredToTech: document.activeElement?.closest?.('.tech-card')?.dataset?.tech || null,
        restoredIsInfoBtn: Boolean(document.activeElement?.classList?.contains('tech-info-btn')),
      };
    })()`)
    await dispatchKey(send, 'F7', 'F7', 118)
    const afterF7 = await evalJson(`document.activeElement?.id || null`)
    await dispatchKey(send, 'Escape', 'Escape', 27)
    await waitForCouncilClose()
    const afterEsc = await evalJson(`({open: Boolean(document.getElementById('science-menu')?.open), expanded: document.getElementById('council-button')?.getAttribute('aria-expanded'), activeId: document.activeElement?.id || null})`)
    keyboard = {afterF1, afterRight, afterLeft, afterEnd, afterHome, afterF6, detailFocus, afterF7, afterEsc}
  }

  // Council visual/image/overflow check
  if (process.env.MERIDIAN_WEBGL && !await evalJson("Boolean(document.querySelector('.world-frame[data-renderer=webgl]'))")) {
    throw new Error('WebGL-Karte fehlt')
  }
  const council = await evalJson(`(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const opener = document.getElementById('council-button');
    opener?.click();
    await wait(450);
    const expandedOpen = opener?.getAttribute('aria-expanded') || null;
    const tabs = [...document.querySelectorAll('#council-tabs button')].map(t => ({
      label: t.querySelector('strong')?.textContent?.trim() || '',
      key: t.querySelector('kbd')?.textContent?.trim() || '',
      title: t.getAttribute('title') || '',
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
    const tipLive = document.querySelector('#science-body .tree-advice p')?.getAttribute('aria-live') || null;
    document.getElementById('science-close')?.click();
    for (let i=0; i<60 && opener?.getAttribute('aria-expanded') !== 'false'; i++) await wait(80);
    return {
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
      tipLive,
    };
  })()`)

  // Return-to-start-menu overlay check (masthead/HUD must never cover #start-screen)
  const startOverlay = await evalJson(`(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const menuBtn = document.getElementById('menu');
    const startEl = document.getElementById('start-screen');
    const shell = document.getElementById('game-shell');
    const masthead = document.querySelector('header.masthead');
    const contBtn = document.getElementById('continue-game');
    menuBtn?.click();
    await wait(120);
    const topEl = document.elementFromPoint(Math.round(window.innerWidth / 2), 20);
    const mRect = masthead?.getBoundingClientRect();
    const onStart = {
      startVisible: Boolean(startEl && !startEl.hidden),
      shellHidden: Boolean(shell?.hidden),
      hasBodyClass: Boolean(document.body.classList.contains('is-start-screen')),
      mastheadHidden: !mRect || mRect.height === 0,
      topInsideShell: Boolean(topEl && shell?.contains(topEl)),
      continueVisible: Boolean(contBtn && !contBtn.hidden),
    };
    contBtn?.click();
    await wait(120);
    return {
      ...onStart,
      restored: Boolean(startEl?.hidden && shell && !shell.hidden && !document.body.classList.contains('is-start-screen')),
    };
  })()`)

  return {viewport: `${width}x${height}`, expectMultiCity, hud, hover, mapHoverText, cityMenu, keyboard, council, startOverlay}
}

function collectFailures(report) {
  const failures = []
  if (report.badResponses.length) failures.push(`HTTP>=400: ${JSON.stringify(report.badResponses)}`)
  if (report.badMimeWebps.length) failures.push(`Bad WebP MIME: ${JSON.stringify(report.badMimeWebps)}`)
  if (report.consoleErrors.length) failures.push(`Console errors: ${JSON.stringify(report.consoleErrors)}`)
  if (report.exceptions.length) failures.push(`Uncaught exceptions: ${JSON.stringify(report.exceptions)}`)

  for (const vp of report.viewports) {
    const tag = `${vp.viewport}${vp.expectMultiCity ? '[multi]' : ''}`
    if (vp.hud.docOverflowX) failures.push(`${tag}: horizontaler Dokument-Überlauf`)
    if (!vp.hud.councilInMasthead || !vp.hud.councilVisible) failures.push(`${tag}: #council-button fehlt in header.masthead`)
    if (vp.hud.expandedInitial !== 'false') failures.push(`${tag}: #council-button aria-expanded initial=${vp.hud.expandedInitial}`)
    if (vp.hud.scienceButtonExists) failures.push(`${tag}: alter #science-button existiert noch`)
    if (vp.hud.councilInTurnActions || vp.hud.scienceInTurnActions) failures.push(`${tag}: Rest-Button in .turn-actions`)
    if (vp.hud.overlaps.length) failures.push(`${tag}: Masthead-Überlappung ${JSON.stringify(vp.hud.overlaps)}`)
    if (vp.hud.msgLive !== 'polite') failures.push(`${tag}: #msg fehlt aria-live="polite"`)
    if (vp.expectMultiCity && vp.hud.cityCount < 3) failures.push(`${tag}: erwartet >=3 Städte, erhalten ${vp.hud.cityCount}`)
    if (!vp.expectMultiCity && vp.hud.cityCount < 1) failures.push(`${tag}: keine Stadt im #cities-Panel`)
    if (vp.hud.unitSprites.some(s => !s.complete || s.naturalWidth === 0)) failures.push(`${tag}: defektes Einheiten-Sprite in #info`)

    if (!vp.hover || vp.hover.visibility !== 'visible' || vp.hover.opacity < 0.9 || vp.hover.textLen === 0 || !vp.hover.inViewport) {
      failures.push(`${tag}: #treasury-tip Hover fehlgeschlagen ${JSON.stringify(vp.hover)}`)
    }
    if (!vp.cityMenu.found || vp.cityMenu.overflowX || vp.cityMenu.buildButtons < 1 || !vp.cityMenu.closedCleanly) {
      failures.push(`${tag}: #city-menu Check fehlgeschlagen ${JSON.stringify(vp.cityMenu)}`)
    }
    if (vp.cityMenu.visibleWithoutScroll < 1 || !vp.cityMenu.switchedLive || vp.cityMenu.leaked409 ||
        !vp.cityMenu.lockedAllDisabled ||
        (vp.cityMenu.cueCheck?.hasListOverflow &&
          (!vp.cityMenu.cueCheck.downVisible || !vp.cityMenu.cueCheck.scrolledDown || !vp.cityMenu.cueCheck.upVisibleAfterScroll))) {
      failures.push(`${tag}: #city-menu Bauauswahl/Klickfläche/Scroll-Indikator fehlgeschlagen ${JSON.stringify({visibleWithoutScroll: vp.cityMenu.visibleWithoutScroll, leaked409: vp.cityMenu.leaked409, lockedAllDisabled: vp.cityMenu.lockedAllDisabled, cueCheck: vp.cityMenu.cueCheck, switchedLive: vp.cityMenu.switchedLive, switchInfo: vp.cityMenu.switchInfo})}`)
    }
    if (vp.expectMultiCity && new Set(vp.cityMenu.visited).size < 3) {
      failures.push(`${tag}: #city-next wechselte nicht durch 3 verschiedene Städte ${JSON.stringify(vp.cityMenu.visited)}`)
    }
    if (vp.keyboard) {
      const k = vp.keyboard
      if (!k.afterF1.open || k.afterF1.expanded !== 'true' || k.afterF1.activeId !== 'advisor-0') failures.push(`${tag}: F1 fehlerhaft ${JSON.stringify(k.afterF1)}`)
      if (k.afterRight !== 'advisor-1' || k.afterLeft !== 'advisor-0') failures.push(`${tag}: ArrowRight/Left fehlerhaft (${k.afterRight}/${k.afterLeft})`)
      if (k.afterEnd !== 'advisor-6' || k.afterHome !== 'advisor-0') failures.push(`${tag}: End/Home fehlerhaft (${k.afterEnd}/${k.afterHome})`)
      if (k.afterF6.activeId !== 'advisor-5' || !k.afterF6.sciVisible) failures.push(`${tag}: F6 fehlerhaft ${JSON.stringify(k.afterF6)}`)
      if (!k.detailFocus.found || !k.detailFocus.opened || !k.detailFocus.restoredIsInfoBtn || k.detailFocus.restoredToTech !== k.detailFocus.techName) {
        failures.push(`${tag}: Tech-Detail Fokus-Rückgabe fehlerhaft ${JSON.stringify(k.detailFocus)}`)
      }
      if (k.afterF7 !== 'advisor-6') failures.push(`${tag}: F7 fehlerhaft (${k.afterF7})`)
      if (k.afterEsc.open || k.afterEsc.expanded !== 'false' || k.afterEsc.activeId !== 'council-button') {
        failures.push(`${tag}: Escape-Verhalten fehlerhaft ${JSON.stringify(k.afterEsc)}`)
      }
    }
    const c = vp.council
    if (c.expandedOpen !== 'true' || c.expandedClosed !== 'false' || c.focusedAfterClose !== 'council-button') {
      failures.push(`${tag}: Berater Toggle/Fokus fehlerhaft ${JSON.stringify({open: c.expandedOpen, closed: c.expandedClosed, focus: c.focusedAfterClose})}`)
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
    if (!c.sciBodyVisible || c.techCardCount < 9 || c.brokenTechCards > 0 || c.sciOverflowX || c.tipLive !== 'polite') {
      failures.push(`${tag}: F6 Techbaum fehlerhaft ${JSON.stringify({sciBodyVisible: c.sciBodyVisible, techCardCount: c.techCardCount, brokenTechCards: c.brokenTechCards, sciOverflowX: c.sciOverflowX, tipLive: c.tipLive})}`)
    }
    const so = vp.startOverlay
    if (!so || !so.startVisible || !so.shellHidden || !so.hasBodyClass || !so.mastheadHidden || so.topInsideShell || !so.continueVisible || !so.restored) {
      failures.push(`${tag}: Startmenü-Overlay fehlerhaft ${JSON.stringify(so)}`)
    }
  }

  const se = report.saveError
  if (!se || !se.startVisible || !se.hasErrorClass || !se.messageText || se.savedKeyStillPresent) {
    failures.push(`Save-Fehlerzustand fehlerhaft: ${JSON.stringify(se)}`)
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

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'meridian_e2e_'))
  const dbPath = path.join(tempDir, 'e2e.db')
  const profile = path.join(tempDir, 'profile')
  fs.mkdirSync(profile, {recursive: true})

  let server = null
  let proc = null
  let ws = null

  const onSignal = () => {
    try { ws?.close() } catch {}
    killTree(proc)
    server?.stop?.().finally(() => process.exit(130))
  }
  process.once('SIGINT', onSignal)
  process.once('SIGTERM', onSignal)

  try {
    server = await startIsolatedServer(opts.port, dbPath)
    proc = spawn(browser, [
      '--headless=new',
      `--remote-debugging-port=${opts.cdp}`,
      `--user-data-dir=${profile}`,
      '--window-size=1440,900',
      '--no-first-run',
      '--no-default-browser-check',
      ...(process.env.MERIDIAN_WEBGL ? ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] : ['--disable-gpu']),
      '--disable-extensions',
      server.baseUrl,
    ], {stdio: 'ignore'})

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
    let interceptSave500 = false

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
      if (msg.method === 'Fetch.requestPaused' && interceptSave500) {
        send('Fetch.fulfillRequest', {
          requestId: msg.params.requestId,
          responseCode: 500,
          responseHeaders: [{name: 'Content-Type', value: 'text/plain; charset=utf-8'}],
          body: Buffer.from('Internal Server Error').toString('base64'),
        })
        return
      }
      if (msg.method === 'Network.responseReceived') {
        const {url, status, mimeType} = msg.params.response
        if (url.startsWith(server.baseUrl) && !url.endsWith('/favicon.ico')) {
          const expectedAttackError = status === 422 && url.startsWith(server.baseUrl + 'step?game=e2e-battle&n=0&preview=true')
          if (status >= 400 && !expectedAttackError && !(interceptSave500 && url.includes('broken-save-500'))) {
            badResponses.push({url, status, mimeType})
          }
          if (url.toLowerCase().includes('.webp')) {
            webpCount += 1
            if (status === 200 && mimeType !== 'image/webp') badMimeWebps.push({url, mimeType})
          }
        }
      } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        const text = msg.params.args.map(a => a.value ?? a.description ?? '').join(' ')
        if (!(interceptSave500 && text.includes('500'))) consoleErrors.push(text)
      } else if (msg.method === 'Runtime.exceptionThrown') {
        exceptions.push(msg.params.exceptionDetails?.text || 'exception')
      }
    })

    await new Promise(resolve => ws.addEventListener('open', resolve))
    await send('Network.enable')
    await send('Runtime.enable')
    await send('Page.enable')

    // 1. Fresh game load & Round 1 mandatory modals at 1440x900
    await send('Page.reload', {ignoreCache: true})
    await sleep(1500)
    const opening = await send('Runtime.evaluate', {
      awaitPromise: true,
      expression: `(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms));
        const $ = id => document.getElementById(id);
        $('start-realm').value = 'B'
        $('start-realm').dispatchEvent(new Event('change'))
        if ($('start-human') && !$('start-screen')?.hidden) $('start-human').click();
        for (let i = 0; i < 80; i += 1) {
          if ($('game-shell') && !$('game-shell').hidden && !$('treasury-button').disabled && ($('cities')?.children.length || 0) > 0) break;
          await wait(300);
        }
        if ($('realm').value !== 'B' || Number($('slider').max) !== 0 ||
            $('msg').textContent.includes('Zug wird verarbeitet')) throw Error('Persien startet nicht direkt')
        if ($('city-menu')?.open) {
          $('city-menu-options')?.querySelector('button:not(:disabled)')?.click();
          for (let i=0; i<60 && $('city-menu-close').disabled; i++) await wait(100);
          if (!$('city-menu-close').disabled) { $('city-menu-close').click(); await wait(300); }
        }
        for (let i=0; i<40 && !$('science-menu')?.open; i++) await wait(100)
        if (!$('science-menu')?.open || !$('science-body')?.querySelector('button.tech-card-main:not(:disabled)')) {
          throw Error('Forschung in Persiens erstem Zug nicht bedienbar')
        }
        if ($('science-menu')?.open) {
          $('science-body')?.querySelector('button.tech-card-main:not(:disabled)')?.click();
          for (let i=0; i<60 && $('science-menu').open && $('science-close').hidden; i++) await wait(100);
          if (!$('science-close').hidden && $('science-menu')?.open) { $('science-close').click(); await wait(300); }
        }
      })()`,
    })

    if (opening.result?.exceptionDetails) throw Error(opening.result.exceptionDetails.exception?.description || 'Partiestart fehlgeschlagen')
    const viewports = [
      await runViewportChecks(send, 1440, 900, {expectMultiCity: false, checkKeyboard: true}),
    ]

    // 2. Load deterministic 3-city game (Memphis, Theben, Alexandria) at 1366x768
    await send('Runtime.evaluate', {expression: `localStorage.antike = 'e2e-multicity'; location.reload();`})
    await sleep(2000)
    await send('Runtime.evaluate', {
      awaitPromise: true,
      expression: `(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms));
        for (let i = 0; i < 60; i += 1) {
          if (!document.getElementById('game-shell').hidden && document.querySelectorAll('#cities .city').length >= 3) break;
          await wait(300);
        }
      })()`,
    })
    // Memphis and Theben have no build. Exercise the forced pickers before HUD checks.
    const productionCheck = await send('Runtime.evaluate', {
      awaitPromise: true, returnByValue: true,
      expression: `(async () => {
        const $ = id => document.getElementById(id)
        const waitFor = async predicate => {
          for (let i = 0; i < 60; i++) {
            if (predicate()) return true
            await new Promise(resolve => setTimeout(resolve, 100))
          }
          return false
        }
        const picker = () => $('city-menu').open && !$('city-round1-banner').hidden &&
          $('city-round1-banner').textContent.includes('Bauauftrag wählen')
        const title = () => $('city-menu-title').textContent
        const notice = $('production-notice')
        if (!await waitFor(picker)) return 'first picker missing'
        const first = title()
        $('city-menu-close').click()
        if (!await waitFor(() => picker() && title() !== first)) return 'second picker missing'
        $('city-menu-close').click()
        if (!notice || notice.hidden || !notice.textContent.includes('(2)')) return 'notice missing'
        notice.click()
        if (!picker() || title() !== first) return 'could not resume'
        for (const remaining of [1, 0]) {
          const btn = document.querySelector('#city-menu-options button.city-chip-btn:not(:disabled)')
          if (!picker() || !btn) return 'no build choice'
          btn.click()
          if (!await waitFor(() => remaining ? notice.textContent.includes('(1)') : notice.hidden))
            return 'build did not advance: ' + title() + ' ' + notice.textContent + ' ' + $('msg').textContent
          if (remaining) {
            $('city-next').click()
            if (!picker() || title() === first) return 'next did not resume deferred city'
          }
        }
        if ($('city-menu').open) $('city-menu-close').click()
        return 'ok'
      })()`,
    })
    if (productionCheck.result?.result?.value !== 'ok') {
      throw new Error('Production picker: ' + JSON.stringify(productionCheck.result))
    }
    viewports.push(await runViewportChecks(send, 1366, 768, {expectMultiCity: true, checkKeyboard: true}))

    // A stale target must reach the real validator and surface in #msg.
    await send('Runtime.evaluate', {expression: `localStorage.antike = 'e2e-battle'; location.reload();`})
    await sleep(2000)
    const battle = await send('Runtime.evaluate', {
      awaitPromise: true, returnByValue: true,
      expression: `(async () => {
        const wait = async predicate => {
          for (let i=0; i<80; ++i) {
            if (predicate()) return true
            await new Promise(resolve => setTimeout(resolve, 100))
          }
          return false
        }
        const attack = () => [...document.querySelectorAll('#choices button')].find(
          b => !b.disabled && b.textContent.includes('Eroberung!'))
        if (!await wait(attack)) return 'siege preview missing'
        const original = window.fetch
        window.fetch = (url, opts) => {
          if (!String(url).includes('step?game=e2e-battle')) return original(url, opts)
          window.fetch = original
          const actions = JSON.parse(opts.body)
          actions[0].target = 'units:Z9'
          return original(url, {...opts, body: JSON.stringify(actions)})
        }
        attack().click()
        const msg = document.getElementById('msg')
        if (!await wait(() => msg.classList.contains('is-error') &&
            msg.textContent.includes('422') && msg.textContent.includes('Angriffsziel'))) return msg.textContent
        attack().click()
        if (!await wait(() => document.getElementById('reason').textContent.includes('1/8'))) return 'retry failed'
        return 'ok'
      })()`,
    })
    if (battle.result?.result?.value !== 'ok') throw new Error('Battle: ' + JSON.stringify(battle.result))
    await sleep(1200)

    await send('Runtime.evaluate', {expression: `localStorage.antike = 'e2e-loss'; location.reload();`})
    await sleep(2000)
    const loss = await send('Runtime.evaluate', {returnByValue: true, expression: `(() => {
      const dialog = document.querySelector('#endgame-modal')
      return dialog.open && ['Niederlage','Israel','Signal','Runde 17','85/85'].every(x => dialog.textContent.includes(x))
        && !document.querySelector('#msg').textContent.includes('Zug wird verarbeitet')
    })()`})
    if (!loss.result?.result?.value) throw new Error('Missing Signal defeat report ' + JSON.stringify(await send('Runtime.evaluate', {expression: `[document.querySelector('#endgame-modal').open,document.querySelector('#endgame-title').textContent,document.querySelector('#endgame-subtitle').textContent,document.querySelector('#msg').textContent].join('|')`})))
    // 4. Verify Save/Load HTTP 500 plain-text error feedback (no silent no-op / SyntaxError)
    interceptSave500 = true
    await send('Fetch.enable', {patterns: [{urlPattern: '*frame?game=broken-save-500*'}]})
    await send('Runtime.evaluate', {expression: `localStorage.antike = 'broken-save-500'; location.reload();`})
    await sleep(2000)
    const saveErrorRes = await send('Runtime.evaluate', {
      returnByValue: true,
      expression: `(() => {
        const start = document.getElementById('start-screen');
        const msg = document.getElementById('start-message');
        return {
          startVisible: Boolean(start && !start.hidden),
          hasErrorClass: Boolean(msg?.classList.contains('is-error')),
          messageText: (msg?.textContent || '').trim(),
          savedKeyStillPresent: localStorage.getItem('antike') !== null,
        };
      })()`,
    })
    const saveError = saveErrorRes.result?.result?.value

    const report = {
      baseUrl: server.baseUrl,
      webpCount,
      badResponses,
      badMimeWebps,
      consoleErrors,
      exceptions,
      viewports,
      saveError,
    }
    const failures = collectFailures(report)

    if (opts.json) {
      console.log(JSON.stringify({ok: failures.length === 0, failures, report}, null, 2))
    } else if (failures.length === 0) {
      console.log(`PASS ui_e2e_smoke (1440x900 + 1366x768[3 Städte], F1–F7/Escape, Attack-422, Save-500) · ${webpCount} WebP-Antworten · 0 Asset-404 · 0 Console-Errors`)
    } else {
      console.error('FAIL ui_e2e_smoke:')
      for (const f of failures) console.error('  -', f)
    }
    process.exitCode = failures.length === 0 ? 0 : 1
  } finally {
    process.off('SIGINT', onSignal)
    process.off('SIGTERM', onSignal)
    try { ws?.close() } catch {}
    killTree(proc)
    await server?.stop?.()
    await sleep(300)
    try { fs.rmSync(tempDir, {recursive: true, force: true}) } catch {}
  }
}

main().catch(err => {
  console.error('ERROR ui_e2e_smoke:', err.message)
  process.exit(1)
})
