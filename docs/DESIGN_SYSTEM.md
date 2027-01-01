# UI Design System – „Wraeclast Brass & Smoked Umber“

> **Status:** Verbindliche UI-Spezifikation für `apps/web`  
> **Leitbild:** Eine schnelle, moderne Dark-Web-App mit ruhiger *Path of Exile 2*-DNA (Smoked Umber, Antik-Messing, Pergament-Typografie, präzise Ecken) – ohne schwere Spiel-Texturen und ohne visuelle Verwechslung zwischen klickbaren Bedienelementen und statischen Informationen.

---

## 1. Kernprinzip: Strikte Affordance-Grammatik

Das zentrale Problem historischer Ad-hoc-Styles war ein Einheits-Look (*„dunkler Kasten + 1 px farbiger Rahmen“*) für alles – Buttons, Filter, Status-Infos und Tooltips.

**Goldene Regel:** *Nur was eine Aktion auslöst oder einen Zustand umschaltet, erhält haptische Tiefe und einen Button-/Control-Rahmen. Statische Informationen und Hover-Erklärungen sind immer flach und rahmenlos.*

| Element-Klasse | Interaktion | Visuelle Signatur | Radius | Primitive (`components/ui/`) |
| :--- | :--- | :--- | :--- | :--- |
| **1. Action Buttons** | **Klickbar** (führt Aktion aus) | Solide/deckende Fläche, **PoE-2-Doppelrahmen-Signatur** (äußerer Messing-/Crimson-Rand + dunkle Innenfuge + feiner Top-Glanz), Schatten, `cursor: pointer`, `active:translate-y-px` | `4 px` (`--radius-control`) | `Button` |
| **2. Controls & Toggles** | **Klickbar** (schaltet Zustand um) | **Track & Thumb:** Gruppen in vertiefter Obsidian-Rinne mit erhabenem Messing-Thumb. Einzelschalter (`ToggleChip`) mit quadratischer Checkbox-Optik (`✓`) + feiner Innenfuge | `4 px` (Container/Chip), `3 px` (Thumb) | `SegmentedControl`, `ToggleChip`, `Select`, `TextInput`, `RangeSlider` |
| **3. Status, Meta & Callouts** | **Nicht klickbar** | **Komplett flach & rahmenlos:** Status über leuchtenden 6-px-Punkt + Text; Metadaten (`Tier 1`, `Schema v1`) als schlichte Mono-Typografie mit Trennpunkt (`·`); Hinweise als Callout mit **linker Akzent-Leiste** (`border-l-2`), niemals 4-seitiger Rahmen | `0` (Inline) / `0 3px 3px 0` (Callout) | `StatusBadge`, `Callout` |
| **4. Hover-Erklärungen** | **Hover / Fokus / Tap** (Tooltip, keine Mutation) | **Kein Button-Rahmen:** Flacher, sanft getönter 3-px-Chip ohne Border mit **gold-/ton-gepunkteter Unterstreichung** (angelehnt an PoE 2s unterstrichene Begriffe) und `cursor: help` | `3 px` (`--radius-chip`) | `InfoTrigger` (genutzt von `ScalingGlossaryTooltip` & `IngameKeywordTooltip`) |

---

## 2. Farb- & Ebenen-Tokens (`@theme` in `apps/web/src/index.css`)

Statt kühlem Blau-Slate (`slate-900`) und knalligem Amber nutzt die App warme Obsidian-/Umber-Flächen, Pergament-Text und gedämpftes Antik-Messing.

### 2.1 Tiefenebenen (Surfaces)

| Token | Hex | Verwendung |
| :--- | :--- | :--- |
| `--color-surface-canvas` | `#090807` | App-Hintergrund (tiefstes Obsidian) |
| `--color-surface-panel` | `#110f0c` | Große Sektionen & Boards (`SectionPanel`) |
| `--color-surface-card` | `#171410` | Karten-Flächen (`SupportFamilyCard`, `SkillSlotCard`) |
| `--color-surface-card-header` | `#211c14` | Smoked-Bronze-Kopfzeilen auf `SectionPanel` (Gradient `#241e16` → `#19150f`) |
| `--color-surface-inset` | `#0b0907` | Vertiefte Rinnen: Inputs, Selects, `SegmentedControl`-Tracks |
| `--color-surface-elevated` | `#201b14` | Modals, Popovers, Tooltips |

### 2.2 Rahmen (Borders)

