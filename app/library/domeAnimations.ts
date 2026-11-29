import { serializeRecipe } from '../../core/automation.ts';
import type { Recipe } from '../../core/automation.ts';

export const DOME_SETTINGS_KEY = 'library.dome.v1';
export const DEFAULT_DOME_DRAFT = {
  angle: '0', from: '-55', to: '55', eachWay: '0.75', duration: '3',
};
export type DomeDraft = typeof DEFAULT_DOME_DRAFT;

export function domeRecipe(kind: 'angle' | 'sweep', draft: DomeDraft): Recipe {
  const number = (key: keyof DomeDraft) => {
    const value = draft[key];
    if (typeof value !== 'string' || !value.trim() || !Number.isFinite(Number(value)))
      throw Error('Enter a number in each dome setting.');
    return Number(value);
  };
  const milliseconds = (key: keyof DomeDraft) => {
    const value = number(key) * 1000;
    if (Math.abs(value - Math.round(value)) > 0.000001) throw Error('Times support milliseconds.');
    return Math.round(value);
  };
  const durationMs = kind === 'sweep' ? milliseconds('duration') : 1000;
  if (durationMs < 1 || durationMs > 60000) throw Error('Duration must be between 0.001 and 60 seconds.');
  const recipe: Recipe = {
    version: 2, name: kind === 'angle' ? 'Dome angle' : 'Dome sweep',
    steps: [{
      id: 'dome', atMs: 0, durationMs,
      action: kind === 'angle' ? { type: 'head', degrees: number('angle') } : {
        type: 'dome-oscillate', from: number('from'), to: number('to'), halfCycleMs: milliseconds('eachWay'),
      },
    }],
  };
  serializeRecipe(recipe);
  return recipe;
}

export function readDomeDraft(source: string | null | (() => string | null)): { draft: DomeDraft; error?: string } {
  try {
    const text = typeof source === 'function' ? source() : source;
    const draft: DomeDraft = text === null ? { ...DEFAULT_DOME_DRAFT } : JSON.parse(text);
    domeRecipe('angle', draft);
    domeRecipe('sweep', draft);
    return { draft };
  } catch {
    return { draft: { ...DEFAULT_DOME_DRAFT }, error: 'Saved dome settings could not be read. Existing data was retained.' };
  }
}
