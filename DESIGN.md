---
name: Tempo
description: "A warm, flat workspace for planning a team's deadlines and daily workload."
colors:
  desk: "#f6f5f0"
  paper: "#fffefa"
  ink: "#25243a"
  muted: "#615e69"
  line: "#e7e3db"
  accent: "#494078"
  accent-dark: "#373056"
  lilac: "#ece6fa"
  peach: "#fae5d9"
  sage: "#e9edd9"
  rose-ink: "#693c2e"
  sage-ink: "#435033"
  focus: "#6553a2"
  completed: "#efede7"
  completed-ink: "#514b4e"
  selected-day: "#f5f0fb"
  white: "#fff"
typography:
  display:
    fontFamily: 'Manrope, "Segoe UI", sans-serif'
    fontSize: "clamp(2.3rem, 3.6vw, 3.45rem)"
    fontWeight: 800
    lineHeight: 1.04
    letterSpacing: "-0.04em"
  headline:
    fontFamily: 'Manrope, "Segoe UI", sans-serif'
    fontSize: "1.32rem"
    fontWeight: 800
    lineHeight: 1.2
    letterSpacing: "-0.022em"
  title:
    fontFamily: 'Manrope, "Segoe UI", sans-serif'
    fontSize: "0.85rem"
    fontWeight: 790
    lineHeight: 1.25
  body:
    fontFamily: 'Manrope, "Segoe UI", sans-serif'
    fontSize: "15px"
    fontWeight: 560
    lineHeight: 1.5
  label:
    fontFamily: 'Manrope, "Segoe UI", sans-serif'
    fontSize: "0.8rem"
    fontWeight: 750
rounded:
  tag: "6px"
  field: "8px"
  button: "9px"
  panel: "16px"
spacing:
  related: "6px"
  control: "8px"
  compact-inset: "12px"
  panel-gap: "17px"
  panel-inset: "19px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.white}"
    rounded: "{rounded.button}"
    padding: "0 13px"
  button-primary-hover:
    backgroundColor: "{colors.accent-dark}"
  button-secondary:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.button}"
    padding: "0 13px"
  nav-current:
    backgroundColor: "{colors.lilac}"
    textColor: "{colors.accent-dark}"
    rounded: "{rounded.button}"
    padding: "0 12px"
  text-field:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.field}"
    padding: "7px 9px"
  status-tag:
    backgroundColor: "{colors.lilac}"
    textColor: "{colors.accent-dark}"
    rounded: "{rounded.tag}"
    padding: "4px 7px"
  panel:
    backgroundColor: "{colors.paper}"
    rounded: "{rounded.panel}"
  deadline-high:
    backgroundColor: "{colors.peach}"
    textColor: "{colors.rose-ink}"
    rounded: "{rounded.field}"
    padding: "7px 6px"
  deadline-medium:
    backgroundColor: "{colors.lilac}"
    textColor: "{colors.accent-dark}"
    rounded: "{rounded.field}"
    padding: "7px 6px"
  deadline-low:
    backgroundColor: "{colors.sage}"
    textColor: "{colors.sage-ink}"
    rounded: "{rounded.field}"
    padding: "7px 6px"
  deadline-completed:
    backgroundColor: "{colors.completed}"
    textColor: "{colors.completed-ink}"
    rounded: "{rounded.field}"
    padding: "7px 6px"
---

# Design System: Tempo

## Overview

**Creative North Star: "The Warm Planning Desk"**

Warm ivory sets the background for a working calendar. Paper panels, fine rules, and compact Manrope type keep deadlines and the day's work order easy to scan.

Aubergine gives primary actions and selected dates a firm edge. Peach, lavender, and sage carry priority on deadline cards, with the same ascending bar marks in the legend and on each card.

**Key Characteristics**

- Warm ivory workspace and softly bordered paper panels
- Aubergine primary controls and lavender selection
- Priority marks paired with tinted deadline cards
- Weekly deadlines paired with the selected day's work plan

## Colors

### Primary

- **Aubergine** fills primary actions and the selected date numeral. Deep aubergine handles primary hover and text on lavender.
- **Focus violet** draws the keyboard focus outline.

### Secondary

