import React,{useState} from 'react';
import {View} from 'react-native';
import {HudButton} from '../components/Hud.tsx';
import {HudText} from '../theme/Theme.tsx';
import {Field} from './Controls.tsx';
import {libraryItems} from '../library/catalog.ts';
import type {RecipeStep} from '../../core/automation.ts';
import {stepDraft,applyStepDraft} from './protocolStepDraft.ts';
import type {StepDraft} from './protocolStepDraft.ts';
const channels=['Front dome red','Front dome green','Front dome blue','Rear dome red','Rear dome green','Rear dome blue','Readouts','Projector'];
export function ProtocolStepEditor({step,onApply}:{step:RecipeStep;onApply:(step:RecipeStep)=>void}){
 const [draft,setDraft]=useState(()=>stepDraft(step)),[search,setSearch]=useState(''),[error,setError]=useState('');
 const update=<K extends keyof StepDraft>(key:K,value:StepDraft[K])=>setDraft(d=>({...d,[key]:value}));
 const field=(key:keyof StepDraft,label:string)=><View key={key} style={{flexBasis:140,flexGrow:1,minWidth:120}}><Field compact label={label} value={draft[key] as string} onChange={v=>update(key,v)}/></View>;
 const row={flexDirection:'row' as const,flexWrap:'wrap' as const,gap:8};
 const button={minHeight:32,paddingVertical:4,paddingHorizontal:10};
 const a=step.action;
 const sound=libraryItems.find(item=>item.kind==='sound'&&String(item.sector)===draft.sector);
 return <View style={{gap:8}}>
  <View style={row}>{field('start','Start (s)')}{field('duration','Duration (s)')}{field('repeat','Repeats')}</View>
  <HudText muted style={{fontSize:12}}>Actions with the same start time run together.</HudText>
  {a.type==='audio'&&<>
   <HudText>Sound: {sound?.name??`Sector ${draft.sector}`}</HudText>
   <Field compact label="Find sound" value={search} onChange={setSearch}/>
   <View style={row}>{libraryItems.filter(item=>item.kind==='sound'&&item.name.toLowerCase().includes(search.toLowerCase())).slice(0,12).map(item=><HudButton key={item.key} label={`Select ${item.name}`} selected={String(item.sector)===draft.sector} primary={String(item.sector)===draft.sector} style={button} onPress={()=>update('sector',String(item.sector))}/>)}</View>
   <HudText muted style={{fontSize:12}}>Search by name to narrow the sound list.</HudText>
  </>}
  {(a.type==='forward'||a.type==='drive')&&<View style={row}>{field('speed','Speed (%)')}{a.type==='drive'&&field('heading','Heading (°)')}</View>}
  {a.type==='head'&&field('degrees','Dome angle (°)')}
  {a.type==='stance'&&<View style={row}>{['Stop stance','3-leg','2-leg','Waddle'].map((label,i)=><HudButton key={label} label={label} selected={draft.stance===String(i)} primary={draft.stance===String(i)} style={button} onPress={()=>update('stance',String(i))}/>)}</View>}
  {a.type==='dome-oscillate'&&<View style={row}>{field('from','First angle (°)')}{field('to','Second angle (°)')}{field('halfCycle','Half-cycle (s)')}</View>}
  {a.type==='animation'&&field('animation','Animation number')}
  {(a.type==='lights'||a.type==='light-effect')&&<>
   {a.type==='light-effect'&&<>
    <View style={row}>{(['steady','pulse','flash'] as const).map(mode=><HudButton key={mode} label={mode[0].toUpperCase()+mode.slice(1)} selected={draft.mode===mode} primary={draft.mode===mode} style={button} onPress={()=>update('mode',mode)}/>)}</View>
    <View style={row}>{field('period','Cycle (s)')}{field('low','Low brightness (%)')}{field('high','High brightness (%)')}</View>
   </>}
   <View style={row}>{channels.map((label,i)=><View key={label} style={{flexBasis:150,flexGrow:1,gap:4}}>
    {a.type==='light-effect'&&<HudButton label={`Include ${label}`} selected={draft.selected[i]} primary={draft.selected[i]} style={button} onPress={()=>update('selected',draft.selected.map((v,j)=>i===j?!v:v))}/>}
    <Field compact label={`${label} (0–255)`} value={draft.values[i]} onChange={v=>update('values',draft.values.map((old,j)=>i===j?v:old))}/>
   </View>)}</View>
  </>}
  {a.type==='wait-event'&&<HudText>Event conditions are available in Advanced JSON.</HudText>}
  {!!error&&<HudText accessibilityRole="alert">{error}</HudText>}
  <HudButton label="Apply action" style={button} onPress={()=>{try{onApply(applyStepDraft(step,draft));setError('');}catch(e){setError(e instanceof Error?e.message:String(e));}}}/>
 </View>;
}
