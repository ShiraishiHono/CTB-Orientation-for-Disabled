const {uid}=require('./utils/geo');
function call(name,opts={}){return new Promise((resolve,reject)=>wx[name]({...opts,success:resolve,fail:e=>reject(new Error((e&&e.errMsg)||'操作失败'))}))}
App({
 globalData:{name:'',recording:false,status:'尚未开始记录',position:null,segments:[]},
 onLaunch(){this._generation=0;this._foreground=true;this._listener=null;this._starting=false;this._last=0},
 onShow(){this._foreground=true},
 onHide(){this._foreground=false;this.stopTracking('已暂停：小程序进入后台，返回后可手动继续。')},
 setParticipant(name){this.stopTracking();this.globalData.name=name;this.globalData.position=null;this.globalData.segments=[];this._sessionId=uid();this._last=0},
 observe(fn){this._observer=fn;this._emit()},
 unobserve(fn){if(this._observer===fn)this._observer=null},
 _emit(){if(this._observer)this._observer(this.globalData)},
 async startTracking(){
   if(this.globalData.recording||this._starting)return;
   if(!this.globalData.name||!this._foreground){this.globalData.status='请先同意定位并在前台使用';this._emit();return}
   this._starting=true;let active=false;const generation=++this._generation;const valid=()=>generation===this._generation&&this._foreground;
   this.globalData.status='正在请求位置权限…';this._emit();
   try{
     const p=await call('getLocation',{type:'gcj02',isHighAccuracy:true});if(!valid())return;
     await call('startLocationUpdate');active=true;if(!valid())return;
     this._listener=pos=>this._recordLocation(pos);wx.onLocationChange(this._listener);
     this.globalData.segments.push({points:[]});this.globalData.recording=true;this.globalData.status='前台记录中；位置仅保存本机';this._last=0;active=false;
     this._recordLocation(p);this._emit();
   }catch(e){if(this._listener&&!this.globalData.recording){try{wx.offLocationChange(this._listener)}catch(_){}this._listener=null}if(valid()){this.globalData.status='定位未开启：请检查微信定位权限后点击继续记录。';this._emit()}}
   finally{if(active)wx.stopLocationUpdate({});this._starting=false}
 },
 _recordLocation(p){
   if(!this.globalData.recording||!p||!Number.isFinite(p.latitude)||!Number.isFinite(p.longitude)||Math.abs(p.latitude)>90||Math.abs(p.longitude)>180)return;
   const now=Date.now();this.globalData.position={latitude:p.latitude,longitude:p.longitude,accuracy:Number.isFinite(p.accuracy)?p.accuracy:null};
   if(now-this._last<5000){this._emit();return}
   let segments=this.globalData.segments;let count=segments.reduce((n,s)=>n+s.points.length,0);if(count>=3000){this.stopTracking('本次轨迹已达 3000 点上限，已停止记录。');return}
   const point={latitude:p.latitude,longitude:p.longitude,time:now,accuracy:Number.isFinite(p.accuracy)?p.accuracy:null};segments[segments.length-1].points.push(point);
   try{wx.setStorageSync('survey_track_'+this._sessionId,{name:this.globalData.name,segments})}catch(e){segments[segments.length-1].points.pop();this.stopTracking('本地存储失败，已停止记录；请检查设备空间。');return}
   this._last=now;this._emit();
 },
 stopTracking(message){
   ++this._generation;const wasRecording=this.globalData.recording;this.globalData.recording=false;
   if(this._listener){wx.offLocationChange(this._listener);this._listener=null}
   if(wasRecording)wx.stopLocationUpdate({});
   this.globalData.status=message||'已停止位置记录';this._emit();
 }
});
