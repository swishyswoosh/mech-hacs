import type {Command} from '../../core/index.ts';
import {selectedLightCommand} from './lights.ts';

/** Keeps one write in flight, preserving the newest edit to each affected light. */
export class LightUpdates {
  private pending = new Map<number,number>();
  private running = false;
  private generation = 0;
  private send: (command:Command) => Promise<unknown>;
  private allowed: () => boolean;
  private failed: (error:unknown) => void;
  constructor(
    send: (command:Command) => Promise<unknown>,
    allowed: () => boolean,
    failed: (error:unknown) => void,
  ) { this.send=send;this.allowed=allowed;this.failed=failed; }
  set(values:number[], channels:boolean[]) {
    if (!this.allowed() || !channels.some(Boolean)) return;
    selectedLightCommand(values,channels);
    channels.forEach((selected,index) => { if (selected) this.pending.set(index,values[index]); });
    if (!this.running) void this.drain();
  }
  cancel() {
    this.generation++;
    this.pending.clear();
  }
  private async drain() {
    this.running = true;
    const generation = this.generation;
    try {
      while (generation === this.generation && this.allowed() && this.pending.size) {
        const values = Array(8).fill(0) as number[];
        const channels = Array(8).fill(false) as boolean[];
        for (const [index,value] of this.pending) { values[index]=value;channels[index]=true; }
        this.pending.clear();
        await this.send(selectedLightCommand(values,channels));
      }
      if (!this.allowed()) this.pending.clear();
    } catch (error) {
      if (generation === this.generation) { this.pending.clear();this.failed(error); }
    } finally {
      this.running = false;
      if (this.pending.size && this.allowed()) void this.drain();
    }
  }
}
