# _claude/ — Claude's Workspace (Blueberry Traceability)

This folder is part of the universal _claude system.
Do not delete it — it helps Claude remember context and work faster.

---

## Files in this folder

| File | Purpose |
|---|---|
| NOTES.md | Running notes across sessions — what was done, observations |
| TODO.md | Bug tracker and feature requests with status |
| SNIPPETS.md | Reusable code patterns specific to this project |
| README.md | This file |

---

## Two-Level System

| Level | File | Scope |
|---|---|---|
| Global | C:\Users\Zura\.claude\CLAUDE.md | All projects — Zura's preferences |
| Project | CLAUDE.md (project root) | This project — architecture, models, roles |
| Workspace | _claude/ (this folder) | This project — notes, bugs, snippets |
| Template | Desktop\_claude_template\ | Starter for new projects |

---

## For the developer (Zura)

You don't need to edit these files.
Claude updates them at the end of sessions automatically.

If you want Claude to remember something specific, just say:
"Add this to your notes: ..."

To start a NEW project with this system:
1. Copy Desktop\_claude_template\ into the new project as _claude\
2. Copy _claude_template\CLAUDE_template.md to project root as CLAUDE.md
3. Fill in the project details
