const { app, BrowserWindow, ipcMain, shell, safeStorage, dialog } = require('electron');
const { spawn, execFile } = require('child_process');
const { autoUpdater } = require('electron-updater');
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
// config.json neben der .exe hat Vorrang vor der eingebauten
const external = path.join(process.env.PORTABLE_EXECUTABLE_DIR || __dirname, 'config.json');
const config = fs.existsSync(external) ? JSON.parse(fs.readFileSync(external, 'utf8')) : require('./config.json');

const PORT = 53134;
const REDIRECT = `http://127.0.0.1:${PORT}/callback`;
const tokenFile = () => path.join(app.getPath('userData'), 'session.bin');
let win, pending;
let gameProcess = null;
const buildDir = () => path.join(app.getPath('userData'), 'build');
const buildPathFile = () => path.join(app.getPath('userData'), 'selected-build.json');
function activeBuildDir() {
  try {
    const saved = JSON.parse(fs.readFileSync(buildPathFile(), 'utf8')).path;
    if (saved && fs.existsSync(saved)) return saved;
  } catch {}
  return buildDir();
}
function saveBuildDir(dir) {
  fs.writeFileSync(buildPathFile(), JSON.stringify({ path: dir }, null, 2));
}
const hashFile = file => new Promise((resolve, reject) => {
  const hash = crypto.createHash('sha256');
  const stream = fs.createReadStream(file);
  stream.on('data', chunk => hash.update(chunk));
  stream.on('error', reject);
  stream.on('end', () => resolve(hash.digest('hex')));
});
function findFiles(root, name, result = []) {
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    const full = path.join(root, entry.name);
    if (entry.isDirectory()) findFiles(full, name, result);
    else if (entry.name.toLowerCase() === name.toLowerCase()) result.push(full);
  }
  return result;
}
async function findFilesAsync(root, name) {
  const result = [];
  let entries;
  try { entries = await fs.promises.readdir(root, { withFileTypes: true }); } catch { return result; }
  for (const entry of entries) {
    const full = path.join(root, entry.name);
    if (entry.isDirectory()) result.push(...await findFilesAsync(full, name));
    else if (entry.name.toLowerCase() === name.toLowerCase()) result.push(full);
  }
  return result;
}
async function resolveExecutable(root) {
  const expected = path.basename(config.build?.launchPath || 'FortniteClient-Win64-Shipping.exe');
  return (await findFilesAsync(root, expected))[0] || null;
}
async function resolveLaunchExecutable(root) {
  const helios = (await findFilesAsync(root, 'Helios.exe'))[0];
  if (helios && fs.existsSync(path.join(path.dirname(helios), 'helios.json'))) return helios;
  return resolveExecutable(root);
}
const updateStatus = (status, detail = '') => {
  if (win && !win.isDestroyed()) win.webContents.send('update-status', { status, detail });
};

async function fetchUser(token) {
  const res = await fetch('https://discord.com/api/users/@me', { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error('Sitzung abgelaufen');
  const u = await res.json();
  return {
    id: u.id,
    name: u.global_name || u.username,
    handle: u.username,
    avatar: u.avatar ? `https://cdn.discordapp.com/avatars/${u.id}/${u.avatar}.png?size=128` : null
  };
}

async function checkRoleAccess(userId) {
  if (!config.roleApiUrl) throw new Error('Keine Rollen-API konfiguriert');
  const r = await fetch(config.roleApiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ discordUserId: userId })
  });
  if (!r.ok) throw new Error('Rollenprüfung fehlgeschlagen');
  const access = await r.json();
  return { hasRole: access.hasRole === true, locker: access.locker === 'all' ? 'all' : 'normal' };
}

async function addRoleAccess(user) {
  try {
    return { ...user, ...(await checkRoleAccess(user.id)) };
  } catch {
    return { ...user, hasRole: false, locker: 'normal' };
  }
}

function login() {
  pending?.close();
  const verifier = crypto.randomBytes(48).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  const state = crypto.randomBytes(16).toString('hex');

  return new Promise((resolve, reject) => {
    const server = http.createServer(async (req, res) => {
      const url = new URL(req.url, REDIRECT);
      if (url.pathname !== '/callback' || url.searchParams.get('state') !== state) {
        res.writeHead(404); return res.end();
      }
      try {
        const code = url.searchParams.get('code');
        if (!code) throw new Error('Login abgebrochen');
        const r = await fetch('https://discord.com/api/oauth2/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            client_id: config.discordClientId, grant_type: 'authorization_code',
            code, redirect_uri: REDIRECT, code_verifier: verifier
          })
        });
        if (!r.ok) throw new Error('Discord hat den Login abgelehnt');
        const { access_token } = await r.json();
        const user = await addRoleAccess(await fetchUser(access_token));
        if (safeStorage.isEncryptionAvailable())
          fs.writeFileSync(tokenFile(), safeStorage.encryptString(access_token));
        res.end('Vexon: Angemeldet. Du kannst den Tab schliessen.');
        resolve(user);
        win.focus();
      } catch (e) {
        res.end('Vexon: Login fehlgeschlagen.');
        reject(e);
      } finally { done(); }
    });
    const timer = setTimeout(() => { done(); reject(new Error('Zeit abgelaufen')); }, 180000);
    const done = () => { clearTimeout(timer); server.close(); };
    pending = { close: () => { done(); reject(new Error('Neu gestartet')); } };
    server.on('error', e => { clearTimeout(timer); reject(e); });
    server.listen(PORT, '127.0.0.1', () => {
      shell.openExternal('https://discord.com/oauth2/authorize?' + new URLSearchParams({
        client_id: config.discordClientId, response_type: 'code', redirect_uri: REDIRECT,
        scope: 'identify', state, code_challenge: challenge, code_challenge_method: 'S256'
      }));
    });
  });
}

