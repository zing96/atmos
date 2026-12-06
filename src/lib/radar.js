// NEXRAD-style simulated reflectivity engine. All data is illustrative.
const D2R = Math.PI / 180;
const STOPS = [[10,100,178,245],[15,4,200,200],[20,1,160,20],[25,0,200,0],[30,0,140,0],[35,255,255,0],[40,231,192,0],[45,255,144,0],[50,255,20,0],[55,214,0,0],[60,170,0,0],[65,255,0,255],[70,160,90,200]];
export function dbzRGB(v) {
 if(v<=STOPS[0][0]) return STOPS[0].slice(1);
 for(let i=1;i<STOPS.length;i++) if(v<=STOPS[i][0]) { const [v0,r0,g0,b0]=STOPS[i-1], [v1,r1,g1,b1]=STOPS[i], f=(v-v0)/(v1-v0); return [r0+(r1-r0)*f,g0+(g1-g0)*f,b0+(b1-b0)*f]; }
 return STOPS[STOPS.length-1].slice(1);
}
export function dbzLabel(z) { if(z<=0)return 'NO ECHO'; if(z<15)return 'LIGHT PRECIP'; if(z<30)return 'LIGHT TO MODERATE RAIN'; if(z<40)return 'HEAVY RAIN'; if(z<50)return 'INTENSE STORM CORE'; if(z<60)return 'SEVERE, HAIL LIKELY'; return 'EXTREME CORE'; }
export function zToRainRate(z) { if(z<=10)return 0; const Z=Math.pow(10,z/10), R=Math.pow(Z/300,1/1.4); return R/25.4; }
export function destPoint(lat,lng,bearingDeg,distKm) { const br=bearingDeg*D2R,d=distKm/6371,la1=lat*D2R,lo1=lng*D2R,la2=Math.asin(Math.sin(la1)*Math.cos(d)+Math.cos(la1)*Math.sin(d)*Math.cos(br)),lo2=lo1+Math.atan2(Math.sin(br)*Math.sin(d)*Math.cos(la1),Math.cos(d)-Math.sin(la1)*Math.sin(la2)); return {lat:la2/D2R,lng:((((lo2/D2R)+540)%360)-180)}; }
export function haversineKm(a,b) { const la1=a.lat*D2R,la2=b.lat*D2R,dla=(b.lat-a.lat)*D2R,dlo=(b.lng-a.lng)*D2R,h=Math.sin(dla/2)**2+Math.cos(la1)*Math.cos(la2)*Math.sin(dlo/2)**2; return 2*6371*Math.asin(Math.min(1,Math.sqrt(h))); }
function bearingDeg(a,b) { const la1=a.lat*D2R,la2=b.lat*D2R,dlo=(b.lng-a.lng)*D2R,y=Math.sin(dlo)*Math.cos(la2),x=Math.cos(la1)*Math.sin(la2)-Math.sin(la1)*Math.cos(la2)*Math.cos(dlo); return (Math.atan2(y,x)/D2R+360)%360; }
let _seed=7; const nseed=()=> (_seed+=1.618); const blob=(dx,dy,r,dbz)=>({dx,dy,r,dbz,seed:nseed()});
export function supercell({lat,lng,motionDir=55,speedKt=28,coreDbz=62,hook=true}) {
 const blobs=[blob(0,0,5.5,coreDbz),blob(2,3,10,Math.max(50,coreDbz-8)),blob(-1,4,15,46),blob(4,11,21,35),blob(9,20,29,26),blob(16,33,36,18),blob(6,16,24,30),blob(-7,-2,7,40)];
 if(hook) blobs.push(blob(-4.5,-6,3.8,Math.min(coreDbz-2,58))); return {lat,lng,motionDir,speedKt,blobs};
}
export function multicellCluster({lat,lng,motionDir=60,speedKt=22,coreDbz=52,count=3,spreadKm=42}) {
 const blobs=[]; for(let i=0;i<count;i++){const ang=(i/count)*Math.PI*2+.7,d=spreadKm*(.35+.4*((i*37)%10)/10),dx=Math.sin(ang)*d,dy=Math.cos(ang)*d,core=coreDbz-(i%3)*5; blobs.push(blob(dx,dy,5.5,core),blob(dx+3,dy+4,10,core-12),blob(dx-4,dy+9,16,30));} blobs.push(blob(0,6,spreadKm*.9,20)); return {lat,lng,motionDir,speedKt,blobs};
}
export function squallLine({lat,lng,axisDir=20,motionDir=75,speedKt=35,lengthKm=140,coreDbz=55}) {
 const n=Math.max(5,Math.round(lengthKm/20)),blobs=[],arad=axisDir*D2R,mrad=motionDir*D2R,ax=Math.sin(arad),ay=Math.cos(arad),mx=Math.sin(mrad),my=Math.cos(mrad);
 for(let i=0;i<n;i++){const s=(i/(n-1)-.5)*lengthKm,bow=Math.cos((i/(n-1)-.5)*Math.PI)*9,wob=Math.sin(i*2.7)*3,core=coreDbz-Math.abs(i/(n-1)-.5)*16+Math.sin(i*2.1)*4,bx=ax*s+mx*bow,by=ay*s+my*bow; blobs.push(blob(bx+ay*wob,by-ax*wob,9+(i%3)*2,core),blob(bx-mx*10,by-my*10,13,Math.max(30,core-14)),blob(bx-mx*20,by-my*20,17,22)); if(i>0){const ps=((i-.5)/(n-1)-.5)*lengthKm; blobs.push(blob(ax*ps+mx*bow*.9,ay*ps+my*bow*.9,10,core-8));}}
 return {lat,lng,motionDir,speedKt,blobs};
}
export function stratiformShield({lat,lng,motionDir=70,speedKt=15,rxKm=70,cores=2,baseDbz=24}) {
 const blobs=[blob(0,0,rxKm,baseDbz),blob(rxKm*.45,rxKm*.2,rxKm*.7,baseDbz+2),blob(-rxKm*.5,-rxKm*.15,rxKm*.6,baseDbz+1)];
 for(let i=0;i<cores;i++){const ang=i*2.4+.9;blobs.push(blob(Math.sin(ang)*rxKm*.4,Math.cos(ang)*rxKm*.35,9,baseDbz+14));} return {lat,lng,motionDir,speedKt,blobs};
}
export function cellBlobsAtTime(cell,tMin) { const dist=cell.speedKt*1.852*(tMin/60),c=destPoint(cell.lat,cell.lng,cell.motionDir,dist),cosLat=Math.cos(c.lat*D2R); return cell.blobs.map(b=>({lat:c.lat+b.dy/110.574,lng:c.lng+b.dx/(111.32*cosLat),r:b.r,dbz:b.dbz,seed:b.seed,cosLat})); }
export function allBlobsAtTime(cells,tMin) { const out=[]; for(const c of cells) out.push(...cellBlobsAtTime(c,tMin)); return out; }
export function fieldAt(blobs,lat,lng) { let v=0; for(let i=0;i<blobs.length;i++){const b=blobs[i],dx=(lng-b.lng)*111.32*b.cosLat,dy=(lat-b.lat)*110.574,q=(dx*dx+dy*dy)/(b.r*b.r); if(q>1.7)continue; let f=1-q;if(f<0)f=0;f=f*f;const n=.9+.2*Math.sin(dx*.16+b.seed)*Math.sin(dy*.19+b.seed*1.71),val=b.dbz*f*n;if(val>v)v=val;} if(v<10)return 0; return Math.min(75,Math.floor(v/5)*5); }
export function nearestCoreKm(blobs,lat,lng,minDbz=45) { let best=null; for(const b of blobs){if(b.dbz<minDbz)continue;const dx=(lng-b.lng)*111.32*b.cosLat,dy=(lat-b.lat)*110.574,d=Math.max(0,Math.hypot(dx,dy)-b.r*.6);if(best===null||d<best)best=d;}return best; }
export function routeLengthKm(path) { let d=0;for(let i=1;i<path.length;i++)d+=haversineKm({lat:path[i-1][0],lng:path[i-1][1]},{lat:path[i][0],lng:path[i][1]});return d; }
export function pointAlong(path,distKm) { if(distKm<0)return null;let acc=0;for(let i=1;i<path.length;i++){const a={lat:path[i-1][0],lng:path[i-1][1]},b={lat:path[i][0],lng:path[i][1]},seg=haversineKm(a,b);if(acc+seg>=distKm){const f=seg===0?0:(distKm-acc)/seg;return {lat:a.lat+(b.lat-a.lat)*f,lng:a.lng+(b.lng-a.lng)*f,bearing:bearingDeg(a,b)};}acc+=seg;}return null; }
export function sampleRoute(path,stepKm=2) { const len=routeLengthKm(path),pts=[];for(let d=0;d<=len;d+=stepKm){const p=pointAlong(path,d);if(p)pts.push({...p,d});}return pts; }
export function pointInPolygon(lat,lng,poly) { let inside=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const xi=poly[i][1],yi=poly[i][0],xj=poly[j][1],yj=poly[j][0];if(yi>lat!==yj>lat&&lng<((xj-xi)*(lat-yi))/(yj-yi)+xi)inside=!inside;}return inside; }
export function computeDetour(path,posKm,dir,field,{aheadKm=45,stepKm=2,minDbz=30}={}) {
 const samples=[];for(let d=0;d<=aheadKm;d+=stepKm){const p=pointAlong(path,posKm+dir*d);if(!p)break;samples.push({d,...p,z:field(p.lat,p.lng)});}const hot=samples.filter(s=>s.z>=minDbz);if(!hot.length)return null;
 const zoneStart=Math.max(0,hot[0].d-4),zoneEnd=hot[hot.length-1].d+4,A=pointAlong(path,posKm+dir*zoneStart),B=pointAlong(path,posKm+dir*zoneEnd);if(!A||!B)return null;
 const axis=bearingDeg(A,B),mid={lat:(A.lat+B.lat)/2,lng:(A.lng+B.lng)/2},off0=(zoneEnd-zoneStart)/2+7,candidates=[];
 for(const b of [axis+90,axis-90])for(const off of [off0,off0+7,off0+14,off0+21]){const C=destPoint(mid.lat,mid.lng,b,off*1.5),pts=[];for(let i=0;i<=10;i++){const f=i/10;pts.push([(1-f)**2*A.lat+2*(1-f)*f*C.lat+f**2*B.lat,(1-f)**2*A.lng+2*(1-f)*f*C.lng+f**2*B.lng]);}const maxZ=pts.reduce((m,p)=>Math.max(m,field(p[0],p[1])),0),score=pts.reduce((acc,p)=>acc+field(p[0],p[1]),0);candidates.push({pts,maxZ,score});}
 candidates.sort((a,b)=>a.maxZ-b.maxZ||a.score-b.score);const best=candidates[0],before=[];for(let d=0;d<=zoneStart;d+=stepKm){const p=pointAlong(path,posKm+dir*d);if(p)before.push([p.lat,p.lng]);}
 const after=[];for(let d=zoneEnd;d<=zoneEnd+25;d+=stepKm){const p=pointAlong(path,posKm+dir*d);if(p)after.push([p.lat,p.lng]);}const full=[...before,...best.pts,...after],forward=[...best.pts.slice(1),...after],maxZ=forward.reduce((m,p)=>Math.max(m,field(p[0],p[1])),0);return {path:full,maxZ};
}
