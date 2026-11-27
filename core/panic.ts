import type {Recipe} from './automation.ts';
import {DEFAULT_LIGHT_EFFECT} from './lightEffects.ts';
/** Caller supplies the measured sound length; the controller catalog has no duration. */
export function panicProtocol(screamMs:number,speedPercent=25):Recipe {
 if(!Number.isInteger(screamMs)||screamMs<1000||screamMs>200000)throw Error('Set Scream length between 1 and 200 seconds before running Panic.');
 if(!Number.isFinite(speedPercent)||speedPercent<1||speedPercent>25)throw Error('Panic speed must be 1–25%.');
 return {version:2,name:'Panic',steps:[
  {id:'scream',atMs:0,durationMs:screamMs,action:{type:'audio',sector:3797}},
  {id:'dome',atMs:0,durationMs:screamMs,action:{type:'dome-oscillate',from:55,to:-55,halfCycleMs:750}},
  {id:'forward',atMs:0,durationMs:3000,action:{type:'forward',speed:Math.round(speedPercent*255/100)}},
  {id:'flash',atMs:0,durationMs:screamMs*3,action:{type:'light-effect',values:[255,0,0,255,0,0,255,255],selected:Array(8).fill(true),effect:{...DEFAULT_LIGHT_EFFECT,mode:'flash',durationMs:screamMs*3}}}
 ]};
}
