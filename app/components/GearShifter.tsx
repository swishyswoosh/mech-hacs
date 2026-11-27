import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Platform, Pressable, View} from 'react-native';
import {HudText} from '../theme/Theme.tsx';
import {useColors} from '../theme/useColors.ts';

type Props = {
  gear: number;
  speeds: number[];
  parked: boolean;
  ready: boolean;
  step: number;
  width: number;
  compact: boolean;
  onChange: (gear: number) => void | Promise<void>;
  registerCancel: (cancel:() => void) => () => void;
};

export function GearShifter(p: Props) {
  const colors = useColors();
  const [preview, setPreview] = useState<number>();
  const [pending, setPending] = useState(false);
  const pointer = useRef<number | undefined>(undefined);
  const canceled = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const saving = useRef(false);
  const requested = useRef<number | undefined>(undefined);
  const latest = useRef(p);
  latest.current = p;
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const cancel = useCallback(() => {
      const id = pointer.current;
      pointer.current = undefined;
      requested.current = undefined;
      if (id !== undefined) canceled.current = true;
      if (id !== undefined && input.current?.hasPointerCapture(id))
        input.current.releasePointerCapture(id);
      if (mounted.current && !saving.current) setPreview(undefined);
  }, []);
  useEffect(() => {
    const remove = p.registerCancel(cancel);
    if (Platform.OS === 'web') window.addEventListener('blur',cancel);
    return () => {
      remove();
      if (Platform.OS === 'web') window.removeEventListener('blur',cancel);
      cancel();
    };
  }, [p.registerCancel,cancel]);
  const value = preview ?? (p.parked ? -1 : p.gear);
  const label = (gear: number) => gear === -1
    ? 'Park, two-leg stance, wheels locked'
    : `Gear ${gear + 1}, ${p.speeds[gear]} percent speed cap`;
  const choose = async (gear: number) => {
    if (gear === -1 && !latest.current.ready) {
      setPreview(undefined);
      return;
    }
    requested.current = gear;
    setPreview(gear);
    if (saving.current) return;
    saving.current = true;
    setPending(true);
    try {
      while (requested.current !== undefined && mounted.current) {
        const next = requested.current;
        requested.current = undefined;
        await latest.current.onChange(next);
      }
    }
    finally {
      saving.current = false;
      if (mounted.current) { setPending(false); setPreview(undefined); }
    }
  };
  const finish = (event: React.PointerEvent<HTMLInputElement>, commit: boolean) => {
    if (pointer.current !== event.pointerId) return;
    pointer.current = undefined;
    if (commit) void choose(Number(event.currentTarget.value));
    else { canceled.current = true;setPreview(undefined); }
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
  };
  return <View accessibilityLabel="Vertical gear shifter" style={{
    width:p.width, height:p.step*4, borderWidth:1, borderColor:colors.line2,
    borderRadius:12, backgroundColor:colors.bg,
  }}>
    <View pointerEvents="none" style={{position:'absolute',left:p.compact?44:54,
      top:p.step/2,bottom:p.step/2,width:4,borderRadius:2,backgroundColor:colors.line2}} />
    {[-1,0,1,2].map(gear => {
      const selected = value === gear, disabled = pending || (gear === -1 && !p.ready);
      return <Pressable key={gear} accessibilityRole="button" accessibilityLabel={label(gear)}
        accessibilityState={{selected,disabled}} disabled={disabled}
        onPress={() => void choose(gear)} style={{height:p.step,width:p.width-2,
          flexDirection:'row',alignItems:'center',paddingLeft:p.compact?8:10,gap:8}}>
        <HudText kind="heading" style={{width:p.compact?16:22,fontSize:p.compact?16:18,
          color:selected?colors.primary:colors.textMuted}}>{gear === -1 ? 'P' : gear+1}</HudText>
        <View pointerEvents="none" style={{width:p.compact?28:32,height:p.compact?28:32,
          alignItems:'center',justifyContent:'center'}}>
          <View style={{width:selected?(p.compact?28:32):8,height:selected?(p.compact?28:32):8,
            borderRadius:14,borderWidth:selected?3:1,borderColor:selected?colors.primaryHi:colors.line2,
            backgroundColor:selected?colors.primary:colors.panel}} />
        </View>
      </Pressable>;
    })}
    {Platform.OS === 'web' && React.createElement('input', {
      ref:input, type:'range', min:-1, max:2, step:1, value, 'aria-busy':pending,
      'aria-label':'Gear', 'aria-orientation':'vertical', 'aria-valuetext':label(value),
      className:'cockpit-gear-slider',
      style:{position:'absolute',left:p.compact?30:40,top:p.step/2-16,
        width:32,height:p.step*3+32,margin:0,padding:0,background:'transparent'},
      onPointerDown:(event:React.PointerEvent<HTMLInputElement>) => {
        if (event.button !== 0 || pointer.current !== undefined || saving.current) {
          event.preventDefault();
          return;
        }
        canceled.current = false;
        pointer.current = event.pointerId;
        event.currentTarget.setPointerCapture(event.pointerId);
      },
      onChange:(event:React.ChangeEvent<HTMLInputElement>) => {
        if (canceled.current) return;
        const next = Number(event.currentTarget.value);
        setPreview(next);
        if (pointer.current === undefined) void choose(next);
      },
      onPointerUp:(event:React.PointerEvent<HTMLInputElement>) => finish(event,true),
      onPointerCancel:(event:React.PointerEvent<HTMLInputElement>) => finish(event,false),
      onLostPointerCapture:(event:React.PointerEvent<HTMLInputElement>) => finish(event,false),
      onKeyDown:(event:React.KeyboardEvent<HTMLInputElement>) => {
        if (event.key === 'Escape') { cancel();event.preventDefault();return; }
        if (/^(Arrow(Up|Down|Left|Right)|Home|End|PageUp|PageDown)$/.test(event.key)) {
          canceled.current = false;
        }
      },
      onBlur:() => { if (pointer.current !== undefined) cancel(); },
    })}
  </View>;
}
