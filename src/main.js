'use strict';
const { app, BrowserWindow, Menu, ipcMain, shell, session, powerSaveBlocker } = require('electron');
const path = require('path');
const fs = require('fs');

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required'); // som de novo pedido

let mainWin = null;
let settingsWin = null;
let retryTimer = null;
let lastPrintAt = 0;

/* ---------- configuracao ---------- */
const cfgFile = () => path.join(app.getPath('userData'), 'config.json');
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return {}; } };

function parseUrl(u) {
  try {
    const x = new URL(String(u || '').trim());
    if (/SEU-SITE/i.test(x.hostname)) return null;
    const local = x.hostname === 'localhost' || x.hostname === '127.0.0.1';
    if (x.protocol === 'https:' || (x.protocol === 'http:' && local)) return x;
  } catch (e) { /* url invalida */ }
  return null;
}

function loadConfig() {
  const d = readJson(path.join(__dirname, 'app-config.json'));
  const c = readJson(cfgFile());
  return { url: c.url || d.url || '', printer: c.printer || '', autostart: c.autostart !== undefined ? !!c.autostart : d.autostart !== false };
}

function saveConfig(c) {
  fs.mkdirSync(path.dirname(cfgFile()), { recursive: true });
  fs.writeFileSync(cfgFile(), JSON.stringify(c, null, 2), 'utf8');
}

const panelOrigin = () => { const u = parseUrl(loadConfig().url); return u ? u.origin : ''; };

function openExternal(u) {
  try { const x = new URL(u); if (x.protocol === 'https:' || x.protocol === 'http:') shell.openExternal(x.href); } catch (e) { /* ignora */ }
}

/* ---------- janela do painel ---------- */
function loadPanel() {
  if (!mainWin) return;
  clearTimeout(retryTimer);
  const u = parseUrl(loadConfig().url);
  if (!u) { openSettings(); return; }
  mainWin.loadURL(u.href).catch(() => { /* did-fail-load cuida */ });
}

function createMainWindow() {
  mainWin = new BrowserWindow({
    width: 1280, height: 800, show: false, backgroundColor: '#111111',
    autoHideMenuBar: true, title: 'QUERO+ Painel',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true,
      devTools: !app.isPackaged, spellcheck: false,
      backgroundThrottling: false // continua recebendo pedido com a janela minimizada
    }
  });
  mainWin.once('ready-to-show', () => { mainWin.maximize(); mainWin.show(); });
  mainWin.on('closed', () => { mainWin = null; });

  const wc = mainWin.webContents;
  wc.on('will-navigate', (e, url) => {
    let ok = false;
    try { ok = new URL(url).origin === panelOrigin(); } catch (x) { ok = false; }
    if (!ok) { e.preventDefault(); openExternal(url); }
  });
  wc.setWindowOpenHandler(({ url }) => { openExternal(url); return { action: 'deny' }; });
  wc.on('render-process-gone', () => { try { wc.reload(); } catch (e) { /* ignora */ } });
  wc.on('did-fail-load', (ev, code, desc, url, isMainFrame) => {
    if (!isMainFrame || code === -3) return; // -3 = carregamento cancelado
    mainWin.loadFile(path.join(__dirname, 'offline.html')).catch(() => {});
    clearTimeout(retryTimer);
    retryTimer = setTimeout(loadPanel, 8000);
  });
  loadPanel();
}

/* ---------- configuracoes ---------- */
function openSettings() {
  if (settingsWin) { settingsWin.focus(); return; }
  settingsWin = new BrowserWindow({
    width: 520, height: 620, resizable: false, minimizable: false, autoHideMenuBar: true,
    title: 'Configuracoes - QUERO+ Painel', parent: mainWin || undefined, modal: !!mainWin,
    backgroundColor: '#ffffff',
    webPreferences: {
      preload: path.join(__dirname, 'preload-settings.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true, devTools: !app.isPackaged
    }
  });
  settingsWin.loadFile(path.join(__dirname, 'settings.html'));
  settingsWin.on('closed', () => { settingsWin = null; });
}

const fromSettings = (e) => settingsWin && e.sender === settingsWin.webContents;

ipcMain.handle('cfg:get', (e) => { if (!fromSettings(e)) return null; return loadConfig(); });

ipcMain.handle('cfg:printers', async (e) => {
  if (!fromSettings(e)) return [];
  try {
    const list = await settingsWin.webContents.getPrintersAsync();
    return list.map((p) => ({ name: p.name, isDefault: !!p.isDefault }));
  } catch (x) { return []; }
});

ipcMain.handle('cfg:save', (e, c) => {
  if (!fromSettings(e) || !c) return { ok: false, reason: 'Acesso negado' };
  const u = parseUrl(c.url);
  if (!u) return { ok: false, reason: 'Endereco invalido. Use https://... (ex.: https://meusite.com.br/painel.html)' };
  saveConfig({ url: u.href, printer: String(c.printer || ''), autostart: !!c.autostart });
  if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: !!c.autostart });
  const w = settingsWin; settingsWin = null; if (w) w.destroy();
  if (!mainWin) createMainWindow(); else loadPanel();
  return { ok: true };
});

