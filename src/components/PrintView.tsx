import { useEffect, useState } from 'react';
import { MARKERS } from '../markers';
import type { Edge, PrePlan } from '../types';
import Icon from './Icon';
import SiteMap, { ImageBoard } from './SiteMap';

// Layout copied from RBFD's existing laminated pre-plans (Seascape I/II/III, 2016):
// the overhead photo fills the sheet with compass words on all four edges; a bottom
// band holds the icon legend (left), site name + address (center) and short bullets (right).

const EDGES: Edge[] = ['top', 'right', 'bottom', 'left'];
const DIRS = ['NORTH', 'EAST', 'SOUTH', 'WEST'];

function compass(north: Edge): Record<Edge, string> {
  const k = EDGES.indexOf(north);
  const out = {} as Record<Edge, string>;
  DIRS.forEach((d, i) => (out[EDGES[(k + i) % 4]] = d));
  return out;
}

const Row = ({ k, v }: { k: string; v: string }) =>
  v.trim() ? (
    <tr>
      <th>{k}</th>
      <td>{v}</td>
    </tr>
  ) : null;

// Sheet is 11in = 1056 CSS px. On a phone, shrink the preview to fit the screen so the
// sheet reads as a static page instead of something you pan around. Print is unaffected.
const SHEET_PX = 1056;
const PAD_PX = 24; // .print-wrap padding, both sides

function useFitScale() {
  const calc = () => Math.min(1, (document.documentElement.clientWidth - PAD_PX) / SHEET_PX);
  const [scale, setScale] = useState(calc);
  useEffect(() => {
    const on = () => setScale(calc());
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return scale;
}

export default function PrintView({ plan }: { plan: PrePlan }) {
  const [details, setDetails] = useState(false);
  const scale = useFitScale();
  const onImage = !!plan.map.baseImage;
  const shown = plan.map.markers.filter((m) => (onImage ? m.x !== undefined : m.x === undefined));
  const usedTypes = [...new Set(shown.map((m) => m.type))];
  const dirs = compass(plan.map.northEdge ?? 'top');
  const bullets = plan.sheetNotes.split('\n').map((l) => l.trim()).filter(Boolean);

  return (
    <>
      <label className="no-print check details-toggle">
        <input type="checkbox" checked={details} onChange={(e) => setDetails(e.target.checked)} /> Add details page (building facts, stairs, floors)
      </label>

      <div className="sheets" style={{ zoom: scale }}>
        <div className="sheet">
          <div className="frame">
            <div className="dir dir-top">{dirs.top}</div>
            <div className="dir dir-left"><span>{dirs.left}</span></div>
            <div className="photo">
              {onImage ? (
                <ImageBoard
                  src={plan.map.baseImage!}
                  markers={shown}
                  selectedId={null}
                  readOnly
                  showLabels
                  onTap={() => {}}
                  onSelect={() => {}}
                  onMove={() => {}}
                />
              ) : (
                <SiteMap plan={plan} onChange={() => {}} readOnly />
              )}
              <span className="stamp">{new Date(plan.updatedAt).toLocaleDateString()}</span>
            </div>
            <div className="dir dir-right"><span>{dirs.right}</span></div>
            <div className="dir dir-bottom">{dirs.bottom}</div>
          </div>

          <div className="band">
            <div className="legend">
              {usedTypes.map((t) => (
                <div key={t}>
                  <Icon type={t} size={18} /> {MARKERS[t].label}
                </div>
              ))}
            </div>
            <div className="title">
              <div className="name">{plan.name || 'Untitled pre-plan'}</div>
              <div className="addr">{plan.address}</div>
            </div>
            <ul className="bullets">
              {bullets.map((b, i) => <li key={i}>{b}</li>)}
            </ul>
          </div>
        </div>

        {details && (
          <div className="sheet details">
            <h2>{plan.name} · details</h2>
            <div className="details-grid">
              <table className="kv">
                <tbody>
                  <Row k="Address" v={plan.address} />
                  <Row k="Occupancy" v={plan.occupancy} />
                  <Row k="Construction" v={plan.construction} />
                  <Row k="Year built" v={plan.yearBuilt} />
                  <Row k="Stories / units" v={[plan.stories, plan.unitCount && `${plan.unitCount} units`].filter(Boolean).join(' · ')} />
                  <Row k="Sprinklers" v={plan.sprinklers} />
                  <Row k="Standpipe" v={plan.standpipe} />
                  <Row k="FDC" v={plan.fdc} />
                  <Row k="FACP" v={plan.facp} />
                  <Row k="Hydrants" v={plan.hydrants} />
                  <Row k="Knox" v={plan.knoxBox} />
                  <Row k="Keys" v={plan.keys} />
                  <Row k="Elevators" v={plan.elevators} />
                  <Row k="Access" v={plan.access} />
                  <Row k="Gas" v={plan.gas} />
                  <Row k="Electric" v={plan.electric} />
                  <Row k="Water" v={plan.water} />
                  <Row k="Hazards" v={plan.hazards} />
                </tbody>
              </table>
              <div>
                {plan.stairs.length > 0 && (
                  <table className="grid">
                    <thead><tr><th>Stair</th><th>Standpipe</th><th>Roof</th><th>Key</th></tr></thead>
                    <tbody>
                      {plan.stairs.map((s) => (
                        <tr key={s.id}><td>{s.name}</td><td>{s.standpipe}</td><td>{s.roofAccess ? '✔' : ''}</td><td>{s.keyNeeded}</td></tr>
                      ))}
                    </tbody>
                  </table>
                )}
                {plan.buildings.map((b) => (
                  <table className="grid" key={b.id}>
                    <thead>
                      <tr><th colSpan={4}>{b.name}{b.units && ` · units ${b.units}`}</th></tr>
                      <tr><th>Floor</th><th>Level</th><th>Units</th><th>Notes</th></tr>
                    </thead>
                    <tbody>
                      {b.floors.map((f) => (
                        <tr key={f.id}><td>{f.label}</td><td>{f.level}</td><td>{f.units}</td><td>{f.notes}</td></tr>
                      ))}
                    </tbody>
                  </table>
                ))}
              </div>
            </div>
            <footer>Sources: {plan.sources}</footer>
          </div>
        )}
      </div>
    </>
  );
}
