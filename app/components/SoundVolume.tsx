import React, {useEffect, useRef, useState} from 'react';
import {View} from 'react-native';
import {commands} from '../../core/index.ts';
import type {Command} from '../../core/index.ts';
import type {ControllerSession} from '../session/ControllerSession.ts';
import {NativeSlider} from '../platform/NativeInputs';
import {useAppActive} from '../platform/useAppActive.ts';
import {HudText} from '../theme/Theme.tsx';

export function SoundVolume({session, ready, execute, notify}: {
  session: ControllerSession;
  ready: boolean;
  execute: (command: Command) => Promise<unknown>;
  notify: (message: string) => void;
}) {
  const active = useAppActive();
  const [value, setValue] = useState(255);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const cancel = () => { clearTimeout(timer.current); timer.current = undefined; };
  useEffect(() => {
    const unregister = session.registerCancel(cancel);
    return () => { cancel(); unregister(); };
  }, [session]);
  useEffect(() => { if (!ready || !active) cancel(); }, [ready, active]);
  const change = (next: number) => {
    if (!ready || !active) return;
    const bounded = Math.max(0, Math.min(255, Math.round(next)));
    setValue(bounded);
    cancel();
    // Apply the settled value without flooding the connection during a drag.
    timer.current = setTimeout(() => {
      timer.current = undefined;
      void execute(commands.volume(bounded)).catch(error => notify(String(error)));
    }, 180);
  };
  return <View style={{width: '100%', maxWidth: 320, flexDirection: 'row', alignItems: 'center', gap: 12}}>
    <HudText kind="mono" style={{fontSize: 12, minWidth: 94}}>
      Volume · {Math.round(value / 255 * 100)}%
    </HudText>
    <View style={{flex: 1, minWidth: 0}}>
      <NativeSlider minimumValue={0} maximumValue={255} step={1} value={value}
        enabled={ready && active} accessibilityLabel="Volume" style={{height: 32, width: '100%'}}
        onValueChange={event => change(event.nativeEvent.value)}/>
    </View>
  </View>;
}
