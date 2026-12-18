// 本机演示存储：不执行网络请求，不代表多人同步或正式身份认证。
const {uid}=require('../utils/geo');
const KEY='survey_local_records_v2';
const defaults=['台阶','高路缘','通道无法通过','道路封闭','其他障碍'];
function read(){const s=wx.getStorageSync(KEY);if(!s)return {version:1,customTypes:[],points:[]};if(s.version!==1||!Array.isArray(s.points)||!Array.isArray(s.customTypes))throw new Error('本地数据格式异常，请勿清除数据并联系开发者');return JSON.parse(JSON.stringify(s))}
function write(s){try{wx.setStorageSync(KEY,s)}catch(e){throw new Error('本地保存失败，可能是存储空间不足；请保留当前内容并检查设备空间')}}
function validPosition(p){return p&&Number.isFinite(p.latitude)&&Number.isFinite(p.longitude)&&Math.abs(p.latitude)<=90&&Math.abs(p.longitude)<=180}
function savePoint(data,editingId){
 if(!validPosition(data.position))throw new Error('请先定位或点击地图选择点位');
 if(!data.type||!data.type.trim())throw new Error('请先选择障碍类型');
 const s=read();let old=editingId&&s.points.find(p=>p.id===editingId);if(editingId&&!old)throw new Error('记录不存在，请重新保存');
 const point={id:old?old.id:uid(),type:data.type.trim().slice(0,24),latitude:data.position.latitude,longitude:data.position.longitude,side:data.side||'未选择',note:(data.note||'').trim().slice(0,1000),photos:(data.photos||[]).slice(0,3),author:(data.author||'').trim().slice(0,30),createdAt:old?old.createdAt:Date.now(),updatedAt:Date.now()};
 if(!point.author)throw new Error('姓名不能为空');
 if(old)s.points=s.points.map(p=>p.id===old.id?point:p);else s.points.unshift(point);
 if(data.custom && !defaults.includes(point.type) && !s.customTypes.includes(point.type))s.customTypes.push(point.type);
 write(s);return point;
}
module.exports={read,savePoint,defaults,validPosition,KEY};
