import { animations, sounds } from "../../core/catalogs.ts";
import { actionSchedules } from "../../core/actionSchedules.ts";
import { lightPreset } from './lights.ts';
import { DEFAULT_LIGHT_EFFECT } from '../../core/lightEffects.ts';
import type { SavedLightPreset } from './lightPresets.ts';
export type LibraryItem = {
  key: string;
  id: number;
  kind: "sound" | "animation";
  name: string;
  category: string;
  sector?: number;
  lightEffect?: "rainbow";
  lightPreset?: SavedLightPreset;
  dome?: 'angle' | 'sweep';
  description: string;
};
const clean = (name: string) =>
  name
    .replace(/^R2D2_|^R2[_ ]?/, "")
    .replace(/\.bin$/, "")
    .replace(/_/g, " ");
// Normalize source naming first: both "R2 Hit_1" and "R2_Chatty_1"
// belong to numbered families. Unnumbered Scream joins Scream 2.
const soundFamily = (name: string) => clean(name).replace(/\s*\d+$/, "").trim();
const familyCounts = sounds.reduce((counts, item) => {
  const family = soundFamily(item.name);
  counts.set(family, (counts.get(family) || 0) + 1);
  return counts;
}, new Map<string, number>());
const naturalNames = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
export const libraryItems: LibraryItem[] = [
  {key:"lights:rainbow",id:-1,kind:"animation",lightEffect:"rainbow",name:"Rainbow",category:"Lights",description:"Both dome lights cycle smoothly through the rainbow until stopped."},
  ...(['Idle', 'Alert', 'Party', 'Off'] as const).map((name): LibraryItem => ({
    key: `lights:${name.toLowerCase()}`, id: -1, kind: 'animation', name, category: 'Lights',
    description: `${name} light preset.`,
    lightPreset: {
      id: `builtin-${name.toLowerCase()}`, name, values: lightPreset(name),
      selected: Array(8).fill(true), effect: { ...DEFAULT_LIGHT_EFFECT },
    },
  })),
  { key: 'dome:angle', id: -1, kind: 'animation', name: 'Dome angle', category: 'Dome', dome: 'angle', description: 'Move the dome to a chosen angle.' },
  { key: 'dome:sweep', id: -1, kind: 'animation', name: 'Dome sweep', category: 'Dome', dome: 'sweep', description: 'Move the dome back and forth between two angles.' },
  ...sounds.map((item) => ({
    key: `sound:${item.id}`,
    id: item.id,
    kind: "sound" as const,
    name: clean(item.name),
    category: (familyCounts.get(soundFamily(item.name)) || 0) > 1
      ? soundFamily(item.name) : "Effects",
    sector: item.sector,
    description: `Catalog sound ${item.id}. Stored sector ${item.sector}; playback duration unknown.`,
  })),
  ...[
    ...animations,
    { id: 55, name: "Additional motor sound", group: "Additional" },
  ].map((item) => {
    const schedule = actionSchedules.find((value) => value.id === item.id);
    return {
      key: `animation:${item.id}`,
      id: item.id,
      kind: "animation" as const,
      name: clean(item.name),
      category: /^Charger\d+$/.test(clean(item.name)) ? "Charger" : item.group === "WWM" ? "Movie" : item.group,
      description: schedule
        ? `Decoded tracks: ${schedule.tracks.join(", ")}. Encoded schedule ${(schedule.scheduleMs / 1000).toFixed(2)} s; actual playback and physical completion unknown.`
        : "Movement content and completion unknown.",
    };
  }),
];
export const libraryItem = (key: string) =>
  libraryItems.find((item) => item.key === key);
export function searchLibrary({
  kind,
  category,
  query,
  favorites,
  favoritesOnly,
  lightPresets = [],
  pinnedSounds = [],
}: {
  kind: "sounds" | "animations" | "all";
  category: string;
  query: string;
  favorites: string[];
  favoritesOnly: boolean;
  lightPresets?: SavedLightPreset[];
  pinnedSounds?: (string | null)[];
}) {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const items = kind === 'animations' ? [
    ...libraryItems.filter(item => item.kind === 'animation'),
    ...lightPresets.map((preset): LibraryItem => ({
      key: `lights:saved:${encodeURIComponent(preset.id)}`, id: -1, kind: 'animation',
      name: preset.name, category: 'Lights', description: `${preset.name} light preset.`,
      lightPreset: { ...preset, values: [...preset.values], selected: [...preset.selected], effect: { ...preset.effect } },
    })),
    ...[...new Set(pinnedSounds)].flatMap(key => {
      const item = key ? libraryItem(key) : undefined;
      return item?.kind === 'sound' ? [{ ...item, category: 'Sounds' }] : [];
    }),
  ] : libraryItems;
  return items.filter(
    (item) =>
      (kind === "all" ||
        kind === 'animations' || item.kind === 'sound') &&
      (category === "All" || item.category === category) &&
      (!favoritesOnly || favorites.includes(item.key)) &&
      terms.every((term) =>
        `${item.name} ${item.category}`.toLowerCase().includes(term),
      ),
  ).sort((a, b) => naturalNames.compare(a.name, b.name));
}
export function loadFavorites(text: string | null, extraKeys: string[] = []): string[] {
  try {
    const value: unknown = JSON.parse(text || "[]");
    return Array.isArray(value)
      ? [
          ...new Set(
            value.filter(
              (key): key is string =>
                typeof key === "string" && (!!libraryItem(key) || extraKeys.includes(key)),
            ),
          ),
        ]
      : [];
  } catch {
    return [];
  }
}
