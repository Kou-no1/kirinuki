"use strict";
const assert=require("node:assert/strict");
const http=require("node:http");
const fs=require("node:fs/promises");
const path=require("node:path");
const {chromium}=require("playwright");
const JSZip=require("../vendor/jszip.min.js");
const root=path.resolve(__dirname,"..");
const mime={".html":"text/html",".css":"text/css",".js":"text/javascript",".json":"application/json"};
const server=http.createServer(async(req,res)=>{
 try{
  const pathname=decodeURIComponent(new URL(req.url,"http://localhost").pathname);
  const file=path.resolve(root,"."+ (pathname==="/"?"/index.html":pathname));
  if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return}
  const body=await fs.readFile(file);
  res.writeHead(200,{"Content-Type":mime[path.extname(file)]||"application/octet-stream"}).end(body);
 }catch{res.writeHead(404).end()}
});
async function wait(page,fn,arg){
 const deadline=Date.now()+90000;
 while(Date.now()<deadline){
  if(await page.evaluate(fn,arg))return;
  await new Promise(r=>setTimeout(r,100));
 }
 throw new Error("Timed out waiting for browser state: "+fn.toString());
}
const idle=page=>wait(page,()=>document.getElementById("workspace").getAttribute("aria-busy")==="false");
const text=(page,id)=>page.locator("#"+id).textContent();
const select=async(page,name,value)=>{
 const control=page.locator('input[name="'+name+'"][value="'+value+'"]');
 await page.locator("label").filter({has:control}).click();
 assert.equal(await control.isChecked(),true);
};
async function fixture(page,blank=false){
 const data=await page.evaluate((blank)=>{
  const c=document.createElement("canvas");c.width=1600;c.height=1200;
  const ctx=c.getContext("2d");
  if(blank){ctx.fillStyle="#eeeeee";ctx.fillRect(0,0,c.width,c.height)}
  else{ctx.fillStyle="#b21f2d";ctx.fillRect(0,0,800,1200);ctx.fillStyle="#2862a3";ctx.fillRect(800,0,800,1200);ctx.clearRect(0,0,100,100)}
  return c.toDataURL("image/png").split(",")[1];
 },blank);
 return Buffer.from(data,"base64");
}
async function save(page,id){
 const [file]=await Promise.all([page.waitForEvent("download",{timeout:90000}),page.locator("#"+id).click()]);
 assert.equal(await file.failure(),null);
 const buffer=await fs.readFile(await file.path());
 await idle(page);
 return {name:file.suggestedFilename(),buffer};
}
function pngDimensions(buffer){
 assert.equal(buffer.subarray(1,4).toString(),"PNG");
 return [buffer.readUInt32BE(16),buffer.readUInt32BE(20)];
}
async function setup(browser,origin,mock=false){
 const page=await browser.newPage({viewport:{width:1280,height:850},acceptDownloads:true});
 const errors=[],external=[],violations=[],dialogs=[];
 page.on("pageerror",e=>errors.push(e.message));
 page.on("dialog",async d=>{dialogs.push(d.message());await d.accept()});
 await page.addInitScript(()=>{window.__violations=[];document.addEventListener("securitypolicyviolation",e=>window.__violations.push(e.violatedDirective+" "+e.blockedURI))});
 await page.route("**/*",async route=>{
  const u=route.request().url();
  if(!u.startsWith(origin+"/")&&!u.startsWith("blob:")&&!u.startsWith("data:")){external.push(u);return route.abort()}
  if(mock&&u.endsWith("/vendor/face-api.min.js")){
   return route.fulfill({contentType:"text/javascript",body:"window.faceapi={nets:{tinyFaceDetector:{loadFromUri:async()=>{}}},TinyFaceDetectorOptions:class{},detectAllFaces:async()=>window.__faces||[]};"});
  }
  await route.continue();
 });
 await page.goto(origin+"/");
 return {page,errors,external,violations,dialogs};
}
async function verify(ctx){
 assert.deepEqual(ctx.errors,[],"uncaught page errors");
 assert.deepEqual(ctx.external,[],"external network requests");
 assert.deepEqual(await ctx.page.evaluate(()=>window.__violations),[],"CSP violations");
 await ctx.page.close();
}
(async()=>{
 await new Promise(r=>server.listen(0,"127.0.0.1",r));
 const origin="http://127.0.0.1:"+server.address().port;
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
 try{
  const ctx=await setup(browser,origin);
  const page=ctx.page;
  assert(await page.locator("#download").isDisabled());
  const buffer=await fixture(page);
  const blank=await fixture(page,true);
  await page.locator("#file").setInputFiles([
   {name:"same.png",mimeType:"image/png",buffer},
   {name:"same.png",mimeType:"image/png",buffer},
   {name:"<img src=x>.png",mimeType:"image/png",buffer:blank},
   {name:"broken.png",mimeType:"image/png",buffer:Buffer.from("invalid image")}
  ]);
  await wait(page,()=>document.getElementById("count").textContent==="3");await idle(page);
  assert.match(await text(page,"status"),/読み込み不可 1枚/);
  assert.equal(await page.locator(".file-name").last().textContent(),"<img src=x>.png");
  assert.equal(await page.locator(".file-name img").count(),0);
  assert.match(await text(page,"dimensions"),/960 × 720 px/);
  for(const width of [320,390,768,1024,1440]){
   await page.setViewportSize({width,height:850});
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   await wait(page,()=>document.querySelector("#photo").width>0);
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"horizontal overflow at "+width);
   const ratioBox=await page.locator('input[name="ratio"][value="4:3"] + span').boundingBox();
   assert(ratioBox&&ratioBox.height>=44,"ratio target too small at "+width);
  }
  await select(page,"ratio","3:4");
  await page.locator("#size").focus();await page.keyboard.press("End");
  assert.match(await text(page,"dimensions"),/900 × 1200 px/);
  await select(page,"format","png");await select(page,"limit","600");
  assert.match(await text(page,"dimensions"),/450 × 600 px \/ PNG/);
  await page.locator("#overlay").scrollIntoViewIfNeeded();
  const overlay=await page.locator("#overlay").boundingBox();
  await page.mouse.move(overlay.x+overlay.width/2,overlay.y+overlay.height/2);
  await page.mouse.down();await page.mouse.move(overlay.x+overlay.width*.7,overlay.y+overlay.height*.55,{steps:5});await page.mouse.up();
  assert.match(await text(page,"review-status"),/未確認/);
  assert(Number(await page.locator("#x").inputValue())>50);
  const first=await save(page,"download");
  assert.equal(first.name,"same_3x4.png");assert.deepEqual(pngDimensions(first.buffer),[450,600]);
  assert.match(ctx.dialogs.at(-1),/未確認/);
  assert(await page.locator("#download-link").isVisible());
  const retry=await save(page,"download-link");assert.deepEqual(retry.buffer,first.buffer);
  await select(page,"format","jpeg");
  const jpg=await save(page,"download");
  assert.equal(jpg.name,"same_3x4.jpg");assert.equal(jpg.buffer.readUInt16BE(0),0xffd8);
  await select(page,"format","png");
  await page.locator("#review").click();assert.match(await text(page,"review-status"),/^確認済み/);
  await page.locator("#apply").click();assert.match(await text(page,"review-status"),/^未確認/);
  const batch=await save(page,"zip");assert.equal(batch.name,"photo_crops.zip");
  const archive=await JSZip.loadAsync(batch.buffer),entries=Object.keys(archive.files);
  assert.equal(entries.length,3);assert(entries.includes("same_3x4.png"));assert(entries.includes("same_3x4_2.png"));
  assert(entries.every(n=>!/[<>/\\]/.test(n)));
  for(const n of entries)assert.deepEqual(pngDimensions(await archive.file(n).async("nodebuffer")),[450,600]);
  // Actual vendored model and inference: no personal photos or real faces.
  await page.locator(".file-select").last().click();
  await page.locator("#detect").click();await idle(page);
  assert.match(await text(page,"model"),/準備ができました/);
  assert.match(await text(page,"review-status"),/顔未検出/);
  await page.locator(".remove").last().click();assert.equal(await text(page,"count"),"2");assert(await page.locator("#download-link").isHidden());
  await page.locator("#clear").click();assert.equal(await text(page,"count"),"0");assert(await page.locator("#download").isDisabled());
  await verify(ctx);
  console.log("PASS: Chromium layout, image import, crop/drag, PNG/JPEG/ZIP downloads, recovery, real no-face inference, privacy");
  const mocked=await setup(browser,origin,true);
  const p=mocked.page;
  await p.locator("#file").setInputFiles({name:"fixture.png",mimeType:"image/png",buffer});
  await wait(p,()=>document.getElementById("count").textContent==="1");await idle(p);
  await p.evaluate(()=>window.__faces=[{box:{x:400,y:300,width:150,height:180}}]);
  await p.locator("#detect").click();await idle(p);
  assert.match(await text(p,"review-status"),/自動調整済み/);
  const previous=await text(p,"dimensions");
  await p.evaluate(()=>window.__faces=[{box:{x:100,y:100,width:100,height:120}},{box:{x:400,y:300,width:150,height:180}}]);
  await p.locator("#detect-all").click();await idle(p);
  assert.match(await text(p,"review-status"),/複数の顔/);assert.equal(await text(p,"dimensions"),previous);
  await verify(mocked);
  console.log("PASS: mocked single/multiple-face behavior");
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
