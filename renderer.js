const $ = id => document.getElementById(id);
let user = null;
const defaultAccent = '#dc3f4e';
const language = navigator.language?.toLowerCase().startsWith('de') ? 'de' : 'en';
const translations = {
  de: { home: 'Home', library: 'Library', leaderboard: 'Leaderboard', servers: 'Server', settings: 'Einstellungen', season: 'Chapter 5 Season 1', discord: 'Discord öffnen', libraryTitle: 'Library', buildTitle: 'Chapter 5 Season 1', available: 'Für alle Nutzer verfügbar', leaderboardTitle: 'Leaderboard', serversTitle: 'Server', settingsTitle: 'Einstellungen', color: 'Allgemeine Farbe', reset: 'Standardfarbe zurücksetzen', christmas: 'Das Weihnachtsthema ist automatisch bis zum 26.12.2026 aktiv.', checking: 'Updates werden geprüft …' },
  en: { home: 'Home', library: 'Library', leaderboard: 'Leaderboard', servers: 'Servers', settings: 'Settings', season: 'Chapter 5 Season 1', discord: 'Open Discord', libraryTitle: 'Library', buildTitle: 'Chapter 5 Season 1', available: 'Available for all users', leaderboardTitle: 'Leaderboard', serversTitle: 'Servers', settingsTitle: 'Settings', color: 'Accent color', reset: 'Reset color', christmas: 'The Christmas theme is active until December 26, 2026.', checking: 'Checking for updates …' }
};
const tr = translations[language];

function applyLanguage() {
  ['home', 'library', 'leaderboard', 'servers', 'settings'].forEach(tab => { const button = document.querySelector(`[data-tab="${tab}"]`); if (button) button.title = tr[tab]; });
  $('season').textContent = tr.season;
  $('discord').textContent = tr.discord;
  $('libraryTitle').textContent = tr.libraryTitle;
  $('buildTitle').textContent = tr.buildTitle;
  $('buildAvailability').textContent = tr.available;
  $('leaderboardTitle').textContent = tr.leaderboardTitle;
  $('serversTitle').textContent = tr.serversTitle;
  $('settingsTitle').textContent = tr.settingsTitle;
  $('colorLabel').textContent = tr.color;
  $('resetColor').textContent = tr.reset;
  document.querySelector('.setting-note').textContent = tr.christmas;
  $('updateStatus').textContent = tr.checking;
}

function christmasActive() {
  return new Date() <= new Date('2026-12-26T23:59:59');
}

function applyTheme() {
  const accent = localStorage.getItem('vexon-accent') || defaultAccent;
  document.documentElement.style.setProperty('--ice', accent);
  $('accentColor').value = accent;
  $('accentValue').textContent = accent.toUpperCase();
  if (christmasActive()) {
    document.body.classList.add('christmas');
    const snow = $('snow');
    if (!snow.children.length) for (let i = 0; i < 28; i++) {
      const flake = document.createElement('i');
      flake.textContent = '✦';
      flake.style.left = `${Math.random() * 100}%`;
      flake.style.animationDelay = `${Math.random() * 8}s`;
      flake.style.animationDuration = `${6 + Math.random() * 8}s`;
      snow.append(flake);
    }
  }
}

document.querySelectorAll('nav button').forEach(btn => btn.onclick = () => {
  document.querySelectorAll('nav button, section').forEach(el => el.classList.remove('active'));
  btn.classList.add('active');
  $(btn.dataset.tab).classList.add('active');
  $('menu').hidden = true;
});

function render() {
  $('name').textContent = user ? user.name : 'Gast';
  $('status').textContent = user ? `@${user.handle}, angemeldet` : 'Nicht angemeldet';
  if (user) $('status').textContent += user.hasRole ? ' · Rolle erkannt · kompletter Locker' : ' · Standard-Locker';
  $('hello').textContent = user ? `Willkommen, ${user.name}` : 'Willkommen bei Vexon';
  $('auth').textContent = user ? 'Abmelden' : 'Mit Discord verbinden';
  $('heroAuth').hidden = !!user;
  if (user?.avatar) {
    const img = new Image();
    img.src = user.avatar;
    img.alt = '';
    $('avatar').replaceChildren(img);
  } else $('avatar').textContent = user ? user.name[0] : '?';
}

