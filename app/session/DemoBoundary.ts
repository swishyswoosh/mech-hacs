import type {ControllerSession} from './ControllerSession.ts';
import {canDemonstrate, DemoSession} from './DemoSession.ts';
import {DemoPreferences} from './DemoPreferences.ts';

type View = {session:ControllerSession;version:number;pending:boolean;error:string};
/** Retires the offline session before connecting; retained callbacks cannot control the connected droid. */
export class DemoBoundary {
  private real:ControllerSession;
  private demo?:DemoSession;
  private preferences?:DemoPreferences;
  private listeners=new Set<()=>void>();
  private unsubscribe?:()=>void;
  private connecting=false;
  private needsTransfer=false;
  private transfer?:Promise<void>;
  private version=0;
  private error='';
  private identity?:string;
  private preferenceIdentity?:string;
  private view:View;
  constructor(real:ControllerSession) {
    this.real=real;
    this.view={session:real,version:0,pending:false,error:''};
    this.refresh();
  }
  getSnapshot=()=>this.view;
  subscribe=(listener:()=>void)=>{this.listeners.add(listener);return ()=>{this.listeners.delete(listener);};};
  clearError() {this.error='';this.refresh();}
  attach() {
    this.unsubscribe=this.real.store.subscribe(()=>this.refresh());
    this.refresh();
    return ()=>{this.unsubscribe?.();this.demo?.revoke();this.demo=undefined;};
  }
  private refresh() {
    const snapshot=this.real.store.getSnapshot();
    const offline=!this.connecting&&canDemonstrate(snapshot);
    if(offline&&this.preferenceIdentity!==snapshot.connection.droidId) {
      this.demo?.revoke();this.demo=undefined;this.preferences?.resetTransient();this.preferences=undefined;
      this.preferenceIdentity=snapshot.connection.droidId;
    }
    if(offline&&!this.demo) {
      this.preferences ??= new DemoPreferences(this.real.localPreferences ?? {
        load:key=>this.real.loadPreference(key),save:(key,value)=>this.real.savePreference(key,value),
      },key=>this.real.loadPreference(key));
      if(this.preferences.error)this.error=this.preferences.error;
      this.demo=new DemoSession(this.preferences,{
        authorizedDroids:()=>this.real.authorizedDroids(),
        connect:services=>this.connect(()=>this.real.connect(services)),
        reconnectDroid:(id,services)=>this.connect(()=>this.real.reconnectDroid(id,services)),
      });
    }
    if(!offline&&this.demo) {
      this.demo.revoke();this.demo=undefined;this.preferences?.resetTransient();this.needsTransfer=true;
    }
    if(this.needsTransfer&&this.preferenceIdentity!==undefined&&snapshot.connection.droidId!==this.preferenceIdentity) {
      // Edits belong to the selected profile, not to a different droid opened later.
      this.needsTransfer=false;this.preferences=undefined;
    }
    if(!this.connecting&&!this.transfer&&this.needsTransfer&&snapshot.safety.canControl) {
      this.needsTransfer=false;
      this.transfer=this.preferences!.transfer(this.real).catch(error=>{this.error=`Saved offline edits could not be applied: ${String(error)}`;}).finally(()=>{
        this.transfer=undefined;this.refresh();
      });
    }
    const session=this.demo??this.real,pending=this.connecting||!!this.transfer,identity=snapshot.connection.droidId;
    if(this.view.session!==session||this.view.pending!==pending||this.view.error!==this.error||this.identity!==identity) {
      this.identity=identity;this.view={session,pending,error:this.error,version:++this.version};
      for(const listener of this.listeners)listener();
    }
  }
  private async connect(work:()=>Promise<void>) {
    if(this.connecting)return;
    this.connecting=true;this.error='';this.refresh();
    try {await work();}
    catch(error) {this.error=`Connection did not complete: ${String(error)}`;}
    finally {this.connecting=false;this.refresh();}
    await this.transfer;
  }
}
