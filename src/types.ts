// Data model for one pre-plan. Everything is optional text so a crew can
// save a half-finished plan; nothing here is inferred or defaulted to a guess.

export type MarkerType =
  | 'hydrant'
  | 'fdc'
  | 'standpipe'
  | 'standpipeExt'
  | 'elevator'
  | 'stair'
  | 'knox'
  | 'facp'
  | 'fdAccess'
  | 'gas'
  | 'electric'
  | 'water'
  | 'roof'
  | 'gate'
  | 'entry'
  | 'note';

/** Which edge of the overhead image faces north. Station sheets aren't always north-up. */
export type Edge = 'top' | 'right' | 'bottom' | 'left';

// A marker sits either on the live map (lat/lng) or on an uploaded overhead
// image (x/y as 0-1 fractions of the image), depending on map.baseImage.
export interface MapMarker {
  id: string;
  type: MarkerType;
  lat: number;
  lng: number;
  x?: number;
  y?: number;
  label: string;
  note: string;
  photo?: string; // downscaled data URL, taken on the walk
}

export interface Stair {
  id: string;
  name: string; // "North exterior", "Alpha", ...
  location: string;
  standpipe: string; // "By unit 34", "none", ...
  roofAccess: boolean;
  keyNeeded: string; // blank = none/unknown
  notes: string;
}

export interface Floor {
  id: string;
  label: string; // "1st", "4th / Lobby"
  level: string; // "G3", "Lobby", ...
  units: string; // free text: "1-8" or "29, 30, 31"
  notes: string;
}

export interface Building {
  id: string;
  name: string;
  units: string;
  floors: Floor[];
  notes: string;
}

export interface Photo {
  id: string;
  name: string;
  dataUrl: string;
  caption: string;
}

export type District = '' | 'North' | 'South';

export interface PrePlan {
  id: string;
  name: string;
  address: string;
  district: District;
  wallSlot: string; // "N4", "S12"
  updatedAt: number;

  // Building
  occupancy: string;
  construction: string;
  yearBuilt: string;
  stories: string;
  unitCount: string;

  // Fire protection
  sprinklers: string;
  standpipe: string;
  fdc: string;
  facp: string;
  hydrants: string;

  // Access
  knoxBox: string;
  keys: string;
  access: string;
  elevators: string;

  // Utilities
  gas: string;
  electric: string;
  water: string;

  hazards: string;
  sheetNotes: string; // short bullets printed bottom-right of the sheet, one per line
  notes: string;
  sources: string; // where each fact came from (sign photo, captain, walk-through...)
  openItems: string;

  stairs: Stair[];
  buildings: Building[];
  photos: Photo[];

  map: {
    center: [number, number] | null;
    zoom: number;
    baseImage?: string; // overhead screenshot (e.g. Google satellite) to annotate
    northEdge?: Edge; // default 'top'
    imagery?: ImagerySource; // live-map tiles, default 'esri'
    markers: MapMarker[];
  };
}

export type ImagerySource = 'esri' | 'lariac';
