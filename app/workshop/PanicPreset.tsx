import React,{useState} from 'react';
import {View} from 'react-native';
import {HudButton,HudPanel} from '../components/Hud.tsx';
import {HudText} from '../theme/Theme.tsx';
import {Field} from '../library/Fields.tsx';
import {loadSettings} from '../library/settings.ts';
import {panicProtocol} from '../../core/panic.ts';
import type {Recipe} from '../../core/automation.ts';
import type {AppPort,AppSnapshot} from '../session/types.ts';
export function PanicPreset({port,snapshot,busy,play,customize,stop,onMessage}:{port:AppPort;snapshot:AppSnapshot;busy:boolean;play:(r:Recipe)=>void;customize:(r:Recipe)=>void;stop:()=>Promise<void>;onMessage:(s:string)=>void}){
 const [length,setLength]=useState(()=>{const saved=Number(port.loadPreference('panic.screamDurationMs'));return saved>=1000?String(saved/1000):'';});
 const [error,setError]=useState('');
 const ms=Number(length)*1000,valid=!!length.trim()&&Number.isInteger(ms)&&ms>=1000&&ms<=200000;
 const preview=!!snapshot.demo;
 const create=(duration:number)=>panicProtocol(duration,Math.min(25,loadSettings(port).hud.gearSpeeds[0]));
 const save=async()=>{try{create(ms);await port.savePreference('panic.screamDurationMs',String(ms));setError('');onMessage('Panic timing saved.');}catch(e){setError(String(e));}};
 const button={minHeight:30,paddingVertical:3,paddingHorizontal:8};
 return <HudPanel style={{padding:8,gap:6}}>
  <View style={{flexDirection:'row',alignItems:'center',gap:8,flexWrap:'wrap'}}>
   <HudText kind="heading" style={{fontSize:18}}>Panic</HudText>
   <HudText muted style={{fontSize:12}}>Scream · dome ±55° · red flashes{snapshot.parked?' · wheels skipped in Park':' · forward 3 s'}</HudText>
  </View>
  <View style={{flexDirection:'row',gap:8,alignItems:'flex-end',flexWrap:'wrap'}}>
   <View style={{width:150}}><Field compact id="panic-scream-length" label="Scream length (s)" value={length} onChangeText={setLength} placeholder="Measured length"/></View>
   <HudButton label="Save timing" style={button} disabled={!valid} onPress={()=>void save()}/>
   <HudButton label={preview?'Preview Panic':'Run Panic'} style={button} disabled={busy||(!valid&&!preview)||snapshot.state!=='ready'} onPress={()=>{try{play(create(valid?ms:2000));}catch(e){setError(String(e));}}}/>
   <HudButton label="Customize Panic" style={button} disabled={!valid||busy} onPress={()=>customize({...create(ms),name:'Panic copy'})}/>
   {busy&&<HudButton label="Stop Panic" style={button} onPress={()=>void stop().catch(e=>setError(String(e)))}/>}
  </View>
  <HudText muted style={{fontSize:11}}>{valid?`Lights flash for ${(3*ms/1000).toFixed(2)} s.`:preview?'Offline preview uses a 2 s scream. Set measured length for connected playback.':'Set the measured Scream length to run Panic.'}</HudText>
  {preview&&<HudText kind="mono" style={{fontSize:11}} accessibilityLabel="Panic preview state">Dome {snapshot.demo!.dome.toFixed(0)}° · wheels {snapshot.demo!.drive[1]?'forward':'stopped'} · lights {snapshot.demo!.lights[0]??0} · sound {snapshot.demo!.playback?.kind==='sound'?'playing':'stopped'}</HudText>}
  {!!error&&<HudText accessibilityRole="alert">{error}</HudText>}
 </HudPanel>;
}
