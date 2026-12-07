"use strict";
const RATIOS={"4:3":[4,3],"3:4":[3,4],"1:1":[1,1],"16:9":[16,9]};
function clamp(n,min,max){return Math.min(max,Math.max(min,n))}

function cropRect(W,H,crop){
  const [a,b]=RATIOS[crop.ratio]||RATIOS["4:3"];
  const max=Math.floor(Math.min(W/a,H/b));
  if(!Number.isFinite(max)||max<1)throw new Error("画像が小さすぎます");
  const k=clamp(Math.round(max*clamp(Number(crop.size)||0.05,0.05,1)),1,max);
  const w=a*k,h=b*k;
  const x=clamp(Math.round(clamp(Number(crop.x)||0,0,1)*W-w/2),0,W-w);
  const y=clamp(Math.round(clamp(Number(crop.y)||0,0,1)*H-h/2),0,H-h);
  return {x,y,w,h};
}

function faceCrop(W,H,box,ratio,scale,pad){
  const [a,b]=RATIOS[ratio]||RATIOS["4:3"];
  const max=Math.floor(Math.min(W/a,H/b));
  const cx=box.x+box.width/2,cy=box.y+box.height/2;
  const k=Math.min(max,Math.ceil(Math.max((box.width*scale+2*pad)/a,(box.height*scale+2*pad)/b)),max);
  const crop={ratio,x:clamp(cx/W,0,1),y:clamp(cy/H,0,1),size:Math.max(.05,k/max)};
  const r=cropRect(W,H,crop);
  const fits=box.x>=r.x-.5&&box.y>=r.y-.5&&box.x+box.width<=r.x+r.w+.5&&box.y+box.height<=r.y+r.h+.5;
  return {crop,fits};
}

function outputSize(rect,ratio,limit){
  const [a,b]=RATIOS[ratio]||RATIOS["4:3"];
  const k=Math.max(1,Math.min(Math.floor(rect.w/a),limit?Math.floor(limit/Math.max(a,b)):Infinity));
  return {w:k*a,h:k*b};
}

function uniqueName(name,ratio,format,used){
  const base=String(name).replace(/\.[^.]+$/,"").replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g,"_").replace(/^\.+|[. ]+$/g,"").trim().slice(0,120)||"photo";
  const stem=base+"_"+ratio.replace(":","x"),ext=format==="png"?".png":".jpg";
  let n=stem+ext,i=2;
  while(used.has(n.toLocaleLowerCase("en-US")))n=stem+"_"+i+++ext;
  used.add(n.toLocaleLowerCase("en-US"));return n;
}
const CropCore={RATIOS,clamp,cropRect,faceCrop,outputSize,uniqueName};
if(typeof module!=="undefined"&&module.exports)module.exports=CropCore;
else window.CropCore=CropCore;
