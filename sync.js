// 服务器协议、HTTPS 域名和用户认证均未确定。此模块故意不发起请求。
// 将来接入时，应先确定权限校验、数据模型、幂等、分页及失败重试，
// 并分别处理点位、图片、自定义类型和经本人明确同意的轨迹。
function unavailable(){return Promise.reject(new Error('服务器尚未配置；当前仅保存本机数据，未同步'))}
module.exports={listPoints:unavailable,savePoint:unavailable,listCustomTypes:unavailable,saveCustomType:unavailable,uploadTrack:unavailable};
