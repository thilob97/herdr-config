# herdr-config

Meine Herdr-Konfiguration (`~/.config/herdr-app`): Layouts, Tasten,
Einstellungen und eigene Mods.

## Fabric

Die Fabric besteht aus zwei eigenen Repos:

- [thilob97/heddle](https://github.com/thilob97/heddle): die CLI `heddle`
  (Tickets, Agenten, Wecken, Wächter).
- [thilob97/heddle-herdr](https://github.com/thilob97/heddle-herdr): die
  Herdr-Mods `fabric`, `fabric-sidebar`, `fabric-toast`, `agents-filtered`
  samt Doku.

```sh
curl -fsSL https://raw.githubusercontent.com/thilob97/heddle/main/install.sh | sh
curl -fsSL https://raw.githubusercontent.com/thilob97/heddle-herdr/main/install.sh | sh
```

Die vier Mod-Ordner unter `mods/` kommen vom Installer (hier als Symlinks auf
`~/Developer/heddle-herdr`, `install.sh --link`) und sind in diesem Repo
ignoriert. Das Layout `layouts/fabric.json` bleibt hier.