| Token | Wert | Verwendung |
| :--- | :--- | :--- |
| `--color-border-hairline` | `#292219` | Innere Trennlinien, dezente Container |
| `--color-border-card` | `#3b3123` | Äußere Karten- & Panel-Rahmen |
| `--color-border-brass-dim` | `#5c4c31` | Sekundäre Eingabefelder & ruhende Controls |
| `--color-border-brass` | `#9c814b` | Aktive Controls, Fokus, Doppelrahmen-Kante |
| `--color-border-brass-bright` | `#cfb170` | Hover-Hervorhebung, Primary-Button-Kante |
| `--color-border-socketed` | `rgba(88, 176, 122, 0.45)` | Aktive/gesockelte Karten-Umrandung |

### 2.3 Typografie-Farben

| Token | Hex | Verwendung |
| :--- | :--- | :--- |
| `--color-ink-primary` | `#ece4d4` | Primärer Pergament-Text (hoher Kontrast auf Umber/Obsidian) |
| `--color-ink-secondary` | `#bfb49f` | Fließtext, Skill-/Support-Beschreibungen, inaktive Toggles |
| `--color-ink-muted` | `#847966` | Metadaten (`Tier 1`, Tags, Hilfetexte, Placeholder) |

### 2.4 Semantische Akzente

| Rolle | Token | Wert | Verwendung |
| :--- | :--- | :--- | :--- |
| **Antique Brass** | `--color-accent-brass` / `--color-accent-brass-bright` | `#c5a664` / `#e3c888` | Primäre Aktionen, aktiver Auswahlzustand, Fokus, Profil-Match |
| **Moss Jade** | `--color-accent-jade` | `#5ec285` | Gesockelter Zustand, positive Skalierung, `100% Mana (No penalty)`, `Saved locally` |
| **Blood Seal** | `--color-accent-crimson` / `--color-accent-crimson-rim` | `#d96b64` / `#9e4540` | Destruktive Buttons (`Remove`, `Delete`), Trade-offs, Konflikte |
| **Frost Hint** | `--color-accent-frost` | `#72b4de` | Zusätzliche Mechaniken (`addsProduces`), Cross-Slot-Hinweise, Cold/Spirit-Akzente |
| **Lineage Violet** | `--color-accent-lineage` | `#c084d4` | Lineage-Support-Kennzeichnung |

---

## 3. Strikte Ecken- & Form-Regeln (0 ovale Pills)

Alle UI-Elemente nutzen exakt **3 Radien**:

| Token | Wert | Verwendung |
| :--- | :--- | :--- |
| `--radius-chip` | `3px` | Flache `InfoTrigger`-Chips, innere `SegmentedControl`-Thumbs, kleine Checkbox-Quadrate (`2px`) |
| `--radius-control` | `4px` | **Alle** interaktiven Controls: `Button`, `ToggleChip`, `SegmentedControl`-Track, `Select`, `TextInput` |
| `--radius-card` | `8px` | `SurfaceCard`, `SectionPanel`, Modals, Popovers (`4px`–`6px` bei kompakten Tooltips) |

**Verbot von ovalen Pills:** `rounded-full` ist im gesamten Frontend **ausschließlich** erlaubt für:
1. Runde Spiel-Icons: Gem-Orbs (`GemIconOrb`) und Notables (`PassiveIcon`),
2. Kleine runde Status-Punkte (`6px`–`8px`, z. B. gesockelter Punkt),
3. Runde SVG-Indikatoren (z. B. Radar-Chart-Punkte).

Alle Status-Labels, Tags, Filter und Buttons sind **konsequent kantig-eckig**.

---

## 4. Typografie-Hierarchie

- **Body & UI-Controls (`--font-sans`):** Klare System-Sans-Serif (`Inter`, System-Stack) für maximale Lesbarkeit bei dichten Build-Daten, Beschreibungen und Buttons.
- **Display-Akzente (`--font-display`):** Zurückhaltende Serif-Schrift (`"Palatino Linotype", "Book Antiqua", Georgia, serif`) **ausschließlich** für:
  - Sektions-Header-Leisten (`SectionPanel`, Großbuchstaben, `tracking-[0.08em]`),
  - Römische Stage-Ziffern (`I`, `II`, `III`) im `SegmentedControl`,
  - Callout-Überschriften & Tooltip-Titel,
  - Das `P2`-App-Emblem.
- **Zahlen & Technik-Metadaten (`--font-mono`):** `Tier 1`, `Schema v1`, Multiplikator-Formeln.

---

## 5. Signatur-Rezepte der UI-Primitives (`apps/web/src/components/ui/`)

