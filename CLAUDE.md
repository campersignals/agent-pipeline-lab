# CLAUDE.md — Verbindliche Arbeitsregeln für dieses Repository

Diese Regeln gelten für **jede** Aufgabe, die ein Agent (Claude Code) in diesem
Repository umsetzt. Sie sind nicht optional.

## Branching

- **Niemals direkt auf `main` arbeiten oder committen.**
- Jede Aufgabe bekommt einen eigenen Branch mit sprechendem Namen:
  - `feat/<kurzbeschreibung>` für neue Features
  - `fix/<kurzbeschreibung>` für Bugfixes
  - `chore/<kurzbeschreibung>` für Wartung/Tooling
- Branch immer von einem aktuellen `main` abzweigen.

## Abschluss einer Aufgabe

- Jede Aufgabe endet mit einem **Pull Request** gegen `main` — **niemals mit einem Merge**.
- Mergen ist ausschließlich Sache des Menschen, nach grünen Checks und Review.
- Ein PR pro Aufgabe; keine Sammel-PRs mit mehreren unabhängigen Änderungen.

## Qualitäts-Gates vor jedem PR (lokal, alle müssen grün sein)

```bash
npm run lint    # ESLint, keine Errors
npm test        # Jest mit Coverage, Schwelle 80% (Lines/Statements/Functions/Branches)
npm run build   # Syntax-Check + Smoke-Test
```

Erst wenn alle drei lokal grün sind, darf der PR eröffnet werden.

## Dependencies

- **Keine neuen Dependencies ohne Begründung im PR-Text.**
- Die Begründung muss enthalten: wofür die Dependency gebraucht wird, warum es
  nicht ohne geht (oder mit Bordmitteln), und ob Alternativen geprüft wurden.
- Gleiches gilt für devDependencies.

## PR-Beschreibung (Pflichtstruktur)

Jeder PR-Text enthält drei Abschnitte:

1. **Was** — Welche Änderung wurde gemacht (kurz, konkret).
2. **Warum** — Welches Problem/welche Aufgabe sie löst.
3. **Getestet** — Welche Tests wurden ausgeführt/ergänzt, was wurde manuell
   geprüft, und das Ergebnis (z.B. "alle 24 Tests grün, Coverage 95%").

Bei neuen Dependencies zusätzlich der Abschnitt **Dependencies** mit Begründung.

## Sonstiges

- Tests für neues Verhalten gehören in denselben PR wie das Verhalten.
- Coverage-Schwelle (80%) darf nicht durch Ausschluss von Dateien aus der
  Coverage-Messung umgangen werden.
- CI-Workflows (`.github/workflows/`) nur ändern, wenn das die explizite
  Aufgabe ist — niemals nebenbei, um Checks grün zu bekommen.
