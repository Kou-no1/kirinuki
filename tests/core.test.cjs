"use strict";
const {RATIOS,cropRect,faceCrop,outputSize,uniqueName}=require("../crop-core.js");
const tests=()=>{
  let count=0;const ok=(x,m)=>{if(!x)throw Error(m);count++};
  for(const [ratio,[a,b]] of Object.entries(RATIOS))for(const [W,H] of [[4032,3024],[3024,4032],[640,480],[1920,1080],[17,16],[100,100]])for(const x of [0,.5,1])for(const y of [0,.5,1])for(const size of [.05,.6,1]){
    const r=cropRect(W,H,{ratio,x,y,size});
    ok(r.x>=0&&r.y>=0&&r.x+r.w<=W&&r.y+r.h<=H&&r.w*b===r.h*a,"crop bounds or ratio");
    for(const cap of [0,600,1200]){const o=outputSize(r,ratio,cap);ok(o.w<=r.w&&o.h<=r.h&&o.w*b===o.h*a&&(!cap||Math.max(o.w,o.h)<=cap),"output geometry")}
  }
  const face=faceCrop(1600,1200,{x:600,y:400,width:200,height:300},"4:3",1.3,20);
  ok(face.fits,"face containment");
  ok(!faceCrop(400,1000,{x:0,y:0,width:400,height:1000},"4:3",1,0).fits,"unfit face");
  const used=new Set();ok(uniqueName("A.JPG","4:3","jpeg",used)==="A_4x3.jpg","name");ok(uniqueName("a.png","4:3","jpeg",used)==="a_4x3_2.jpg","collision");ok(!uniqueName("../test.png","4:3","png",used).includes("/"),"path");
  return count;
};
console.log("PASS: "+tests()+" assertions");
