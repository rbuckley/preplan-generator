import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useMemo, useState } from 'react';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import { MARKERS, MARKER_TYPES, iconSvg } from '../markers';
import Icon from './Icon';
import type { Edge, MapMarker, MarkerType, PrePlan } from '../types';
import { downscale, readFileAsDataUrl, uid } from '../util';

// Two ways to get the overhead view:
//  1. Upload a screenshot (e.g. Google Maps satellite) and pin icons on it.
//  2. Live satellite tiles (Esri World Imagery, no API key) with GPS drop.
// Google tiles can't be used directly without a Maps Platform key; see HANDOFF.md.
const IMAGERY = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const LABELS = 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}';
const REDONDO: [number, number] = [33.8492, -118.3884];

const iconCache = new Map<string, L.DivIcon>();
function iconFor(type: MarkerType, selected = false) {
  const key = type + selected;
  if (!iconCache.has(key)) {
    iconCache.set(
      key,
      L.divIcon({
        className: 'pp-marker' + (selected ? ' selected' : ''),
        html: iconSvg(type, 26),
        iconSize: [26, 26],
        iconAnchor: [13, 13],
      }),
    );
  }
  return iconCache.get(key)!;
}

function ClickToPlace({ onClick }: { onClick: (ll: L.LatLng) => void }) {
  useMapEvents({ click: (e) => onClick(e.latlng) });
  return null;
}

function TrackView({ onView }: { onView: (c: [number, number], z: number) => void }) {
  const map = useMapEvents({
    moveend: () => {
      const c = map.getCenter();
      onView([c.lat, c.lng], map.getZoom());
    },
  });
  return null;
}

function FlyTo({ target }: { target: [number, number] | null }) {
  const map = useMap();
  useEffect(() => {
    if (target) map.setView(target, Math.max(map.getZoom(), 19));
  }, [target, map]);
  return null;
}

