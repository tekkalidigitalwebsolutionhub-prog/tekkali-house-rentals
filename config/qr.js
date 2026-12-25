const QRCode=require('../vendor/QRCode');
const EC=require('../vendor/QRCode/QRErrorCorrectLevel');
function qrSvg(url){
 const q=new QRCode(-1,EC.M);q.addData(url);q.make();
 const n=q.getModuleCount(),points=[];
 for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(q.isDark(y,x))points.push('M'+(x+4)+' '+(y+4)+'h1v1h-1z');
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+(n+8)+' '+(n+8)+'" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/><path fill="#000" d="'+points.join('')+'"/></svg>';
}
module.exports={qrSvg};
