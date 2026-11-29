import {commands} from './commands.ts';
import type {Command} from './protocol.ts';
import type {AnimationTimeline} from './animationTimelines.ts';
import {compileNordicInlineLedRecipe} from './ramRecipe.ts';
import type {NordicInlineLedRecipe} from './ramRecipe.ts';
import {SchedulerSourceLease} from './automationLease.ts';
import type {SourceLeasePort} from './automationLease.ts';
export type ParkAnimationStep={atMs:number;command?:Command;lights?:NordicInlineLedRecipe;dome?:boolean};
export function parkAnimationSchedule(timeline:AnimationTimeline,initialDome=0):ParkAnimationStep[]{
 const frames=timeline.cues.filter(c=>c.kind==='firmware-led-controls');
 const first=frames[0]?.atMs;
 const steps:ParkAnimationStep[]=timeline.cues.flatMap(c=>{
  switch(c.kind){
   case 'audio':return [{atMs:c.atMs,command:commands.audio(c.sector)}];
   case 'stance':return [{atMs:c.atMs,command:commands.legAction(c.action)}];
   case 'dome':return [];
   default:return [];
  }
 });
 const domes=timeline.cues.filter(c=>c.kind==='dome');
 let startDegrees=initialDome;
 for(let i=0;i<domes.length;i++){
  const cue=domes[i],next=domes[i+1]?.atMs??Infinity;
  const duration=Math.max(1,cue.transitionMs),end=Math.min(cue.atMs+duration,next);
  const value=(at:number)=>startDegrees+(cue.degrees-startDegrees)*Math.min(1,(at-cue.atMs)/duration);
  for(let at=cue.atMs+100;at<end;at+=100)steps.push({atMs:at,command:commands.head(value(at)),dome:true});
  steps.push({atMs:end,command:commands.head(value(end)),dome:true});
  startDegrees=value(end);
 }
 if(first!==undefined)steps.push({atMs:first,lights:{frames:frames.map(c=>({atMs:c.atMs-first,controls:[...c.controls],transitionMs:Math.max(80,c.transitionMs)}))}});
 return steps.sort((a,b)=>a.atMs-b.atMs);
}
export interface ParkAnimationPort extends SourceLeasePort {
 current():boolean;
 execute(command:Command):Promise<unknown>;
 armMotion():void;
 prepareLights():Promise<void>;
 readDome():Promise<number>;
 startLights(recipe:NordicInlineLedRecipe):Promise<void>;
 finishLights():Promise<void>;
 now?():number;
 wait?(ms:number):Promise<void>;
}
export type ParkAnimationControls = Pick<ParkAnimationPort,'prepareLights'|'readDome'|'startLights'|'finishLights'>;
/** Retain the wheel lock; only reviewed non-wheel cues reach the transport. */
export async function runParkAnimation(timeline:AnimationTimeline,port:ParkAnimationPort){
 const lights=timeline.cues.some(c=>c.kind==='firmware-led-controls');
 let failed:unknown;
 const check=()=>{if(failed)throw failed;if(!port.current())throw Error('Animation canceled');};
 const lease=new SchedulerSourceLease(port,'park-animation',port.current,error=>{failed=error;},{externalPulse:true});
 const now=port.now??(()=>performance.now());
 const wait=port.wait??(ms=>new Promise<void>(resolve=>setTimeout(resolve,ms)));
 try{
  check();
  if(lights){await port.prepareLights();check();}
  const initialDome=timeline.cues.some(c=>c.kind==='dome')?await port.readDome():0;
  check();
  if(!Number.isFinite(initialDome)||initialDome < -160||initialDome>180)throw Error('Invalid dome position');
  const steps=parkAnimationSchedule(timeline,initialDome);
  if(!await lease.acquire())throw Error('Animation canceled');
  port.armMotion();
  const start=now();
  let lightEnd=0;
  const progress=()=>{check();if(!lease.pulse()){check();throw Error('Animation source expired');}};
  const until=async(at:number)=>{while(now()-start<at){progress();await wait(Math.min(50,at-(now()-start)));}progress();};
  for(let index=0;index<steps.length;index++){
   const cue=steps[index];
   await until(cue.atMs);
   if(cue.dome&&steps.slice(index+1).some(next=>next.dome&&next.atMs<=now()-start))continue;
   if(cue.lights){await port.startLights(cue.lights);lightEnd=now()-start+compileNordicInlineLedRecipe(cue.lights).durationMs;}
   else if(cue.command)await port.execute(cue.command);
   progress();
  }
  await until(Math.max(timeline.durationMs,lightEnd));
  lease.close();
  if(lights){await port.finishLights();check();}
 }finally{lease.close();}
}
