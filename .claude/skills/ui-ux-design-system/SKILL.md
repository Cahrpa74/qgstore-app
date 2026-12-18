---
name: ui-ux-design-system
description: "UI/UX design system and interaction rules for QGStore (LeadGen Pro). Apply before creating or refining layouts, navigation, sidebars, chat workspaces, tables, or dark-mode dashboards."
metadata:
  author: qgstore
  version: "1.0.0"
---

# QGStore UI/UX Design System

## Core Visual Language
- **Surface Hierarchy (Obsidian & Gold):** Base canvas `#080704`, elevated panels `bg-[#0f0c05]/85 backdrop-blur-xl border border-white/10`, active focus `border-gold-500/40`.
- **Section Color Coding:**
  - Digital Office: Amber/Gold (`amber-400`)
  - Radar & LeadGen: Cyan (`cyan-400`)
  - Show Operations: Emerald (`emerald-400`)
  - Pricing & Rates: Violet (`violet-400`)
  - Agents & Skills: Sky/Blue (`sky-400`)
  - Super Admin: Rose (`rose-400`)
- **Structural Dividers:** Separate functional navigation groups with labeled uppercase micro-headers and horizontal gradient dividers.

## Layout & Ergonomics
- **Zero Chrome Overlap:** Fixed sidebars start below the fixed top navigation bar (`top-20`) and hide/show via an always-visible toggle in the top bar.
- **Role-Based Clarity:** Never render or mount restricted views for unauthorized roles; show clear role badges and an accessible Sign Out control in the top rail.
- **Split-Pane Chat Workspaces:** Keep agent directory (300px left rail) separate from the active 1-on-1 conversation pane so switching agents preserves history.
