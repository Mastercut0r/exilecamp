# Agent Guidelines

## Orientierung & Source of Truth
- **Architektur & Fachkonzept:** Lies zuerst `docs/CONCEPT.md` für Vision, Makro/Mikro-Workflow, Domain-Modell und bewusste Scope-Grenzen.
- **Backlog & Tasks:** **GitHub Issues** sind die einzige Source of Truth für offene Stories (`gh issue list`, `gh issue view <nr>`).
- **Workflow pro Issue:** 1 Issue = 1 isolierter Branch/Worktree = 1 Pull Request mit `Closes #<nr>` im PR-Body. Halte dich strikt an die Akzeptanzkriterien und den Out-of-Scope-Abschnitt des jeweiligen Tickets.

## Architektur-Leitplanken
- **Client-Only Web-App (M0–M2):** Kein Backend, keine Datenbank. Alle Berechnungen laufen im Browser.
- **Schichtung:**
  - `packages/domain`: Reine TypeScript-Fachlogik & gemeinsame Typen, **0 React-/Browser-Abhängigkeiten**, vollständig mit Vitest unit-getestet.
  - `packages/data-sync`: Deterministische PoB2-Daten-Pipeline + Zod-Validierung für `data/curated/*.yaml`.
  - `data/generated/`: **Niemals manuell editieren** – nur durch `pnpm sync-data` erzeugen.
  - `data/curated/`: Menschenlesbare YAML-Overrides (PR-freundlich, per Schema validiert).
  - `apps/web`: React + TypeScript + Vite + Tailwind SPA.
- **Keine exakte PoB-DPS-Engine nachbauen:** Support-Vergleiche nutzen transparente, erklärbare Orientierungsfaktoren und mehrdimensionale Spielgefühl-Profile.

## Bekannte PoB2-Daten-Fallstricke (verifiziert gegen PoE 2 `1.0`)
- **`tree.json` Kanten sind einseitig:** Beim Aufbau des Graphen Kanten zwingend symmetrisieren (`u ↔ v`), sonst erscheinen ~240 reguläre Notables als unerreichbar.
- **Anoint-Only Notables:** 17 Main-Tree-Notables haben keine Graph-Kanten und sind nur per Liquid-Emotion-`recipe` erreichbar (`anointOnly: true`).
- **BFS-Grenzen:** Multi-Source BFS darf niemals fremde `classesStart`-Knoten oder Ascendancy-Inseln durchqueren.
- **Support-Kompatibilität (RPN):** `requireSkillTypes` und `excludeSkillTypes` in `sup_*.lua` verwenden Postfix-/RPN-Logik (`SkillType.AND`, `SkillType.OR`, `SkillType.NOT`).

## Qualitäts-Check vor Abschluss
- Relevante Tests schreiben und ausführen (`pnpm test`).
- Typprüfung & Build verifizieren (`pnpm build` / `tsc`), sofern das jeweilige Package bereits existiert.
- Bei Änderungen an `data/curated/`: Schema-Validierung ausführen (`pnpm validate-curated`).
