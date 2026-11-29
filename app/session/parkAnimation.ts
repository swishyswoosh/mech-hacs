import {commands} from '../../core/commands.ts';
import {animationTimelines} from '../../core/animationTimelines.ts';
import {runParkAnimation} from '../../core/parkAnimation.ts';
import type {ParkAnimationPort} from '../../core/parkAnimation.ts';
import type {ControllerSession} from './ControllerSession.ts';
import type {Command} from '../../core/protocol.ts';
import {libraryItems} from '../library/catalog.ts';
import type {TelemetryPayload} from '../../core/telemetryEvents.ts';
export function parkedAnimationId(parked:boolean|undefined,command:Command){
 if(!parked||command.did!==23||command.cid!==5||command.data.length!==2)return;
 const id=command.data[0]*256+command.data[1];
 if(!animationTimelines[id])throw Error('Unknown animation');
 return id;
}
export async function playParkedAnimation(session:ControllerSession,id:number,lights:Pick<ParkAnimationPort,'prepareLights'|'startLights'|'finishLights'|'readDome'>,emit:(event:TelemetryPayload)=>void){
 const timeline=animationTimelines[id];
 if(timeline.cues.every(c=>c.kind==='audio')){
  for(const cue of timeline.cues)if(cue.kind==='audio')await session.executeManual(commands.audio(cue.sector));
  return;
 }
 await session.requestLocalStart('automation');
 let active=true;
 const unregister=session.registerCancel(()=>{active=false;});
 const current=()=>active&&session.parked===true;
 session.reportSource('automation',`${libraryItems.find(a=>a.kind==='animation'&&a.id===id)?.name??'Animation'} · Park`);
 emit({type:'local-animation',animationId:id,phase:'playing'});
 try{
  await runParkAnimation(animationTimelines[id],{
   ...lights,current,armMotion:()=>session.armMotion(),
   execute:c=>session.execute(c,{current}),
   acquireSourceLease:(id,drive)=>session.acquireSourceLease?.(id,drive)??Promise.resolve(),
   renewSourceLease:id=>session.renewSourceLease?.(id),releaseSourceLease:id=>session.releaseSourceLease?.(id),
  });
  emit({type:'local-animation',animationId:id,phase:'completed'});
 }catch(error){
  emit({type:'local-animation',animationId:id,phase:active?'failed':'interrupted',...(active?{error:String(error)}:{})});
  if(active){await session.stop(true);throw error;}
 }finally{
  unregister();
  if(active)session.reportSource('automation','');
 }
}
