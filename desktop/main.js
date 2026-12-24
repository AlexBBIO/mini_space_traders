// The desktop app: one window showing the built page (dist/desktop/index.html), with no network access.
const { app, BrowserWindow, Menu, ipcMain, protocol, screen, session } = require('electron');
const fs = require('fs'), path = require('path');

// Saves live in the page's localStorage, which is tied to this address and to the app's name. Changing either loses them.
const ORIGIN = 'app://orbit-lanes';
const PAGE = app.isPackaged ? path.join(process.resourcesPath, 'game', 'index.html') : path.join(__dirname, '..', 'dist', 'desktop', 'index.html');
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true } }]);

const stateFile = () => path.join(app.getPath('userData'), 'window.json');
let win = null;

function loadState() {
  let s = {}; try { s = JSON.parse(fs.readFileSync(stateFile(), 'utf8')) || {}; } catch (e) {}
  const b = s.bounds, seen = b && ['x', 'y', 'width', 'height'].every(k => Number.isFinite(b[k])) && screen.getAllDisplays().some(({ workArea: a }) => // is its title bar still on a screen?
    b.x + b.width > a.x + 80 && b.x < a.x + a.width - 80 && b.y >= a.y - 10 && b.y < a.y + a.height - 40);
  return { bounds: seen ? b : { width: 1280, height: 800 }, maximized: !!s.maximized, fullscreen: !!s.fullscreen };
}
function saveState() {
  try { fs.writeFileSync(stateFile(), JSON.stringify({ bounds: win.getNormalBounds(), maximized: win.isMaximized(), fullscreen: win.isFullScreen() })); } catch (e) {}
}

function open() {
  const s = loadState();
  // On a Mac, passing fullscreen: false would turn fullscreen off for good, so it is only passed when true.
  win = new BrowserWindow({ ...s.bounds, minWidth: 800, minHeight: 600, ...(s.fullscreen && { fullscreen: true }), show: false, backgroundColor: '#0E1620', title: 'Orbit Lanes',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, devTools: !app.isPackaged, spellcheck: false } });
  if (s.maximized && !s.fullscreen) win.maximize();
  win.once('ready-to-show', () => win.show());
  const tell = () => win.webContents.send('fullscreen', win.isFullScreen());
  win.on('enter-full-screen', tell); win.on('leave-full-screen', tell);
  win.on('close', saveState); win.on('closed', () => { win = null; session.defaultSession.flushStorageData(); }); // the page saves as it closes; get that onto the disk before the app exits
  win.webContents.on('before-input-event', (e, k) => {
    if (k.type !== 'keyDown' || k.isAutoRepeat) return;
    if (k.key === 'F11' || k.key === 'Enter' && k.alt) { e.preventDefault(); win.setFullScreen(!win.isFullScreen()); }
  });
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.loadURL(ORIGIN + '/index.html');
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.on('window-all-closed', () => app.quit());
  ipcMain.on('quit', () => app.quit());
  ipcMain.on('set-fullscreen', (e, on) => { if (win) win.setFullScreen(!!on); });
  ipcMain.handle('is-fullscreen', () => !!win && win.isFullScreen());
  app.whenReady().then(() => {
    // The default menu brings reload and zoom shortcuts that would interrupt a run. A Mac needs a menu for Cmd+Q and copy and paste.
    Menu.setApplicationMenu(process.platform === 'darwin' ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }]) : null);
    protocol.handle('app', req => new URL(req.url).pathname === '/index.html'
      ? new Response(fs.readFileSync(PAGE), { headers: { 'content-type': 'text/html; charset=utf-8' } }) : new Response('', { status: 404 }));
    session.defaultSession.setSpellCheckerEnabled(false); // it would download dictionaries
    session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (d, done) => done({ cancel: true }));
    session.defaultSession.setPermissionRequestHandler((w, permission, done) => done(permission === 'clipboard-sanitized-write')); // the end screen copies the run log
    open();
  });
}
