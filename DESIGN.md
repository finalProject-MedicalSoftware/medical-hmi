---
name: NEVO HMI Settings
description: The nurse and technician settings world of the NEVO medicine-delivery robot tablet, where the robot link is a real object on a bench.
colors:
  bg: "#f3f6f7"
  bg-2: "#eaf2f3"
  surface: "#ffffff"
  sunk: "#f5f8f9"
  primary: "#0ea5a6"
  dark: "#087f83"
  deep: "#065f61"
  light: "#e0f7f7"
  mint: "#eef9f9"
  ink: "#111827"
  graphite: "#374151"
  muted: "#5c6b71"
  line: "#e3eaec"
  line-2: "#cfdcdf"
  red: "#d7263d"
  red-bg: "#fdecee"
  red-ink: "#9f1a2c"
  amber: "#f59e0b"
  amber-bg: "#fff6e4"
  amber-ink: "#8a4b06"
  green: "#0e9f6e"
  green-bg: "#e6f7f0"
  green-ink: "#0a6b4b"
  idle: "#9fb0b5"
  slate-wash: "#eef2f4"
  console: "#0f2a2b"
typography:
  display:
    fontFamily: "Plus Jakarta Sans, ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "26px"
    fontWeight: 800
    lineHeight: 1.1
    letterSpacing: "-0.03em"
  headline:
    fontFamily: "Plus Jakarta Sans, ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "23px"
    fontWeight: 800
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  headline-sm:
    fontFamily: "Plus Jakarta Sans, ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "21px"
    fontWeight: 800
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Plus Jakarta Sans, ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "18px"
    fontWeight: 800
    lineHeight: 1.45
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Plus Jakarta Sans, ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.45
  body-strong:
    fontFamily: "Plus Jakarta Sans, ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "15px"
    fontWeight: 700
    lineHeight: 1.45
  label:
    fontFamily: "Plus Jakarta Sans, ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "14px"
    fontWeight: 700
  label-sm:
    fontFamily: "Plus Jakarta Sans, ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "13px"
    fontWeight: 700
  caption:
    fontFamily: "Plus Jakarta Sans, ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.45
  numeral:
    fontFamily: "Plus Jakarta Sans, ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "26px"
    fontWeight: 800
    fontFeature: "\"tnum\" 1"
  mono:
    fontFamily: "ui-monospace, SF Mono, Menlo, Consolas, monospace"
    fontSize: "12.5px"
    fontWeight: 400
    fontFeature: "\"tnum\" 1"
rounded:
  panel: "24px"
  choice: "18px"
  frame: "16px"
  control: "14px"
  inner: "12px"
  pill: "999px"
spacing:
  hair: "4px"
  tight: "6px"
  snug: "8px"
  actions: "10px"
  cozy: "12px"
  row: "14px"
  section: "16px"
  gutter: "24px"
  panel-pad: "20px 22px"
components:
  panel:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.panel}"
    padding: "20px 22px"
  button:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.control}"
    padding: "0 18px"
    height: "48px"
  button-hover:
    backgroundColor: "{colors.sunk}"
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.surface}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.control}"
    padding: "0 18px"
    height: "48px"
  button-primary-hover:
    backgroundColor: "{colors.dark}"
  button-danger:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.red-ink}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.control}"
    padding: "0 18px"
    height: "48px"
  button-danger-hover:
    backgroundColor: "{colors.red-bg}"
  button-quiet:
    backgroundColor: "{colors.sunk}"
    textColor: "{colors.ink}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.control}"
    padding: "0 18px"
    height: "48px"
  button-close:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.surface}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "0 16px 0 18px"
    height: "44px"
  tab:
    backgroundColor: "rgba(255, 255, 255, 0.55)"
    textColor: "{colors.graphite}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "44px"
  tab-hover:
    backgroundColor: "{colors.surface}"
  tab-active:
    backgroundColor: "{colors.light}"
    textColor: "{colors.deep}"
  chip:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.graphite}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.pill}"
    padding: "0 13px"
    height: "34px"
  chip-group:
    backgroundColor: "{colors.light}"
    textColor: "{colors.deep}"
  input:
    backgroundColor: "{colors.sunk}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "0 14px"
    height: "48px"
  input-focus:
    backgroundColor: "{colors.surface}"
  code-cell:
    backgroundColor: "{colors.sunk}"
    textColor: "{colors.ink}"
    typography: "{typography.numeral}"
    rounded: "{rounded.control}"
    height: "60px"
  switch:
    backgroundColor: "{colors.line-2}"
    rounded: "{rounded.pill}"
    width: "52px"
    height: "32px"
  switch-on:
    backgroundColor: "{colors.primary}"
  segmented:
    backgroundColor: "{colors.sunk}"
    rounded: "{rounded.frame}"
    padding: "4px"
  segmented-option:
    textColor: "{colors.graphite}"
    typography: "{typography.label}"
    rounded: "{rounded.inner}"
    padding: "0 16px"
    height: "40px"
  segmented-option-active:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.deep}"
  choice:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.choice}"
    padding: "14px"
  choice-selected:
    backgroundColor: "{colors.mint}"
  note:
    backgroundColor: "{colors.sunk}"
    textColor: "{colors.graphite}"
    rounded: "{rounded.control}"
    padding: "12px 14px"
  note-warn:
    backgroundColor: "{colors.amber-bg}"
    textColor: "{colors.amber-ink}"
  note-bad:
    backgroundColor: "{colors.red-bg}"
    textColor: "{colors.red-ink}"
  note-ok:
    backgroundColor: "{colors.green-bg}"
    textColor: "{colors.green-ink}"
  status-pill:
    backgroundColor: "{colors.sunk}"
    textColor: "{colors.graphite}"
    rounded: "{rounded.pill}"
    padding: "0 10px"
    height: "28px"
  fact:
    backgroundColor: "{colors.sunk}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "10px 12px"
  frame-log:
    backgroundColor: "{colors.console}"
    textColor: "#cfe7e7"
    typography: "{typography.mono}"
    rounded: "{rounded.frame}"
