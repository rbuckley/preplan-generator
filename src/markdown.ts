import { MARKERS } from './markers';
import type { PrePlan } from './types';

// Obsidian-flavored markdown export, matching the vault's Pre-Plans notes.
// Photos are referenced by file name (![[name]]); export them alongside the note.

const line = (label: string, v: string) => (v.trim() ? `- **${label}:** ${v.trim().replace(/\n/g, '; ')}\n` : '');

function section(title: string, body: string) {
  return body.trim() ? `## ${title}\n\n${body.trim()}\n\n` : '';
}

const esc = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');

export function toMarkdown(p: PrePlan): string {
  const fm = [
    '---',
    'tags: [rbfd, preplan]',
    `address: "${p.address}"`,
    p.district ? `district: ${p.district}` : '',
    p.wallSlot ? `wall_slot: ${p.wallSlot}` : '',
    `updated: ${new Date(p.updatedAt).toISOString().slice(0, 10)}`,
    '---',
  ]
    .filter(Boolean)
    .join('\n');

  let md = `${fm}\n\n# ${p.name || 'Untitled pre-plan'}\n\n`;
  if (p.address) md += `**${p.address}**\n\n`;
  if (p.sources) md += `Source: ${p.sources.replace(/\n/g, '; ')}\n\n`;
  for (const ph of p.photos) md += `![[${ph.name}]]\n\n`;

  md += section(
    'Building',
    line('Occupancy', p.occupancy) +
      line('Construction', p.construction) +
      line('Year built', p.yearBuilt) +
      line('Stories', p.stories) +
      line('Units', p.unitCount),
  );
  md += section(
    'Fire protection',
    line('Sprinklers', p.sprinklers) +
      line('Standpipe', p.standpipe) +
      line('FDC', p.fdc) +
      line('FACP / annunciator', p.facp) +
      line('Hydrants', p.hydrants),
  );
  md += section(
    'Access',
    line('Knox Box', p.knoxBox) + line('Keys', p.keys) + line('Elevators', p.elevators) +
      (p.access.trim() ? p.access.trim().split('\n').map((l) => `- ${l}`).join('\n') + '\n' : ''),
  );

  if (p.stairs.length) {
    md += '## Stairwells\n\n| Stair | Location | Standpipe | Roof | Key | Notes |\n|---|---|---|---|---|---|\n';
    for (const s of p.stairs)
      md += `| ${esc(s.name)} | ${esc(s.location)} | ${esc(s.standpipe)} | ${s.roofAccess ? 'Yes' : ''} | ${esc(s.keyNeeded)} | ${esc(s.notes)} |\n`;
    md += '\n';
  }

  md += section('Utilities', line('Gas', p.gas) + line('Electric', p.electric) + line('Water', p.water));

  for (const b of p.buildings) {
    md += `## ${b.name || 'Building'}${b.units ? ` (units ${b.units})` : ''}\n\n`;
    if (b.notes.trim()) md += `${b.notes.trim()}\n\n`;
    if (b.floors.length) {
      md += '| Floor | Level | Units | Notes |\n|---|---|---|---|\n';
      for (const f of b.floors) md += `| ${esc(f.label)} | ${esc(f.level)} | ${esc(f.units)} | ${esc(f.notes)} |\n`;
      md += '\n';
    }
  }

  if (p.map.markers.length) {
    md += '## Map key\n\n';
    for (const m of p.map.markers)
      md += `- **${MARKERS[m.type].label}**${m.label ? `: ${m.label}` : ''}${m.note ? ` (${m.note.replace(/\n/g, '; ')})` : ''}\n`;
    md += '\n';
  }

  md += section('Sheet notes', p.sheetNotes.split('\n').filter((l) => l.trim()).map((l) => `- ${l.trim()}`).join('\n'));
  md += section('Hazards', p.hazards);
  md += section('Notes', p.notes);
  md += section('Open items', p.openItems.split('\n').filter((l) => l.trim()).map((l) => `- ${l.trim()}`).join('\n'));
  return md;
}
