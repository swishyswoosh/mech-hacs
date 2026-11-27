import {knownLights,lightRevision} from '../../core/lightEffects.ts';
import {commands} from '../../core/commands.ts';
import {planDroidPath} from '../../core/pathRunner.ts';
import type {DroidPathState} from '../../core/pathRunner.ts';
import {recipeTimeline,actionCommand,protocolEvents,endCommands} from '../../core/automation.ts';
import type {PathDraft,Recipe,RecipeAction,RunSnapshot} from '../../core/automation.ts';
import type {AppPort} from './types.ts';

/** A local presentation clock. It never reads sensors or emits device messages. */
class PresentationClock {
  protected generation=0;
  private timer?:ReturnType<typeof setTimeout>;
  private finish?:()=>void;
  protected wait(ms:number) { return new Promise<void>(resolve=>{
    this.finish=resolve;this.timer=setTimeout(()=>{this.finish=undefined;resolve();},Math.max(0,ms));
  }); }
  protected clear() { ++this.generation;clearTimeout(this.timer);this.finish?.();this.finish=undefined; }
}
export class DemoPathRunner extends PresentationClock {
  snapshot:DroidPathState={status:'idle',progress:0,segment:0};
  private plan?:ReturnType<typeof planDroidPath>;
  private changed:(state:DroidPathState)=>void;
  private allowed:()=>boolean;
  constructor(changed:(state:DroidPathState)=>void,allowed:()=>boolean) {super();this.changed=changed;this.allowed=allowed;}
  private publish(change:Partial<DroidPathState>) { this.snapshot={...this.snapshot,...change};this.changed(this.snapshot); }
  async start(draft:PathDraft,beforeStart?:()=>Promise<void>) {
    const plan=planDroidPath(draft);
    const pending=beforeStart?.(),generation=this.generation;
    await pending;
    if(generation!==this.generation||!this.allowed())return;
    this.plan=plan;this.publish({progress:0,segment:0});await this.run();
  }
  async resume() { if(this.snapshot.status==='paused')await this.run(); }
  async cancel(_sendStop=true,pause=false) {
    this.clear();
    if(this.snapshot.status==='running'||this.snapshot.status==='paused') {
      this.publish({status:pause?'paused':'cancelled'});
    }
  }
  private async run() {
    if(!this.plan)return;
    const plan=this.plan,generation=++this.generation;
    const started=performance.now()-this.snapshot.progress*plan.durationMs;
    this.publish({status:'running'});
    while(generation===this.generation && this.allowed()) {
      const elapsed=performance.now()-started,progress=Math.min(1,elapsed/plan.durationMs);
      this.publish({progress,segment:Math.max(0,plan.segments.findIndex(s=>s.endMs>elapsed)),status:progress===1?'completed':'running'});
      if(progress===1)return;
      await this.wait(Math.min(50,plan.durationMs-elapsed));
    }
  }
}
export class DemoProtocolRunner extends PresentationClock {
  private changed:(state:RunSnapshot)=>void;
  private port:AppPort;
  private restoreEffects?:()=>Promise<void>;
  constructor(port:AppPort,changed:(state:RunSnapshot)=>void) {super();this.port=port;this.changed=changed;}
  async cancel(_sendStop=true) {
    const restore=this.restoreEffects;
    this.clear();
    await Promise.all([this.port.execute(commands.stopAudio()),this.port.execute(commands.stopAnimation()),this.port.execute(commands.stop())]);
    if(_sendStop)await restore?.();
    this.changed({status:'cancelled',name:'Playback'});
  }
  async play(recipe:Recipe,beforeStart?:()=>Promise<void>) {
    const steps=recipeTimeline(recipe);
    const pending=beforeStart?.(),startGeneration=this.generation;
    await pending;
    if(startGeneration!==this.generation||!this.port.demoActive)return;
    const generation=++this.generation,started=performance.now();
    this.changed({status:'running',name:recipe.name});
    const events=protocolEvents(steps);
    const baseline=knownLights(this.port,undefined);
    let revision=lightRevision(this.port);
    const effects=new Set<RecipeAction>();
    const restore=async()=>{
      for(const action of effects){
        if(!this.port.demoActive||revision!==lightRevision(this.port))return;
        for(const command of endCommands(action,baseline))await this.port.execute(command);
        revision=lightRevision(this.port);
      }
      effects.clear();
    };
    this.restoreEffects=restore;
    try {
    for(const event of events) {
      await this.wait(event.at-(performance.now()-started));
      if(generation!==this.generation||!this.port.demoActive)return;
      const {step}=event;
      if(this.port.parked && (step.action.type==='drive'||step.action.type==='forward'))continue;
      if(event.start) {
        if(step.action.type==='light-effect')effects.add(step.action);
        this.changed({status:'running',name:recipe.name,step:step.id+(step.action.type==='wait-event'?' · waiting':'')});
        const command=actionCommand(step.action,Math.max(0,performance.now()-started-step.atMs));
        if(command)await this.port.execute(command);
      } else {
        for(const command of endCommands(step.action,baseline))await this.port.execute(command);
        effects.delete(step.action);
      }
      revision=lightRevision(this.port);
    }
    if(generation===this.generation&&this.port.demoActive)this.changed({status:'completed',name:recipe.name});
    } finally {if(this.restoreEffects===restore)this.restoreEffects=undefined;}
  }
}
