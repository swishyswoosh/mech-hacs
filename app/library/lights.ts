export const LIGHT_CHANNELS = [
  "Front dome red",
  "Front dome green",
  "Front dome blue",
  "Rear dome red",
  "Rear dome green",
  "Rear dome blue",
  "Readouts (front blue, rear white)",
  "White projector",
];
export type LightPreset = "Idle" | "Alert" | "Party" | "Off";
export function lightPreset(name: LightPreset): number[] {
  return {
    Idle: [0, 40, 140, 20, 80, 0, 100, 100],
    Alert: [255, 0, 0, 255, 0, 0, 200, 255],
    Party: [150, 0, 255, 0, 220, 100, 255, 220],
    Off: [0, 0, 0, 0, 0, 0, 0, 0],
  }[name].slice();
}
export function colorToChannels(
  values: number[],
  panel: "front" | "rear",
  color: string,
): number[] {
  if (!/^#[0-9a-f]{6}$/i.test(color))
    throw new Error("Choose a six-digit RGB color.");
  const offset = panel === "front" ? 0 : 3;
  return values.map((value, index) =>
    index >= offset && index < offset + 3
      ? parseInt(
          color.slice(1 + (index - offset) * 2, 3 + (index - offset) * 2),
          16,
        )
      : value,
  );
}
export {selectedLightCommand} from '../../core/lightEffects.ts';