async function signIn() {
  $('error').textContent = '';
  try { user = await vexon.login(); render(); }
  catch (e) { $('error').textContent = `Login fehlgeschlagen: ${e.message}. Versuch es nochmal.`; }
}

function fill(id, rows, empty) {
  const items = rows.length ? rows : [[empty, '']];
  $(id).replaceChildren(...items.map(([left, right]) => {
    const li = document.createElement('li');
    for (const text of [left, right]) {
      const span = document.createElement('span');
      span.textContent = text;
      li.append(span);
    }
    return li;
  }));
}

$('heroAuth').onclick = signIn;
$('auth').onclick = async () => {
  if (!user) return signIn();
  await vexon.logout(); user = null; render();
};
$('avatar').onclick = () => $('menu').hidden = !$('menu').hidden;
$('discord').onclick = () => vexon.discord();
$('accentColor').oninput = e => {
  localStorage.setItem('vexon-accent', e.target.value);
  applyTheme();
};
$('resetColor').onclick = () => {
  localStorage.removeItem('vexon-accent');
  applyTheme();
};

function setLaunchButton() {
  const button = $('download');
  const stop = $('stopGame');
  button.disabled = false;
  button.textContent = 'Spiel starten';
  stop.hidden = true;
  button.onclick = async () => {
    button.disabled = true;
    button.textContent = 'Discord-Rolle wird geprüft …';
    try {
      await vexon.launchBuild(user?.id, language);
      button.textContent = 'Spiel gestartet';
      stop.hidden = false;
    } catch (e) {
      button.disabled = false;
      button.textContent = 'Spiel starten';
      $('downloadStatus').textContent = e.message;
    }
  };
}

$('download').onclick = async () => {
  const button = $('download');
  button.disabled = true;
  button.textContent = 'Download läuft …';
  $('downloadStatus').textContent = '';
  try {
    await vexon.downloadBuild();
    setLaunchButton();
    $('downloadStatus').textContent = 'Build erfolgreich installiert.';
  } catch (e) {
    button.disabled = false;
    button.textContent = 'Build herunterladen';
    $('downloadStatus').textContent = e.message;
  }
};
$('stopGame').onclick = async () => {
  $('stopGame').disabled = true;
  await vexon.stopBuild();
  setLaunchButton();
  $('downloadStatus').textContent = 'Spiel beendet.';
};
$('importBuild').onclick = async () => {
  const status = $('downloadStatus');
  status.textContent = 'Build wird geprüft …';
  try {
    const result = await vexon.importBuild();
    if (result.canceled) { status.textContent = ''; return; }
    setLaunchButton();
    status.textContent = 'Build-Ordner akzeptiert und importiert.';
  } catch (e) {
    status.textContent = e.message;
  }
};
$('min').onclick = () => vexon.min();
$('close').onclick = () => vexon.close();

vexon.onUpdateStatus(({ status, detail }) => {
  const labels = {
    checking: 'Updates werden geprüft …',
    available: `Update ${detail} gefunden – Download startet …`,
    downloading: `Update wird heruntergeladen … ${detail}`,
    downloaded: `Update ${detail} ist bereit und wird beim Neustart installiert.`,
    current: 'Launcher ist aktuell.',
    error: 'Update-Prüfung momentan nicht möglich.'
  };
  $('updateStatus').textContent = labels[status] || 'Update-Status unbekannt';
});

vexon.onGameStatus(status => {
  if (status === 'running') $('stopGame').hidden = false;
  if (status === 'stopped' || status === 'error') setLaunchButton();
});

applyLanguage();
applyTheme();

vexon.config().then(c => {
  fill('ranks', c.leaderboard.map((p, i) => [`${i + 1}. ${p.name}`, `${p.points} Punkte`]), 'Noch keine Einträge');
  fill('serverList', c.servers.map(s => [s.name, s.status]), 'Noch keine Server eingetragen');
});
vexon.restore().then(u => { user = u; render(); });
