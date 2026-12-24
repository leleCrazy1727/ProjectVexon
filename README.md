# Vexon Launcher

## GitHub einrichten

1. Das öffentliche Repository `leleCrazy1727/ProjectVexon` verwenden.
2. Die GitHub-Werte sind bereits in `package.json` eingetragen.
3. Optional in `config.json` Discord Client-ID, Invite und Build-URL eintragen.
4. Abhängigkeiten installieren:

```powershell
npm install
```

## Lokal testen

```powershell
npm start
```

## Release bauen

Die Versionsnummer in `package.json` erhöhen und anschließend mit einem GitHub-Token bauen:

```powershell
$env:GH_TOKEN = 'DEIN_GITHUB_TOKEN'
npm run dist -- --publish always
```

Der Build erzeugt einen NSIS-Installer für automatische Updates, einen MSI-Installer für die Erstinstallation und eine portable EXE. Der Token gehört nur in die lokale PowerShell und niemals in GitHub hochgeladen werden.

## Wichtig

Automatische Electron-Updates funktionieren unter Windows über den NSIS-Installer. Der MSI-Installer ist für die Erstinstallation gedacht. Der große Spiel-Build wird separat über die `build.url` in `config.json` geladen.

Die Rollenprüfung verwendet `roleApiUrl`. Bei einer positiven Prüfung startet der Launcher dein eigenes Spielprojekt mit `-vexon-locker=all`. Das Spiel-Backend muss diesen Parameter serverseitig prüfen und den vollständigen Locker freischalten.