- **Peach and rose ink** encode high-priority deadlines.
- **Lavender and deep aubergine** encode medium-priority deadlines. Lavender also highlights current navigation and agenda rows moved up by inherited urgency.
- **Sage and olive ink** encode low-priority deadlines. The task list separately uses sage for completed status tags.

### Neutral

- **Desk ivory, paper, and warm rules** distinguish the workspace, panel interiors, and dividers.
- **Ink and muted ink** distinguish task titles and controls from supporting metadata.
- **Stone and dark stone** give completed deadline cards their own treatment.

**The Priority Mark Rule.** Pair deadline-card color with the matching one-, two-, or three-bar fill in the legend. Use a checkmark for completed deadline cards.

## Typography

Manrope is self-hosted in Latin and Latin Extended and carries the full hierarchy. Segoe UI and sans-serif are the fallbacks.

- **Display** (800, 2.3–3.45rem, 1.04 line height) sets the page title.
- **Headline** (800, 1.32rem, 1.2 line height) names panels and dialogs. Mobile planner panel headings use 1.14rem.
- **Title** (790, 0.85rem, 1.25 line height) anchors agenda rows. Calendar card titles are denser (790, 0.79rem, 1.28 line height).
- **Body and labels** use a 15px base (560, 1.5 line height) and compact bold field labels (750, 0.8rem). Muted supporting text sits below the title or beside the value it describes.

**The Tabular Measures Rule.** Use tabular numerals for dates, plan counts, and capacity readouts that readers compare across a panel.

## Layout

Desktop places a sticky navigation rail (214px) alongside a bounded workspace (1540px maximum). The planner uses a three-part summary strip above the seven equal weekday columns and a day-plan panel (30% width, 290px minimum). The work panels sit 17px apart.

At 1260px and below, the rail and agenda minimum contract to 178px and 270px. At 1050px and below, the day plan moves beneath the calendar and its status groups run across three columns. At 760px and below, navigation moves to the top, weekdays form a compact selector with deadline counts, and cards for the selected date form a two-column grid. The day-plan groups stack vertically on mobile.

## Elevation & Depth

Paper surfaces stay flat. Fine borders and changes in surface color define the panels, weekends, and selected date. The task dialog uses a translucent aubergine backdrop and a 170ms ease-out entrance when reduced motion is disabled.

**The Flat Surface Rule.** Use borders and tonal changes to show boundaries and selection.

## Shapes

Panels and dialogs use a 16px corner radius. Controls use 9px, deadline cards and fields use 8px, and status tags use 6px. Calendar dividers use a 1px rule. The priority mark uses three rising stems with rounded tips.

## Components

### Buttons

Primary actions use white text on aubergine and darken on hover. Secondary buttons use paper and a warm outline, with a slightly darker surface on hover. Standard buttons are at least 40px high. Compact week controls are 36px high. Icon-only controls retain an explicit accessible name.

### Fields and navigation

Fields use paper, a quiet border, and a 40px minimum height at the base size. Keyboard focus uses a 2px violet outline with a 3px offset. Current navigation uses a lavender fill and deep aubergine text. Mobile navigation keeps text labels and a 44px minimum row height.

### Status tags and deadline cards

Compact status tags use tinted surfaces and short text labels. Deadline cards put the priority mark and minute estimate above the title. Hover adds a border in the card's text color. The selected date uses a lavender column and solid aubergine numeral. Completed cards use stone and a checkmark.

### Day plan

A slim lavender capacity bar sits above grouped work rows. Row titles and time estimates remain visible alongside the reason for placement. Scheduled work uses numbered order, and a lavender row calls out an item moved up by inherited urgency.

### Sürətli əməliyyatlar

Statusu tapşırıq siyahısının özündə dəyişmək olur. Günün planında başlamaq, tamamlamaq və yenidən açmaq üçün düymələr tapşırığın yanında yerləşir. Seçim menyuları kağız səthi, bənövşəyi seçim vəziyyəti və görünən klaviatura fokusu ilə eyni forma sisteminə bağlanır.

## Do's and Don'ts

- **Do** keep deadlines, task names, and minute estimates scannable at each breakpoint.
- **Do** use the same priority mark in the legend and on its corresponding deadline card.
- **Do** retain written status labels and visible keyboard focus.
- **Don't** add a glow to a resting surface or selected state.
- **Don't** use color alone to distinguish the priority of a deadline.
