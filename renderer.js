const $ = id => document.getElementById(id);
let user = null;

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
$('download').onclick = async () => {
  const button = $('download');
  button.disabled = true;
  button.textContent = 'Download läuft …';
  $('downloadStatus').textContent = '';
  try {
    await vexon.downloadBuild();
    button.disabled = false;
    button.textContent = 'Spiel starten';
    button.onclick = async () => {
      button.disabled = true;
      button.textContent = 'Discord-Rolle wird geprüft …';
      try {
        await vexon.launchBuild(user?.id);
        button.textContent = 'Spiel gestartet';
      } catch (e) {
        button.disabled = false;
        button.textContent = 'Spiel starten';
        $('downloadStatus').textContent = e.message;
      }
    };
    $('downloadStatus').textContent = 'Build erfolgreich installiert.';
  } catch (e) {
    button.disabled = false;
    button.textContent = 'Build herunterladen';
    $('downloadStatus').textContent = e.message;
  }
};
$('min').onclick = () => vexon.min();
$('close').onclick = () => vexon.close();

vexon.config().then(c => {
  fill('ranks', c.leaderboard.map((p, i) => [`${i + 1}. ${p.name}`, `${p.points} Punkte`]), 'Noch keine Einträge');
  fill('serverList', c.servers.map(s => [s.name, s.status]), 'Noch keine Server eingetragen');
});
vexon.restore().then(u => { user = u; render(); });
