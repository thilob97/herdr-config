# herdr-app – Projekt-Steckbrief

## Zweck
Persönliche Herdr-Konfiguration (`~/.config/herdr-app`) plus **Fabric**: Der Mensch schreibt ein Ticket in einem Satz, der Orchestrator formuliert und verteilt, Agenten arbeiten und sprechen sich ausschließlich im Ticket ab. `@name` weckt den Genannten. Konzept: `docs/concept.md`.

## Nutzer
Ein Mensch (Thilo) als Auftraggeber und Abnehmer, dazu die Agenten aus dem Roster (SQLite, `heddle roster --json`): Orchestrator, Umsetzer `zap`, Prüferin `ada`.

## Architektur kurz
- CLI `heddle` (Go, Repo `thilob97/heddle`), installiert als `~/.local/bin/heddle`. Speicher ist SQLite unter `$HEDDLE_HOME`, Standard `~/.local/share/heddle/heddle.db` (nicht getrackt).
- Prompts, Roster und Vorlagen: in SQLite (`heddle prompt/roster/template …`).
- Mods (JS, Herdr-Mod-API): `mods/fabric/` (Fenster mit Tickets, Inbox, Timeline, Workflows, Pipelines, Repos, Team), `mods/fabric-sidebar/`, `mods/fabric-toast/`, `mods/agents-filtered/`.
- Workflows: Definitionen und Engine liegen im heddle-Repo.
- Vertrag für Daten, CLI, Wecken und Mod: `docs/fabric.md`; UI: `docs/fabric-ui.md`.

## Wichtige Befehle
```sh
.fabric/verify.sh                          # gesamter Nachweis (Schritte aus .fabric/pipeline.json)
node --test mods/fabric/test/              # Mod-Tests
herdr-app check mods/fabric                # Mod prüfen
heddle preview start|shot|stop ID          # UI-Nachweis je Worktree
```

## Konventionen
- Sprache in Code-Kommentaren, Ausgaben und Doku: Deutsch.
- Logik-Änderungen (`mods/*/*.js` außer `views/`) brauchen einen geänderten Test; `heddle handover` erzwingt das.
- CLI-Änderungen gehören ins heddle-Repo.
- UI-Kriterien werden per Screenshot über `heddle preview shot` belegt.
- Tests hängen nicht an der Wanduhr (`HEDDLE_NOW`).
- Dateien unter `.fabric/` committet `heddle` selbst.
- Regeln für Herdr, Mods, Layouts und Keys: `AGENTS.md`. Hier werden sie nicht wiederholt.

## Tabus
- Arbeit für Agenten läuft nur über `heddle`-Tickets, nicht über Chat oder interne Subagenten.
- Kein Merge und kein Push durch Agenten. `heddle accept` gehört dem Menschen.
- Keine zusätzlichen Laufzeit-Abhängigkeiten in den Mods.
- `data/`, `telemetry/` und Laufzeitdateien wie `*.sock` werden nicht committet.

## Links
- Repo: https://github.com/thilob97/herdr-config
- Lehren: `.fabric/lessons.md` · Entscheidungen: `.fabric/decisions.md`
- Recherche: `docs/factory-research.md` · QA-Läufe: `docs/qa/`