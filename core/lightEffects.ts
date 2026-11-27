import {commands} from './commands.ts';
import type {Command} from './protocol.ts';
export type LightEffectSettings={mode:'steady'|'pulse'|'flash';periodMs:number;low:number;high:number;durationMs:number|null};
export const DEFAULT_LIGHT_EFFECT:LightEffectSettings={mode:'steady',periodMs:1000,low:0,high:100,durationMs:null};
export function validateLightEffect(input:unknown):LightEffectSettings {
 const e=input as LightEffectSettings;
 if(!e||!['steady','pulse','flash'].includes(e.mode)||!Number.isInteger(e.periodMs)||e.periodMs<500||e.periodMs>10000||
 !Number.isFinite(e.low)||!Number.isFinite(e.high)||e.low<0||e.high>100||e.low>e.high||
 (e.durationMs!==null&&(!Number.isInteger(e.durationMs)||e.durationMs<1||e.durationMs>600000)))throw Error('Choose a 0.5–10 s cycle, brightness 0–100%, and a positive duration up to 10 minutes.');
 return {mode:e.mode,periodMs:e.periodMs,low:e.low,high:e.high,durationMs:e.durationMs};
}
export function lightEffectValues(values:number[],effect:LightEffectSettings,elapsedMs:number):number[] {
 const phase=((Math.max(0,elapsedMs)%effect.periodMs)/effect.periodMs);
 const level=effect.mode==='steady'?1:(effect.low+(effect.high-effect.low)*(effect.mode==='flash'?(phase<0.5?1:0):(1+Math.cos(2*Math.PI*phase))/2))/100;
 return values.map(v=>Math.round(v*level));
}
export const LIGHT_WIRE_ORDER=[0,1,2,6,3,4,5,7];
export function selectedLightCommand(values:number[],selected:boolean[]):Command {
 if(!Array.isArray(values)||!Array.isArray(selected)||values.length!==8||selected.length!==8||values.some(v=>!Number.isInteger(v)||v<0||v>255)||selected.some(v=>typeof v!=='boolean'))throw Error('Lights require eight brightness values and eight channel selections.');
 const mask=LIGHT_WIRE_ORDER.reduce((mask,index,bit)=>mask+(selected[index]?2**bit:0),0);
 if(!mask)throw Error('Select at least one light channel.');
 return commands.leds(mask,LIGHT_WIRE_ORDER.filter(i=>selected[i]).map(i=>values[i]));
}
/** Last acknowledged LED values, scoped to a session and its connection epoch. */
const states=new WeakMap<object,{epoch:unknown;values:Array<number|undefined>;revision:number}>();
export function knownLights(owner:object,epoch:unknown):Array<number|undefined> {
 const state=states.get(owner);return state&&state.epoch===epoch?[...state.values]:Array(8).fill(undefined);
}
export function rememberLights(owner:object,epoch:unknown,command:Command) {
 if(command.did!==26||command.cid!==14)return;
 const old=states.get(owner),values=knownLights(owner,epoch),mask=(command.data[0]<<8)|command.data[1];let cursor=2;
 for(let bit=0;bit<8;bit++)if(mask&(1<<bit))values[LIGHT_WIRE_ORDER[bit]]=command.data[cursor++];
 states.set(owner,{epoch,values,revision:(old?.revision??0)+1});
}

export function lightRevision(owner:object):number{return states.get(owner)?.revision??0;}