### 5.1 `Button`
Varianten: `primary` | `secondary` | `danger` | `ghost` · Größen: `sm` (`28–30px`) | `md` (`34px`)
- **`primary`:** Gebürstetes Antik-Messing (`linear-gradient(180deg, #cfb069, #9f7d3a)`), dunkler Obsidian-Text (`#120e08`), Kante `#ebd091`, innerer Top-Glanz + Drop-Shadow.
- **`secondary` („SUCHE“-Hommage):** Smoked Umber (`#262016` → `#17130d`) mit dezentem warmem Boden-Glanz, **Doppelrahmen** (`border: #7d6740` + `inset 0 0 0 1px #0c0a07`), Pergament-Text `#ece4d4`. Beim Hover hellt der Messing-Rand auf (`#b4965b`) und der Boden-Glanz verstärkt sich.
- **`danger` („Blood Seal“):** Oxidiertes Blutrot (`#4b1b1a` → `#2e0f0f`) mit Doppelrahmen (`border: #9e4842` + dunkle Innenfuge `#140707`), Text `#f8d8d4`.
- **`ghost`:** Transparent im Ruhezustand (z. B. `Cancel`, `Clear all`), weicher Umber-Hover.
- **Disabled:** Flach, ohne Schatten/Glanz, `cursor-not-allowed`, gedämpfter Text (`#5e5547`).

### 5.2 `SegmentedControl`
- Vertiefte Obsidian-Rinne (`#0b0907`, `border: #352c1f`, `shadow-inner`).
- Aktiver Thumb: Erhabener Messing-Umber-Tab (`#3a2f1d` → `#261e12`, `border: #a6884d`, Text `#f3dc9e`).
- Unterstützt optional `roman`-Styling für Gem-Stages (`I / II / III`) und einen 6-px-Jade-Indikatorpunkt für den aktuell gesockelten Zustand.
- Mit `onClear` ist die Auswahl optional: Erneutes Drücken der aktiven Option hebt sie auf (z. B. „Muss“ / „Wäre schön“ bei Notables).

### 5.3 `ToggleChip`
- Ersetzt gemischte ovale/eckige Filter- & Focus-Tag-Buttons.
- Jede Chip-Fläche zeigt links eine kleine quadratische **Checkbox (`12×12 px`, `2 px` Radius)** mit `✓` im aktiven Zustand – dadurch auf einen Blick als an-/abwählbarer Schalter erkennbar.

### 5.4 `StatusBadge` (explizit nicht klickbar)
- Rendert niemals als Button-Kasten oder Pill.
- Varianten:
  - `socketed` / `saved`: leuchtender `6px`-Jade-Punkt + grüner Inline-Text (`#5ec285`).
  - `unsaved`: `!` statt Punkt + roter Inline-Text (`#d96b64`), Gegenstück zu `saved`.
  - `meta`: schlichter Mono-Text (`#847966`), getrennt per `·`.
  - `highlight`: `✦`-Icon + warmer Goldtext (`#e3c888`), komplett ohne Rahmen/Hintergrund.
  - `lineage`: dezenter Violett-Inline-Indikator (`#c084d4`).

### 5.5 `InfoTrigger` (Hover / Fokus / Tap)
- Einheitliche Hülle für `ScalingGlossaryBadge` und `IngameKeywordBadge`.
- Flacher, **rahmenloser** `3px`-Chip (`bg-[#ece4d4]/[0.05]` bzw. semantische Soft-Tönung) + gepunktete Unterstreichung (`border-b border-dotted`) + `cursor-help`.
- `leading` setzt ein dekoratives Icon vor den Text, ohne es zu unterstreichen. Notables erscheinen immer als `PassiveNotableBadge` (Icon + Name + Tooltip), nie nur als Name. Keystones tragen einen doppelten Messing-Rahmen.
- Stat-Zeilen und Skill-Beschreibungen zeigt `GameText`. Genannte Skills und Spielbegriffe bekommen dort denselben `InfoTrigger`, auch innerhalb eines Tooltips.
- Popover nutzt `--color-surface-elevated` (`#201b14`), Messing-Rahmen (`#7a643d`) und innere dunkle Fuge (`inset 0 0 0 1px #0d0b08`).

### 5.6 `Callout`
- Linke `2px`-Akzentlinie + sanfter horizontaler Verlauf (kein 4-seitiger Rahmen).
- Töne: `brass` (`Playstyle & Feel Note`), `crimson` (`Trade-offs & Restrictions`), `frost` (`Used in other slot`), `jade` (positive Hinweise).

### 5.7 `SurfaceCard` & `SectionPanel`
- `SectionPanel`: Umrahmt größere Bereiche mit optionaler Smoked-Bronze-Kopfzeile (`#241e16` → `#19150f`, Serif-Überschrift in `#e3c888`).
- `SurfaceCard`: Einheitliche Karte (`#171410`, `border: #3b3123`, `8px` Radius) mit Varianten `default`, `socketed` (subtiler Jade-Oberlauf + Jade-Rand), `empty` (gestrichelter Rahmen).

