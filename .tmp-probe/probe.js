const fs=require("fs");const path=require("path");
const {loadMasterKeys,unpack,pack,rekeyForTag}=require("./amiiboCrypto.js");
const root=path.resolve(__dirname,"..");
const keys=loadMasterKeys([...fs.readFileSync(path.join(root,"data","!Essential Files","key_retail.bin"))]);
const files=[
 "data/Super Smash Bros Amiibo/Mario.bin",
 "data/Animal Crossing Amiibo/Amiibo Cards/Series 1/[AC] 001 - Isabelle.bin",
];
const hex=(a,b)=>a.slice(a,b).map(x=>(x&255).toString(16).padStart(2,"0")).join(" ");
for(const rel of files){
 const p=path.join(root,rel); if(!fs.existsSync(p)){console.log("MISSING",rel);continue;}
 const raw=[...fs.readFileSync(p).slice(0,540)];
 const u=unpack(keys,raw);
 const packed=pack(keys,u.unpacked);
 console.log("\n== "+path.basename(rel)+" valid="+u.result);
 console.log("src  p0-3 :",hex(raw,0,16));
 console.log("pack p0-3 :",hex(packed,0,16));
 console.log("src  p130+: ",hex(raw,0x208,0x21c));
 console.log("pack p130+: ",hex(packed,0x208,0x21c));
 console.log("pack p2   :",hex(packed,8,12));
 console.log("pack p3   :",hex(packed,12,16));
}
