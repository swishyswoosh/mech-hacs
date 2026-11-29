import type {PreferenceStore} from './types.ts';
import {loadSettings} from '../library/settings.ts';
import {readLightPresets, LIGHT_PRESETS_KEY} from '../library/lightPresets.ts';

const key = 'demoEdits.v1';
const retained = new Set(['controllerSettings', 'interfacePreferences', 'cockpitPreferences',
  'hudIntensity', 'depotEnabled', 'services', 'lightPresets.v1', 'lightPreset', 'lightPresetName',
  'automation.recipes.v1', 'device.light-recipe.v1', 'panic.screamDurationMs', 'library.dome.v1']);
type Target = {loadPreference(key:string):string|null; savePreference(key:string,value:string):void|Promise<void>};
type Edit = {before:string|null; after:string};
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const object=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value);
/** Apply only edited fields; never replace concurrent settings or unrelated saved items. */
function merge(before:unknown,after:unknown,current:unknown):unknown {
  if(same(before,after))return current;
  if(same(current,before)||same(current,after))return after;
  if(object(after)&&(object(before)||before==null)&&(object(current)||current==null)) {
    const old=object(before)?before:{},now=object(current)?current:{},result={...now};
    for(const name of new Set([...Object.keys(old),...Object.keys(after)])) {
      const value=merge(old[name],after[name],now[name]);
      if(value===undefined)delete result[name];else result[name]=value;
    }
    return result;
  }
  throw Error('Saved settings changed elsewhere. Your offline edits are retained for review.');
}
function mergeCollection(before:unknown[],after:unknown[],current:unknown[],identity:'id'|'name') {
  const entries=(items:unknown[])=>new Map(items.map(item=>{
    if(!object(item)||typeof item[identity]!=='string')throw Error('Invalid saved collection.');
    return [item[identity],item] as const;
  }));
  const old=entries(before),next=entries(after),result=entries(current);
  for(const id of new Set([...old.keys(),...next.keys()])) {
    const value=merge(old.get(id),next.get(id),result.get(id));
    if(value===undefined)result.delete(id);else result.set(id,value as Record<string,unknown>);
  }
  return [...result.values()];
}
function applyEdit(name:string,edit:Edit,current:string|null) {
  if(edit.before===edit.after)return current;
  if(current===edit.before||current===edit.after)return edit.after;
  let before:unknown,after:unknown,now:unknown;
  try {before=edit.before===null?null:JSON.parse(edit.before);after=JSON.parse(edit.after);now=current===null?null:JSON.parse(current);}
  catch {throw Error('Saved settings changed elsewhere. Your offline edits are retained for review.');}
  if(name==='automation.recipes.v1'&&Array.isArray(after))
    return JSON.stringify(mergeCollection((before??[]) as unknown[],after,(now??[]) as unknown[],'name'));
  if(name==='lightPresets.v1'&&object(after)) {
    const old=object(before)?before:{},target=object(now)?now:{};
    if(after.version===2||target.version===2) {
      const normalize=(data:Record<string,unknown>)=>{
        const parsed=readLightPresets(k=>k===LIGHT_PRESETS_KEY?JSON.stringify({version:1,presets:[],...data}):null);
        if(parsed.error)throw Error(parsed.error);
        return parsed.presets;
      };
      return JSON.stringify({version:2,presets:mergeCollection(normalize(old),normalize(after),normalize(target),'id')});
    }
    return JSON.stringify({...target,version:1,presets:mergeCollection((old.presets??[]) as unknown[],after.presets as unknown[],(target.presets??[]) as unknown[],'id')});
  }
  return JSON.stringify(merge(before,after,now));
}

/** Only explicit configuration edits carry over from offline use. Activity is never stored. */
export class DemoPreferences {
  private edits:Record<string,Edit>={};
  private temporary=new Map<string,string>();
  private generation=0;
  private pending:Promise<void>=Promise.resolve();
  private storage:PreferenceStore;
  private read:(key:string)=>string|null;
  readonly error?:string;
  constructor(storage:PreferenceStore,read:(key:string)=>string|null) {
    this.storage=storage;this.read=read;
    try {this.edits=this.readEdits();}
    catch {this.error='Saved offline edits could not be read. Saving is blocked to preserve them; controls and connection remain available.';}
  }
  private readEdits() {
    const raw=this.storage.load(key),parsed=raw===null?{}:JSON.parse(raw);
    if(!object(parsed)||Object.entries(parsed).some(([name,value])=>!retained.has(name)||!object(value)||
      (value.before!==null&&typeof value.before!=='string')||typeof value.after!=='string'))throw Error('Invalid saved offline settings.');
    return parsed as Record<string,Edit>;
  }

  load(name:string) {try{return this.temporary.get(name)??this.edits[name]?.after??this.read(name);}catch{return null;}}
  resetTransient() {this.generation++;this.temporary.clear();}
  private baseline(name:string,read:(key:string)=>string|null) {
    if(name==='controllerSettings') {
      const settings=loadSettings({loadPreference:read});
      if(settings.error)throw Error(settings.error);
      return JSON.stringify(settings);
    }
    return read(name);
  }
  private configuration(name:string,value:string,previous:string|null) {
    if(name!=='controllerSettings'&&name!=='cockpitPreferences')return value;
    const next=JSON.parse(value),old=previous?JSON.parse(previous):undefined;
    const hud=name==='controllerSettings'?next.hud:next;
    // Shifter movement is transient even though the HUD also stores its selected gear.
    hud.gear=(name==='controllerSettings'?old?.hud?.gear:old?.gear)??0;
    return JSON.stringify(next);
  }
  save(name:string,value:string):Promise<void> {
    const generation=this.generation;
    const work=this.pending.then(async()=>{
      if(!retained.has(name)){if(generation===this.generation)this.temporary.set(name,value);return;}
      if(this.error)throw Error(this.error);
      const before=name in this.edits?this.edits[name].before:this.baseline(name,this.read);
      const clean=this.configuration(name,value,before),latest=this.readEdits();
      const shown=this.edits[name]?.after??before;
      const merged=applyEdit(name,{before:shown,after:clean},latest[name]?.after??before)??clean;
      const next={...latest,[name]:{before:latest[name]?.before??before,after:merged}};
      await this.storage.save(key,JSON.stringify(next));this.edits=next;
      if(generation===this.generation)this.temporary.set(name,value);
    });
    this.pending=work.catch(()=>{});return work;
  }
  async transfer(target:Target) {
    await this.pending;
    if(this.error)throw Error(this.error);
    // Validate the entire merge before writing any target preference.
    const transferring=this.readEdits();
    const writes=Object.entries(transferring).map(([name,edit])=>{
      const current=this.baseline(name,k=>target.loadPreference(k));
      const value=applyEdit(name,edit,current);
      return [name,value===null?null:this.configuration(name,value,current)] as const;
    });
    for(const [name,value] of writes)if(value!==null)await target.savePreference(name,value);
    const remaining=this.readEdits();
    for(const [name,edit] of Object.entries(transferring)) {
      if(same(remaining[name],edit))delete remaining[name];
      else if(remaining[name])remaining[name]={before:target.loadPreference(name),after:remaining[name].after};
    }
    await this.storage.save(key,JSON.stringify(remaining));this.edits=remaining;this.resetTransient();
  }
}
