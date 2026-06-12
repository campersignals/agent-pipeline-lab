# agent-pipeline-lab

Spielwiese für eine Agent-Entwicklungs-Pipeline: Aufgaben werden von einem
Coding-Agent (Claude Code) als Branch + Pull Request umgesetzt, ein CI-System
prüft jeden PR mehrstufig, gemergt wird nur nach grünen Checks **und**
menschlicher Freigabe.

## Beispiel-App

Eine kleine REST-API für eine Aufgabenliste (Node.js / Express, In-Memory-Store):

| Methode | Pfad          | Beschreibung                                  |
| ------- | ------------- | --------------------------------------------- |
| GET     | `/tasks`      | Alle Aufgaben, optional `?status=`-Filter      |
| POST    | `/tasks`      | Aufgabe anlegen (`{ "title": "..." }`)         |
| GET     | `/tasks/:id`  | Einzelne Aufgabe                               |
| PATCH   | `/tasks/:id`  | `title` und/oder `status` ändern               |
| DELETE  | `/tasks/:id`  | Aufgabe löschen                                |

Gültige Status: `open`, `in_progress`, `done`. Eingaben werden validiert
(Pflichtfelder, Typen, Länge, Status-Enum); Fehler kommen als `400` mit
`{ "error": "..." }` zurück.

```bash
npm install
npm start          # API auf Port 3000
npm test           # Jest + Supertest, Coverage-Schwelle 80%
npm run lint       # ESLint
npm run build      # Syntax-Check + Smoke-Test
```

## Architektur der Pipeline

```
 Aufgabe (Mensch)
       │
       ▼
 ┌─────────────────────┐
 │  Claude Code        │  arbeitet nach CLAUDE.md:
 │  (Agent)            │  eigener Branch feat/... oder fix/...,
 └─────────┬───────────┘  lokal lint + test + build grün
           │
           ▼  öffnet Pull Request (niemals Merge)
 ┌─────────────────────────────────────────────┐
 │  Stufe 1: Deterministische Gates (ci.yml)   │
 │  ┌──────┐ ┌──────────────┐ ┌───────┐ ┌─────┐│
 │  │ lint │ │ test (cov80) │ │ build │ │audit││
 │  └──────┘ └──────────────┘ └───────┘ └─────┘│
 └─────────┬───────────────────────────────────┘
           │  alle grün
           ▼
 ┌─────────────────────────────────────────────┐
 │  Stufe 2: Agent-Review (agent-review.yml)   │
 │  ┌─────────────────┐  ┌──────────────────┐  │
 │  │ security-review │  │ logic-review     │  │
 │  │ (Claude)        │  │ (Claude)         │  │
 │  └─────────────────┘  └──────────────────┘  │
 └─────────┬───────────────────────────────────┘
           │  alle grün
           ▼
 ┌─────────────────────┐
 │  Stufe 3: Mensch    │  Required Review + Branch Protection,
 │  (Review + Merge)   │  nur der Mensch merged nach main
 └─────────────────────┘
```

**Prinzip:** Der Agent liefert ausschließlich PRs. `main` ist durch Branch
Protection geschützt; gemergt wird erst, wenn alle deterministischen Checks,
beide Agent-Reviews und mindestens ein menschliches Review grün sind.

## Repository-Struktur

```
src/app.js                          Express-App (Routen + Validierung)
src/server.js                       Einstiegspunkt (Port-Binding)
test/tasks.test.js                  Testsuite (Jest + Supertest)
scripts/build-check.js              "Build": Syntax-Check + Smoke-Test
scripts/agent-review.js             Stufe 2: Claude-Review (security/logic)
CLAUDE.md                           Verbindliche Arbeitsregeln für den Agent
.github/workflows/ci.yml            Stufe 1: lint / test / build / audit
.github/workflows/agent-review.yml  Stufe 2: Claude-Reviews jedes PRs
```

## Agent-Reviews (Stufe 2)

Jeder PR wird von Claude (`claude-opus-4-8`) zweimal reviewt: `security-review`
(Injection, Eingabevalidierung, Secrets, Dependencies, AuthZ) und
`logic-review` (Korrektheit vs. PR-Beschreibung, Edge Cases, fehlende Tests,
CLAUDE.md-Regelverstöße). Das Ergebnis wird als PR-Kommentar gepostet; bei
Findings mit Severity high/critical wird der Check rot und blockiert den Merge.

Benötigt das Repo-Secret **`ANTHROPIC_API_KEY`** (Settings → Secrets and
variables → Actions). Solange es fehlt, werden die Reviews mit Warnhinweis
übersprungen und die Checks bleiben grün.

## Phasen

- **Phase 1** ✅ Fundament: App, Tests, Arbeitsregeln
- **Phase 2** ✅ Deterministische CI-Gates
- **Phase 3** ✅ Claude-Anbindung der Review-Jobs (security-review, logic-review)
