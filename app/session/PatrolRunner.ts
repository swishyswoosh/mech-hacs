import { parseRecipe, serializeRecipe } from '../../core/automation.ts';
import type { Recipe, RunSnapshot } from '../../core/automation.ts';

type Player = {
  play(recipe: Recipe, beforeStart?: () => Promise<void>): Promise<void>;
  cancel(sendStop?: boolean): Promise<void>;
};
type PlayerFactory = (changed: (state: RunSnapshot) => void) => Player;

/** Each repetition starts after the previous animation's acknowledged stop. */
export class PatrolRunner {
  private generation = 0;
  private active = false;
  private player?: Player;
  private name = 'Patrol';
  private create: PlayerFactory;
  private stop: () => Promise<void>;
  private changed: (state: RunSnapshot) => void;

  constructor(
    create: PlayerFactory,
    stop: () => Promise<void>,
    changed: (state: RunSnapshot) => void,
  ) {
    this.create = create;
    this.stop = stop;
    this.changed = changed;
  }

  async cancel(sendStop = true) {
    this.generation++;
    if (!this.active) return;
    this.active = false;
    const player = this.player;
    this.player = undefined;
    this.changed({ status: 'cancelled', name: this.name });
    if (player) await player.cancel(sendStop);
    else if (sendStop) await this.stop();
  }

  async play(input: Recipe, beforeStart?: () => Promise<void>) {
    const recipe = parseRecipe(serializeRecipe(input));
    const step = recipe.steps[0];
    if (recipe.steps.length !== 1 || step.atMs !== 0 || step.action.type !== 'animation')
      throw new Error('Patrol requires one built-in animation.');
    if (this.active) throw new Error('Stop the current patrol first.');

    const pending = beforeStart?.();
    const generation = ++this.generation;
    const valid = () => this.active && generation === this.generation;
    this.active = true;
    this.name = recipe.name;
    this.changed({ status: 'preparing', name: recipe.name });

    const repetitions = step.repeat ?? 1;
    const single: Recipe = { ...recipe, steps: [{ ...step, repeat: 1 }] };
    let current: Player | undefined;
    try {
      await pending;
      if (!valid()) return;
      for (let index = 0; index < repetitions; index++) {
        if (!valid()) return;
        let outcome: RunSnapshot | undefined;
        const player = this.create(state => {
          if (!valid() || this.player !== player) return;
          outcome = state;
          if (state.status === 'completed' && index + 1 < repetitions) {
            this.changed({
              status: 'preparing',
              name: recipe.name,
              step: `${index + 2} of ${repetitions}`,
            });
            return;
          }
          if (['completed', 'cancelled', 'failed'].includes(state.status)) this.active = false;
          this.changed({
            ...state,
            ...(repetitions > 1 ? { step: `${index + 1} of ${repetitions}` } : {}),
          });
        });
        this.player = player;
        current = player;
        await player.play(single);
        if (!valid() || outcome?.status !== 'completed') return;
      }
    } catch (error) {
      if (valid()) {
        this.active = false;
        this.changed({
          status: 'failed',
          name: recipe.name,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    } finally {
      if (generation === this.generation) this.active = false;
      if (this.player === current) this.player = undefined;
    }
  }
}
