import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { HudButton } from '../components/Hud.tsx';
import { HudText } from '../theme/Theme.tsx';
import { Field } from '../workshop/Controls.tsx';
import type { RunSnapshot } from '../../core/automation.ts';
import { DomePlayback } from './DomePlayback.ts';
import type { ControllerSession } from '../session/ControllerSession.ts';
import { domeRecipe, readDomeDraft, DOME_SETTINGS_KEY } from './domeAnimations.ts';
import type { DomeDraft } from './domeAnimations.ts';

export function DomeAnimationControls({ session, kind, ready, onRunning }: {
  session: ControllerSession; kind: 'angle' | 'sweep'; ready: boolean;
  onRunning: (running: boolean) => void;
}) {
  const [saved] = useState(() => readDomeDraft(() => session.loadPreference(DOME_SETTINGS_KEY)));
  const [draft, setDraft] = useState(saved.draft);
  const [message, setMessage] = useState(saved.error ?? '');
  const [run, setRun] = useState<RunSnapshot>();
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const runningChanged = useRef(onRunning);
  runningChanged.current = onRunning;
  const [runner] = useState(() => {
    const changed = (state: RunSnapshot) => {
      setRun(state);
      const active = state.status === 'preparing' || state.status === 'running';
      runningChanged.current(active);
      session.reportSource('automation', active ? state.name : '');
    };
    return new DomePlayback(session, changed);
  });
  useEffect(() => {
    return () => {
      void runner.cancel().catch(() => {});
      runningChanged.current(false);
    };
  }, [session, runner]);
  const playing = run?.status === 'preparing' || run?.status === 'running';
  const buttonStyle = { minHeight: 32, paddingVertical: 4, paddingHorizontal: 8 };
  const fields: Array<[keyof DomeDraft, string]> = kind === 'angle' ? [['angle', 'Dome angle (°)']] : [
    ['from', 'First angle (°)'], ['to', 'Second angle (°)'],
    ['eachWay', 'Time each way (s)'], ['duration', 'Duration (s)'],
  ];
  const play = () => {
    try {
      const recipe = domeRecipe(kind, draft);
      setMessage('');
      void runner.play(recipe).catch(error => setMessage(String(error)));
    } catch (error) { setMessage(error instanceof Error ? error.message : String(error)); }
  };
  const save = async () => {
    if (pending.current || saved.error) return;
    pending.current = true;
    setSaving(true);
    try {
      domeRecipe('angle', draft);
      domeRecipe('sweep', draft);
      await session.savePreference(DOME_SETTINGS_KEY, JSON.stringify(draft));
      setMessage('Dome settings saved.');
    } catch (error) { setMessage(String(error)); }
    finally { pending.current = false; setSaving(false); }
  };
  return <View style={{ gap: 8 }}>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {fields.map(([key, label]) => <View key={key} style={{ flexBasis: 100, flexGrow: 1 }}>
        <Field compact label={label} value={draft[key]} onChange={value => setDraft(current => ({ ...current, [key]: value }))}/>
      </View>)}
    </View>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      <HudButton label={kind === 'angle' ? 'Play Dome angle' : 'Play Dome sweep'} style={buttonStyle} disabled={!ready || playing} onPress={play}/>
      <HudButton label="Stop dome" style={buttonStyle} disabled={!ready || !playing} onPress={() => void runner.cancel().catch(error => setMessage(String(error)))}/>
      <HudButton label="Save dome settings" style={buttonStyle} disabled={saving || !!saved.error} onPress={() => void save()}/>
    </View>
    {!!message && <HudText accessibilityLiveRegion="polite">{message}</HudText>}
    {run?.error && <HudText accessibilityRole="alert">{run.error}</HudText>}
    {run && <HudText accessibilityLiveRegion="polite">Dome {run.status}</HudText>}
  </View>;
}
