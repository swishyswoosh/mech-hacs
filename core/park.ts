import type {Command} from './protocol.ts';

/** Firmware programs cannot expose or suppress their individual wheel tracks. */
export function blockedInPark(command: Command): boolean {
  const {did, cid, data} = command;
  if (did === 22 && [1, 7, 8].includes(cid)) return data.some(value => value !== 0);
  return did === 23 && (cid === 5 || ([10, 45, 47].includes(cid) && data[0] !== 0));
}

export function assertParkAllows(parked: boolean | undefined, command: Command) {
  if (parked && blockedInPark(command))
    throw new Error('Park locks the wheels. Select a numbered gear to drive.');
}