---

# Design System: NEVO HMI Settings

## Overview

**Creative North Star: "The Clean Bench"**

Settings is where a nurse or technician, standing beside the robot with seconds to spare, checks whether the tablet is talking to NEVO and fixes it when it is not. The world is pinned by the user to nevo-app's settings and must be recognised on sight: a cool, faintly teal light ground, white cards, NEVO Teal, Plus Jakarta Sans. Its one move of its own is the bench. The robot link is drawn as a physical object (the tablet in its cradle, the gateway with a six-pin lock, the robot), lit by the live connection state, never reduced to a status row.

Density is calm and mid-weight on a 1280×800 landscape tablet: a header, a horizontal rail of submenus, then two-column pages of white panels. Inside a panel, settings sit as hairline-divided rows with large controls (48px buttons and fields). The colour language is small and strict: teal says "chosen" or "do this", and connection health speaks only in green, amber and red. Every status is a full sentence followed by what to do next, and the recovery action lives in the same card as the cause.

Confirmed rejections from the direction contract: grids of identical icon-title-text cards, and error banners stacked on top of each other.

Scope: this file covers the Settings world only (`src/settings/`, tokens scoped on the `.nv` class, never on `:root`). The patient-facing kiosk (black stage, Atkinson Hyperlegible, 3D scenes and cyan accents in `src/styles.css`) is a separate incumbent world and is not documented here. The emergency-stop takeover (`.estop`) belongs to the kiosk world: a full field of emergency red (#b3122a), white Atkinson Hyperlegible type sized in `cqmin`, an octagon mark, and no animation. Do not mix the two worlds' materials.

**Key Characteristics:**
- Cool mist ground (Ward Mist to Teal Haze gradient with a soft teal glow top-right) under white 24px panels.
- NEVO Teal marks selection and the single primary action; green, amber and red carry connection health.
- Plus Jakarta Sans: 800 headings with tight negative tracking, 700 labels, 400 body; tabular numerals only where numbers are read.
- Soft, teal-tinted ambient shadows offset downward; coloured teal glow only under the selected or primary element.
- Isometric anatomy figures (link bench, pairing lock) as the signature: real objects that change with state.
- 2px line icons from one set (`src/ui/Icon.tsx`); no emoji, no glyph icons.

## Colors

A cool, low-chroma clinical palette: near-white surfaces on a teal-tinted mist, one saturated teal for choice and action, and a three-tone health family where every tint has its own ink.

### Primary
- **NEVO Teal** (#0ea5a6): the brand voice. Fills the "on" switch track, the range fill and slider ring, the tick on a selected choice, the caret, and the focus ring (mixed at 55%). Inside the bench figure it is the live signal itself: flowing radio arcs and the lit robot LED band.
- **Deep Teal** (#087f83): fill of the primary button (white label at 4.8:1), icon ink in the brand mark and choice icons, range readouts, the lit lock bar in the figures.
- **Lagoon Ink** (#065f61): text on teal tints (active tab, group chip, active segment, text selection).
- **Teal Wash** (#e0f7f7): the active tab and the group chip; also the selection highlight.
- **Mint Glass** (#eef9f9): fill of a selected choice card and a selected medicine row.

### Neutral
- **Ward Mist** (#f3f6f7): page ground, top of the shell gradient.
- **Teal Haze** (#eaf2f3): page ground, bottom of the shell gradient.
- **Card White** (#ffffff): panels, chips, the figure card, default buttons, focused inputs.
- **Well Gray** (#f5f8f9): inset wells: inputs and code cells at rest, facts, neutral notes, segmented tracks, quiet buttons, neutral pills.
- **Night Ink** (#111827): primary text and the Close button fill.
- **Graphite** (#374151): secondary text, tab and segment labels, field labels, neutral notes.
- **Slate Muted** (#5c6b71): descriptions, hints, fact labels, inactive tab icons (5.5:1 on white, 4.9:1 on Teal Haze).
- **Hairline** (#e3eaec): dividers between rows, choice card borders, segmented track border.
- **Rule Line** (#cfdcdf): borders of buttons and inputs, the header separator, rail group gaps, the switch "off" track, scrollbar thumb.
- **Idle Pebble** (#9fb0b5): the status dot when nothing is happening (idle or simulation).
- **Slate Wash** (#eef2f4): the neutral signal tile in the recovery card.
- **Console Teal-Black** (#0f2a2b): the one dark surface in this world: the frame log and the QR camera well.

### Tertiary (health tones)
- **Session Green** (#0e9f6e) on **Green Wash** (#e6f7f0) with **Green Ink** (#0a6b4b): an active session. Green carries the "ok" dot (with a 4px 15% halo), the ok signal tile, ok notes and pills.
- **Signal Amber** (#f59e0b) on **Amber Cream** (#fff6e4) with **Amber Ink** (#8a4b06): busy (connecting, retrying, pairing; the dot blinks) and warn (unpaired, UI ID in use).
- **Alarm Red** (#d7263d) on **Alarm Blush** (#fdecee) with **Alarm Ink** (#9f1a2c): bad states (failed, revoked, replaced, rejected), error fields, the danger button, the wrong-code lock.

### Named Rules
**The Teal Is Choice Rule.** In the controls, teal marks what is selected and the one primary action; connection health never borrows teal. Health speaks only through green, amber and red. The single exception is inside the bench figure, where teal is the live link itself.

**The Red Is Danger Rule.** Red appears only for danger: failed or revoked links, invalid fields, destructive actions. Never as decoration or emphasis.

**The Paired Ink Rule.** Every tinted background carries its own darker ink: Teal Wash with Lagoon Ink, Green Wash with Green Ink, Amber Cream with Amber Ink, Alarm Blush with Alarm Ink. The saturated tone (Session Green, Signal Amber, Alarm Red) is for dots, icons and lamps, not for text on its own tint.

## Typography

**Display Font:** Plus Jakarta Sans (with ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif), bundled locally at 400, 500, 600, 700 and 800.
**Body Font:** Plus Jakarta Sans.
**Label/Mono Font:** ui-monospace, SF Mono, Menlo, Consolas (frame log, addresses, instance IDs, inline code at 0.86em).

**Character:** One geometric humanist family doing everything, made confident by weight rather than size: heavy, tightly tracked headings over a quiet 400 body, with bold 700 labels that read at arm's length.

### Hierarchy
- **Display** (800, 26px, 1.1, -0.03em): the page title "Pengaturan" in the header, beside the NEVO wordmark (800, 17px, -0.02em).
- **Headline** (800, 23px, 1.2, -0.02em): the status sentence under the bench figure. Its smaller sibling **Headline-sm** (800, 21px, 1.2, -0.02em) titles the recovery card.
- **Title** (800, 18px, -0.02em): panel headings.
- **Body** (400, 15px, 1.45): the base size of the world. **Body-strong** (700, 15px) carries row titles and button labels; input values sit at 600.
- **Label** (700, 14px): rail tabs, segmented options, the Close button. **Label-sm** (700, 13px): header chips and field labels.
- **Caption** (400, 13px, 1.45, Slate Muted): panel and row descriptions, capped at 62ch in rows and 60ch under the figure. Hints drop to 12.5px; fact labels are 700 at 11.5px.
- **Numeral** (800, 26px, tabular): the six pairing-code cells.

### Named Rules
**The Heavy Headline Rule.** Every heading is 800 with negative tracking (-0.02em to -0.03em); body stays 400 and labels 700. Hierarchy comes from weight and tracking, not from a large size jump.

**The Tabular Opt-In Rule.** The world turns tabular figures off at its root and back on only where numbers are compared or re-read: readouts, facts, key-value values, code cells, counters, the log. Running text keeps proportional figures.

## Layout

The shell is a full-screen layer (or a docked column in the `?layout=sidebar` preview) built as three rows: header, submenu rail, scrolling main. The ground is a vertical gradient from Ward Mist to Teal Haze with a 1200×520 teal radial glow (10%) anchored past the top-right corner.

- **Header:** padding 18px 24px 10px. Left: a 44px white brand tile with the NEVO robot-head mark, the NEVO wordmark, a 1px × 34px Rule Line separator, the page title. Right: the group chip, the live connection chip, the robot chip ("TFRB5 · state"), and the Close button.
- **Rail:** one horizontal, scrollable row of tabs (gap 6px, padding 4px 24px 12px), scrollbar hidden and the last 40px faded by a mask. Groups (Sambungan, Pengalaman, Sistem) are separated by a 1px Rule Line gap. The active tab scrolls into view; a tab carries an 8px amber or red badge when its area needs attention.
- **Main:** padding 4px 24px 28px; pages are a grid with 16px gaps, max 1400px wide and centred.
- **Columns:** pages use two columns at 1.32fr / 0.88fr with a 16px gap, aligned to the top. A container query on the shell collapses them to one column at 980px or narrower; paired fields collapse at 640px.
- **Inside panels:** settings are rows: text left, control right, 14px vertical padding, 1px Hairline between rows (a stacked variant puts the control under the text). Choice cards auto-fit at 140px minimum with 10px gaps; facts sit three across with 8px gaps; action groups wrap with 10px gaps.
- **Rhythm:** 4, 6, 8, 10, 12, 14, 16 and 24px, with panels padded 20px 22px.

### Named Rules
**The Hairline Row Rule.** Inside a panel, settings stack as rows divided by 1px Hairline rules. Do not nest cards inside panels to separate settings.

## Elevation & Depth

A light, layered system: depth comes first from tone (mist ground, white panels, Well Gray insets) and second from one soft ambient shadow, always tinted with the world's teal-ink rather than neutral black and always offset downward with a negative spread. Coloured glow is reserved for the element that is selected or primary.

### Shadow Vocabulary
- **Ambient** (`box-shadow: 0 1px 2px rgba(15, 42, 43, 0.04), 0 10px 28px -12px rgba(8, 63, 66, 0.16)`): panels, the figure card, header chips, the brand tile, the Close button, the active segmented option.
- **Lift** (`box-shadow: 0 2px 4px rgba(15, 42, 43, 0.05), 0 18px 40px -16px rgba(8, 127, 131, 0.28)`): defined as a token, not used by any element in the current build.
- **Primary glow** (`box-shadow: 0 10px 24px -12px rgba(8, 127, 131, 0.75)`): under the primary button; removed when disabled.
- **Active-tab glow** (`box-shadow: 0 8px 20px -10px rgba(14, 165, 166, 0.45)`): under the current tab.
- **Selected-choice glow** (`box-shadow: 0 10px 22px -14px rgba(14, 165, 166, 0.6)`): under a selected choice card.
- **Focus halo** (`box-shadow: 0 0 0 4px rgba(14, 165, 166, 0.14)`): fields and code cells on focus; other elements get a 3px focus-visible outline of NEVO Teal at 55%, offset 2px.
- **Thumb** (`box-shadow: 0 2px 6px rgba(15, 42, 43, 0.25)` on the switch knob; `0 3px 8px rgba(8, 127, 131, 0.3)` on the slider thumb).

### Named Rules
**The Teal-Tinted Shadow Rule.** Every shadow is tinted from the teal-ink family and falls downward with a negative spread. No neutral black shadows, no hard offsets.

**The Glow Means Selected Rule.** A coloured teal glow appears only beneath the primary button, the active tab and a selected choice. Nothing else glows.

## Shapes

Soft and nested. Panels and the figure card round at 24px; choice cards at 18px; framed media (segmented tracks, the frame log, camera wells, medicine rows) at 16px; controls (buttons, fields, code cells, tabs, notes, facts, the brand tile) at 14px; segmented options and selects at 12px. Things that state or toggle rather than contain are full pills: header chips, status pills, the Close button, the switch. Borders are 1px and quiet (Hairline or Rule Line); selected states change the border to NEVO Teal rather than thickening it.

Figures use the anatomy isometric kit: rounded-rectangle extrusions and cylinders at 45° azimuth, four-tone face shading, 0.6px non-scaling edge strokes, a blurred halo underneath.

### Named Rules
**The Nested Radius Rule.** A shape inside another steps its radius down: panel 24, choice 18, frame 16, control 14, inner option 12. A child never rounds more than its container.

## Components

One vocabulary for every submenu (`src/settings/controls.tsx`): Panel, Row, Switch, Range, Seg, Btn, ConfirmBtn, Field, Note, CodeInput. New pages compose from these.

### Buttons
Tactile and plain: white with a Rule Line border by default, 48px tall, label at 700.
- **Shape:** gently rounded (14px); full-width when a panel's main action calls for it.
- **Primary:** Deep Teal (#087f83) fill, white label (4.8:1), primary glow; Lagoon Ink-deep (#065f61) on hover. One per area. NEVO Teal stays for non-text signals (switch track, range fill, focus ring); white text never sits on NEVO Teal.
- **Default:** Card White, Night Ink label; hover sinks to Well Gray with a darker border; press moves down 1px.
- **Danger:** white with Alarm Ink label and a pale red border; Alarm Blush on hover.
- **Quiet:** borderless Well Gray, for secondary exits (Putuskan, Batalkan perubahan, Tutup pemindai).
- **Busy:** label stays, icon is replaced by a 14px spinning ring in the current colour; the button stops taking input.
- **Disabled:** 45% opacity, glow removed.
- **Close:** a Night Ink pill (44px) at the far right of the header, with a close icon; Escape also closes.

### Confirm-in-place button
Destructive or disruptive actions (Ambil alih sesi, Lupakan perangkat) use a two-tap button: the first tap re-labels it in place ("Ketuk lagi untuk mengambil alih") and swaps its icon to the alert mark; a second tap within 4 seconds runs it, otherwise it disarms. No modal.

### Chips
- **Style:** 34px white pills, 13px/700 Graphite label, ambient shadow. The group chip is Teal Wash with Lagoon Ink and no shadow.
- **State:** the connection chip leads with an 8px dot: Idle Pebble (idle), Signal Amber blinking at 1.2s (busy), Signal Amber (warn), Alarm Red (bad), Session Green with a 4px halo (ok).
- **Status pills** (28px, 12.5px/700) report small states inside panels (clip count, camera status, "Tersimpan") in the neutral, ok, warn or bad tint.

### Cards / Containers
- **Corner Style:** 24px.
- **Background:** Card White on the mist ground.
- **Shadow Strategy:** Ambient only (see Elevation).
- **Border:** none.
- **Internal Padding:** 20px 22px. The head is the title (Title role) with an optional one-line Caption under it and an optional control pushed to the right. Panel heads carry no icon tile in the build.
- **Facts:** Well Gray 14px wells with an 11.5px label over a 14px/800 value, three across.
- **Notes:** one inline message (12px 14px, 14px radius, 13.5px text) with a leading line icon, in neutral, warn, bad or ok tint. A card shows at most the one note that explains its own problem.

### Inputs / Fields
- **Style:** 48px, Well Gray fill, 1px Rule Line border, 14px radius, 15px/600 value, placeholder at 500. The label sits above (13px/700 Graphite), the hint or error below (12.5px; errors in Alarm Ink).
- **Focus:** border turns NEVO Teal, the fill goes white, and a 4px teal halo at 14% appears.
- **Error:** Alarm Red border on a white fill; the message replaces the hint.
- **Switch:** 52 × 32 pill, Rule Line track, white 26px knob that slides 20px; NEVO Teal when on.
- **Range:** 6px track filled with NEVO Teal up to the value, a 24px white thumb ringed 3px in NEVO Teal, and a right-aligned 14px/800 tabular readout in Deep Teal.
- **Segmented:** a Well Gray track (4px inset, 16px radius) of 40px options; the chosen option lifts to white with Lagoon Ink and the ambient shadow.
- **Choice cards:** radio cards (min 112px, 18px radius) with a 34px icon well, a bold name and a short muted description; selected turns the border NEVO Teal, the fill Mint Glass, adds the selected glow and a 22px teal tick at top right.

### Navigation
- **Style:** the horizontal rail of 44px tabs, each an icon plus a 14px/700 label on translucent white (55%), 14px radius. Hover goes solid white.
- **Active:** Teal Wash fill, Lagoon Ink label, NEVO Teal icon, a faint teal border and the active-tab glow; marked `aria-current="page"`.
- **Grouping:** 1px Rule Line separators between groups; the header's group chip names the current group.
- **Overflow:** the rail scrolls sideways with its right edge faded; the active tab is scrolled into view.

### Pairing code input
Six 60px Well Gray cells in a 3 + 3 rhythm (an extra 10px after the third), each a 26px/800 tabular digit. Typing advances, Backspace on an empty cell steps back, a pasted or scanned code fills all six. A wrong code turns every border Alarm Red and shakes the row once (300ms).

### Link bench figure (signature)
The Connection page leads with an isometric bench ("Gbr. 1"): the tablet in its cradle, the gateway with a six-pin lock, and the robot (head screen with two eyes, medicine box, emergency-stop cap, LED band). It is a 24px white card with a small header (title and "tap a part" hint), the drawing, and a foot with a 12px status dot, the Headline status sentence and a Body line in Slate Muted.
- **States:** pins scrambled means unpaired; pins level and the lock bar dropped and lit means session; a second key in the slot means the UI ID is in use elsewhere; pins fallen means revoked. Local and USB paths dim the gateway to 38%. Radio arcs are dotted (1.5 / 5), tinted by state and flow at 1400ms when live; the tablet lamp follows the state tone and blinks while busy.
- **Interaction:** tapping or hovering a part focuses it (others drop to 45%) and the foot sentence becomes that part's readout.
- **Materials:** the anatomy kit remapped to the cool world: face and top white, paper #fbfdfd, shade steps #c3d2d6, #d3dfe2, #e4ecee, #f1f6f7, lit top #c9f1ef and lit shade #9fe0dd, edges #1f2f33 / #6f8287 / #9fb1b6 / #d3dee0, halo #4f7377 at about 20%. Eyes, when live, glow #5eead4.

### Pairing lock (signature)
A 300px mini lock above the code cells: each typed digit raises one pin to the shear line; when all six align the bar drops and lights (Deep Teal edge over the #c9f1ef lit top). On a rejected code the pins tint pale red and the bar stays raised in red, so it can never look successful.

### Frame log
The diagnostics log is the world's only dark panel: Console Teal-Black, 16px radius, 12.5px monospace tabular rows (time, direction, code, text) with alternating 3% white striping; incoming in #5eead4, outgoing in #fcd34d, info in #94a3b8.

### Motion
One easing for entrances and state transitions, `cubic-bezier(0.22, 1, 0.36, 1)`; loops (blinking dots, spinner, flowing arcs) run on ease-in-out or linear. The shell rises 10px and fades in over 260ms; each page rises 6px over 220ms; state changes on controls take 150 to 200ms; figure pins settle with an exponential approach and the lock bar travels for 520ms. Under `prefers-reduced-motion` the shell and page entrances, blinking dots, lamp and flowing arcs stop and pins jump to their final height.

## Do's and Don'ts

### Do:
- **Do** build every new submenu from the shared controls (Panel, Row, Switch, Range, Seg, Btn, ConfirmBtn, Field, Note, CodeInput) and the `--nv-*` tokens scoped on `.nv`.
- **Do** write status as a full sentence plus the next step, and put the recovery action in the same card as the cause.
- **Do** keep text contrast at 4.5:1 or better and touch targets at 48px or taller (PRODUCT.md). Tabs and Close are 48px and segmented options 44px inside a 52px control; the switch (32px) sits inside a full-height row and is not the size to copy for a standalone control.
- **Do** explain physical state with an isometric anatomy figure in the cool remap (shade steps #c3d2d6 to #f1f6f7, lit #c9f1ef / #9fe0dd) rather than another status row.
- **Do** use the 2px line icons from `src/ui/Icon.tsx` for every icon.
- **Do** honour `prefers-reduced-motion` for every new animation.

### Don't:
- **Don't** lay out grids of identical icon-title-text cards; panel heads are a title and a caption.
- **Don't** stack error banners; one Note inside the card that owns the problem.
- **Don't** confirm with a modal; dangerous actions use the two-tap confirm-in-place button.
- **Don't** use NEVO Teal for connection health, or Alarm Red for anything but danger.
- **Don't** use emoji or text glyphs as icons.
- **Don't** bring kiosk materials (black stage, Atkinson Hyperlegible, 3D scenes, cyan #22d3ee) into Settings, or Settings materials into the patient screens; the emergency stop keeps its own full-red kiosk takeover.
