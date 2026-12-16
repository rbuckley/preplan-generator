# CLAUDE.md

RBFD pre-plan builder. Read `HANDOFF.md` first.

- User: Rob Buckley, RBFD probationary firefighter. Wants concise, direct communication with no fluff, and to have his assumptions challenged.
- Core flow: overhead image → walk the site dropping icons + notes. Protect it.
- Mobile-first (phone on a site walk). Big tap targets.
- Never auto-fill building facts. Content comes only from what the user records.
- Stack: Vite, React 19, TypeScript, react-leaflet, idb-keyval. Keep dependencies light.
- Before finishing a change: `npm run build` must pass. Check the phone width (412 px) and the print page.
