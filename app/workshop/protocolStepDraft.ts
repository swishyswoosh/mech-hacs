import {serializeRecipe} from '../../core/automation.ts';
import type {RecipeStep} from '../../core/automation.ts';
import type {LightEffectSettings} from '../../core/lightEffects.ts';
export interface StepDraft {
 start:string;duration:string;repeat:string;speed:string;heading:string;degrees:string;
 from:string;to:string;halfCycle:string;sector:string;animation:string;stance:string;
 values:string[];selected:boolean[];mode:LightEffectSettings['mode'];period:string;low:string;high:string;
}
export function stepDraft(step:RecipeStep):StepDraft {
 const a=step.action;
 return {start:String(step.atMs/1000),duration:String(step.durationMs/1000),repeat:String(step.repeat??1),
 speed:'speed' in a?String(Math.round(a.speed*10000/255)/100):'25',heading:a.type==='drive'?String(a.heading):'0',
 degrees:a.type==='head'?String(a.degrees):'0',from:a.type==='dome-oscillate'?String(a.from):'55',
 to:a.type==='dome-oscillate'?String(a.to):'-55',halfCycle:a.type==='dome-oscillate'?String(a.halfCycleMs/1000):'0.75',
 sector:a.type==='audio'?String(a.sector):'',animation:a.type==='animation'?String(a.id):'0',stance:a.type==='stance'?String(a.action):'0',
 values:'values' in a?a.values.map(String):Array(8).fill('0'),selected:a.type==='light-effect'?[...a.selected]:Array(8).fill(true),
 mode:a.type==='light-effect'?a.effect.mode:'steady',period:a.type==='light-effect'?String(a.effect.periodMs/1000):'1',
 low:a.type==='light-effect'?String(a.effect.low):'0',high:a.type==='light-effect'?String(a.effect.high):'100'};
}
function number(value:string,label:string):number {
 if(!value.trim()||!Number.isFinite(Number(value)))throw Error(`${label} needs a number.`);
 return Number(value);
}
export function applyStepDraft(step:RecipeStep,d:StepDraft):RecipeStep {
 const n=(key:keyof StepDraft,label:string)=>number(d[key] as string,label);
 const ms=(key:keyof StepDraft,label:string)=>{const v=n(key,label)*1000;if(Math.abs(v-Math.round(v))>0.000001)throw Error(`${label} supports milliseconds.`);return Math.round(v);};
 const durationMs=ms('duration','Duration'),repeat=n('repeat','Repeats');
 const a=step.action;
 let action={...a};
 switch(a.type){
  case 'forward':case 'drive': {
   const speed=n('speed','Speed');if(speed<0||speed>100)throw Error('Speed must be 0–100%.');
   action=a.type==='forward'?{type:'forward',speed:Math.round(speed*255/100)}:{type:'drive',speed:Math.round(speed*255/100),heading:n('heading','Heading')};break;
  }
  case 'audio':action={type:a.type,sector:n('sector','Sound')};break;
  case 'animation':action={type:a.type,id:n('animation','Animation')};break;
  case 'head':action={type:a.type,degrees:n('degrees','Dome angle')};break;
  case 'stance':action={type:a.type,action:n('stance','Stance')};break;
  case 'dome-oscillate':action={type:a.type,from:n('from','First angle'),to:n('to','Second angle'),halfCycleMs:ms('halfCycle','Half-cycle')};break;
  case 'lights':case 'light-effect': {
   const values=d.values.map((v,i)=>number(v,`Light ${i+1}`));
   action=a.type==='lights'?{type:a.type,values}:{type:a.type,values,selected:[...d.selected],effect:{mode:d.mode,periodMs:ms('period','Cycle'),low:n('low','Low brightness'),high:n('high','High brightness'),durationMs}};break;
  }
 }
 const next:RecipeStep={...step,atMs:ms('start','Start'),durationMs,action};
 if(repeat!==1||step.repeat!==undefined)next.repeat=repeat;
 serializeRecipe({version:2,name:'Step',steps:[next]});
 return next;
}