### 5.8 Streckenplan (`PassiveRoutePlan`, `PassiveRouteMap`)
- Linien und Punkte sind ein dekoratives SVG. Die Notables liegen als fokussierbare `PassiveNotableMarker` darüber.
- Zustände unterscheiden sich nie nur durch Farbe: „Muss“ = durchgezogener, „Wäre schön“ = gestrichelter Rahmen. Außerhalb des Limits: hohle Punkte, dünne Linien, graue Icons.
- Ziele, deren Marker sich auf der Karte überdecken würden, teilen sich einen Marker. Er zeigt jeden Punkt mit seinem Zustand, der Tooltip alle Notables. Marker sind mindestens 24 × 24 px groß.
- Die Karte steht rechts neben „Route als Liste“ und bleibt beim Scrollen sichtbar, auf schmalen Bildschirmen nur mit aktiver Markierung. Ein Klick auf ein Notable im Panel zeigt es dort mit Icon, Frost-Ring und Pfeil an der exakten Position. Die übrigen Marker treten zurück. Ein erneuter Klick auf dasselbe Notable hebt die Markierung auf und schließt den Tooltip.
- Verschwindet das fokussierte Element, setzt `useFocusFallback` den Fokus auf den nächsten Eintrag, sonst auf die Überschrift des Bereichs. Neue Bereiche und Einträge tragen dafür `data-focus-region` und `data-focus-item`.
- „Route zurücksetzen“ (`danger`, nur mit gemerkten Notables) fragt an derselben Stelle nach. Der Fokus liegt dann auf „Abbrechen“, `Escape` bricht ab.
- `RangeSlider` steht immer zusammen mit einem Zahlenfeld.
- Vorschlag und Hinweise wechseln gemeinsam und erst mit dem fertigen Ergebnis. Solange sie berechnet werden, ist ihr Platz schon reserviert.
- Schlägt die Berechnung fehl, ersetzt ein `Callout` (`crimson`, `role="alert"`) mit „Erneut versuchen“ die Route. Eine veraltete Route oder veraltete Punkte werden nie gezeigt.

### 5.9 Fehleransicht (`ErrorNotice`, `AppErrorView`)
- Fällt ein Tab oder die ganze App beim Rendern aus, ersetzt sie nur diesen Teil: `SectionPanel` mit `Callout` (`crimson`, `role="alert"`), „Neu laden“ (`primary`) und „Builds exportieren“ (`secondary`).
- Sie darf nie Build-Daten auswerten, denn diese können den Fehler auslösen. Der Export gibt den gespeicherten Text unverändert aus.

### 5.10 Kopfbereich auf dem Handy (`HeaderBar`)
- Auf Handys ist der Kopfbereich eingeklappt, sichtbar bleibt nur der Menü-Knopf unten links (44 × 44 px). Er öffnet das Panel von links mit Tabs, Build-Auswahl, Import/Export und Sprache.
- „Oben anzeigen“ im Panel macht daraus die waagerechte Leiste, „Links einklappen“ in der Leiste macht es rückgängig. `use-header-placement.ts` merkt sich die Wahl. Breitere Bildschirme zeigen immer die Leiste.
- Das `<header>`-Element bleibt in beiden Formen dasselbe und `sticky`, eingeklappt mit Höhe 0. Daran messen `scroll-below-header.ts` und `PassiveRouteMap`, wie viel Platz oben verdeckt ist.

---

## 6. Globale Base-Regeln & Barrierefreiheit

In `apps/web/src/index.css` werden folgende Regeln zentral verankert:
1. **Tailwind-v4-Cursor-Korrektur:** `button:not(:disabled), [role="button"]:not([aria-disabled="true"]) { cursor: pointer; }`
2. **Einheitlicher Fokus-Ring:** `:focus-visible` mit `2px solid #e3c888` und `2px` Offset für Tastaturnavigation.
3. **Kontrast:** Primärtext (`#ece4d4`) auf Card (`#171410`) liegt bei > 13:1 (WCAG AAA); Sekundärtext (`#bfb49f`) liegt bei > 8:1 (WCAG AAA).

---

## 7. Do / Don't für neue Features

- **DO:** Nutze für jeden neuen Button, Toggle, Switch, Status-Hinweis, Callout und Tooltip-Trigger die Primitives aus `apps/web/src/components/ui/`.
- **DO:** Halte statische Metadaten und Profil-Matches flach und rahmenlos.
- **DON'T:** Keine neuen Ad-hoc-`<button className="rounded-lg border border-amber-500/40 ...">`-Styles in Feature-Komponenten schreiben.
- **DON'T:** Keine neuen `rounded-full`-Pills für Text-Badges oder Tags einführen.
- **DON'T:** Keine Edit-Icons (`✎`) auf nicht-klickbaren Info-Badges verwenden.
- **DON'T:** Keine schweren Bitmap-Texturen oder Spiele-Ornamente, die die Lesbarkeit oder Ladezeit beeinträchtigen.
