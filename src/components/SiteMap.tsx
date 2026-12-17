import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AttributionControl, Circle, CircleMarker, MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import { MARKERS, MARKER_TYPES, iconSvg } from '../markers';
import Icon from './Icon';
import type { Edge, ImagerySource, MapMarker, MarkerType, PrePlan } from '../types';
import { downscale, readFileAsDataUrl, uid } from '../util';

// Two ways to get the overhead view:
//  1. Upload a screenshot (e.g. Google Maps satellite) and pin icons on it.
//  2. Live aerial tiles (no API key) with GPS drop. Two sources, picked per plan:
//     - Esri World Imagery: worldwide, recent, ~30 cm/px in most places.
//     - LA County LARIAC6 (winter 2020): ~10 cm/px, LA County only, older.
// Google tiles are not used: their terms forbid printed output. See HANDOFF.md.
const IMAGERY: Record<ImagerySource, { name: string; url: string; maxNativeZoom: number; attribution: string }> = {
  esri: {
    name: 'Esri (recent)',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    // Esri has zoom 20 imagery over much of metro LA. Where it doesn't, Esri may
    // serve a gray "not available" tile at 20; drop this back to 19 if so.
    maxNativeZoom: 20,
    attribution: 'Esri, Maxar, Earthstar Geographics',
  },
  lariac: {
    name: 'LA County 2020 (sharpest)',
    url: 'https://image.gis.lacounty.gov/image/rest/services/LARIAC6/LARIAC6_2020_Winter_WebMercator_RGB/ImageServer/tile/{z}/{y}/{x}',
    // Source is ~10 cm/px, which is about zoom 21 at this latitude.
    maxNativeZoom: 21,
    attribution: 'LA County LARIAC 2020',
  },
};
const LABELS = 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}';
const MAX_ZOOM = 22;
// Finer zoom than Leaflet's whole-level default. Pinch and wheel settle on quarter
// levels; the +/- buttons step half a level. The saved zoom can be fractional, so the
// print map must use the same snap or it would round the view.
const ZOOM_SNAP = 0.25;
const ZOOM_DELTA = 0.5;
const WHEEL_PX_PER_LEVEL = 120; // default 60: one mouse-wheel notch ~ half a level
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

// Map-corner "center on me" button. Stops taps reaching the map, so it never drops an icon.
function LocateButton({ busy, onClick }: { busy: boolean; onClick: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (ref.current) {
      L.DomEvent.disableClickPropagation(ref.current);
      L.DomEvent.disableScrollPropagation(ref.current);
    }
  }, []);
  return (
    <div className="leaflet-top leaflet-right" ref={ref}>
      <div className="leaflet-control leaflet-bar">
        <button
          type="button"
          className={'locate-btn' + (busy ? ' busy' : '')}
          title={busy ? 'Getting GPS… tap to cancel' : 'Center map on my location'}
          aria-label={busy ? 'Getting GPS, tap to cancel' : 'Center map on my location'}
          onClick={onClick}
        >
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
            <circle cx="12" cy="12" r="4" fill="currentColor" />
            <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="2" />
            <path d="M12 1v4M12 19v4M1 12h4M19 12h4" stroke="currentColor" strokeWidth="2" />
          </svg>
        </button>
      </div>
    </div>
  );
}