// Overhead image with icons pinned by fractional x/y, so they stay put at any screen size.
export function ImageBoard({ src, markers, selectedId, onTap, onSelect, onMove, readOnly, showLabels }: {
  src: string;
  markers: MapMarker[];
  selectedId: string | null;
  onTap: (x: number, y: number) => void;
  onSelect: (id: string) => void;
  onMove: (id: string, x: number, y: number) => void;
  readOnly?: boolean;
  showLabels?: boolean;
}) {
  const [drag, setDrag] = useState<string | null>(null);
  const frac = (e: React.PointerEvent, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))];
  };
  return (
    <div
      className="image-board"
      onPointerMove={(e) => {
        if (!drag) return;
        const [x, y] = frac(e, e.currentTarget);
        onMove(drag, x, y);
      }}
      onPointerUp={() => setDrag(null)}
      onClick={(e) => {
        if (readOnly || (e.target as HTMLElement).closest('.pin')) return;
        const r = e.currentTarget.getBoundingClientRect();
        onTap((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
      }}
    >
      <img src={src} alt="Overhead view" draggable={false} />
      {markers.map((m) => (
        <span
          key={m.id}
          className={'pin' + (m.id === selectedId ? ' selected' : '')}
          style={{ left: `${(m.x ?? 0) * 100}%`, top: `${(m.y ?? 0) * 100}%` }}
          onClick={() => !readOnly && onSelect(m.id)}
          onPointerDown={(e) => {
            if (readOnly || m.id !== selectedId) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            setDrag(m.id);
          }}
        >
          <Icon type={m.type} size={24} />
          {showLabels && m.label && <span className="pin-label">{m.label}</span>}
        </span>
      ))}
    </div>
  );
}

interface Props {
  plan: PrePlan;
  onChange: (map: PrePlan['map']) => void;
  readOnly?: boolean;
}

export default function SiteMap({ plan, onChange, readOnly }: Props) {
  const [placing, setPlacing] = useState<MarkerType | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [flyTarget, setFlyTarget] = useState<[number, number] | null>(null);
  const [status, setStatus] = useState('');
  const { map } = plan;
  const onImage = !!map.baseImage;
  const markers = map.markers.filter((m) => (onImage ? m.x !== undefined : m.x === undefined));
  const selected = map.markers.find((m) => m.id === selectedId) ?? null;

  const center = useMemo(() => map.center ?? REDONDO, []); // eslint-disable-line react-hooks/exhaustive-deps

  const setMarkers = (next: MapMarker[]) => onChange({ ...map, markers: next });
  const patch = (id: string, p: Partial<MapMarker>) => setMarkers(map.markers.map((m) => (m.id === id ? { ...m, ...p } : m)));

  function add(m: Omit<MapMarker, 'id' | 'type' | 'label' | 'note'>) {
    if (!placing) return;
    const marker: MapMarker = { id: uid(), type: placing, label: '', note: '', ...m };
    setMarkers([...map.markers, marker]);
    setSelectedId(marker.id);
    setPlacing(null); // one tap = one icon; pick the type again for the next one
  }

  async function locate() {
    if (!plan.address.trim()) return setStatus('Enter an address first.');
    setStatus('Looking up…');
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(plan.address)}`);
      const hits = await r.json();
      if (!hits.length) return setStatus('Address not found. Pan the map by hand.');
      const ll: [number, number] = [parseFloat(hits[0].lat), parseFloat(hits[0].lon)];
      setFlyTarget(ll);
      onChange({ ...map, center: ll, zoom: 19 });
      setStatus('');
    } catch {
      setStatus('Lookup failed (offline?). Pan the map by hand.');
    }
  }

  function dropAtMe() {
    if (!placing) return setStatus('Pick an icon first, then drop it at your location.');
    if (!navigator.geolocation) return setStatus('No GPS on this device.');
    setStatus('Getting GPS fix…');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const ll: [number, number] = [pos.coords.latitude, pos.coords.longitude];
        add({ lat: ll[0], lng: ll[1] });
        setFlyTarget(ll);
        setStatus(`Dropped (GPS ±${Math.round(pos.coords.accuracy)} m). Drag to fine-tune.`);
      },
      (err) => setStatus(`GPS failed: ${err.message}`),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  async function uploadBase(file: File | undefined) {
    if (!file) return;
    onChange({ ...map, baseImage: await downscale(await readFileAsDataUrl(file), 2400) });
  }

  async function attachPhoto(file: File | undefined) {
    if (!file || !selected) return;
    patch(selected.id, { photo: await downscale(await readFileAsDataUrl(file), 1200) });
  }

  return (
    <div className="sitemap">
      {!readOnly && (
        <div className="map-tools">
          <div className="row">
            <label className="button">
              {onImage ? 'Replace overhead image' : 'Upload overhead image'}
              <input type="file" accept="image/*" hidden onChange={(e) => uploadBase(e.target.files?.[0])} />
            </label>
            {onImage ? (
              <>
                <label className="field narrow">
                  <span>North is</span>
                  <select value={map.northEdge ?? 'top'} onChange={(e) => onChange({ ...map, northEdge: e.target.value as Edge })}>
                    <option value="top">Up</option>
                    <option value="right">Right</option>
                    <option value="bottom">Down</option>
                    <option value="left">Left</option>
                  </select>
                </label>
                <button type="button" onClick={() => onChange({ ...map, baseImage: undefined })}>Use live map instead</button>
              </>
            ) : (
              <>
                <button type="button" onClick={locate}>Find address</button>
                <button type="button" onClick={dropAtMe}>Drop at my location</button>
              </>
            )}
          </div>
          {!onImage && (
            <p className="muted">
              Tip: screenshot the Google Maps satellite view and upload it here, or use the live map below.
            </p>
          )}
          {status && <span className="muted">{status}</span>}
          <div className="palette">
            {MARKER_TYPES.map((t) => (
              <button type="button" key={t} className={placing === t ? 'active' : ''} onClick={() => setPlacing(placing === t ? null : t)}>
                <Icon type={t} size={20} />
                {MARKERS[t].label}
              </button>
            ))}
          </div>
          {placing && <p className="hint">Tap the {onImage ? 'image' : 'map'} to drop: {MARKERS[placing].label}</p>}
        </div>
      )}

      {onImage ? (
        <ImageBoard
          src={map.baseImage!}
          markers={markers}
          selectedId={selectedId}
          readOnly={readOnly}
          onTap={(x, y) => (placing ? add({ lat: 0, lng: 0, x, y }) : setSelectedId(null))}
          onSelect={setSelectedId}
          onMove={(id, x, y) => patch(id, { x, y })}
        />
      ) : (
        <MapContainer center={center} zoom={map.zoom} maxZoom={21} className="map" zoomControl={!readOnly}>
          <TileLayer url={IMAGERY} maxNativeZoom={19} maxZoom={21} attribution="Imagery © Esri, Maxar, Earthstar Geographics" />
          <TileLayer url={LABELS} maxNativeZoom={19} maxZoom={21} />
          <FlyTo target={flyTarget} />
          {!readOnly && (
            <>
              <TrackView onView={(c, z) => onChange({ ...map, center: c, zoom: z })} />
              <ClickToPlace onClick={(ll) => (placing ? add({ lat: ll.lat, lng: ll.lng }) : setSelectedId(null))} />
            </>
          )}
          {markers.map((m) => (
            <Marker
              key={m.id}
              position={[m.lat, m.lng]}
              icon={iconFor(m.type, m.id === selectedId)}
              draggable={!readOnly}
              eventHandlers={{
                click: () => setSelectedId(m.id),
                dragend: (e) => {
                  const ll = (e.target as L.Marker).getLatLng();
                  patch(m.id, { lat: ll.lat, lng: ll.lng });
                },
              }}
            />
          ))}
        </MapContainer>
      )}

      {!readOnly && selected && (
        <div className="marker-editor card">
          <div className="row">
            <Icon type={selected.type} size={26} />
            <select value={selected.type} onChange={(e) => patch(selected.id, { type: e.target.value as MarkerType })}>
              {MARKER_TYPES.map((t) => <option key={t} value={t}>{MARKERS[t].label}</option>)}
            </select>
          </div>
          <label className="field">
            <span>Label (shows on the print)</span>
            <input value={selected.label} placeholder="e.g. by unit 34" onChange={(e) => patch(selected.id, { label: e.target.value })} />
          </label>
          <label className="field">
            <span>Notes</span>
            <textarea rows={3} value={selected.note} onChange={(e) => patch(selected.id, { note: e.target.value })} />
          </label>
          {selected.photo && <img className="marker-photo" src={selected.photo} alt="" />}
          <div className="row">
            <label className="button">
              {selected.photo ? 'Retake photo' : 'Add photo'}
              <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => attachPhoto(e.target.files?.[0])} />
            </label>
            {onImage && <span className="muted">Drag the selected icon to move it.</span>}
            <div className="spacer" />
            <button type="button" className="danger" onClick={() => { setMarkers(map.markers.filter((m) => m.id !== selected.id)); setSelectedId(null); }}>
              Remove
            </button>
            <button type="button" onClick={() => setSelectedId(null)}>Done</button>
          </div>
        </div>
      )}

      {!readOnly && markers.length > 0 && (
        <ol className="marker-list">
          {markers.map((m) => (
            <li key={m.id}>
              <button type="button" className="link" onClick={() => setSelectedId(m.id)}>
                <span><Icon type={m.type} size={18} /> {m.label || MARKERS[m.type].label}</span>
                {m.note && <span className="muted">{m.note}</span>}
              </button>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
