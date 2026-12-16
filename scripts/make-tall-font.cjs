// Rebuild Stencil JP Tall from the upstream Bungee Regular TTF.
// Original outlines: Copyright 2023 The Bungee Project Authors, SIL OFL 1.1.
// See resources/fonts/OFL-Bungee.txt.
const fs = require('node:fs');
const crypto = require('node:crypto');
function makeFont(bytes){
  // Rebuild a minimal unhinted TrueType font from the source outlines.
  // Horizontal scale 1/2, vertical scale 1; retain proportional advances.
  const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength), U=p=>d.getUint16(p), I=p=>d.getInt16(p), W=p=>d.getUint32(p);
  const T={};for(let i=0;i<U(4);i++){let p=12+16*i;T[String.fromCharCode(...bytes.slice(p,p+4))]=[W(p+8),W(p+12)]}
  const offset=k=>T[k][0],copy=k=>bytes.slice(offset(k),offset(k)+T[k][1]), h=offset("head"), hh=offset("hhea"), c=offset("cmap");
  if(U(h+18)!==1000)throw Error("Unexpected units per em");
  let c4=0;for(let i=0;i<U(c+2);i++){let p=c+4+8*i,o=c+W(p+4);if(U(o)===4)c4=o}if(!c4)throw Error("No cmap format 4");
  const n=U(c4+6)/2,end=c4+14,start=end+2*n+2,delta=start+2*n,range=delta+2*n;
  function gid(k){for(let j=0;j<n;j++)if(k>=U(start+2*j)&&k<=U(end+2*j)){let q=range+2*j,o=U(q),v=o?U(q+o+2*(k-U(start+2*j))):k;return v?(v+I(delta+2*j))&65535:0}return 0}
  const codes=[0,32,...Array.from({length:10},(_,i)=>48+i),...Array.from({length:26},(_,i)=>65+i)];
  const pack16=v=>[v>>8&255,v&255],pack32=v=>[v>>>24,v>>>16&255,v>>>8&255,v&255],pad=b=>{while(b.length%4)b.push(0);return b};
  const tables={},glyf=[],loca=[],hmtx=[],metrics=[];
  let maxPoints=0,maxContours=0;
  for(const cp of codes){
    const k=gid(cp);if(cp!==0&&!k)throw Error("Missing glyph "+cp);
    let p=offset("loca")+(I(h+50)?4:2)*k,lo=I(h+50)?W(p):2*U(p),hi=I(h+50)?W(p+4):2*U(p+2),q=offset("glyf")+lo;
    // Pebble always rasterizes glyph 0 as U+25AF, independently of characterRegex.
    // The source .notdef box is larger than any digit; shrink only this fallback.
    const fallbackScale=cp===0?0.5:1;
    const adv=Math.round(U(offset("hmtx")+4*Math.min(k,U(hh+34)-1))/2*fallbackScale);
    loca.push(...pack32(glyf.length));
    let xmin=0,ymin=0,xmax=0,ymax=0;
    if(hi>lo){
      const nc=I(q);if(nc<=0)throw Error("Unexpected composite glyph "+cp);
      const ends=Array.from({length:nc},(_,i)=>U(q+10+2*i)),count=ends[nc-1]+1;
      let p=q+10+2*nc;p+=2+U(p);let flags=[];
      while(flags.length<count){let f=d.getUint8(p++);flags.push(f);if(f&8){let r=d.getUint8(p++);while(r--)flags.push(f)}}
      if(flags.length!==count)throw Error("Invalid flags");
      let xs=[],ys=[],x=0,y=0;
      for(let f of flags){if(f&2)x+=(f&16?1:-1)*d.getUint8(p++);else if(!(f&16)){x+=I(p);p+=2}xs.push(Math.round(x/2*fallbackScale))}
      for(let f of flags){if(f&4)y+=(f&32?1:-1)*d.getUint8(p++);else if(!(f&32)){y+=I(p);p+=2}ys.push(Math.round(y*fallbackScale))}
      if(p>offset("glyf")+hi)throw Error("Glyph overread");
      xmin=Math.min(...xs);xmax=Math.max(...xs);ymin=Math.min(...ys);ymax=Math.max(...ys);
      maxPoints=Math.max(maxPoints,count);maxContours=Math.max(maxContours,nc);
      let data=[...pack16(nc),...pack16(xmin),...pack16(ymin),...pack16(xmax),...pack16(ymax),...ends.flatMap(pack16),0,0,...flags.map(f=>f&1)];
      x=0;y=0;for(const v of xs){data.push(...pack16(v-x));x=v}for(const v of ys){data.push(...pack16(v-y));y=v}
      glyf.push(...pad(data));
    }
    hmtx.push(...pack16(adv),...pack16(xmin));metrics.push({cp,adv,xmin,xmax,ymin,ymax});
  }
  loca.push(...pack32(glyf.length));tables.glyf=Uint8Array.from(glyf);tables.loca=Uint8Array.from(loca);tables.hmtx=Uint8Array.from(hmtx);
  const view=b=>new DataView(b.buffer,b.byteOffset,b.byteLength),min=k=>Math.min(...metrics.map(m=>m[k])),max=k=>Math.max(...metrics.map(m=>m[k]));
  let hd=copy("head"),v=view(hd);v.setUint32(8,0);v.setUint16(16,U(h+16)&~0x1c);v.setInt16(36,min("xmin"));v.setInt16(38,min("ymin"));v.setInt16(40,max("xmax"));v.setInt16(42,max("ymax"));v.setInt16(50,1);tables.head=hd;
  let he=copy("hhea");v=view(he);v.setInt16(4,900);v.setInt16(6,-200);v.setInt16(8,0);v.setUint16(10,max("adv"));v.setInt16(12,min("xmin"));v.setInt16(14,Math.min(...metrics.map(m=>m.adv-m.xmax)));v.setInt16(16,max("xmax"));v.setUint16(34,codes.length);tables.hhea=he;
  let mp=new Uint8Array(32);v=view(mp);v.setUint32(0,0x00010000);v.setUint16(4,codes.length);v.setUint16(6,maxPoints);v.setUint16(8,maxContours);v.setUint16(14,1);tables.maxp=mp;
  let os=copy("OS/2");v=view(os);v.setInt16(2,Math.round(metrics.slice(1).reduce((a,m)=>a+m.adv,0)/(metrics.length-1)));v.setUint16(4,700);v.setUint16(6,3);
  v.setUint32(42,1);v.setUint32(46,0);v.setUint32(50,0);v.setUint32(54,0);
  v.setUint16(64,32);v.setUint16(66,90);v.setInt16(68,900);v.setInt16(70,-200);v.setInt16(72,0);v.setUint16(74,900);v.setUint16(76,200);v.setUint32(78,1);v.setUint32(82,0);v.setUint16(90,0);v.setUint16(92,32);v.setUint16(94,1);tables["OS/2"]=os;
  let cmap4=[...pack16(4),...pack16(48),0,0,0,8,0,8,0,2,0,0,...[32,57,90,65535].flatMap(pack16),0,0,...[32,48,65,65535].flatMap(pack16),...[-31,-46,-53,1].flatMap(pack16),...Array(8).fill(0)];
  if(cmap4.length!==48)throw Error("cmap length");tables.cmap=Uint8Array.from([0,0,0,2,0,0,0,3,...pack32(20),0,3,0,1,...pack32(20),...cmap4]);
  let post=copy("post").slice(0,32);v=view(post);v.setUint32(0,0x00030000);v.setUint32(12,0);tables.post=post;
  let np=offset("name"),strings={};for(let i=0;i<U(np+2);i++){let p=np+6+12*i,id=U(p+6);if(U(p)===3&&[0,13,14].includes(id)){let pos=np+U(np+4)+U(p+10),s="";for(let j=0;j<U(p+8);j+=2)s+=String.fromCharCode(U(pos+j));strings[id]=s}}
  const names={...strings,0:strings[0]||"Copyright 2023 The Bungee Project Authors (https://github.com/djrrb/Bungee)",1:"Stencil JP Tall",2:"Regular",3:"Stencil JP Tall 1.0",4:"Stencil JP Tall Regular",5:"Version 1.000",6:"StencilJPTall-Regular",10:"Derived from Bungee Regular; 50% horizontal scale, ASCII subset, unhinted; vertical metrics normalized.",13:strings[13]||"SIL Open Font License, Version 1.1",14:strings[14]||"https://openfontlicense.org"};
  const ids=Object.keys(names).map(Number).sort((a,b)=>a-b),records=[],str=[];
  for(let id of ids){let b=[];for(let i=0;i<names[id].length;i++)b.push(...pack16(names[id].charCodeAt(i)));records.push(...[3,1,0x409,id,b.length,str.length].flatMap(pack16));str.push(...b)}
  tables.name=Uint8Array.from([0,0,...pack16(ids.length),...pack16(6+12*ids.length),...records,...str]);
  function sum(a){let s=0;for(let i=0;i<a.length;i+=4)s=(s+(((a[i]||0)<<24)|((a[i+1]||0)<<16)|((a[i+2]||0)<<8)|(a[i+3]||0)))>>>0;return s}
  const tags=Object.keys(tables).sort(),count=tags.length,power=2**Math.floor(Math.log2(count));let cursor=12+16*count,dirs=[],body=[],headOffset=0;
  for(let tag of tags){const b=tables[tag];dirs.push(...[...tag].map(c=>c.charCodeAt(0)),...pack32(sum(b)),...pack32(cursor),...pack32(b.length));if(tag==="head")headOffset=cursor;const arr=pad(Array.from(b));body.push(...arr);cursor+=arr.length}
  const output=Uint8Array.from([...pack32(0x10000),...pack16(count),...pack16(power*16),...pack16(Math.log2(power)),...pack16(count*16-power*16),...dirs,...body]);
  view(output).setUint32(headOffset+8,(0xb1b0afba-sum(output))>>>0);if(sum(output)!==0xb1b0afba)throw Error("Invalid checksum");
  const a=Object.fromEntries(metrics.map(m=>[String.fromCharCode(m.cp),m.adv])),width=(s,size)=>[...s].reduce((n,c)=>n+Math.ceil(a[c]*size/1000),0);
  const digits="0123456789",months="JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split(" "),days="MON TUE WED THU FRI SAT SUN".split(" ");
  const timeMax=Math.max(...[...digits].map(c=>width(c,122))),yearMax=Math.max(...[...digits].map(c=>width(c,64))),monthMax=Math.max(...months.map(s=>width(s,50))),weekdayMax=Math.max(...days.map(s=>width(s,50))),dayMax=Math.max(...Array.from({length:31},(_,i)=>width(String(i+1),50))),eraMax=Math.max(...[..."RHST"].flatMap(e=>Array.from({length:99},(_,i)=>width(e+(i+1),64))));
  // Conservatively account for pixel-bound rounding in Pebble's 1bpp glyph cache.
  const cacheChecks=[122,64,50].map(size=>{
    const subset=metrics.filter(m=>m.cp===0||(size===122?m.cp>=48&&m.cp<=57:m.cp>=48&&m.cp<=90));
    const sizes=subset.map(m=>({cp:m.cp,bytes:Math.ceil((Math.ceil((m.xmax-m.xmin)*size/1000)+2)*(Math.ceil((m.ymax-m.ymin)*size/1000)+2)/8)}));
    const worst=sizes.reduce((a,b)=>a.bytes>=b.bytes?a:b);
    if(worst.bytes>512)throw Error("Pebble glyph cache bound exceeded: "+JSON.stringify({size,...worst}));
    return {size,...worst,fallback:sizes.find(m=>m.cp===0).bytes};
  });
  if(timeMax>47||yearMax>25||monthMax+dayMax/2>94||weekdayMax+dayMax/2>94||eraMax>86)throw Error("Layout width check failed");
  return {output,summary:{cacheChecks,glyphs:codes.length,bytes:output.length,timeMax,yearMax,monthMax,weekdayMax,dayMax,eraMax,capHeight:122*0.72,oneWidth:(metrics.find(m=>m.cp===49).xmax-metrics.find(m=>m.cp===49).xmin)*122/1000}};
}
if(process.argv.length!==4)throw Error('Usage: node scripts/make-tall-font.cjs input.ttf output.ttf');
const source=fs.readFileSync(process.argv[2]);
const sha=crypto.createHash('sha1').update(`blob ${source.length}\0`).update(source).digest('hex');
if(sha!=='59dfddc539f9ebbaf5134c7b272970d88aba0ba9')throw Error('Unexpected upstream font SHA: '+sha);
const {output,summary}=makeFont(source);fs.writeFileSync(process.argv[3],output);console.log(summary);