// Leaflet measures its container once. When the map starts inside a collapsed
// section it measures 0x0, so re-measure whenever the container's size changes.
function KeepSized() {
  const map = useMap();
  useEffect(() => {
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(map.getContainer());
    return () => ro.disconnect();
  }, [map]);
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
      className={'image-board' + (readOnly ? ' read-only' : '')}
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

function gpsError(err: GeolocationPositionError) {
  if (err.code === err.PERMISSION_DENIED) {
    return 'Location is blocked for this site. iPhone: Settings > Privacy & Security > Location Services: on, and Safari Websites: While Using. '
      + 'Android Chrome: tap the icon left of the address bar > Permissions > Location > Allow. Then reload and try again.';
  }
  if (err.code === err.POSITION_UNAVAILABLE) return "The phone couldn't get a position. Turn Location on and try again.";
  return `GPS failed: ${err.message || 'unknown error'}`;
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

  const imagery = IMAGERY[map.imagery ?? 'esri'];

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

  // Latest map, so a GPS fix that lands seconds later doesn't overwrite edits made meanwhile.
  const mapRef = useRef(map);
  mapRef.current = map;
  const gpsWatch = useRef<number | null>(null);
  const gpsTimer = useRef<number | undefined>(undefined);
  const [gpsBusy, setGpsBusy] = useState<'drop' | 'center' | null>(null);
  // Where the phone is, shown as a blue dot. Not saved and not printed.
  const [me, setMe] = useState<{ ll: [number, number]; acc: number } | null>(null);

  function stopGps() {
    if (gpsWatch.current !== null) navigator.geolocation.clearWatch(gpsWatch.current);
    gpsWatch.current = null;
    window.clearTimeout(gpsTimer.current);
    setGpsBusy(null);
  }
  useEffect(() => () => stopGps(), []); // eslint-disable-line react-hooks/exhaustive-deps

  // Watch for a few seconds and keep the best fix: the first reading on a phone is often
  // a coarse wifi/cell guess (±100 m+) before the GPS locks. onBetter gets each improvement,
  // onDone the final fix. Returns false if GPS can't start.
  function getBestFix(
    mode: 'drop' | 'center',
    onBetter: (pos: GeolocationPosition) => void,
    onDone: (pos: GeolocationPosition) => void,
  ) {
    if (!window.isSecureContext) return void setStatus('GPS only works over https.');
    if (!('geolocation' in navigator)) return void setStatus('This browser has no location access.');

    const GOOD_M = 15; // done as soon as the fix is this tight
    const SETTLE_MS = 10000; // otherwise use the best fix seen by now
    const GIVE_UP_MS = 30000;
    const started = Date.now();
    let best: GeolocationPosition | null = null;
    const finish = (pos: GeolocationPosition) => {
      stopGps();
      setMe({ ll: [pos.coords.latitude, pos.coords.longitude], acc: pos.coords.accuracy });
      onDone(pos);
    };

    setGpsBusy(mode);
    setStatus('Getting GPS fix… (tap again to cancel)');
    gpsWatch.current = navigator.geolocation.watchPosition(
      (pos) => {
        if (best && pos.coords.accuracy >= best.coords.accuracy) {
          if (Date.now() - started >= SETTLE_MS) finish(best);
          return;
        }
        best = pos;
        if (best.coords.accuracy <= GOOD_M || Date.now() - started >= SETTLE_MS) return finish(best);
        setMe({ ll: [pos.coords.latitude, pos.coords.longitude], acc: pos.coords.accuracy });
        onBetter(best);
        setStatus(`GPS ±${Math.round(best.coords.accuracy)} m, waiting for a tighter fix… (tap again to cancel)`);
      },
      (err) => {
        // Timeouts on a single reading are normal while the GPS locks; the overall timer handles giving up.
        if (err.code === err.TIMEOUT) return;
        stopGps();
        setStatus(gpsError(err));
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: GIVE_UP_MS },
    );
    // Watch callbacks only fire on a new reading, so a timer settles on the best fix seen
    // (or gives up) if the readings stall.
    gpsTimer.current = window.setTimeout(function tick() {
      if (best) return finish(best);
      if (Date.now() - started < GIVE_UP_MS) return void (gpsTimer.current = window.setTimeout(tick, 1000));
      stopGps();
      setStatus('No GPS fix after 30 s. Check that Location is on, step away from the building, and try again.');
    }, SETTLE_MS);
  }

  function cancelGps() {
    stopGps();
    setStatus('GPS cancelled.');
  }

  function dropAtMe() {
    if (gpsBusy) return cancelGps();
    const type = placing;
    if (!type) return setStatus('Pick an icon below first, then tap "Drop at my location".');
    getBestFix('drop', () => {}, (pos) => {
      const ll: [number, number] = [pos.coords.latitude, pos.coords.longitude];
      const m = mapRef.current;
      const marker: MapMarker = { id: uid(), type, label: '', note: '', lat: ll[0], lng: ll[1] };
      onChange({ ...m, markers: [...m.markers, marker] });
      setSelectedId(marker.id);
      setPlacing(null);
      setFlyTarget(ll);
      const acc = Math.round(pos.coords.accuracy);
      setStatus(`Dropped (GPS ±${acc} m).${acc > 25 ? ' Weak fix.' : ''} Drag the icon to fine-tune.`);
    });
  }

  // Center right away on the first reading, then follow it as the fix tightens.
  function centerOnMe() {
    if (gpsBusy) return cancelGps();
    const go = (pos: GeolocationPosition) => setFlyTarget([pos.coords.latitude, pos.coords.longitude]);
    getBestFix('center', go, (pos) => {
      go(pos);
      setStatus(`Centered on you (GPS ±${Math.round(pos.coords.accuracy)} m).`);
    });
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
                <label className="field narrow">
                  <span>Imagery</span>
                  <select value={map.imagery ?? 'esri'} onChange={(e) => onChange({ ...map, imagery: e.target.value as ImagerySource })}>
                    {(Object.keys(IMAGERY) as ImagerySource[]).map((k) => <option key={k} value={k}>{IMAGERY[k].name}</option>)}
                  </select>
                </label>
                <button type="button" onClick={locate}>Find address</button>
                <button type="button" className={gpsBusy === 'drop' ? 'active' : ''} onClick={dropAtMe}>
                  {gpsBusy === 'drop' ? 'Getting GPS… (cancel)' : 'Drop at my location'}
                </button>
              </>
            )}
          </div>
          {!onImage && (
            <p className="muted">
              Tip: screenshot the Google Maps satellite view and upload it here, or use the live map below.
            </p>
          )}
          {status && <p className="status" role="status">{status}</p>}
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
        <MapContainer
          center={center}
          zoom={map.zoom}
          maxZoom={MAX_ZOOM}
          zoomSnap={ZOOM_SNAP}
          zoomDelta={ZOOM_DELTA}
          wheelPxPerZoomLevel={WHEEL_PX_PER_LEVEL}
          className="map"
          zoomControl={!readOnly}
          // Read-only (print sheet): lock the view to the saved center/zoom.
          dragging={!readOnly}
          touchZoom={!readOnly}
          scrollWheelZoom={!readOnly}
          doubleClickZoom={!readOnly}
          boxZoom={!readOnly}
          keyboard={!readOnly}
          attributionControl={false}
        >
          {/* Esri's terms require "Powered by Esri" plus the data sources, visible on the map.
              No "Leaflet" prefix; kept small and bottom-left, clear of the print date stamp. */}
          <AttributionControl position="bottomleft" prefix={false} />
          {/* key forces a fresh layer when the source changes */}
          <TileLayer key={map.imagery ?? 'esri'} url={imagery.url} maxNativeZoom={imagery.maxNativeZoom} maxZoom={MAX_ZOOM} attribution={imagery.attribution} />
          <TileLayer url={LABELS} maxNativeZoom={19} maxZoom={MAX_ZOOM} attribution="Powered by Esri" />
          <KeepSized />
          <FlyTo target={flyTarget} />
          {!readOnly && <LocateButton busy={gpsBusy === 'center'} onClick={centerOnMe} />}
          {!readOnly && me && (
            <>
              <Circle center={me.ll} radius={me.acc} interactive={false} pathOptions={{ color: '#1a73e8', weight: 1, fillOpacity: 0.12 }} />
              <CircleMarker center={me.ll} radius={7} interactive={false} pathOptions={{ color: '#fff', weight: 2, fillColor: '#1a73e8', fillOpacity: 1 }} />
            </>
          )}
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
