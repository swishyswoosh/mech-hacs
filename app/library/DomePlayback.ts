import { AutomationRunner, parseRecipe, serializeRecipe } from '../../core/automation.ts';
import type { Recipe, RunSnapshot } from '../../core/automation.ts';
import { DemoProtocolRunner } from '../session/DemoPlayback.ts';
import type { ControllerSession } from '../session/ControllerSession.ts';

type Player = AutomationRunner | DemoProtocolRunner;

/** Pending admission remains cancellable before the scheduler starts. */
export class DomePlayback {
  private generation = 0;
  private active = false;
  private player?: Player;
  private unregister?: () => void;
  private session: ControllerSession;
  private changed: (state: RunSnapshot) => void;

  constructor(session: ControllerSession, changed: (state: RunSnapshot) => void) {
    this.session = session;
    this.changed = changed;
  }

  async cancel(sendStop = true) {
    this.generation++;
    if (!this.active) return;
    this.active = false;
    this.unregister?.();
    this.unregister = undefined;
    const player = this.player;
    this.player = undefined;
    this.changed({ status: 'cancelled', name: 'Dome' });
    if (player) await player.cancel(sendStop);
    else if (sendStop) await this.session.stop(true);
  }

  async play(input: Recipe) {
    if (this.active) throw Error('Stop the current dome action first.');
    const recipe = parseRecipe(serializeRecipe(input));
    if (recipe.steps.length !== 1 || !['head', 'dome-oscillate'].includes(recipe.steps[0].action.type))
      throw Error('Choose a dome angle or sweep.');
    const pending = this.session.requestLocalStart('automation');
    const generation = ++this.generation;
    const valid = () => this.active && generation === this.generation;
    this.active = true;
    const unregister = this.session.registerCancel(() => { void this.cancel(false); });
    this.unregister = unregister;
    this.changed({ status: 'preparing', name: recipe.name });
    try {
      await pending;
      if (!valid()) return;
      const changed = (state: RunSnapshot) => {
        if (!valid()) return;
        if (['completed', 'cancelled', 'failed'].includes(state.status)) this.active = false;
        this.changed(state);
      };
      const session = this.session;
      const player = session.demoActive ? new DemoProtocolRunner(session, changed) : new AutomationRunner({
        execute: (command, access) => session.execute(command, access),
        armMotion: () => session.armMotion(),
        replaceSources: () => session.replaceSources(),
        stop: () => session.stop(true),
        acquireSourceLease: session.acquireSourceLease?.bind(session),
        renewSourceLease: session.renewSourceLease?.bind(session),
        releaseSourceLease: session.releaseSourceLease?.bind(session),
      }, changed);
      this.player = player;
      await player.play(recipe);
    } catch (error) {
      if (valid()) {
        this.active = false;
        this.changed({ status: 'failed', name: recipe.name, error: error instanceof Error ? error.message : String(error) });
      }
    } finally {
      unregister();
      if (this.unregister === unregister) this.unregister = undefined;
      if (generation === this.generation) { this.active = false; this.player = undefined; }
    }
  }
}
