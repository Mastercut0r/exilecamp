<img src="assets/icon.svg" width="64" height="64" alt="">

# PoE 2 Hybrid Build & Support Planner

Client-only TypeScript monorepo for exploratory *Path of Exile 2* build planning (Macro Combo Board + Micro Support Workbench + Passive Tree Notable Advisor).

See [docs/CONCEPT.md](docs/CONCEPT.md) for architecture and workflow details, and GitHub Issues for the active backlog.

## Quickstart

**Prerequisites:** Node.js `>= 22.15` and `pnpm` (`10+`).

```bash
pnpm install
pnpm test
pnpm dev
```

## Scripts

- `pnpm dev` – Start the client-only React web app (`apps/web`)
- `pnpm test` – Run all Vitest unit tests across workspace packages
- `pnpm typecheck` – Run strict TypeScript checks across all packages
- `pnpm build` – Typecheck all packages and build the production SPA bundle
- `pnpm sync-data` – Sync & compile PoB2 game data into `data/generated/` *(implemented in S1.2)*
- `pnpm validate-curated` – Validate curated YAML overlays in `data/curated/` *(implemented in S1.3)*

## German names

Run `pnpm sync-data` once to cache RePoE's German gem and passive tree exports, then use `pnpm sync-data --offline`. Gems match by item ID or, when IDs differ, by unambiguous primary granted effect. Main-tree notables and ascendancy nodes match by node ID. Entries in `data/curated/translations.de.yaml` take precedence; class-specific notable variants are translated only there (`notableVariants`), as are options and renamed variants of ascendancy nodes (`ascendancyNames`). Missing names fall back to English.

## Workspace Layout

- `packages/domain` – Pure TypeScript domain models & logic (framework-free, unit-tested)
- `packages/data-sync` – PoB2 data pipeline & curated YAML schema validation
- `apps/web` – React + TypeScript + Vite + Tailwind CSS client-only SPA
- `data/curated` – Human-editable YAML overrides (PR-friendly)
- `data/generated` – Generated JSON data bundles (never edit manually)

## License

Copyright (c) 2026–2027 Mastercut0r.

Original source code, algorithms, and project-authored content in this repository are licensed under the [GNU General Public License v3.0 (`GPL-3.0-only`)](LICENSE).

Third-party game data, descriptions, names, and visual assets are excluded from this license, regardless of their location in the repository, and remain the intellectual property of Grinding Gear Games.

## Attribution & Disclaimer

This project is an unofficial, non-commercial community tool and is **not affiliated with, endorsed, sponsored, or specifically approved by Grinding Gear Games**. *Path of Exile 2* and all related game data, names, icons, and assets are trademarks and property of Grinding Gear Games.

Game data and passive tree icons are sourced from [PathOfBuildingCommunity/PathOfBuilding-PoE2](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2) (MIT) and official gem icon metadata/WebP assets via [repoe-fork/poe2](https://github.com/repoe-fork/poe2) (MIT).
