# herdr-config

Meine Herdr-Konfiguration (`~/.config/herdr-app`) und die **Fabric**: ein Ticket schreiben, der Orchestrator formuliert und verteilt, Agenten sprechen sich im Ticket ab, eine `@erwähnung` weckt den Genannten, alles ist sichtbar.

- Konzept: `docs/concept.md`
- Vertrag (Daten, CLI, Wecken, Mod): `docs/fabric.md`
- UI: `docs/fabric-ui.md`
- Alter POC-Stand: Git-Tag `archive/poc-v1`

## Teile

| Teil | Ort |
|---|---|
| CLI `heddle` | Go, Repo `thilob97/heddle`, installiert als `~/.local/bin/heddle` |
| Roster, Prompts, Vorlagen | SQLite (`$HEDDLE_HOME/heddle.db`), nicht in Git |
| Mod `fabric` (Tickets, Inbox, Timeline) | `mods/fabric/` |
| Layout | `layouts/fabric.json` |
| Daten | `$HEDDLE_HOME`, Standard `~/.local/share/heddle/` (SQLite `heddle.db`, Lesemodelle, Sicherungen; nicht getrackt) |

## Benutzen

```sh
heddle new "Ein Satz, was passieren soll" --repo ~/code/projekt   # weckt den Orchestrator
heddle list
heddle show T-1
heddle comment T-1 --from mensch "@zap bitte …"                   # weckt zap
heddle tick                                                       # Stillstand beheben
heddle accept T-1                                                 # Merge nach Prüfung
```

Im Layout `fabric`:

| Taste | Wirkung |
|---|---|
| `cmd-shift-n` | Neues Ticket |
| `cmd-shift-1` | Tickets-Panel ein/aus |
| `cmd-shift-2` | Timeline-Panel ein/aus |

Die Inbox steht in der Seitenleiste unter den Agents.

Ein Repo braucht `.fabric/verify.sh` für `heddle verify`.

## Prüfen

```sh
node --test mods/fabric/test/
node --test mods/fabric-sidebar/test/
node --test mods/agents-filtered/test/
herdr-app check mods/fabric
```

Für UI-Nachweise je Ticket-Worktree: `heddle preview start ID` startet eine eigene Instanz unter `/tmp/heddle-preview/<ID>/` mit kopierten Einstellungen, Mods und CLI, privatem `HOME` und eigenem Core (Demo-Ticket statt echter Daten). `heddle preview shot ID` legt ein PNG an und hängt es wie `heddle attach` an (Akteur: `--from`, sonst `assignee`, sonst `mensch`); `heddle preview stop ID` beendet App und Core und entfernt das Verzeichnis.

## Regel für Arbeit an diesem Repo

Arbeit, die an Agenten geht, läuft ausschließlich über `heddle`-Tickets (`heddle new` → Orchestrator → Agent im Worktree → `handover` → `accept`). Keine Nebenwege über interne Subagenten oder Chat.
