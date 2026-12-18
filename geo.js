function inside(p,b) { return !!b && p.longitude>=b[0] && p.longitude<=b[2] && p.latitude>=b[1] && p.latitude<=b[3]; }
function uid() { return Date.now().toString(36)+'_'+Math.random().toString(36).slice(2)+Math.random().toString(36).slice(2); }
module.exports={inside,uid};
