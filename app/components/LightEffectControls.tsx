import React, {useEffect, useRef, useState} from 'react';
import {View} from 'react-native';
import {validateLightEffect} from '../../core/lightEffects.ts';
import type {LightEffectSettings} from '../../core/lightEffects.ts';
import {Field} from '../library/Fields.tsx';
import {HudText} from '../theme/Theme.tsx';
import {HudButton} from './Hud.tsx';

const fields=(value:LightEffectSettings)=>({period:String(value.periodMs/1000),low:String(value.low),high:String(value.high),duration:String((value.durationMs??10000)/1000)});
export function LightEffectControls({value,onChange,onValidityChange,active,onStart,onStop,disabled=false,dense=false}: {
  value:LightEffectSettings; onChange:(value:LightEffectSettings)=>void;
  onValidityChange:(valid:boolean)=>void; active:boolean; onStart:()=>void; onStop:()=>void;
  disabled?:boolean; dense?:boolean;
}) {
  const [draft,setDraft]=useState(()=>fields(value));
  const [error,setError]=useState('');
  const applied=useRef(value);
  useEffect(()=>{
    if(value!==applied.current){setDraft(fields(value));setError('');onValidityChange(true);applied.current=value;}
  },[value,onValidityChange]);
  const commit=(next:typeof draft,settings:LightEffectSettings=value)=>{
    setDraft(next);
    try {
      const number=(text:string)=>text.trim()===''?NaN:Number(text);
      const checked=validateLightEffect({...settings,periodMs:number(next.period)*1000,low:number(next.low),high:number(next.high),
        durationMs:settings.durationMs===null?null:number(next.duration)*1000});
      setError('');onValidityChange(true);applied.current=checked;onChange(checked);
    }catch(problem){setError(String(problem));onValidityChange(false);}
  };
  const button={minHeight:32,paddingVertical:4,paddingHorizontal:dense?6:10};
  return <View style={{gap:4,flexShrink:0}}>
    <View style={{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:4}}>
      {(['steady','pulse','flash'] as const).map(mode=><HudButton key={mode} label={mode[0].toUpperCase()+mode.slice(1)} selected={value.mode===mode}
        style={button} disabled={disabled} onPress={()=>{
          if(mode==='steady'){const next={...value,mode};applied.current=next;setDraft(fields(next));setError('');onValidityChange(true);onChange(next);}
          else commit(draft,{...value,mode});
        }}/>)}
      {active?<HudButton label="Stop effect" style={button} onPress={onStop}/>:value.mode!=='steady'&&
        <HudButton label="Start effect" style={button} disabled={disabled||!!error} onPress={onStart}/>}
      {active&&<HudText accessibilityLiveRegion="polite" style={{fontSize:11}}>Effect active</HudText>}
    </View>
    {value.mode!=='steady'&&<View style={{flexDirection:'row',flexWrap:'wrap',alignItems:'flex-end',gap:6}}>
      {([['period','Cycle (s)'],['low','Low (%)'],['high','High (%)']] as const).map(([key,label])=>
        <View key={key} style={{flex:1,minWidth:65,maxWidth:120}}><Field compact id={`light-effect-${key}`} label={label}
          keyboardType="decimal-pad" editable={!disabled} value={draft[key]} onChangeText={text=>commit({...draft,[key]:text})}/></View>)}
      <HudButton label={value.durationMs===null?'Repeat until stopped':'Timed'} selected={value.durationMs===null} style={button}
        disabled={disabled} onPress={()=>commit(draft,{...value,durationMs:value.durationMs===null?10000:null})}/>
      {value.durationMs!==null&&<View style={{flex:1,minWidth:85,maxWidth:120}}><Field compact id="light-effect-duration" label="Duration (s)"
        keyboardType="decimal-pad" editable={!disabled} value={draft.duration} onChangeText={text=>commit({...draft,duration:text})}/></View>}
    </View>}
    {!!error&&<HudText accessibilityRole="alert" style={{fontSize:12}}>{error}</HudText>}
  </View>;
}
