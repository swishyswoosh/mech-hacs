import {rememberLights} from '../../core/lightEffects.ts';
import type {ControllerSession} from './ControllerSession.ts';
import type {SessionSnapshot, AppSnapshot, LocalSource} from './types.ts';
import type {Command} from '../../core/protocol.ts';
import {ManualMotionLease} from './ManualMotion.ts';
import {SessionStore} from './store.ts';
import {DemoPreferences} from './DemoPreferences.ts';

export type DemoState = {
  dome:number; stance:'two'|'three'|'waddle'; lights:Array<number|undefined>;
  drive:[number,number]; playback?:{kind:'sound'|'animation';id:number};
};
const fresh = ():DemoState => ({dome:0,stance:'three',lights:Array(8).fill(undefined),drive:[0,0]});
export const canDemonstrate = (s:SessionSnapshot) =>
  s.state === 'disconnected' && !s.stopFailure && s.safety.state !== 'failed';
type Connections = Pick<ControllerSession,'connect'|'reconnectDroid'|'authorizedDroids'>;

/** An interactive view model with no transport, command queue, telemetry or polling. */
export class DemoSession implements ControllerSession {
  readonly manualMotion = new ManualMotionLease();
  private active = true;
  private paused = false;
  private cancels = new Set<()=>void>();
  private listeners = new Set<()=>void>();
  private snapshot:SessionSnapshot = {
    ...new SessionStore({state:'ready',detail:'Disconnected',packets:[]}).getSnapshot(),
    demo:fresh(),
  };
  readonly store={getSnapshot:()=>this.snapshot,subscribe:(listener:()=>void)=>{
    this.listeners.add(listener); return ()=>{this.listeners.delete(listener);};
  }};
  private preferences:DemoPreferences;
  private connections?:Connections;
  constructor(preferences:DemoPreferences, connections?:Connections) { this.preferences=preferences;this.connections=connections; }
  get parked() { return this.snapshot.parked === true; }
  get demoActive() { return this.active && !this.paused; }
  get motionAvailable() { return !this.parked; }
  private publish(change:Partial<AppSnapshot>={}) {
    this.snapshot={...this.snapshot,...change,safety:{...this.snapshot.safety,
      canControl:this.active&&!this.paused,motionArmed:false,wheelsValidated:false}};
    for(const listener of this.listeners) listener();
  }
  private update(change:Partial<DemoState>) {
    if(this.active&&!this.paused) this.publish({demo:{...this.snapshot.demo!,...change}});
  }
  revoke() {
    if (!this.active) return;
    this.active=false;
    this.cancelLocalSources();
    this.publish({demo:fresh(),parked:false});
  }
  async connect(services:string[]) { if(this.active) await this.connections?.connect(services); }
  async reconnectDroid(id:string,services:string[]) { if(this.active) await this.connections?.reconnectDroid(id,services); }
  async authorizedDroids() { return this.connections?.authorizedDroids() ?? []; }
  async disconnect() { await this.stop(); }
  async sleep() { await this.stop(); }
  async execute(command:Command) {
    if(!this.active||this.paused) return;
    const {did,cid,data}=command;
    rememberLights(this,this.snapshot.connectionEpoch,command);
    if(did===22&&cid===7) {const heading=((data[1]<<8)|data[2])*Math.PI/180;this.update({drive:[Math.sin(heading)*data[0]/255,Math.cos(heading)*data[0]/255]});}
    else if(did===22&&cid===8) this.update({drive:[0,this.parked?0:(data[0]+data[1])/510]});
    else if(did===23&&cid===15&&data.length===4) this.update({dome:new DataView(data.buffer,data.byteOffset,4).getFloat32(0,false)});
    else if(did===23&&cid===13) this.update({stance:({1:'three',2:'two',3:'waddle'} as const)[data[0] as 1|2|3]??'three'});
    else if(did===26&&cid===14) {
      const lights=[...this.snapshot.demo!.lights],mask=(data[0]<<8)|data[1];let offset=2;
      for(let bit=0;bit<16;bit++) if(mask&(1<<bit)){if(bit<8)lights[bit]=data[offset];offset++;}
      this.update({lights});
    } else if((did===23&&cid===5)||(did===26&&cid===7))
      this.update({playback:{kind:did===23?'animation':'sound',id:(data[0]<<8)|data[1]}});
    else if((did===23&&cid===43)||(did===26&&cid===10)) this.update({playback:undefined});
  }
  executeManual=(command:Command)=>this.execute(command);
  executeLightFrame=(command:Command,current?:()=>boolean)=>!current||current()?this.execute(command):Promise.resolve();
  assertManualSource(_command:Command) {}
  armMotion() {}
  validateWheels(_epoch?:number) {}
  drive(x:number,y:number,_speed?:number) { if(!this.parked)this.update({drive:[x,y]}); }
  setDriveSpeed(_speed:number) {}
  async release() { this.update({drive:[0,0]}); this.manualMotion.revoke(); }
  releaseDrive=()=>this.release();
  async setDome(dome:number) { this.update({dome}); }
  async setStance(stance:DemoState['stance']) { this.update({stance}); }
  async setParked(parked:boolean) { if(!this.active)return; await this.stop(); this.publish({parked}); }
  pulseDrive=(command:Command)=>this.execute(command);
  pulseAdvancedDrive=(command:Command)=>this.execute(command);
  async stop() { this.cancelLocalSources(); this.update({drive:[0,0],playback:undefined}); }
  registerCancel(cancel:()=>void) { this.cancels.add(cancel);return ()=>{this.cancels.delete(cancel);}; }
  cancelLocalSources() { this.manualMotion.revoke();for(const cancel of [...this.cancels])cancel(); }
  async requestLocalStart(_source:LocalSource) { await this.stop(); }
  confirmSourceStart() {}
  cancelSourceStart() {}
  reportSource(_source:LocalSource,_label:string) {}
  async replaceSources() {}
  handleWindowBlur(_hidden:boolean) { this.paused=true;this.cancelLocalSources();this.publish({demo:{...this.snapshot.demo!,drive:[0,0],playback:undefined}}); }
  async handleWindowFocus() { this.paused=false;this.publish(); }
  suspend() { this.handleWindowBlur(true); }
  async startSensors() {}
  async stopSensors() {}
  async ensureAttitudeTelemetry() {}
  observeCockpitTelemetry() { return ()=>{}; }
  getServiceState() { return 'locked' as const; }
  isServiceBusy() { return false; }
  subscribeEvents:ControllerSession['subscribeEvents']=_listener=>()=>{};
  subscribe(listener:(s:AppSnapshot)=>void) { listener(this.snapshot);return this.store.subscribe(()=>listener(this.snapshot)); }
  loadPreference(key:string) { return this.preferences.load(key); }
  async savePreference(key:string,value:string) {
    if(!this.active)return;
    await this.preferences.save(key,value);
    if(this.active)this.publish({preferencesRevision:(this.snapshot.preferencesRevision??0)+1});
  }
  async acquireSourceLease(_id:string) {}
  renewSourceLease(_id:string) {}
  releaseSourceLease(_id:string) {}
  async runDeviceLightRecipe(recipe:import('../../core/ramRecipe.ts').NordicInlineLedRecipe) {
    if(!this.demoActive)return;
    const duration=Math.max(...recipe.frames.map(frame=>frame.atMs+frame.transitionMs));
    if(!Number.isFinite(duration)||duration<0||duration>65535)throw Error('Invalid light protocol duration.');
    await this.stop();
    if(!this.demoActive)return;
    await new Promise<void>(resolve=>{
      let timer:ReturnType<typeof setTimeout>;
      const finish=()=>{clearTimeout(timer);this.cancels.delete(finish);resolve();};
      this.cancels.add(finish);timer=setTimeout(finish,duration);
    });
  }
  async stopDeviceLightRecipe() { await this.stop(); }
}
