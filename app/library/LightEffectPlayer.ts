import type {ControllerSession} from '../session/ControllerSession.ts';
import {knownLights,lightRevision,lightEffectValues,selectedLightCommand,validateLightEffect} from '../../core/lightEffects.ts';
import type {LightEffectSettings} from '../../core/lightEffects.ts';

/** One acknowledged frame at a time; source changes invalidate queued work. */
export class LightEffectPlayer {
 private generation=0;
 private wake?:()=>void;
 private work?:Promise<void>;
 private config?:{values:number[];selected:boolean[];effect:LightEffectSettings};
 private restore=true;
 private active=false;
 private session:ControllerSession;
 private frame:(values:number[])=>void;
 private changed:(active:boolean)=>void;
 constructor(session:ControllerSession,frame:(values:number[])=>void,changed:(active:boolean)=>void){this.session=session;this.frame=frame;this.changed=changed;}
 get running(){return this.active;}
 update(values:number[],selected:boolean[],effect:LightEffectSettings){
  selectedLightCommand(values,selected);
  this.config={values:[...values],selected:[...selected],effect:validateLightEffect(effect)};
 }
 async cancel(restore=true){this.restore=this.restore&&restore;this.generation++;this.wake?.();await this.work;}
 async start(values:number[],selected:boolean[],effect:LightEffectSettings){
  const intent=++this.generation;this.restore=false;this.wake?.();await this.work;
  if(intent!==this.generation)return;
  this.update(values,selected,effect);
  this.session.cancelLocalSources();
  const snapshot=this.session.store.getSnapshot(),epoch=snapshot.connectionEpoch;
  const ready=()=>{const s=this.session.store.getSnapshot();return s.state==='ready'&&s.safety.canControl&&s.connectionEpoch===epoch;};
  if(!ready())throw Error('Light controls are unavailable.');
  const baseline=knownLights(this.session,epoch).map(v=>v??0);
  let revision=lightRevision(this.session);
  const generation=++this.generation,valid=()=>generation===this.generation&&ready();
  this.restore=true;this.active=true;this.changed(true);
  const unregister=this.session.registerCancel(()=>{void this.cancel(false).catch(()=>{});});
  const send=(v:number[],mask:boolean[],current:()=>boolean)=>this.session.executeLightFrame
   ?this.session.executeLightFrame(selectedLightCommand(v,mask),current)
   :current()?this.session.executeManual(selectedLightCommand(v,mask),{current}):Promise.resolve();
  const task=(async()=>{
   const started=performance.now();
   const frameCurrent=()=>valid()&&(this.config!.effect.durationMs===null||performance.now()-started<this.config!.effect.durationMs!);
   try {
    while(valid()){
     const c=this.config!,elapsed=performance.now()-started;
     if(c.effect.durationMs!==null&&elapsed>=c.effect.durationMs)break;
     const frame=lightEffectValues(c.values,c.effect,elapsed);
     await send(frame,c.selected,frameCurrent);revision=lightRevision(this.session);if(!frameCurrent())break;this.frame(frame.map((v,i)=>c.selected[i]?v:c.values[i]));
     if(c.effect.mode==='steady')break;
     await new Promise<void>(resolve=>{
      const delay=Math.max(1,Math.min(100,c.effect.durationMs===null?100:c.effect.durationMs-(performance.now()-started)));
      const finish=()=>{clearTimeout(timer);this.wake=undefined;resolve();};
      const timer=setTimeout(finish,delay);this.wake=finish;
     });
    }
   } catch(error) {
    if(frameCurrent())throw error;
   } finally {
    try {if(this.restore&&ready()&&revision===lightRevision(this.session)){
     const cleanupGeneration=this.generation;
     await send(baseline,this.config!.selected,()=>ready()&&cleanupGeneration===this.generation&&revision===lightRevision(this.session));
     if(cleanupGeneration===this.generation)this.frame(baseline);
    }} finally {unregister();}
   }
  })();
  this.work=task;
  try {await task;} finally {if(this.work===task){this.work=undefined;this.active=false;this.changed(false);}}
 }
}