app.whenReady().then(() => {
  win = new BrowserWindow({
    width: 1257, height: 784, minWidth: 900, minHeight: 600,
    frame: false, backgroundColor: '#070b12',
    webPreferences: { preload: path.join(__dirname, 'preload.js') }
  });
  win.loadFile('index.html');

  if (app.isPackaged) {
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.on('checking-for-update', () => updateStatus('checking'));
    autoUpdater.on('update-available', info => updateStatus('available', info.version));
    autoUpdater.on('download-progress', progress => updateStatus('downloading', `${Math.round(progress.percent)}%`));
    autoUpdater.on('update-downloaded', info => updateStatus('downloaded', info.version));
    autoUpdater.on('update-not-available', info => updateStatus('current', info.version));
    autoUpdater.on('error', error => updateStatus('error', error.message));
    setTimeout(() => {
      updateStatus('checking');
      autoUpdater.checkForUpdates().catch(error => updateStatus('error', error.message));
    }, 1200);
  }

  ipcMain.handle('config', () => config);
  ipcMain.handle('login', login);
  ipcMain.handle('restore', async () => {
    try { return await addRoleAccess(await fetchUser(safeStorage.decryptString(fs.readFileSync(tokenFile())))); }
    catch { return null; }
  });
  ipcMain.handle('logout', () => fs.rmSync(tokenFile(), { force: true }));
  ipcMain.handle('download-build', async () => {
    const build = config.build;
    if (!build?.url || build.url.includes('DEINE-DOMAIN'))
      throw new Error('Noch keine öffentliche Build-URL in config.json hinterlegt');
    const targetDir = buildDir();
    saveBuildDir(targetDir);
    fs.mkdirSync(targetDir, { recursive: true });
    const archive = path.join(targetDir, build.archiveName || 'vexon-build.zip');
    const response = await fetch(build.url);
    if (!response.ok || !response.body) throw new Error(`Download fehlgeschlagen (${response.status})`);
    const total = Number(response.headers.get('content-length')) || 0;
    const file = fs.createWriteStream(archive);
    let received = 0;
    for await (const chunk of response.body) {
      received += chunk.length;
      file.write(chunk);
      win.webContents.send('download-progress', { received, total });
    }
    await new Promise((resolve, reject) => {
      file.on('error', reject);
      file.on('finish', resolve);
      file.end();
    });
    if (path.extname(archive).toLowerCase() === '.zip') {
      await new Promise((resolve, reject) => execFile('powershell.exe', [
        '-NoProfile', '-NonInteractive', '-Command',
        'param($archive,$dest); Expand-Archive -LiteralPath $archive -DestinationPath $dest -Force',
        $archive, $targetDir
      ], e => e ? reject(e) : resolve()));
    }
    return { path: targetDir, launchPath: path.join(targetDir, build.launchPath || '') };
  });
  ipcMain.handle('import-build', async () => {
    const picked = await dialog.showOpenDialog(win, {
      title: 'Entpackten Vexon Build-Ordner importieren',
      properties: ['openDirectory']
    });
    if (picked.canceled || !picked.filePaths[0]) return { canceled: true };
    const sourceDir = picked.filePaths[0];
    const executable = await resolveLaunchExecutable(sourceDir);
    if (!executable) throw new Error(`Build abgelehnt: ${path.basename(config.build?.launchPath || 'FortniteClient-Win64-Shipping.exe')} fehlt`);
    saveBuildDir(sourceDir);
    return { imported: true, mode: 'folder', path: sourceDir };
  });
  ipcMain.handle('launch-build', async (_, request) => {
    const userId = request?.userId;
    const locale = request?.locale || 'en';
    const build = config.build;
    const executable = await resolveLaunchExecutable(activeBuildDir());
    const isHelios = path.basename(executable || '').toLowerCase() === 'helios.exe';
    if (!executable || !fs.existsSync(executable)) throw new Error('Build ist noch nicht installiert oder die Startdatei fehlt');
    if (!userId) throw new Error('Bitte zuerst mit Discord anmelden');
    const access = await checkRoleAccess(userId);
    const args = [...(build.arguments || [])];
    if (!isHelios) {
      if (access.hasRole) args.push('-vexon-locker=all');
      args.push(`-culture=${locale}`);
    }
    if (gameProcess && !gameProcess.killed) throw new Error('Das Spiel läuft bereits');
    gameProcess = spawn(executable, args, { cwd: path.dirname(executable), detached: false, stdio: 'ignore' });
    gameProcess.once('exit', () => {
      gameProcess = null;
      if (win && !win.isDestroyed()) win.webContents.send('game-status', 'stopped');
    });
    gameProcess.once('error', error => {
      gameProcess = null;
      if (win && !win.isDestroyed()) win.webContents.send('game-status', 'error');
      console.error(error);
    });
    if (win && !win.isDestroyed()) win.webContents.send('game-status', 'running');
    return true;
  });
  ipcMain.handle('stop-build', async () => {
    if (!gameProcess || gameProcess.killed) return false;
    await new Promise(resolve => execFile('taskkill.exe', ['/PID', String(gameProcess.pid), '/T', '/F'], () => resolve()));
    gameProcess = null;
    return true;
  });
  ipcMain.on('discord', () => {
    if (config.discordInvite.startsWith('https://discord.gg/')) shell.openExternal(config.discordInvite);
  });
  ipcMain.on('min', () => win.minimize());
  ipcMain.on('close', () => win.close());
});
app.on('window-all-closed', () => app.quit());
