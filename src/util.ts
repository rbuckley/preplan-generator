import type { Building, Floor, PrePlan, Stair } from './types';

export const uid = () =>
  (crypto.randomUUID?.() ?? Math.random().toString(36).slice(2)) as string;

export function blankPlan(): PrePlan {
  return {
    id: uid(),
    name: '',
    address: '',
    district: '',
    wallSlot: '',
    updatedAt: Date.now(),
    occupancy: '',
    construction: '',
    yearBuilt: '',
    stories: '',
    unitCount: '',
    sprinklers: '',
    standpipe: '',
    fdc: '',
    facp: '',
    hydrants: '',
    knoxBox: '',
    keys: '',
    access: '',
    elevators: '',
    gas: '',
    electric: '',
    water: '',
    hazards: '',
    sheetNotes: '',
    notes: '',
    sources: '',
    openItems: '',
    stairs: [],
    buildings: [],
    photos: [],
    map: { center: null, zoom: 19, markers: [] },
  };
}

export const blankStair = (): Stair => ({
  id: uid(),
  name: '',
  location: '',
  standpipe: '',
  roofAccess: false,
  keyNeeded: '',
  notes: '',
});

export const blankFloor = (): Floor => ({ id: uid(), label: '', level: '', units: '', notes: '' });

export const blankBuilding = (): Building => ({
  id: uid(),
  name: '',
  units: '',
  floors: [],
  notes: '',
});

export function download(filename: string, content: string | Blob, type = 'text/plain') {
  const blob = typeof content === 'string' ? new Blob([content], { type }) : content;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const safeName = (s: string) => s.replace(/[^\p{L}\p{N} ._-]/gu, '').trim() || 'Pre-Plan';

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

// Shrink phone photos before storing them; full-size camera images bloat IndexedDB.
export async function downscale(dataUrl: string, maxSide = 1600): Promise<string> {
  const img = new Image();
  img.src = dataUrl;
  await img.decode();
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
  if (scale === 1) return dataUrl;
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * scale);
  c.height = Math.round(img.height * scale);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85);
}
