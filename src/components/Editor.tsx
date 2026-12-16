import type { ReactNode } from 'react';
import type { Building, PrePlan, Stair } from '../types';
import { blankBuilding, blankFloor, blankStair, downscale, readFileAsDataUrl, uid } from '../util';
import SiteMap from './SiteMap';

type Set = (patch: Partial<PrePlan>) => void;
type TextKey = { [K in keyof PrePlan]: PrePlan[K] extends string ? K : never }[keyof PrePlan];

function Field({ plan, set, k, label, multiline, placeholder }: {
  plan: PrePlan; set: Set; k: TextKey; label: string; multiline?: boolean; placeholder?: string;
}) {
  const v = plan[k] as string;
  return (
    <label className="field">
      <span>{label}</span>
      {multiline ? (
        <textarea rows={3} value={v} placeholder={placeholder} onChange={(e) => set({ [k]: e.target.value } as Partial<PrePlan>)} />
      ) : (
        <input value={v} placeholder={placeholder} onChange={(e) => set({ [k]: e.target.value } as Partial<PrePlan>)} />
      )}
    </label>
  );
}

// Sections start collapsed; tap a title to open it.
const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <details className="section">
    <summary>{title}</summary>
    <div className="section-body">{children}</div>
  </details>
);

export default function Editor({ plan, set }: { plan: PrePlan; set: Set }) {
  const F = (k: TextKey, label: string, multiline = false, placeholder?: string) => (
    <Field plan={plan} set={set} k={k} label={label} multiline={multiline} placeholder={placeholder} />
  );

  const setStair = (id: string, patch: Partial<Stair>) =>
    set({ stairs: plan.stairs.map((s) => (s.id === id ? { ...s, ...patch } : s)) });
  const setBuilding = (id: string, patch: Partial<Building>) =>
    set({ buildings: plan.buildings.map((b) => (b.id === id ? { ...b, ...patch } : b)) });

  async function addPhotos(files: FileList | null) {
    if (!files) return;
    const added = await Promise.all(
      [...files].map(async (f) => ({
        id: uid(),
        name: f.name,
        caption: '',
        dataUrl: await downscale(await readFileAsDataUrl(f)),
      })),
    );
    set({ photos: [...plan.photos, ...added] });
  }

  return (
    <div className="editor">
      <Section title="Site">
        {F('name', 'Name', false, 'Complex or building name')}
        {F('address', 'Address', false, 'Street address, Redondo Beach, CA')}
        <div className="row">
          <label className="field">
            <span>District</span>
            <select value={plan.district} onChange={(e) => set({ district: e.target.value as PrePlan['district'] })}>
              <option value="">—</option>
              <option>North</option>
              <option>South</option>
            </select>
          </label>
          {F('wallSlot', 'Wall slot', false, 'S17')}
        </div>
        {F('sources', 'Sources', true, 'Where each fact came from: sign photo, walk-through, captain…')}
      </Section>

      <Section title="Map">
        <SiteMap plan={plan} onChange={(map) => set({ map })} />
      </Section>

      <Section title="Sheet notes">
        {F('sheetNotes', 'Bullets printed on the sheet (one per line, keep them short)', true, 'Knox Box location\nSprinklered / non-sprinklered')}
      </Section>

      <Section title="Building">
        <div className="row">
          {F('occupancy', 'Occupancy')}
          {F('construction', 'Construction type')}
        </div>
        <div className="row">
          {F('yearBuilt', 'Year built')}
          {F('stories', 'Stories')}
          {F('unitCount', 'Units')}
        </div>
      </Section>

      <Section title="Fire protection">
        <div className="row">
          {F('sprinklers', 'Sprinklers')}
          {F('standpipe', 'Standpipe (wet/dry, class)')}
        </div>
        {F('fdc', 'FDC location', true)}
        {F('facp', 'FACP / annunciator', true)}
        {F('hydrants', 'Hydrants', true)}
      </Section>

      <Section title="Access">
        {F('knoxBox', 'Knox Box')}
        {F('keys', 'Keys', true)}
        {F('elevators', 'Elevators', true)}
        {F('access', 'Access notes (one per line)', true)}
      </Section>

      <Section title="Stairwells">
        {plan.stairs.map((s) => (
          <div className="card" key={s.id}>
            <div className="row">
              <label className="field"><span>Name</span><input value={s.name} onChange={(e) => setStair(s.id, { name: e.target.value })} /></label>
              <label className="field"><span>Location</span><input value={s.location} onChange={(e) => setStair(s.id, { location: e.target.value })} /></label>
            </div>
            <div className="row">
              <label className="field"><span>Standpipe</span><input value={s.standpipe} onChange={(e) => setStair(s.id, { standpipe: e.target.value })} /></label>
              <label className="field"><span>Key needed</span><input value={s.keyNeeded} onChange={(e) => setStair(s.id, { keyNeeded: e.target.value })} /></label>
              <label className="check"><input type="checkbox" checked={s.roofAccess} onChange={(e) => setStair(s.id, { roofAccess: e.target.checked })} /> Roof access</label>
            </div>
            <label className="field"><span>Notes</span><input value={s.notes} onChange={(e) => setStair(s.id, { notes: e.target.value })} /></label>
            <button type="button" className="danger small" onClick={() => set({ stairs: plan.stairs.filter((x) => x.id !== s.id) })}>Remove stair</button>
          </div>
        ))}
        <button type="button" onClick={() => set({ stairs: [...plan.stairs, blankStair()] })}>+ Stairwell</button>
      </Section>

      <Section title="Buildings & floors">
        {plan.buildings.map((b) => (
          <div className="card" key={b.id}>
            <div className="row">
              <label className="field"><span>Building</span><input value={b.name} onChange={(e) => setBuilding(b.id, { name: e.target.value })} /></label>
              <label className="field"><span>Units</span><input value={b.units} onChange={(e) => setBuilding(b.id, { units: e.target.value })} /></label>
            </div>
            <label className="field"><span>Notes</span><textarea rows={2} value={b.notes} onChange={(e) => setBuilding(b.id, { notes: e.target.value })} /></label>
            <table className="floors">
              <thead><tr><th>Floor</th><th>Level</th><th>Units</th><th>Notes</th><th /></tr></thead>
              <tbody>
                {b.floors.map((f) => {
                  const setF = (patch: Partial<typeof f>) =>
                    setBuilding(b.id, { floors: b.floors.map((x) => (x.id === f.id ? { ...x, ...patch } : x)) });
                  return (
                    <tr key={f.id}>
                      <td><input value={f.label} onChange={(e) => setF({ label: e.target.value })} /></td>
                      <td><input value={f.level} onChange={(e) => setF({ level: e.target.value })} /></td>
                      <td><input value={f.units} onChange={(e) => setF({ units: e.target.value })} /></td>
                      <td><input value={f.notes} onChange={(e) => setF({ notes: e.target.value })} /></td>
                      <td><button type="button" className="danger small" onClick={() => setBuilding(b.id, { floors: b.floors.filter((x) => x.id !== f.id) })}>×</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="row">
              <button type="button" onClick={() => setBuilding(b.id, { floors: [...b.floors, blankFloor()] })}>+ Floor</button>
              <button type="button" className="danger small" onClick={() => set({ buildings: plan.buildings.filter((x) => x.id !== b.id) })}>Remove building</button>
            </div>
          </div>
        ))}
        <button type="button" onClick={() => set({ buildings: [...plan.buildings, blankBuilding()] })}>+ Building</button>
      </Section>

      <Section title="Utilities">
        {F('gas', 'Gas shutoff')}
        {F('electric', 'Electric shutoff')}
        {F('water', 'Water shutoff')}
      </Section>

      <Section title="Hazards & notes">
        {F('hazards', 'Hazards', true)}
        {F('notes', 'Notes', true)}
        {F('openItems', 'Open items (one per line)', true)}
      </Section>

      <Section title="Photos">
        <input type="file" accept="image/*" multiple capture="environment" onChange={(e) => addPhotos(e.target.files)} />
        <div className="photos">
          {plan.photos.map((ph) => (
            <figure key={ph.id}>
              <img src={ph.dataUrl} alt={ph.caption || ph.name} />
              <input
                placeholder="Caption"
                value={ph.caption}
                onChange={(e) => set({ photos: plan.photos.map((x) => (x.id === ph.id ? { ...x, caption: e.target.value } : x)) })}
              />
              <button type="button" className="danger small" onClick={() => set({ photos: plan.photos.filter((x) => x.id !== ph.id) })}>Remove</button>
            </figure>
          ))}
        </div>
      </Section>
    </div>
  );
}
