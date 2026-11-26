import React, {useEffect} from "react";
import {View} from "react-native";
import {DomeControls} from "../components/DomeControls.tsx";
import type {ControllerSession} from "../session/ControllerSession.ts";
import {useSessionSnapshot} from "../session/hooks.ts";

export function Dome({session, ready, notify}: {
  session: ControllerSession; ready: boolean; notify: (message: string) => void;
}) {
  const snapshot = useSessionSnapshot(session);
  useEffect(() => session.observeCockpitTelemetry?.(), [session]);
  return <View style={{flex:1, minHeight:0, width:"100%", maxWidth:1000, alignSelf:"center", padding:16}}>
    <DomeControls session={session} snapshot={snapshot}
      enabled={ready && !snapshot.cockpitTelemetryBusy} notify={notify}/>
  </View>;
}
