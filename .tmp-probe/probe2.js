const fs=require("fs");const path=require("path");
const {loadMasterKeys,unpack,pack}=require("./amiiboCrypto.js");
const root=path.resolve(__dirname,"..");
const keys=loadMasterKeys([...fs.readFileSync(path.join(root,"data","!Essential Files","key_retail.bin"))]);
const h=(arr,s,e)=>arr.slice(s,e).map(x=>(x&255).toString(16).padStart(2,"0")).join(" ");
const files=["data/Super Smash Bros Amiibo/Mario.bin","data/Animal Crossing Amiibo/Amiibo Cards/Series 1/[AC] 001 - Isabelle.bin"];
for(const rel of files){
 const p=path.join(root,rel); if(!fs.existsSync(p)){console.log("MISSING",rel);continue;}
 const raw=[...fs.readFileSync(p).slice(0,540)];
 const u=unpack(keys,raw); const packed=pack(keys,u.unpacked);
 console.log("\n== "+path.basename(rel));
 console.log("raw    p0-1 :",h(raw,0,8));
 console.log("raw    p2   :",h(raw,8,12));
 console.log("raw    p3CC :",h(raw,12,16)," <- CC en el dump original");
 console.log("packed p0-1 :",h(packed,0,8));
 console.log("packed p2   :",h(packed,8,12));
 console.log("packed p3CC :",h(packed,12,16)," <- lo que escribe la app");
 console.log("raw    p130 :",h(raw,0x208,0x20c));
 console.log("packed p130 :",h(packed,0x208,0x20c));
 console.log("raw    cfg  :",h(raw,0x20c,0x218));
 console.log("packed cfg  :",h(packed,0x20c,0x218));
}
