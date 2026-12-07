"use strict";
(() => {
const C=window.CropCore,$=id=>document.getElementById(id);
const state={files:[],active:null,busy:false,modelReady:false,lastDownload:null,id:0,format:"jpeg",limit:0};
const photo=$("photo"),overlay=$("overlay"),preview=$("preview"),stage=$("stage");
const active=()=>state.files.find(f=>f.id===state.active);
const label=(message)=>{$("status").textContent=message};
const progress=(done,total)=>{$("progress").hidden=!total;$("progress").value=total?Math.round(done/total*100):0};
function defaultCrop(ratio="4:3"){return {ratio,x:.5,y:.5,size:.6}}
function rect(f){return C.cropRect(f.img.naturalWidth,f.img.naturalHeight,f.crop)}
function updateControls(){
 const f=active(),locked=state.busy,empty=!f;
 $("workspace").setAttribute("aria-busy",String(locked));
 for(const id of ["add","add-empty"])$(id).disabled=locked;
 $("file").disabled=locked;
 for(const id of ["ratio-fields","detect-fields","manual-fields","output-fields"])$(id).disabled=locked||empty;
 for(const id of ["reset","download","review"])$(id).disabled=locked||empty;
 for(const id of ["apply","detect-all","zip","clear"])$(id).disabled=locked||!state.files.length;
 $("review").textContent=f?.reviewed?"確認済み（解除する）":"この写真を確認済みにする";
 $("review-status").textContent=f?(f.reviewed?"確認済み":"未確認")+" / "+f.note:"未選択";
 for(const b of $("files").querySelectorAll("button"))b.disabled=locked;
}
function list(){
 const ul=$("files");ul.replaceChildren();
 for(const f of state.files){
  const li=document.createElement("li");li.className=f.id===state.active?"selected":"";
  const select=document.createElement("button");select.type="button";select.className="file-select";select.setAttribute("aria-pressed",String(f.id===state.active));select.title=f.name;
  const thumb=document.createElement("img");thumb.src=f.thumb;thumb.alt="";
  const meta=document.createElement("span");meta.className="file-meta";
  const name=document.createElement("span");name.className="file-name";name.textContent=f.name;
  const s=document.createElement("span");s.className="file-state";s.textContent=(f.reviewed?"✓ 確認済み":"未確認")+" / "+f.note;
  meta.append(name,s);select.append(thumb,meta);select.addEventListener("click",()=>choose(f.id));
  const remove=document.createElement("button");remove.type="button";remove.className="remove";remove.textContent="×";remove.setAttribute("aria-label",f.name+" を削除");remove.addEventListener("click",()=>removeFile(f.id));
  li.append(select,remove);ul.append(li);
 }
 $("count").textContent=String(state.files.length);updateControls();
}
function syncInputs(){
 const f=active();if(!f)return;
 for(const r of document.querySelectorAll('input[name="ratio"]'))r.checked=r.value===f.crop.ratio;
 for(const key of ["size","x","y"]){
  $(key).value=String(f.crop[key]*100);$(key+"-v").textContent=Math.round(f.crop[key]*100)+"%";
 }
}
function choose(id){if(state.busy||!state.files.some(f=>f.id===id))return;state.active=id;syncInputs();list();render();$("files").querySelector('[aria-pressed="true"]')?.focus({preventScroll:true})}
function free(f){URL.revokeObjectURL(f.url);f.img.src=""}
function removeFile(id){
 if(state.busy)return;
 const i=state.files.findIndex(f=>f.id===id);if(i<0)return;
 releaseDownload();free(state.files[i]);state.files.splice(i,1);
 if(state.active===id)state.active=state.files[Math.min(i,state.files.length-1)]?.id??null;
 syncInputs();list();render();label("写真を削除しました。");
 $("files").querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
}
function render(){
 const f=active();$("empty").hidden=!!f;$("canvas-wrap").hidden=!f;preview.hidden=!f;
 $("current-name").textContent=f?f.name:"写真を選択してください";
 if(!f){photo.width=overlay.width=preview.width=1;photo.height=overlay.height=preview.height=1;$("dimensions").textContent="未選択";updateControls();return}
 const W=f.img.naturalWidth,H=f.img.naturalHeight;
 const fit=Math.min(1,Math.max(1,stage.clientWidth-12)/W,Math.max(1,stage.clientHeight-12)/H);
 const dw=Math.max(1,Math.round(W*fit)),dh=Math.max(1,Math.round(H*fit));
 if(photo.width!==dw||photo.height!==dh){photo.width=overlay.width=dw;photo.height=overlay.height=dh}
 const p=photo.getContext("2d");p.clearRect(0,0,dw,dh);p.drawImage(f.img,0,0,dw,dh);
 drawSelection();
}
function drawSelection(){
 const f=active();if(!f)return;
 const r=rect(f),W=f.img.naturalWidth,H=f.img.naturalHeight,dw=photo.width,dh=photo.height;
 const x=r.x/W*dw,y=r.y/H*dh,w=r.w/W*dw,h=r.h/H*dh;
 const ctx=overlay.getContext("2d");ctx.clearRect(0,0,dw,dh);ctx.fillStyle="rgba(4,12,19,.62)";ctx.fillRect(0,0,dw,dh);ctx.clearRect(x,y,w,h);
 ctx.strokeStyle="#fff";ctx.lineWidth=3;ctx.strokeRect(x,y,w,h);ctx.strokeStyle="#086b69";ctx.lineWidth=1.5;ctx.strokeRect(x,y,w,h);
 ctx.strokeStyle="rgba(255,255,255,.65)";ctx.lineWidth=.8;
 for(let i=1;i<3;i++){ctx.beginPath();ctx.moveTo(x+w*i/3,y);ctx.lineTo(x+w*i/3,y+h);ctx.moveTo(x,y+h*i/3);ctx.lineTo(x+w,y+h*i/3);ctx.stroke()}
 const pv=C.outputSize(r,f.crop.ratio,360);preview.width=pv.w;preview.height=pv.h;
 const pc=preview.getContext("2d");if(state.format==="jpeg"){pc.fillStyle="#fff";pc.fillRect(0,0,pv.w,pv.h)}
 pc.drawImage(f.img,r.x,r.y,r.w,r.h,0,0,pv.w,pv.h);
 const out=C.outputSize(r,f.crop.ratio,state.limit);
 $("dimensions").textContent=out.w+" × "+out.h+" px / "+(state.format==="png"?"PNG":"JPEG");
}
function edited(f,note="手動調整"){f.reviewed=false;f.note=note;syncInputs();list();drawSelection()}
let drag=null;
overlay.addEventListener("pointerdown",e=>{
 if(state.busy||!active()||!e.isPrimary||e.button!==0)return;
 const f=active(),r=rect(f);overlay.setPointerCapture(e.pointerId);
 drag={id:e.pointerId,file:f.id,x:e.clientX,y:e.clientY,cx:(r.x+r.w/2)/f.img.naturalWidth,cy:(r.y+r.h/2)/f.img.naturalHeight};
 e.preventDefault();
});
overlay.addEventListener("pointermove",e=>{
 const f=active();if(!drag||drag.id!==e.pointerId||f?.id!==drag.file||state.busy)return;
 const b=overlay.getBoundingClientRect();if(!b.width||!b.height)return;
 f.crop.x=C.clamp(drag.cx+(e.clientX-drag.x)/b.width,0,1);
 f.crop.y=C.clamp(drag.cy+(e.clientY-drag.y)/b.height,0,1);
 f.reviewed=false;f.note="手動調整";syncInputs();drawSelection();updateControls();
});
function endDrag(){if(drag){drag=null;list()}}
for(const event of ["pointerup","pointercancel","lostpointercapture"])overlay.addEventListener(event,endDrag);
for(const key of ["size","x","y"])$(key).addEventListener("input",()=>{
 const f=active();if(!f||state.busy)return;f.crop[key]=Number($(key).value)/100;edited(f);
});
for(const r of document.querySelectorAll('input[name="ratio"]'))r.addEventListener("change",()=>{
 const f=active();if(!f||state.busy||!r.checked)return;f.crop.ratio=r.value;edited(f);
});
for(const r of document.querySelectorAll('input[name="format"],input[name="limit"]'))r.addEventListener("change",()=>{
 if(state.busy||!r.checked)return;if(r.name==="format")state.format=r.value;else state.limit=Number(r.value);drawSelection();
});
$("reset").addEventListener("click",()=>{const f=active();if(f&&!state.busy){f.crop=defaultCrop(f.crop.ratio);edited(f,"中央に初期化")}});
$("apply").addEventListener("click",()=>{
 const f=active();if(!f||state.busy)return;
 if(state.files.length>1&&!window.confirm("全写真の縦横比・相対位置・範囲の大きさを上書きします。よろしいですか？"))return;
 for(const item of state.files){item.crop={...f.crop};item.reviewed=false;item.note="一括設定"}
 list();drawSelection();label("全件に適用しました。写真ごとに結果を確認してください。");
});
$("review").addEventListener("click",()=>{const f=active();if(f&&!state.busy){f.reviewed=!f.reviewed;list();label(f.reviewed?"この写真を確認済みにしました。":"確認済みを解除しました。")}});
$("clear").addEventListener("click",()=>{
 if(state.busy||!state.files.length||!window.confirm("読み込んだ写真と編集内容をすべてクリアしますか？"))return;
 releaseDownload();state.files.forEach(free);state.files=[];state.active=null;list();render();label("写真と編集内容をクリアしました。");
});
function loadImage(url){return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error("画像を読み込めません"));img.src=url})}
async function runBusy(task){
 if(state.busy)return;
 state.busy=true;endDrag();updateControls();
 try{await task()}catch(e){label("処理できませんでした。 "+(e?.message||"もう一度お試しください。"))}
 finally{state.busy=false;progress(0,0);list();syncInputs();render()}
}
async function addFiles(input){
 if(state.busy||!input.length)return;
 await runBusy(async()=>{
  let added=0,pixels=state.files.reduce((n,f)=>n+f.img.naturalWidth*f.img.naturalHeight,0),errors=[];
  for(let i=0;i<input.length;i++){
   const file=input[i];progress(i,input.length);let url=null;
   try{
    if(state.files.length>=100)throw Error("最大100枚");
    if(!(file.type?["image/jpeg","image/png","image/webp"].includes(file.type):/\.(jpe?g|png|webp)$/i.test(file.name)))throw Error("非対応形式");
    if(file.size>25*1024*1024)throw Error("25MBを超過");
    url=URL.createObjectURL(file);const img=await loadImage(url),W=img.naturalWidth,H=img.naturalHeight;
    if(W<16||H<16)throw Error("16px未満の辺があります");
    if(W*H>24000000||pixels+W*H>90000000)throw Error("画素数上限を超過");
    const thumb=document.createElement("canvas"),s=Math.min(1,88/W,64/H);thumb.width=Math.max(1,Math.round(W*s));thumb.height=Math.max(1,Math.round(H*s));
    thumb.getContext("2d").drawImage(img,0,0,thumb.width,thumb.height);
    const entry={id:++state.id,name:file.name,img,url,thumb:thumb.toDataURL("image/jpeg",.75),crop:defaultCrop(),reviewed:false,note:"未調整"};
    state.files.push(entry);pixels+=W*H;added++;url=null;if(state.active===null)state.active=entry.id;
   }catch(e){if(url)URL.revokeObjectURL(url);errors.push(file.name+"（"+e.message+"）")}
  }
  progress(input.length,input.length);label(added+"枚追加。"+(errors.length?" 読み込み不可 "+errors.length+"枚: "+errors.slice(0,4).join("、")+(errors.length>4?" ほか":""):""));
 });
}
$("add").addEventListener("click",()=>$("file").click());$("add-empty").addEventListener("click",()=>$("file").click());
$("file").addEventListener("change",e=>{const input=Array.from(e.target.files);e.target.value="";addFiles(input)});
window.addEventListener("dragover",e=>{if(Array.from(e.dataTransfer?.types||[]).includes("Files")){e.preventDefault();stage.classList.toggle("dragover",!state.busy)}});
window.addEventListener("dragleave",e=>{if(!e.relatedTarget)stage.classList.remove("dragover")});
window.addEventListener("drop",e=>{e.preventDefault();stage.classList.remove("dragover");if(!state.busy)addFiles(Array.from(e.dataTransfer?.files||[]))});
function script(url,ready){
 if(ready())return Promise.resolve();
 return new Promise((resolve,reject)=>{
  const s=document.createElement("script");s.src=url;
  let timer=setTimeout(()=>fail(),25000);
  function fail(){clearTimeout(timer);s.remove();reject(Error("ライブラリを読み込めませんでした"))}
  s.onload=()=>{clearTimeout(timer);ready()?resolve():fail()};s.onerror=fail;document.head.appendChild(s);
 });
}
async function ensureModel(){
 if(state.modelReady)return;
 $("model").textContent="顔検出モデルを読み込み中…";
 try{
  await script("./vendor/face-api.min.js",()=>!!window.faceapi);
  await window.faceapi.nets.tinyFaceDetector.loadFromUri("./models");
  state.modelReady=true;$("model").textContent="顔検出の準備ができました。";
 }catch(e){$("model").textContent="モデル取得に失敗。手動調整は使えます。再試行できます。";throw Error("顔検出を利用できません。手動調整してください。")}
}
function number(id,min,max,def){const raw=$(id).valueAsNumber;const value=Number.isFinite(raw)?C.clamp(raw,min,max):def;$(id).value=String(value);return value}
async function detectOne(f,pad,scale){
 const W=f.img.naturalWidth,H=f.img.naturalHeight,canvas=document.createElement("canvas");
 const s=Math.min(1,1280/Math.max(W,H));canvas.width=Math.max(1,Math.round(W*s));canvas.height=Math.max(1,Math.round(H*s));
 try{
  const ctx=canvas.getContext("2d");ctx.drawImage(f.img,0,0,canvas.width,canvas.height);
  const results=await window.faceapi.detectAllFaces(canvas,new window.faceapi.TinyFaceDetectorOptions({inputSize:416,scoreThreshold:.5}));
  f.reviewed=false;
  if(results.length!==1){f.note=results.length>1?"複数の顔：手動確認":"顔未検出：手動確認";return false}
  const b=results[0].box,sx=W/canvas.width,sy=H/canvas.height;
  const result=C.faceCrop(W,H,{x:b.x*sx,y:b.y*sy,width:b.width*sx,height:b.height*sy},f.crop.ratio,scale,pad);
  if(!result.fits){f.note="顔が範囲に収まらない：手動確認";return false}
  f.crop=result.crop;f.note="自動調整済み";return true;
 }catch(e){f.reviewed=false;f.note="検出エラー：手動確認";return false}
 finally{canvas.width=canvas.height=1}
}
async function detectBatch(all){
 const targets=all?[...state.files]:[active()].filter(Boolean);
 if(!targets.length||state.busy)return;
 const pad=number("pad",0,500,20),scale=number("scale",50,400,130)/100;
 await runBusy(async()=>{
  await ensureModel();let ok=0;
  for(let i=0;i<targets.length;i++){
   label("顔検出中 "+(i+1)+" / "+targets.length);progress(i,targets.length);
   if(await detectOne(targets[i],pad,scale))ok++;
   if(targets[i].id===state.active){syncInputs();drawSelection()}
   list();await new Promise(resolve=>setTimeout(resolve,0));
  }
  progress(targets.length,targets.length);label("自動調整 "+ok+"枚 / 手動確認 "+(targets.length-ok)+"枚。保存前にすべての写真を目視確認してください。");
 });
}
$("detect").addEventListener("click",()=>detectBatch(false));$("detect-all").addEventListener("click",()=>detectBatch(true));
async function makeBlob(f){
 const r=rect(f),o=C.outputSize(r,f.crop.ratio,state.limit),canvas=document.createElement("canvas");
 canvas.width=o.w;canvas.height=o.h;
 try{
  const ctx=canvas.getContext("2d");if(!ctx)throw Error("画像領域を確保できません");
  if(state.format==="jpeg"){ctx.fillStyle="#fff";ctx.fillRect(0,0,o.w,o.h)}
  ctx.drawImage(f.img,r.x,r.y,r.w,r.h,0,0,o.w,o.h);
  const type=state.format==="png"?"image/png":"image/jpeg";
  return await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob&&blob.type===type?resolve(blob):reject(Error("画像の出力に失敗しました。最大サイズを小さくしてください。")),type,.92));
 }finally{canvas.width=canvas.height=1}
}
function releaseDownload(){
 if(state.lastDownload)URL.revokeObjectURL(state.lastDownload);
 state.lastDownload=null;const a=$("download-link");a.hidden=true;a.removeAttribute("href");a.removeAttribute("download");
}
function download(blob,name){
 releaseDownload();
 const a=$("download-link");state.lastDownload=URL.createObjectURL(blob);a.href=state.lastDownload;a.download=name;a.hidden=false;
 // Keep an explicit link for browsers which require a fresh user gesture after asynchronous encoding.
 a.click();
}
function confirmReview(files){const n=files.filter(f=>!f.reviewed).length;return !n||window.confirm("未確認の写真が "+n+" 枚あります。切り抜き結果を確認して保存してください。保存を続けますか？")}
$("download").addEventListener("click",()=>{
 const f=active();if(!f||state.busy||!confirmReview([f]))return;
 runBusy(async()=>{download(await makeBlob(f),C.uniqueName(f.name,f.crop.ratio,state.format,new Set()));label("保存処理を開始しました。保存されない場合は「直前の出力をもう一度保存」を押してください。")});
});
$("zip").addEventListener("click",()=>{
 const targets=[...state.files];if(!targets.length||state.busy||!confirmReview(targets))return;
 runBusy(async()=>{
  await script("./vendor/jszip.min.js",()=>!!window.JSZip);
  const zip=new window.JSZip(),used=new Set();let total=0;
  for(let i=0;i<targets.length;i++){
   const f=targets[i];label("画像を出力中 "+(i+1)+" / "+targets.length);progress(i,targets.length+1);
   const blob=await makeBlob(f);total+=blob.size;
   if(total>200*1024*1024)throw Error("ZIP出力が200MBを超えました。枚数または最大サイズを減らしてください。");
   zip.file(C.uniqueName(f.name,f.crop.ratio,state.format,used),blob);await new Promise(resolve=>setTimeout(resolve,0));
  }
  label("ZIPを作成しています…");const z=await zip.generateAsync({type:"blob",compression:"STORE"},m=>{$("progress").value=Math.round((targets.length+m.percent/100)/(targets.length+1)*100)});
  download(z,"photo_crops.zip");label(targets.length+"枚のZIP保存処理を開始しました。保存されない場合は「直前の出力をもう一度保存」を押してください。");
 });
});
if("ResizeObserver" in window)new ResizeObserver(()=>{if(active())render()}).observe(stage);
else window.addEventListener("resize",render);
list();render();
})();