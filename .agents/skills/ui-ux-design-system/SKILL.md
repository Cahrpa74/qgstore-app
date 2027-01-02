---
name: ui-ux-design-system
description: "UI/UX design system and interaction rules for QGStore (LeadGen Pro). Apply before creating or refining layouts, navigation, sidebars, chat workspaces, tables, or dark-mode dashboards."
metadata:
  author: qgstore
  version: "1.0.0"
---

# QGStore UI/UX Design System

## Core Visual Language
- **Surface Hierarchy (Deep Navy & Champagne Gold):**
  - Base canvas: `surface` (`#050a14`), elevated layers: `surface-elev` (`#0a1322`), `surface-elev-2` (`#101c31`), `surface-elev-3` (`#16243d`).
  - Glass panels: `bg-glass` (`rgba(10,19,34,0.74)`) and `bg-glass-elev` (`rgba(16,28,49,0.80)`) with `backdrop-blur-xl`.
  - Borders: `border-border` (`rgba(148,163,184,0.12)`), `border-border-strong` (`rgba(148,163,184,0.22)`), active/hover focus `border-border-hover` (`rgba(212,168,83,0.40)`).
  - Text (ink): `text-ink` (`#eef2f8`), `text-ink-secondary` (`#a9b4c6`), `text-ink-muted` (`#7e8aa0`) — maintain ≥4.5:1 contrast for body copy.
  - Brand accents: Champagne Gold `brand-gold` (`#d4a853`, dark `#a07832`, amber `#e0b857`, scale `gold-50`..`gold-900`), Teal secondary `brand-teal` (`#22b8a6`).
  - Status tokens: `success` (`#3fcf9e`), `warning` (`#e8b04b`), `danger` (`#f07a8e`), `info` (`#5fb3f0`).
- **Section Color Coding** (small wayfinding only: icons, dots, active bars, and 10–15% tints — not large fills):
  - Digital Office: `section-office` (`#e0b857`, alias `section-amber`)
  - Radar & LeadGen: `section-radar` (`#4cc9e0`, alias `section-cyan`)
  - Show Operations: `section-ops` (`#3fcf9e`, alias `section-emerald`)
  - Pricing & Rates: `section-pricing` (`#a595f5`, alias `section-violet`)
  - Agents & Skills: `section-agents` (`#5fb3f0`, alias `section-sky`)
  - Super Admin: `section-admin` (`#f07a8e`, alias `section-rose`)
- **Structural Dividers:** Separate functional navigation groups with labeled uppercase micro-headers and horizontal gradient dividers.

## Layout & Ergonomics
- **Zero Chrome Overlap:** Fixed sidebars start below the fixed top navigation bar (`top-20`) and hide/show via an always-visible toggle in the top bar.
- **Role-Based Clarity:** Never render or mount restricted views for unauthorized roles; show clear role badges and an accessible Sign Out control in the top rail.
- **Split-Pane Chat Workspaces:** Keep agent directory (300px left rail) separate from the active 1-on-1 conversation pane so switching agents preserves history.
