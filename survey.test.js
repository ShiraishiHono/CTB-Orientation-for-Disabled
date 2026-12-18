const test=require('node:test');
const assert=require('node:assert/strict');
const root='../miniprogram/';
function mock(){
 const data=new Map(),state={toasts:[],modal:{confirm:true,content:'窄门'},starts:0,stops:0,navigate:'',listener:null,failWrite:false};
 global.wx={
  getStorageSync:k=>data.get(k),setStorageSync:(k,v)=>{if(state.failWrite)throw Error('full');data.set(k,structuredClone(v))},getStorageInfoSync:()=>({keys:[...data.keys()]}),removeStorageSync:k=>data.delete(k),
  showToast:o=>state.toasts.push(o.title),showModal:o=>o.success(state.modal),redirectTo:o=>{state.navigate=o.url},reLaunch:o=>{state.navigate=o.url},pageScrollTo:()=>{},
  getLocation:o=>o.success({latitude:39.9,longitude:116.4,accuracy:8}),startLocationUpdate:o=>{state.starts++;o.success({})},stopLocationUpdate:()=>state.stops++,onLocationChange:f=>{state.listener=f},offLocationChange:f=>{if(state.listener===f)state.listener=null}
 };
 return {data,state};
}
function loadApp(){let def;global.App=x=>def=x;delete require.cache[require.resolve(root+'app.js')];require(root+'app.js');const app={...def,globalData:structuredClone(def.globalData)};app.onLaunch();app.onShow();global.getApp=()=>app;return app}
function loadPage(file){let def;global.Page=x=>def=x;delete require.cache[require.resolve(root+file)];require(root+file);const p={...def,data:structuredClone(def.data)};p.setData=function(obj,cb){Object.assign(this.data,obj);if(cb)cb()};return p}
function event(value){return {currentTarget:{dataset:{value}}}}
test('entry requires a name and explicit consent before starting',()=>{
 const {state}=mock(),app=loadApp(),p=loadPage('pages/entry/entry.js');
 p.enter();assert.equal(state.navigate,'');p.nameInput({detail:{value:' 张三 '}});p.enter();assert.equal(state.navigate,'');p.toggleConsent();p.enter();assert.equal(app.globalData.name,'张三');assert.equal(state.navigate,'/pages/survey/survey?start=1');assert.equal(state.starts,0);
});
test('foreground tracking saves only after consent, stops on hide and resumes as a separate segment',async()=>{
 const {data,state}=mock(),app=loadApp();app.setParticipant('张三');await app.startTracking();assert.equal(state.starts,1);assert.equal(app.globalData.recording,true);assert.equal(app.globalData.segments[0].points.length,1);assert.ok([...data.keys()].some(k=>k.startsWith('survey_track_')));assert.ok(state.listener);
 app.onHide();assert.equal(app.globalData.recording,false);assert.equal(state.stops,1);assert.equal(state.listener,null);app.onShow();assert.equal(app.globalData.recording,false);await app.startTracking();assert.equal(app.globalData.segments.length,2);assert.equal(app.globalData.segments[1].points.length,1);app.stopTracking();assert.equal(state.stops,2);
});
test('hiding while permission is pending cannot start tracking',async()=>{
 const {state}=mock(),app=loadApp();app.setParticipant('李四');let finish;wx.getLocation=o=>{finish=o.success};const pending=app.startTracking();app.onHide();finish({latitude:39.9,longitude:116.4});await pending;assert.equal(state.starts,0);assert.equal(app.globalData.recording,false);assert.equal(state.listener,null);
});
test('write failure stops location recording rather than claiming it was saved',async()=>{
 const {state}=mock(),app=loadApp();app.setParticipant('张三');state.failWrite=true;await app.startTracking();assert.equal(app.globalData.recording,false);assert.equal(state.stops,1);assert.match(app.globalData.status,/存储失败/);
});
test('custom creation, common form save, filtering, map focus and local data deletion',async()=>{
 const {data,state}=mock(),app=loadApp();app.setParticipant('张三');const p=loadPage('pages/survey/survey.js');p.onLoad({});p.setPin({latitude:39.9,longitude:116.4},8);p.switchTab({currentTarget:{dataset:{tab:'custom'}}});await p.addCustom();assert.equal(p.data.records.length,1);assert.deepEqual(p.data.customTypes,['窄门']);assert.equal(p.data.records[0].type,'窄门');assert.equal(p.data.markers.length,2);
 p.noteInput({detail:{value:'约 70 厘米'}});p.setSide(event('北侧'));p.save();assert.equal(p.data.records.length,1);assert.equal(p.data.records[0].note,'约 70 厘米');assert.equal(p.data.records[0].side,'北侧');
 p.switchTab({currentTarget:{dataset:{tab:'standard'}}});p.chooseType(event('台阶'));p.save();assert.equal(p.data.records.length,2);
 p.switchTab({currentTarget:{dataset:{tab:'recorded'}}});p.toggleFilter(event('窄门'));assert.equal(p.data.shownRecords.length,1);assert.equal(p._markerPoints.length,1);p.showRecord({currentTarget:{dataset:{id:p.data.shownRecords[0].id}}});assert.equal(p.data.detail.note,'约 70 厘米');assert.equal(p.data.latitude,39.9);assert.equal(p.data.longitude,116.4);
 p.toggleFilter(event('台阶'));assert.equal(p.data.shownRecords.length,2);p.clearFilters();assert.equal(p.data.shownRecords.length,2);state.modal={confirm:true};await p.deleteLocal();assert.equal(p.data.records.length,0);assert.equal(data.has('survey_local_records_v2'),false);assert.equal(p.data.markers.length,0);
});
test('point save does not modify persisted records when storage fails',()=>{
 const {state}=mock();const store=require(root+'services/local-store.js');const point={position:{latitude:39,longitude:116},type:'台阶',author:'张三',side:'北侧',note:'',photos:[]};store.savePoint(point);state.failWrite=true;assert.throws(()=>store.savePoint({...point,type:'高路缘'}),/保存失败/);state.failWrite=false;assert.equal(store.read().points.length,1);assert.equal(store.read().points[0].type,'台阶');
});
