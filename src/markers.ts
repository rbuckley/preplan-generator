import type { MarkerType } from './types';

// Icon set modeled on RBFD's existing laminated pre-plans (Seascape I/II/III):
// red square with a white glyph for hydrant / FDC / standpipe / elevator / stair,
// green square for an exterior standpipe, red triangle "K" for the Knox Box,
// outlined "FCP" box for the fire alarm panel, red "FD" chevron for FD access.

type Shape = 'square' | 'triangle' | 'outline' | 'chevron';

export interface MarkerDef {
  label: string;
  shape: Shape;
  color: string;
  glyph?: string; // SVG inner markup drawn in a 24x24 box, white
  text?: string; // used when there is no glyph
}

const RED = '#d71920';
const GREEN = '#1e8e3e';

const G = {
  hydrant:
    '<path d="M9 4h6v2h1.5v2H15v3h2v2h-2v5h1.5v2h-9v-2H9v-5H7v-2h2V8H7.5V6H9z" fill="#fff"/><circle cx="12" cy="12" r="1.6" fill="' + RED + '"/>',
  fdc:
    '<circle cx="8" cy="8" r="3.2" fill="none" stroke="#fff" stroke-width="2"/><circle cx="16" cy="8" r="3.2" fill="none" stroke="#fff" stroke-width="2"/><path d="M8 11.5l4 4 4-4M12 15.5V21" fill="none" stroke="#fff" stroke-width="2.2"/>',
  standpipe:
    '<path d="M12 3v18M12 7h6M12 12h6M12 17h6M6 5v14" fill="none" stroke="#fff" stroke-width="2.2"/><circle cx="18" cy="7" r="1.4" fill="#fff"/><circle cx="18" cy="12" r="1.4" fill="#fff"/><circle cx="18" cy="17" r="1.4" fill="#fff"/>',
  elevator:
    '<rect x="5" y="3.5" width="14" height="17" fill="none" stroke="#fff" stroke-width="1.8"/><path d="M9 10l3-4 3 4zM9 14l3 4 3-4z" fill="#fff"/>',
  stair: '<path d="M4 20h4v-4h4v-4h4V8h4V4" fill="none" stroke="#fff" stroke-width="2.4"/>',
};

export const MARKERS: Record<MarkerType, MarkerDef> = {
  hydrant: { label: 'Hydrant', shape: 'square', color: RED, glyph: G.hydrant },
  fdc: { label: 'FDC / Wharfhead', shape: 'square', color: RED, glyph: G.fdc },
  standpipe: { label: 'Standpipe – interior', shape: 'square', color: RED, glyph: G.standpipe },
  standpipeExt: { label: 'Standpipe – exterior', shape: 'square', color: GREEN, glyph: G.standpipe },
  elevator: { label: 'Elevator', shape: 'square', color: RED, glyph: G.elevator },
  stair: { label: 'Stairwell', shape: 'square', color: RED, glyph: G.stair },
  knox: { label: 'Knox Box', shape: 'triangle', color: RED, text: 'K' },
  facp: { label: 'Fire Alarm Control Panel', shape: 'outline', color: RED, text: 'FCP' },
  fdAccess: { label: 'FD Access', shape: 'chevron', color: RED, text: 'FD' },
  gas: { label: 'Gas shutoff', shape: 'square', color: '#c99700', text: 'G' },
  electric: { label: 'Electric shutoff', shape: 'square', color: '#5d4037', text: 'EL' },
  water: { label: 'Water shutoff', shape: 'square', color: '#0277bd', text: 'W' },
  roof: { label: 'Roof access', shape: 'square', color: '#37474f', text: 'R' },
  gate: { label: 'Gate', shape: 'square', color: '#2e7d32', text: 'GT' },
  entry: { label: 'Entry / Lobby', shape: 'square', color: '#455a64', text: 'L' },
  note: { label: 'Note', shape: 'square', color: '#000', text: '!' },
};

export const MARKER_TYPES = Object.keys(MARKERS) as MarkerType[];

/** SVG markup for an icon, `size` px tall. Used for map pins, the palette and the print legend. */
export function iconSvg(type: MarkerType, size = 24): string {
  const m = MARKERS[type];
  const txt = (t: string, fill: string, y = 16.5) =>
    `<text x="12" y="${y}" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-weight="700" font-size="${t.length > 2 ? 8.5 : t.length > 1 ? 10 : 13}" fill="${fill}">${t}</text>`;
  let body: string;
  switch (m.shape) {
    case 'square':
      body = `<rect x="0.75" y="0.75" width="22.5" height="22.5" rx="1.5" fill="${m.color}" stroke="#fff" stroke-width="1.5"/>` +
        (m.glyph ?? txt(m.text ?? '', '#fff'));
      break;
    case 'triangle':
      body = `<path d="M12 1.5L23 22.5H1z" fill="${m.color}" stroke="#000" stroke-width="1.2"/>` + txt(m.text ?? 'K', '#000', 20);
      break;
    case 'outline':
      body = `<rect x="0.75" y="5" width="22.5" height="14" fill="#fff" stroke="${m.color}" stroke-width="1.5"/>` + txt(m.text ?? '', m.color, 15);
      break;
    case 'chevron':
      body = `<path d="M15 4L8 12l7 8" fill="none" stroke="${m.color}" stroke-width="3"/>` +
        `<text x="2" y="9" font-family="Arial,Helvetica,sans-serif" font-weight="700" font-size="8" fill="${m.color}">${m.text}</text>`;
      break;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}" style="display:block;filter:drop-shadow(0 1px 1.5px rgba(0,0,0,.55))">${body}</svg>`;
}