ipcMain.handle('cfg:test', (e, printer) => {
  if (!fromSettings(e)) return { ok: false, reason: 'Acesso negado' };
  const html = '<!doctype html><meta charset="utf-8"><body style="font:14px monospace;width:72mm;margin:0;padding:3mm"><div style="text-align:center;font-size:22px;font-weight:900">QUERO+</div><hr><div style="text-align:center">Teste de impressao</div><div style="text-align:center">Impressora OK</div><hr></body>';
  return printHtml(html, { w: 80, h: 60, pdf: false }, String(printer || ''));
});

/* ---------- impressao silenciosa ---------- */
async function printHtml(html, job, printerOverride) {
  const cfg = loadConfig();
  const pdf = !!job.pdf;
  const wmm = job.w === 58 ? 58 : 80;
  const hmm = Math.min(1000, Math.max(40, Number(job.h) || 200));
  const px = (mm) => Math.ceil(mm * 96 / 25.4);
  const win = new BrowserWindow({
    show: false, width: pdf ? 794 : px(wmm), height: pdf ? 1123 : px(hmm),
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, javascript: false, devTools: false }
  });
  try {
    await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    await new Promise((r) => setTimeout(r, 250));
    const device = printerOverride !== undefined && printerOverride !== '' ? printerOverride : cfg.printer;
    const opts = {
      silent: true, printBackground: true, margins: { marginType: 'none' },
      pageSize: pdf ? 'A4' : { width: wmm * 1000, height: Math.round(hmm * 1000) }
    };
    if (device) opts.deviceName = device;
    const result = await new Promise((resolve) => {
      win.webContents.print(opts, (ok, reason) => resolve({ ok: !!ok, reason: reason || '' }));
    });
    lastPrintAt = Date.now();
    return result;
  } catch (err) {
    return { ok: false, reason: String(err && err.message || err) };
  } finally {
    if (!win.isDestroyed()) win.destroy();
  }
}

ipcMain.handle('print', async (e, job) => {
  let origin = '';
  try { origin = new URL(e.senderFrame.url).origin; } catch (x) { origin = ''; }
  if (!origin || origin !== panelOrigin()) return { ok: false, reason: 'Origem nao autorizada' };
  if (!job || typeof job.html !== 'string' || job.html.length > 1500000) return { ok: false, reason: 'Comanda invalida' };
  return printHtml(job.html, job);
});

/* ---------- menu, atualizacao e ciclo de vida ---------- */
function buildMenu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([{
    label: 'Painel',
    submenu: [
      { label: 'Recarregar', accelerator: 'CmdOrCtrl+R', click: () => loadPanel() },
      { label: 'Tela cheia', accelerator: 'F11', click: () => { if (mainWin) mainWin.setFullScreen(!mainWin.isFullScreen()); } },
      { label: 'Configuracoes (impressora e endereco)', accelerator: 'CmdOrCtrl+,', click: () => openSettings() },
      { type: 'separator' },
      { label: 'Sair', role: 'quit' }
    ]
  }]));
}

function setupUpdater() {
  if (!app.isPackaged) return;
  try {
    const { autoUpdater } = require('electron-updater');
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    const check = () => autoUpdater.checkForUpdates().catch(() => {});
    autoUpdater.on('update-downloaded', () => {
      // instala sozinho de madrugada, quando nao ha impressao recente
      const t = setInterval(() => {
        const h = new Date().getHours();
        if (h >= 4 && h < 6 && Date.now() - lastPrintAt > 10 * 60 * 1000) { clearInterval(t); autoUpdater.quitAndInstall(true, true); }
      }, 10 * 60 * 1000);
    });
    check();
    setInterval(check, 4 * 60 * 60 * 1000);
  } catch (e) { /* sem atualizacao */ }
}

function hardenSession() {
  const allowed = ['notifications', 'fullscreen'];
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(allowed.includes(perm)));
  session.defaultSession.setPermissionCheckHandler((wc, perm) => allowed.includes(perm));
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => { if (mainWin) { if (mainWin.isMinimized()) mainWin.restore(); mainWin.focus(); } });
  app.whenReady().then(() => {
    hardenSession();
    buildMenu();
    powerSaveBlocker.start('prevent-app-suspension');
    const c = loadConfig();
    if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: !!c.autostart });
    if (parseUrl(c.url)) createMainWindow(); else openSettings();
    setupUpdater();
  });
  app.on('window-all-closed', () => { app.quit(); });
}
