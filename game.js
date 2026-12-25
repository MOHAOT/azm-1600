
'use strict';
const $=id=>document.getElementById(id),T=THREE,pi=Math.PI,clamp=(n,a,b)=>Math.max(a,Math.min(n,b)),mix=(a,b,t)=>a+(b-a)*t;
const scene=new T.Scene(),cam=new T.PerspectiveCamera(50,1,.08,560),renderer=createRenderer({canvas:$('world'),antialias:true,powerPreference:'high-performance'});
renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
const sun=new T.DirectionalLight(0xfff3d9,2.5),skyLight=new T.HemisphereLight(0xe0edff,0x787379,1.7);
scene.add(sun,skyLight);sun.position.set(-7,10,4);
function texture(w,h,draw){
 let el=document.createElement('canvas');el.width=w;el.height=h;draw(el.getContext('2d'),w,h);
 let tex=new T.CanvasTexture(el);tex.colorSpace=T.SRGBColorSpace;return tex
}
function add(parent,o,x=0,y=0,z=0){parent.add(o);o.position.set(x,y,z);return o}
const group=(p,...a)=>add(p,new T.Group(),...a),flat=color=>new T.MeshBasicMaterial({color}),mat=(color,metalness=.1,roughness=.48)=>new T.MeshStandardMaterial({color,metalness,roughness});
const cube=new T.BoxGeometry(),plane=new T.PlaneGeometry(),orb=new T.SphereGeometry(1,24,14);
function mesh(p,g,m,...a){return add(p,new T.Mesh(g,m),...a)}
function box(p,m,x,y,z,w,h,d,g=cube){let o=mesh(p,g,m,x,y,z);o.scale.set(w,h,d);return o}
function floor(p,m,x,y,z,w,d){let o=box(p,m,x,y,z,w,d,1,plane);o.rotation.x=-pi/2;return o}
function rod(p,m,a,b,r){
 let v=new T.Vector3(...a),u=new T.Vector3(...b),c=v.clone().lerp(u,.5),o=mesh(p,new T.CylinderGeometry(r,r,u.distanceTo(v),10),m,...c.toArray());
 o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),u.sub(v).normalize());return o
}
const shadow=texture(128,128,c=>{let g=c.createRadialGradient(64,64,12,64,64,64);g.addColorStop(0,'#000f');g.addColorStop(.65,'#000b');g.addColorStop(1,'#0000');c.fillStyle=g;c.fillRect(0,0,128,128)});
function decal(map,opacity=1){return new T.MeshBasicMaterial({map,transparent:true,opacity,depthWrite:false})}
const black=mat(0x11141b,.35),rubber=mat(0x121317,0,.9),silver=mat(0xc4d0db,.86,.21),glass=mat(0x172538,.66,.105),led=flat(0xe0faff),red=flat(0xff2439);
const specs=[["بي إم M3 E30", "#bf211b", 1860, 600, 4.1, 0.32, 4.36, 1.93, 1.44, 1.59],
 ["تسلا ٣ • ٢٠١٨", "#e1e6ec", 1720, 560, 3.9, 0.25, 4.69, 1.95, 1.69, 1.47],
 ["بي إم M4", "#bfccdf", 1640, 655, 3.7, 0.23, 4.81, 1.92, 1.34, 1.48],
 ["أفينتادور", "#fe730e", 1350, 575, 3.52, 0.14, 4.78, 2.06, 1.17, 1.41],
 ["سايبرتراك", "#a6b2bb", 1920, 695, 4.15, 0.31, 5.68, 2.02, 1.82, 1.59],
 ["تسلا هايلاند", "#234777", 2010, 710, 4.16, 0.32, 4.72, 1.97, 1.93, 1.48],
 ["بورشه 911", "#fac43e", 1460, 547, 3.83, 0.2, 4.49, 1.88, 1.36, 1.36],
 ["هوراكان EVO", "#55ae32", 1390, 526, 3.77, 0.18, 4.52, 1.85, 1.29, 1.34],
 ["فيراري 488", "#990828", 1320, 581, 3.6, 0.13, 4.78, 2.05, 1.22, 1.41],
 ["فيراري F40", "#cf1917", 1250, 440, 4.07, 0.29, 4.36, 1.77, 1.37, 1.29],
 ["كونسبت GT", "#147988", 1770, 622, 3.85, 0.24, 4.47, 1.95, 1.45, 1.53],
 ["مكلارين F1", "#ff970f", 1430, 531, 3.62, 0.21, 4.29, 1.95, 1.19, 1.33]];

const ratings=[[11.4,.487,309],[10.6,.542,288],[11.25,.417,340],[12.4,.339,347],[11.53,.564,292],[11.1,.596,289],[11.85,.401,323],[12,.388,324],[12.54,.373,341],[11.92,.41,294],[11.15,.431,331],[11.7,.36,333]];

// Combine rigid pieces once, keeping wheel hubs and suspension independent.
function batch(root){
 root.updateMatrixWorld(true);
 let pools=new Map(),inv=root.matrixWorld.clone().invert();
 root.traverse(o=>{
 if(!o.isMesh||o.material.transparent)return;
 let list=pools.get(o.material)||[];list.push(o);pools.set(o.material,list)
 });
 for(let [material,parts] of pools){
 if(parts.length<2)continue;
 let dest=new T.BufferGeometry(),attrs={position:[],normal:[],uv:[]},indices=[],count=0;
 for(let obj of parts){
 let g=obj.geometry.clone().applyMatrix4(new T.Matrix4().multiplyMatrices(inv,obj.matrixWorld));
 for(let key in attrs){
 let attr=g.getAttribute(key);
 if(attr)attrs[key].push(...attr.array);
 else attrs[key].push(...new Array(g.attributes.position.count*2).fill(0))
 }
 for(let i=0;i<(g.index?.count||g.attributes.position.count);i++)indices.push(count+(g.index?g.index.getX(i):i));
 count+=g.attributes.position.count;obj.removeFromParent();g.dispose()
 }
 for(let key in attrs)dest.setAttribute(key,new T.Float32BufferAttribute(attrs[key],key==='uv'?2:3));
 dest.setIndex(indices);mesh(root,dest,material)
 }
}

// Independent vehicle bodies and wheels, loaded on selection.
const pool=new Map();
function shell(id,isBot=false){
 const root=group(scene),body=group(root),flames=group(root),L=specs[id][6]/2;
 const coreMat=new T.MeshBasicMaterial({color:0xe8fbff,transparent:true,opacity:.92,blending:T.AdditiveBlending,depthWrite:false});
 const haloMat=new T.MeshBasicMaterial({color:0x32b8ff,transparent:true,opacity:.48,blending:T.AdditiveBlending,depthWrite:false});
 for(let s of [-1,1]){
  box(flames,haloMat,s*.61,.25,L+.26,.11,.09,.68,orb);
  box(flames,coreMat,s*.61,.25,L+.18,.055,.046,.38,orb)
 }
 flames.visible=false;
 floor(root,decal(shadow),0,.012,0,3.84,L*2.93);floor(root,decal(shadow),0,.016,0,2.74,L*2.56);
 return {id,root,body,wheels:[],tail:flat(0xff2334),flames,R:[.36,.409,.36,.347,.385,.395,.354,.352,.351,.338,.365,.355][id],isBot}
}
function extractGLB(buffer,id){
 let view=new DataView(buffer);
 if(view.getUint32(0,true)!==0x46546c67)throw Error('Invalid model');
 let n=view.getUint32(12,true),g=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,n)));
 function bytes(index){let v=g.bufferViews[index];return new Uint8Array(buffer,28+n+(v.byteOffset||0),v.byteLength)}
 function attr(index,size){
 let a=g.accessors[index],b=bytes(a.bufferView),type=({5126:Float32Array,5125:Uint32Array,5123:Uint16Array})[a.componentType];
 return new T.BufferAttribute(new type(buffer,b.byteOffset+(a.byteOffset||0),size*a.count),size)
 }
 let prim=g.meshes[0].primitives[0],a=prim.attributes,geo=new T.BufferGeometry();
 geo.setAttribute('position',attr(a.POSITION,3));geo.setAttribute('normal',attr(a.NORMAL,3));
 geo.setAttribute('uv',attr(a.TEXCOORD_0,2));geo.setIndex(attr(prim.indices,1));
 geo.computeBoundingBox();let bounds=geo.boundingBox,mid=bounds.getCenter(new T.Vector3()),size=bounds.getSize(new T.Vector3());
 let [,,,,,,len,width,height]=typeof id==='string'?[0,0,0,0,0,0,1,1,1]:specs[id];
 geo.translate(-mid.x,-bounds.min.y,-mid.z);geo.scale(-width/size.x,height/size.y,-len/size.z);geo.computeBoundingBox();
 return {geo,bytes,g}
}
async function fetchModel(id){
 let req=await fetch('media/'+(id)+'.glb');
 if(!req.ok)throw Error('Model unavailable');
 let {geo,bytes,g}=extractGLB(await req.arrayBuffer(),id);
 let maps=await Promise.all(g.images.map(async image=>{
 let url=URL.createObjectURL(new Blob([bytes(image.bufferView)],{type:image.mimeType}));
 try{let t=await new T.TextureLoader().loadAsync(url);t.flipY=false;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());return t}finally{URL.revokeObjectURL(url)}
 }));
 let [diffuse,orm,normal]=maps;diffuse.colorSpace=T.SRGBColorSpace;
 return {geo,maps,diffuse,orm,normal}
}
// Shared binary fetch for track tiles and vehicle packages.
async function downloadGeometry(file){
 const res=await fetch('media/'+file+'.bin');
 if(!res.ok)throw Error(file);return res.arrayBuffer()
}
// The transmission uses the saved game's effective rolling radius. Rendered axles
// use the actual tread radius of each mesh, including staggered wheel sizes.
const driveRadius=[.348,.398,.37,.362,.416,.433,.35,.342,.378,.332,.36,.354];
function retireCar(m){
 for(const root of m.parts){
  root.traverse(o=>{if(o.isMesh)o.geometry.dispose()});
  root.removeFromParent()
 }
 for(const mat of m.finishes){lacquer.delete(mat);mat.dispose()}
 for(const tex of m.maps){tex.dispose();tex.image?.close?.()}
 m.parts=null;m.wheels=[];m.lamps=[];m.maps=[];m.finishes=[];m.surface=null;
 pool.delete(m)
}
async function unpackVehicle(data){
 if(new Uint8Array(data)[0]!==31)return data;
 const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'));
 return new Response(stream).arrayBuffer()
}
async function readFinish(blob,small){
 let tex;
 try{
  const image=await createImageBitmap(blob,{premultiplyAlpha:'none',colorSpaceConversion:'none'});
  if(small&&Math.max(image.width,image.height)>512){
   const f=512/Math.max(image.width,image.height);
   const lighter=await createImageBitmap(image,{resizeWidth:Math.max(1,Math.round(image.width*f)),resizeHeight:Math.max(1,Math.round(image.height*f)),resizeQuality:'high',premultiplyAlpha:'none'});
   image.close();tex=new T.Texture(lighter)
  }else tex=new T.Texture(image)
 }catch{
  const url=URL.createObjectURL(blob);
  try{tex=await new T.TextureLoader().loadAsync(url)}finally{URL.revokeObjectURL(url)}
 }
 tex.flipY=false;tex.wrapS=tex.wrapT=T.RepeatWrapping;
 tex.anisotropy=Math.min(small?2:8,renderer.capabilities.getMaxAnisotropy());
 tex.needsUpdate=true;return tex
}
function makeFinish(q,m,maps){
 const glossy=q.paint||q.glass,steel=m.id===4&&q.paint;
 const mat=glossy?new T.MeshPhysicalMaterial():new T.MeshStandardMaterial();
 mat.color.fromArray(q.color);
 mat.metalness=q.paint?(steel?.83:.55):q.glass?.29:q.metal;
 mat.roughness=q.paint?(steel?.34:.28):q.glass?.094:clamp(q.rough,.18,1);
 if(glossy){
  mat.clearcoat=steel?.24:.82;mat.clearcoatRoughness=q.glass?.062:.22;
  mat.envMapIntensity=.88;
  if(q.paint){m.surface=mat;if(m===rival)mat.color.set(0x2975bd)}
 }
 mat.map=maps[q.tex]||null;mat.normalMap=maps[q.normal]||null;
 if(mat.normalMap)mat.normalScale.set(q.paint?.18:.7,q.paint?-.18:-.7);
 if(q.mr>=0){
  mat.metalnessMap=mat.roughnessMap=maps[q.mr];
  if(!glossy){mat.metalness=q.metal;mat.roughness=Math.max(.35,q.rough)}
 }
 mat.emissive.fromArray(q.em);mat.emissiveMap=maps[q.light]||null;
 mat.emissiveIntensity=.8;
 if(q.brake){
  if(!mat.emissiveMap&&mat.map)mat.emissiveMap=mat.map;
  mat.emissive.setRGB(1,.009,.004);
  mat.emissiveIntensity=.36;m.lamps.push(mat)
 }
 mat.side=(q.alpha<1||q.mask||q.glass)?T.DoubleSide:T.FrontSide;mat.opacity=q.alpha;mat.transparent=q.alpha<1;
 mat.forceSinglePass=true;mat.depthWrite=!mat.transparent;
 mat.alphaTest=q.mask?.45:0;
 mat.userData.opacity=mat.opacity;
 if(glossy||mat.metalness>.55)lacquer.add(mat);
 if(m===rival)rivalMaterials.set(mat,mat);
 return mat
}
function readPiece(raw,start,g){
 const n=g.v[1]/16,src=new Int16Array(raw,start+g.v[0],n*8);
 const pos=new Float32Array(n*3),norm=new Float32Array(n*3),uv=new Float32Array(n*2);
 for(let i=0;i<n;i++){
  for(let k=0;k<3;k++)pos[3*i+k]=src[8*i+k]/9300;
  let nx=src[8*i+3]/32000,ny=src[8*i+4]/32000,nz=src[8*i+5]/32000;
  const nl=Math.hypot(nx,ny,nz);
  if(nl>1e-5){nx/=nl;ny/=nl;nz/=nl}
  norm[3*i]=nx;norm[3*i+1]=ny;norm[3*i+2]=nz;
  uv[2*i]=src[8*i+6]*g.uv/32000;uv[2*i+1]=src[8*i+7]*g.uv/32000
 }
 const meshData=new T.BufferGeometry();
 meshData.setAttribute('position',new T.BufferAttribute(pos,3));
 meshData.setAttribute('normal',new T.BufferAttribute(norm,3));
 meshData.setAttribute('uv',new T.BufferAttribute(uv,2));
 const Type=n>65535?Uint32Array:Uint16Array;
 const index=new Type(raw,start+g.t[0],g.t[1]/Type.BYTES_PER_ELEMENT);
 meshData.setIndex(new T.BufferAttribute(index.slice(),1));
 if(!norm.some(v=>v!==0))meshData.computeVertexNormals();
 meshData.computeBoundingSphere();return meshData
}
async function loadCar(m){
 if(m.parts){pool.delete(m);pool.set(m,true);return}
 if(m.loading)return m.loading;
 m.loading=(async()=>{
  const raw=await unpackVehicle(await downloadGeometry('fleet8-'+m.id));
  const len=new DataView(raw).getUint32(0,true),start=4+((len+3)&~3);
  const meta=JSON.parse(new TextDecoder().decode(new Uint8Array(raw,4,len)));
  if(!m.isBot&&fleet[carId]!==m)return;
  const maps={},materials={},colors=new Set(),small=m.isBot||preset===1;
  for(const q of Object.values(meta.mats)){colors.add(q.tex);colors.add(q.light)}
  const entries=Object.entries(meta.tex);
  try{
   // Limit concurrent image decodes when swiping through a full garage.
   for(let i=0;i<entries.length;i+=5){
    const batch=await Promise.allSettled(entries.slice(i,i+5).map(async([key,[off,size]])=>{
     const blob=new Blob([new Uint8Array(raw,start+off,size)],{type:'image/webp'});
     const tex=await readFinish(blob,small);
     if(colors.has(+key))tex.colorSpace=T.SRGBColorSpace;
     maps[key]=tex
    }));
    const fail=batch.find(r=>r.status==='rejected');if(fail)throw fail.reason;
    if(!m.isBot&&fleet[carId]!==m)return
   }
   m.maps=Object.values(maps)
  }finally{
   if(!m.maps?.length)for(const tex of Object.values(maps)){tex.dispose();tex.image?.close?.()}
  }
  const car=group(m.body);m.R=driveRadius[m.id];m.lamps=[];
  for(const offset of [0,2]){
   const z=meta.axes[offset],r=meta.axes[offset+1],axle=group(m.body,0,r,z);
   axle.userData.radius=r;m.wheels.push(axle)
  }
  for(const [k,q] of Object.entries(meta.mats))materials[k]=makeFinish(q,m,maps);
  m.finishes=Object.values(materials);
  for(const g of meta.chunks){
   const q=meta.mats[g.k],geo=readPiece(raw,start,g);
   const obj=mesh(g.w?m.wheels[g.w-1]:car,geo,materials[g.k]);
   obj.castShadow=!!(q.paint||q.glass||g.w||geo.index.count>8500);
   obj.receiveShadow=q.paint||q.glass||!!g.w;
   obj.matrixAutoUpdate=false
  }
  m.parts=[car,...m.wheels];if(!m.remote)pool.set(m,true);probeKey='';dirty=shadowDue=true;
  for(const other of pool.keys()){
   if(pool.size<=3)break;
   if(other!==fleet[carId]&&!other.isBot)retireCar(other)
  }
 })().finally(()=>m.loading=null);
 return m.loading
}

let ready=false;
function prepareCar(){
 let selected=fleet[carId];if(selected.parts&&rival.parts){ready=true;$('start').disabled=false;$('carState').textContent='';return}ready=false;$('start').disabled=true;
 $('carState').textContent='جاري تجهيز السيارة…';
 Promise.all([loadCar(selected),loadCar(rival)]).then(()=>{
 if(selected!==fleet[carId])return;
 if(!selected.parts){prepareCar();return}
 ready=true;$('start').disabled=false;$('carState').textContent=''
 }).catch(err=>{
 if(selected!==fleet[carId])return;
 $('carState').textContent='تعذّر تحميل المجسم • اضغط لإعادة المحاولة';console.warn(err)
 })
}
$('carState').onclick=prepareCar;

let carId=2,level=1,mapId=0,mode='menu',angle=.84,drag=null,quality=1.5,preset=0,endless=false,finish=1600,leg=0,wins=0,firstMap=0,legStart=0,session=0;
const fleet=specs.map((_,i)=>shell(i)),rival=shell(6,true),garage=group(scene),course=group(scene);
// Fade the opponent when both cars share the same stretch of lane.
const rivalMaterials=new Map();
rival.root.traverse(o=>{
 if(!o.isMesh||o.material.transparent)return;
 let original=o.material;
 if(!rivalMaterials.has(original))rivalMaterials.set(original,original.clone());
 o.material=rivalMaterials.get(original);
 if(original===rival.tail)rival.tail=o.material
});
let ghost=false;
function separation(){
 let overlap=Math.abs(botDelta())<4.85&&Math.abs(bot.x-player.x)<1.95;
 if(overlap===ghost)return;
 ghost=overlap;
 for(let m of rivalMaterials.values()){
 const base=m.userData.opacity??1;
 m.transparent=ghost||base<1;m.opacity=ghost?.14*base:base;m.depthWrite=!m.transparent;m.needsUpdate=true
 }
}
const env=texture(1024,512,c=>{
 let g=c.createLinearGradient(0,0,0,512);
 ['#415a89','#c0daf8','#ffffff','#242c39','#4e5154','#101018'].forEach((v,i)=>g.addColorStop([0,.31,.475,.48,.55,1][i],v));
 c.fillStyle=g;c.fillRect(0,0,1024,512);
 for(let j=0;j<4;j++){
  const x=256*j;c.fillStyle='#233043';c.fillRect(x,72,256,150);
  c.fillStyle='#f6faff';c.fillRect(x+32,88,190,36);c.fillRect(x+36,135,183,8);
  c.fillStyle='#0a101b';c.fillRect(x+6,172,244,68);
  c.fillStyle=j%2?'#c6e2ff':'#fff5e7';c.fillRect(x+6,198,244,9);c.fillRect(x+19,166,9,62)
 }
});
env.mapping=T.EquirectangularReflectionMapping;scene.environment=env;
const backdrop=new T.Color(0x0a101a);
// The showroom consists exclusively of meshes, including the illuminated coves.
const pad=mat(0x272f3a,.46,.305),bay=group(garage);
const tile=mat(0x101722,.38,.56),recess=mat(0x070b12,.49,.47),frost=flat(0xc0e4ff),copper=flat(0xff712c),brushed=mat(0x626c7a,.8,.29);
function hoop(r,y,w,m){
 mesh(bay,new T.RingGeometry(r,r+w,128),m,0,y,0).rotation.x=-pi/2
}
floor(bay,tile,0,-.086,0,45,45);
mesh(bay,new T.CylinderGeometry(3.79,3.81,.081,128),pad,0,-.043,0);
for(let [r,w,m] of [[3.51,.013,brushed],[3.68,.028,copper],[3.73,.007,frost],[3.77,.02,brushed]])hoop(r,.002,w,m);
const studioWall=new T.MeshStandardMaterial({color:0x233140,roughness:.57,metalness:.2,side:T.DoubleSide});
mesh(bay,new T.CylinderGeometry(11.9,11.9,10,100,1,true),studioWall,0,4,0);
for(let i=0;i<48;i++){
 let p=group(bay);p.rotation.y=i*pi/24;
 box(p,recess,0,2.8,-10.67,1.39,5.85,.13);
 box(p,tile,0,2.44,-10.54,1.354,4.81,.093);
 box(p,brushed,0,.122,-10.43,1.38,.213,.099);
 box(p,i%6?frost:copper,0,.271,-10.37,1.355,.025,.023);
 box(p,recess,0,.018,-4.38,.019,.018,1.13);
 if(i%4===0){
 let a=group(p,0,2.68,-9.55);a.rotation.x=-.28;
 box(a,brushed,0,0,0,.39,5.78,.178);
 box(a,recess,0,0,.102,.33,5.65,.138);
 for(let s of [-1,1])box(a,i%8?frost:copper,s*.102,.01,.179,.047,5.38,.026)
 }
}
for(let s of [-1,1]){
 for(let j=-6;j<=6;j++)box(bay,brushed,s*5.48,-.056,j*1.21,1.43,.055,1.18);
 for(let j=-2;j<=2;j++){
 box(bay,recess,s*2.97,4.33,j*1.82,1.52,.202,1.7);
 box(bay,frost,s*2.97,4.205,j*1.82,1.38,.05,1.56)
 }
}
batch(bay);

const themes=[
 ['#186ad1','#8cd7ff','#ffedca','#ffebc4','#b88450'],
 ['#040b17','#122742','#253d57','#bfd8ff','#283242'],
 ['#473984','#ef7670','#ffcb82','#ffb074','#b56744']
];
function sky(i){
 let [a,b,c]=themes[i];
 return texture(i===1?1024:32,512,ctx=>{
 let g=ctx.createLinearGradient(0,0,0,512);g.addColorStop(0,a);g.addColorStop(.32,b);g.addColorStop(.506,c);g.addColorStop(1,c);ctx.fillStyle=g;ctx.fillRect(0,0,i===1?1024:32,512);
 if(i===1){
 const aura=ctx.createRadialGradient(583,183,0,583,183,265);
 aura.addColorStop(0,'#7ce8ff66');aura.addColorStop(.38,'#4f6dff36');aura.addColorStop(1,'#001a4400');
 ctx.fillStyle=aura;ctx.fillRect(0,0,1024,512);
 ctx.fillStyle='#dceeffaa';
 for(let s=0;s<75;s++){
  const sx=(s*137.5)%1024,sy=((s*73.1)%170)+8;
  ctx.fillRect(sx,sy,(s%3===0?2:1),(s%3===0?2:1))
 }
 for(let j=0;j<108;j++){
  const x=j*9.5,w=7+12*Math.abs(Math.sin(j*3.1)),height=18+66*Math.pow(Math.sin(j*4.3),6);
  ctx.fillStyle=j%3===0?'#152942':j%2?'#1a314e':'#132238';ctx.fillRect(x,252-height,w,height);
  ctx.fillStyle=j%4===0?'#59e6ff55':'#ffb47044';
  for(let k=4;k<height-6;k+=5)if((j+k)%2)ctx.fillRect(x+2,250-k,Math.max(2,w*.52),1.2)
 }
 }
 })
}
const skies=themes.map((_,i)=>sky(i));
const asphalt=texture(512,1024,(c,w,h)=>{
 c.fillStyle='#454851';c.fillRect(0,0,w,h);

 for(let i=0;i<3;i++)for(let x of [54,111]){c.fillStyle='#00000015';c.fillRect(i*171+x-14,0,28,h)}
});
asphalt.wrapT=T.RepeatWrapping;asphalt.repeat.y=271;asphalt.anisotropy=4;
const road=mat(0xeeeeee,.04,.84);road.map=asphalt;floor(course,road,0,0,-2500,14,5420);
const terrain=mat(0xe9b770,0,1);floor(course,terrain,0,-.19,-2500,950,5420);
const stripes=flat(0xfaf4df),gold=flat(0xffbf28),steel=mat(0x97a1ab),neon=flat(0x46efff),pink=flat(0xff318d);
for(let s of [-1,1]){
 box(course,gold,6.24*s,.012,-2500,.138,.009,5420);
 box(course,steel,6.96*s,.55,-2500,.135,.285,5420);
}
function instances(p,g,m,rows){
 if(rows.length>85||(rows.length>2&&Math.abs(rows[0][2]-rows.at(-1)[2])>120)){
 let chunks=new Map();for(let r of rows){let key=Math.floor(r[2]/100);if(!chunks.has(key))chunks.set(key,[]);chunks.get(key).push(r)}
 for(let chunk of chunks.values())for(let i=0;i<chunk.length;i+=85)instances(p,g,m,chunk.slice(i,i+85));return
 }
 let obj=new T.InstancedMesh(g,m,rows.length),tmp=new T.Object3D();
 rows.forEach(([x,y,z,w,h,d,ry=0,rz=0,rx=0],i)=>{
 tmp.position.set(x,y,z);tmp.scale.set(w,h,d);tmp.rotation.set(rx,ry,rz);tmp.updateMatrix();obj.setMatrixAt(i,tmp.matrix)
 });p.add(obj);return obj
}
const dashes=[],posts=[];
for(let i=-10;i<271*2;i++)for(let s of [-1,1]){
 dashes.push([s*2,.01,-10*i,.145,.012,5.7]);posts.push([s*6.96,.36,-10*i,.16,.72,.17])
}
instances(course,cube,stripes,dashes);instances(course,cube,steel,posts);
// Continuous sandstone escarpment. Vertex colours bake cavity shading into the strata.
// Each strip has aligned endpoints so density can change independently with distance.
function escarpment(z0,side,steps){
 const xyz=[],uv=[],idx=[],colors=[];
 const edges=[0,1.9,2.3,3.3,3.8,5.9,6.15,6.7,7.9,9.7,12.2,16.3,23,36];
 const rise=[-.6,.06,.17,.28,.34,.54,.59,.64,.79,.95,1,.98,.93,.72];
 const bands=[.44,.58,.91,.76,.58,.93,.55,.69,.88,.98,1,.88,.8,.71];
 let n=edges.length;
 for(let j=0;j<=steps;j++){
 let z=z0+100*j/steps;
 let phase=z+side*319;
 const wave=(scale,shift=0)=>Math.sin(phase/scale+shift);
 let gorge=clamp(.41+.42*wave(103)+.31*wave(48,1.4),0,1);
 let up=(.46+.34*wave(51)+.18*wave(12)+.05*wave(3.07))*19+19;
 let x0=13+16*(1-gorge)+3*wave(21)+1.1*wave(7.31);
 let big=up*(.23+.95*gorge),ledge=wave(4.63)*.71+.47*wave(2.06);
 for(let k=0;k<n;k++){
 let h=rise[k]*big+(k>0?.35*wave(12,k*.19)+.16*wave(4,k*.47):0);
 let x=side*(x0+edges[k]+ledge*(.39+.08*k)+.46*wave(3.83,k*.71));
 xyz.push(x,h,-z);
 uv.push(z/34,(h+edges[k]*.38)/18);
 let ao=bands[k]*(.88+.08*wave(11)+.09*wave(2.2,k*.44))*(side<0?.87:1);
 ao*=1-.24*Math.pow(Math.max(0,wave(5.9,k*.18)),6);
 colors.push(ao,(.83+.079*wave(38))*ao,(.68+.109*wave(38))*ao);
 if(j&&k){let a=j*n+k;idx.push(a-n-1,a-n,a,a,a-1,a-n-1)}
 }
 }
 let g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(idx);g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();return g
}
const cliffs=mat(0xffd7b7,.015,.94);cliffs.side=T.DoubleSide;cliffs.vertexColors=true;
function valley(){
 for(let s of [-1,1])for(let j=-1;j<53;j++){
 let a=escarpment(j*100,s,54),b=escarpment(j*100,s,9);
 let o=mesh(zones[0],a,cliffs);o.userData.lod=[a,b];o.receiveShadow=true
 }
}
// One shared atlas for curtain walls, retail interiors and backlit signage.
function cityAtlas(c){
 let seed=24761;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const rect=(color,x,y,w,h)=>{c.fillStyle=color;c.fillRect(x,y,w,h)};
 rect('#091523',0,0,2048,2048);
 for(let j=0;j<64;j++){
 let y=j*32,warm=rand()<.46,occ=rand()*.6,lit=false;
 rect(j%9?'#1c2b40':'#3d5262',0,y,1024,2);
 for(let i=0;i<32;i++){
 let x=i*32;
 if(rand()<.51)lit=rand()<occ;
 let base=lit?(warm?'#bb8557':'#8ca4bb'):['#0c1a2a','#182b41','#1b3048','#142238'][i%4];
 rect(base,x+1,y+4,30,24);
 rect(lit?(warm?'#ffe3ab':'#e7f9ff'):'#213955',x+2,y+5,28,lit?5:1);
 rect('#01112255',x+1,y+13,30,14);
 if(lit){
 rect('#101823aa',x+6,y+23,18,5);rect('#0b1932aa',x+12,y+17,7,6);
 if(rand()<.4)for(let k=0;k<6;k++)rect('#22263577',x+1,y+6+k*3,29,1)
 }
 rect('#111a27',x+15,y+4,1,25);
 rect('#a2dfff29',x+1,y+4,2,23)
 }
 }
 const logos=['رِواق','قهوة المساء','طيف','فندق مدار','الواجهة','محطة عزم','نادي السرعة','سوق النخيل'];
 const colors=['#ffd6a2','#ff9650','#63eaff','#ffe7ae','#8cbeff','#ff5442','#67ffeb','#ffe09c'];
 for(let i=0;i<8;i++){
 let y=i*240,accent=colors[i];
 let grad=c.createLinearGradient(0,y,0,y+240);
 grad.addColorStop(0,'#050b18');grad.addColorStop(.44,'#121728');grad.addColorStop(.47,accent);grad.addColorStop(.62,'#453c40');grad.addColorStop(1,'#0c1520');
 rect(grad,1024,y,1024,240);
 for(let k=0;k<12;k++){
 let x=1024+k*85;
 rect('#12191d',x,y+103,6,137);rect(accent,x+14,y+121,54,3);
 for(let l=0;l<5;l++)rect('#171924aa',x+8+l*15,y+150+rand()*27,12,50);
 rect('#02081799',x+7,y+199,76,21);rect('#8ac5ff38',x+10,y+104,9,129)
 }
 c.save();c.textAlign='center';c.direction='rtl';c.font='bold 65px Arial';c.fillStyle=accent;
 c.shadowColor=accent;c.shadowBlur=13;c.fillText(logos[i],1536,y+77);c.restore();
 for(let k of [1052,1796])rect(accent,k,y+48,210,3);
 }
 rect('#fff',1040,1940,976,100)
}
const skylineMaterial=new T.MeshBasicMaterial({map:texture(2048,2048,cityAtlas),vertexColors:true,side:T.DoubleSide});
skylineMaterial.map.anisotropy=4;
// Futuristic Neon Metropolis 2.0: multi-tier glass towers, illuminated avenues, skybridges, and neon arches.
const monorails=[];
function metropolis(parent){
 let seed=1600;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const solid=[.66,.02,.77,.04],tint=new T.Color();
 const accents=[0x4beeff,0xff6b4a,0xa97dff,0xffc95c,0x4effc2];
 for(let cell=-1;cell<45;cell++){
 const P=[],C=[],U=[],I=[];
 function panel(a,b,c,d,col,uv=solid,shade=1){
 const n=P.length/3,[u,v,r,t]=uv;
 P.push(...a,...b,...c,...d);U.push(u,v,r,v,r,t,u,t);
 tint.setHex(col).multiplyScalar(shade);
 for(let k=0;k<4;k++)C.push(tint.r,tint.g,tint.b);
 I.push(n,n+1,n+2,n,n+2,n+3)
 }
 function tower(x,y,z,w,h,l,col,glass=false,ratio=1,sides=4){
 let pts=[];
 for(let i=0;i<sides;i++){
 let t=(i+.5)*2*pi/sides,f=sides===4?.7071:.5;
 let a=w*Math.cos(t)*f,b=l*Math.sin(t)*f;
 pts.push([[x+a,y,z+b],[x+a*ratio,y+h,z+b*ratio]])
 }
 for(let i=0;i<sides;i++){
 let [a,d]=pts[i],[b,c]=pts[(i+1)%sides];
 let u=random()*.17,v=random()*.21;
 let uv=glass?[u,v,u+Math.min(.32,Math.hypot(a[0]-b[0],a[2]-b[2])*.011),v+Math.min(.77,h*.006)]:solid;
 panel(a,b,c,d,col,uv,.64+.36*Math.cos(2*pi*i/sides+.42))
 }
 if(sides===4)panel(...pts.map(p=>p[1]),0x1a263b)
 }
 const section=((cell+45)%10),accent=accents[section%accents.length],accent2=accents[(section+2)%accents.length];
 for(let s of [-1,1]){
 const start=-cell*120;
 // Elevated illuminated sidewalk + curb neon strip
 tower(s*10.4,-.24,start-60,6.6,.52,120,0x313e54);
 tower(s*7.2,.05,start-60,.18,.12,120,accent);
 for(let k=0;k<5;k++){
 let z=start-12-24*k,i=(cell*5+k+240+(s>0?3:0))%8;
 let x=s*(20+random()*3.2),h=12+random()*18;
 // Street-level podium & storefront signage
 tower(x,0,z,14.5,h,21,0xd8ecff,true);
 let front=x-s*7.3;
 let top=1-(i*240+5)/2048;
 panel([front,.25,z-s*10.46],[front,.25,z+s*10.46],[front,6.1,z+s*10.46],[front,6.1,z-s*10.46],0xffffff,[.503,top-.112,.997,top]);
 tower(front,6.25,z,1.9,.32,21.4,0x2c3b54);
 tower(front-s*.96,6.18,z,.1,.11,21.2,accent);
 for(let j of [-1,1])tower(front,.12,z+j*10.35,.68,h,.54,0x394b64);
 if(i%2===0&&h>14)tower(front-s*.1,h*.65,z,.24,.16,21.2,accent2);
 // Mid-rise & stepped futuristic high-rises
 let tx=s*(38+random()*11),ty=34+random()*92;
 if(section===4||section===5)ty*=.62;
 let round=i===2||i===6,steps=i%3===0?2:1;
 for(let j=0;j<steps;j++){
 let size=21-j*3.6,base=ty*j/steps;
 tower(tx,base,z,size,ty/steps,21.5-j*3.4,i%2?0xc4e6ff:0xffe4c7,true,round?.86:.96,round?10:4);
 tower(tx,base+ty/steps,z,size+.35,.44,21.8-j*3.4,j%2?accent2:accent,false,1,round?10:4);
 }
 // Vertical light fin + rooftop crown & aviation beacon
 if(k%2===0)tower(tx-s*(9.5),2,z,.32,ty*.9,1.2,accent);
 tower(tx,ty,z,7,4,9,0x1e2c42);
 if(i%2===0){
 tower(tx,ty+4,z,.26,10,.26,0x6e8399);
 tower(tx,ty+14,z,.55,.55,.55,0xff384c)
 }
 // Distant background mega-towers
 if(k%2===1)tower(s*(68+random()*32),0,z,26,65+random()*110,24,0x8cb3df,true,.64,6)
 }
 }
 // Iconic twin-tower skybridges with animated monorail track
 if([2,8,14,20,26,32,38,43].includes(cell)){
 let z=-cell*120-60;
 for(let s of [-1,1]){
 tower(s*17.5,0,z,14,68,15,0xc2e6ff,true,.78);
 tower(s*10.6,0,z+7.6,.3,68,.28,accent);
 tower(s*10.6,0,z-7.6,.3,68,.28,accent2)
 }
 tower(0,55,z,34,7.5,11.5,0xfff0dd,true);
 tower(0,54.6,z,33,.4,12,accent);
 tower(0,62.6,z,44,.42,13.5,accent2);
 const train=box(parent,flat(accent),0,58.5,z,7,2.4,2.8);
 train.userData.baseZ=z;train.userData.phase=cell*1.1;monorails.push(train)
 }
 // Futuristic neon highway arches every 4 cells
 if(cell>=0&&cell%4===0){
 let z=-cell*120-36;
 for(let s of [-1,1]){
 tower(s*8.2,0,z,.65,10.5,.9,0x273549);
 tower(s*7.85,0,z,.22,10.2,.45,accent)
 }
 tower(0,10.4,z,16.8,.62,1.1,0x202d40);
 tower(0,10.08,z,15.6,.22,.5,accent2)
 }
 const g=new T.BufferGeometry();
 for(const [name,array,size] of [['position',P,3],['color',C,3],['uv',U,2]])g.setAttribute(name,new T.Float32BufferAttribute(array,size));
 g.setIndex(I);g.computeBoundingSphere();
 const o=mesh(parent,g,skylineMaterial);o.userData.city=true
 }
}
// Reflect only the merged street meshes. No second pass over vehicles,
// lights, heavy GLBs or shadows. Sampling in projected space follows steering.
const wetTarget=new T.WebGLRenderTarget(320,160);
const mirrored=new T.Scene();
mirrored.background=new T.Color(0x081426);
mirrored.fog=new T.Fog(0x16283d,38,170);
const mirrorPool=new Map();
let mirrorTick=0;
function refreshMirror(){
 let active=mode!=='menu'&&mapId===1&&preset!==1&&(preset||quality>=.95);
 atmos.wet.value=active?1:0;
 if(!active)return;
 if((++mirrorTick)&1)return;
 let w=preset>=3?448:256;
 if(w!==wetTarget.width)wetTarget.setSize(w,w/2);
 const pendingShadow=renderer.shadowMap.needsUpdate;
 renderer.shadowMap.needsUpdate=false;
 renderer.setRenderTarget(wetTarget);renderer.render(mirrored,cam);renderer.setRenderTarget(null);
 renderer.shadowMap.needsUpdate=pendingShadow
}
function showMirror(o){
 let copy=mirrorPool.get(o);
 if(!copy){
 copy=new T.Mesh(o.geometry,skylineMaterial);copy.scale.y=-1;copy.updateMatrix();copy.matrixAutoUpdate=false;
 mirrorPool.set(o,copy)
 }
 mirrored.add(copy)
}

const atmos={biome:{value:-1},travel:{value:0},wet:{value:0},roadReflection:{value:wetTarget.texture},architecture:{value:skylineMaterial.map}};
// Wet asphalt picks up the same coloured lamps as the central reservation.
// The shader uses road-space coordinates and its existing normal map.
function roadShader(sh){
 Object.assign(sh.uniforms,atmos);
 sh.vertexShader='varying vec4 wetClip;varying vec3 roadPoint;\n'+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
 roadPoint=(modelMatrix*vec4(transformed,1.)).xyz;wetClip=projectionMatrix*viewMatrix*vec4(roadPoint,1.);`);
 sh.fragmentShader='uniform float biome,wet;uniform sampler2D roadReflection;varying vec4 wetClip;varying vec3 roadPoint;\n'+sh.fragmentShader.replace('#include <opaque_fragment>',`
 float lx=abs(roadPoint.x);
 float wear=smoothstep(.67,.13,abs(abs(mod(roadPoint.x+2.,4.)-2.)-.8));
 float dist=length(vViewPosition);
 float roadAttenuation=1.-smoothstep(36.,140.,dist);
 float shoulder=smoothstep(5.9,6.98,lx);
 float joint=abs(mod(roadPoint.z+17.,34.)-17.);
 float seam=(1.-smoothstep(.008,.045,joint))*roadAttenuation;
 outgoingLight*=.96-.145*wear-.31*shoulder-.24*seam;
 if(biome<.5)outgoingLight+=vec3(.105,.060,.028)*shoulder*(.7+normal.x);
 if(biome>.5&&biome<1.5){
 vec3 reflected=roadPoint.x<0.?vec3(.28,.69,1.):vec3(1.,.45,.2);
 if(wet>.5){
 vec2 screen=wetClip.xy/wetClip.w*.5+.5;
 vec3 nWorld=inverseTransformDirection(normal,viewMatrix);
 vec2 ripple=nWorld.xz*vec2(.042,.045);
 vec3 reflection=texture2D(roadReflection,clamp(screen+ripple,.002,.998)).rgb;
 float pool=.32+.52*smoothstep(.08,.89,abs(nWorld.y));
 outgoingLight=mix(outgoingLight,reflection*1.26,clamp(roadAttenuation*pool*(.28+wear*.18),0.,.38));
 }
 float shimmer=clamp(.47+normal.x*2.8+normal.y*.67,.14,1.);
 float lightPool=1.-smoothstep(0.,10.,abs(mod(roadPoint.z+11.,22.)-11.));
 float line=1.-smoothstep(.0,1.6,abs(lx-5.63+normal.x*1.85));
 outgoingLight+=roadAttenuation*shimmer*(reflected*line*(.115+lightPool*.51)+vec3(.13,.145,.21)*lightPool);
 }else{
 float grazing=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),4.);
 outgoingLight+=vec3(.042,.036,.026)*grazing*roadAttenuation;
 }
 #include <opaque_fragment>`.replace('smoothstep(.67,.13,abs(abs(mod(roadPoint.x+2.,4.)-2.)-.8))','(1.-smoothstep(.13,.67,abs(abs(mod(roadPoint.x+2.,4.)-2.)-.8)))'))
}
road.onBeforeCompile=roadShader;
const glow=texture(128,128,c=>{
 let g=c.createRadialGradient(64,64,0,64,64,64);
 g.addColorStop(0,'#fff');g.addColorStop(.25,'#ffffff88');g.addColorStop(1,'#ffffff00');c.fillStyle=g;c.fillRect(0,0,128,128)
});
function sign(text,color='#14634f'){
 return new T.MeshBasicMaterial({map:texture(512,128,c=>{
 c.fillStyle=color;c.fillRect(0,0,512,128);c.strokeStyle='white';c.lineWidth=5;c.strokeRect(7,7,498,114);
 c.fillStyle='white';c.font='bold 61px Arial';c.textAlign='center';c.fillText(text,256,83)
 })})
}
const markers=group(course),arch=group(course);
for(let i=1;i<16;i++){
 box(markers,steel,8.5,1.7,-100*i,.12,3.4,.12);
 box(markers,sign((1600-100*i)+' م'),8.5,3.2,-100*i,3,.93,.16)
}
for(let s of [-1,1])box(arch,black,s*6.45,3,-1600,.33,6,.33);
const finishLabel=box(arch,sign('النهاية','#dd4019'),0,5.7,-1600,13.1,2,.45);
for(let j=0;j<24;j++)for(let k=0;k<2;k++)box(arch,(j+k)%2?black:stripes,j*.5-5.75,.025,-1600+k*.5,.5,.012,.5);
const stone=mat(0xffffff,0,1);

const dune=mat(0xffcd94);
let fallbackPalms;
const zones=[0,1,2].map(id=>{
 let p=group(course),rocks=[],sand=[],towers=[],lines=[],bars=[],lights=[],trees=[],leaves=[],bush=[],reflections=[];
 let rand=Math.random;
 for(let i=-4;i<248;i++)for(let s of [-1,1]){
 let z=-i*22,x=s*(17+rand()*22);
 if(id===0){
 for(let k=0;k<2;k++){
 let h=(10+rand()*32)*(.67+.59*Math.cos(i*.27));h=Math.max(h,3);
 rocks.push([s*(64+rand()*102),h*.22,z+rand()*24,14+rand()*35,h,18+rand()*21,rand()*pi]);
 sand.push([s*(23+rand()*25),-.45,z+rand()*18,13,1+rand()*4,22,rand()*.6]);
 bush.push([s*(9+rand()*9),-.05,z+rand()*22,rand()+.48,rand()*.65,.75,rand()*2])
 }
 if(i%17===0&&s===(i%2?1:-1)){box(p,steel,s*12,2.5,z,.24,5,.24);box(p,sign(i%2?'عــزم   ❮❮':'طريق الصحراء',i%2?'#ed501b':'#16283c'),s*12,5,z,7,2,.18).rotation.y=-s*.31}
 }else if(id===1){

 bars.push([s*7.45,3.8,z,.115,7.6,.115],[s*6.11,7.5,z,2.74,.13,.12]);
 lights.push([s*5.16,7.398,z,1.06,.12,.31]);

 }else{
 if(s>0)rocks.push([x+20,1,z,24,5+rand()*13,22,rand()]);
 if(s<0&&i%7!==1||rand()<.19)continue;let h=4+rand()*3,tx=s*(9+rand()*3);
 trees.push([tx,h/2,z,.196,h,.196,0,s*.09]);
 for(let j=0;j<9;j++){
 let a=j*2.4,r=1.21;
 leaves.push([tx-s*h*.09+Math.sin(a)*r,h+.2,z+Math.cos(a)*r,.49,.145,1.69,a,0,j%2?.34:-.32])
 }
 }
 }
 if(rocks.length)instances(p,crag(),id?mat(0x995446,0,1):stone,rocks);
 if(!id){
 instances(p,new T.IcosahedronGeometry(1,2),dune,sand);
 instances(p,new T.IcosahedronGeometry(1),mat(0x787141),bush)
 }else if(id===1){
 instances(p,cube,steel,bars);instances(p,cube,led,lights);
 metropolis(p);
 }else{
 fallbackPalms=group(p);instances(fallbackPalms,new T.CylinderGeometry(.61,1,1,9),mat(0x7c4e38),trees);
 instances(fallbackPalms,frond(),mat(0x235432),leaves);
 let water=new T.Texture();p.userData.water=water;
 floor(p,new T.MeshBasicMaterial({map:water}),-209,-.116,-2500,390,5420)
 }
 return p
});
const solar=group(course);
mesh(solar,new T.SphereGeometry(12,32,16),new T.MeshBasicMaterial({color:0xffedba,fog:false}));
let halo=decal(glow,.78);halo.fog=false;halo.color.set(0xffb257);box(solar,halo,0,0,14,105,105,1,plane);
const barrel=new T.LatheGeometry([[0,.008],[.59,.01],[.59,.132],[.465,.152],[.411,1.13],[.448,1.17],[.448,1.253],[0,1.253]].map(v=>new T.Vector2(...v)),24);
const barrelMat=mat(0xff5106);barrelMat.emissive.set(0x7c2002);
const obstacles=[],gates=[],shortLabel=finishLabel.material,legLabel=sign('نقطة الحسم','#00747a');
const pattern=[[-1],[0,1],[0],[-1,1],[0,-1],[1],[0,1],[0],[-1,1],[1],[-1,0],[0],[0,1],[-1],[1,-1]];
// Roadworks kit. A reusable kit per hazard keeps geometry constant across sectors.
const lampAmber=flat(0xffc13d),pvc=mat(0xff5315,.09,.33),carbon=mat(0x181c26,.37,.38),pearl=mat(0xf8f5e7,.32,.25);
function reflective(color){
 let tex=texture(512,128,(c,w,h)=>{
 c.fillStyle='#f5f3de';c.fillRect(0,0,w,h);c.fillStyle=color;
 for(let x=-128;x<650;x+=118){
 c.beginPath();c.moveTo(x,0);c.lineTo(x+58,0);c.lineTo(x-22,128);c.lineTo(x-80,128);c.fill()
 }
 for(let i=0;i<5700;i++){c.fillStyle=Math.random()>.5?'#19130830':'#fff3';c.fillRect(Math.random()*w,Math.random()*h,2,1)}
 for(let x of [10,502])for(let y of [10,118]){c.fillStyle='#2c2d34';c.beginPath();c.arc(x,y,4,0,pi*2);c.fill()}
 });
 return new T.MeshStandardMaterial({map:tex,roughness:.29,metalness:.22,emissiveMap:tex,emissive:0x999999})
}
const hazardTape=reflective('#fa4212'),blackTape=reflective('#151822');
const beaconGlow=decal(glow,.9);beaconGlow.color.set(0xff920c);beaconGlow.blending=T.AdditiveBlending;
function beacon(p,x,y){
 box(p,carbon,x,y,0,.196,.14,.186);
 mesh(p,new T.CylinderGeometry(.072,.098,.143,16),lampAmber,x,y+.14,0);
 box(p,lampAmber,x,y+.207,0,.073,.04,.073,orb);
 box(p,beaconGlow,x,y+.17,.165,.95,.95,1,plane)
}
function warningBoard(p,x,y,w,h,tape,z){
 box(p,carbon,x,y,z,w+.068,h+.051,.108);
 box(p,tape,x,y,z+.058,w,h,1,plane)
}
const blocks=[0,1,2,3].map(k=>{
 let p=new T.Group();
 floor(p,decal(shadow),0,.039,0,3.65,2.28);
 if(k===0){
 mesh(p,barrel,pvc);
 for(let h of [.38,.794])mesh(p,new T.CylinderGeometry(.467-h*.054,.48-h*.054,.193,32),pearl,0,h,0);
 for(let h of [.159,.533,.981,1.16])mesh(p,new T.TorusGeometry(.469-h*.05,.025,6,36),pvc,0,h,0).rotation.x=pi/2;
 mesh(p,new T.CylinderGeometry(.59,.64,.117,12),rubber,0,.071,0);
 beacon(p,0,1.27)
 }else if(k===1){
 for(let s of [-1,1]){
 box(p,carbon,s*.756,.08,0,.277,.157,1.04);
 box(p,steel,s*.756,.754,0,.092,1.43,.124);
 beacon(p,s*.755,1.455)
 }
 warningBoard(p,0,1.125,1.93,.41,hazardTape,.153);
 warningBoard(p,0,.614,1.93,.246,hazardTape,.143)
 }else if(k===2){
 for(let s of [-1,1]){
 let a=group(p,s*.421,0,0);
 box(a,carbon,0,.069,0,.835,.137,.83);
 mesh(a,new T.CylinderGeometry(.072,.379,1.22,28),pvc,0,.716,0);
 for(let h of [.55,.916])mesh(a,new T.CylinderGeometry(.375-h*.25,.418-h*.25,.16,28),pearl,0,h,0)
 }
 warningBoard(p,0,1.24,1.72,.307,blackTape,.154);beacon(p,0,1.434)
 }else{
 box(p,pvc,0,.18,0,2.04,.36,.86);
 box(p,pvc,0,.664,0,2.02,.644,.463);
 for(let s of [-1,1]){
 let lip=box(p,pvc,0,.38,s*.299,2.04,.26,.19);lip.rotation.x=-s*.54;
 for(let x of [-.663,.663])box(p,rubber,x,.059,s*.4,.299,.117,.1);
 beacon(p,s*.812,1.09)
 }
 warningBoard(p,0,.8,1.93,.43,hazardTape,.257);
 for(let x=-.8;x<1;x+=.32)box(p,pearl,x,.278,.449,.171,.105,.027)
 }
 batch(p);
 p.traverse(o=>{if(o.isMesh&&!o.material.transparent){o.castShadow=true;o.receiveShadow=true}});
 return p
});
// Two high-contrast shapes preserve each obstruction's outline at distance.
const distantBlocks=blocks.map((_,i)=>{
 const proxy=new T.Group(),width=[1.04,1.96,1.75,2.04][i];
 box(proxy,pvc,0,.61,0,width,1.17,.38);
 box(proxy,pearl,0,.83,.211,width,.29,.03);
 box(proxy,lampAmber,0,1.32,0,.21,.19,.18);
 return proxy
});
const tunnelEnd=group(course),tunnelStart=group(course);
const tunnelLiner=new T.MeshStandardMaterial({color:0x404551,metalness:.34,roughness:.48});
function passage(parent,offset,length){
 let ribs=[],roof=[],strip=[],wall=[],trim=[],post=[];
 for(let s of [-1,1]){
 wall.push([s*7.72,3.6,offset,.49,7.5,length]);
 roof.push([s*4.63,7.09,offset,6.53,.38,length,0,-s*.203]);
 trim.push([s*7.407,.99,offset,.099,.062,length],[s*7.392,1.17,offset,.102,.035,length]);
 for(let k=0;k<length;k+=6){
 let z=offset-length/2+k;
 ribs.push([s*7.32,3.48,z,.27,6.96,.46]);
 strip.push([s*3.81,6.64,z,.231,.103,4.42]);
 post.push([s*7.1,2.92,z,.075,2.43,.156])
 }
 }
 for(let z=offset-length/2;z<offset+length/2;z+=6)ribs.push([0,6.96,z,14.81,.45,.352]);
 roof.push([0,7.65,offset,6,.491,length]);
 instances(parent,cube,tunnelLiner,roof.concat(wall));instances(parent,cube,carbon,ribs);
 instances(parent,cube,neon,strip);instances(parent,cube,flat(0xff8034),trim.concat(post));
 floor(parent,new T.MeshBasicMaterial({color:0x090e1c,transparent:true,opacity:.48,depthWrite:false}),0,.007,offset,14,length)
}
passage(tunnelEnd,-4980,180);passage(tunnelStart,20,180);

const fragments=Array.from({length:44},(_,i)=>{
 let material=flat(i%3?0xff9d31:0xffeba4);
 let bit=box(course,material,0,0,0,.025,.032,.137);bit.visible=false;
 return {bit,age:0,dx:0,dy:0,dz:0}
});
function strike(g,p){
 let target=obstacles.find(v=>v.d===g.d&&Math.abs(v.lane*4-p.x)<1.39);
 if(target){target.struck=elapsed;target.dir=(target.lane*4>=p.x)?1:-1}
 for(let f of fragments){
 if(alpine)f.bit.position.copy(track7(p.d+1.75).at(p.x,.6));else f.bit.position.set(p.x,.6,-p.d-1.75);f.bit.visible=true;f.age=.29+Math.random()*.43;
 f.dx=Math.random()*17-8.5;f.dy=Math.random()*8;f.dz=-p.v*(.35+Math.random()*.8);
 }
}
let lastDraw=0;
function roadside(now){
 const dt=clamp((now-lastDraw)/1000,0,.12);lastDraw=now;
 lampAmber.color.set(Math.sin(now*.015)>.04?0xffe178:0xea7210);
 beaconGlow.opacity=.49+.45*Math.sin(now*.015);


 for(let f of fragments)if(f.age>0){
 f.age-=dt;f.dy-=dt*19;
 f.bit.position.x+=f.dx*dt;f.bit.position.y+=f.dy*dt;f.bit.position.z+=f.dz*dt;f.bit.rotation.x+=dt*12;
 f.bit.visible=f.age>0&&f.bit.position.y>.015
 }
 for(let item of obstacles)if(item.struck){
 let t=elapsed-item.struck;
 item.o.position.x=item.lane*4+item.dir*t*6;item.o.position.y=Math.max(0,t*5.5-7*t*t);
 item.o.rotation.z=-item.dir*t*5;
 if(t>.8)item.o.visible=false
 }
 if(endless&&player.d>4400)requestSky((mapId+1)%3);
 let under=endless?(player.d>4880?clamp((player.d-4880)/85,0,1):leg>0?clamp((105-player.d)/76,0,1):0):0;
 if(endless){
 scene.fog.near=mix(mapId===1?47:98,10,under);
 scene.fog.far=mix(!preset?(quality<.94?215:311):preset===1?218:368,53,under);
 scene.fog.color.set(themes[mapId][2]).lerp(tunnelFog,under)
 }
 return under
}
const tunnelFog=new T.Color(0x34405a);
// Both drivers use the same seeded gates, even if they enter different sectors.
function courseData(sector){
 let state=(session+Math.imul(0x9e3779b9,sector+1))>>>0;
 function rnd(){state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296}
 let data=[];
 for(let i=0,d=132;d<finish-(endless?120:62);i++,d+=(endless||alpine)?109+rnd()*55:98){
 let lanes=(endless||alpine)?pattern[Math.floor(rnd()*pattern.length)]:pattern[i];
 let lane=lanes.find(k=>[-1,1].some(n=>Math.abs(k+n)<=1&&!lanes.includes(k+n)));
 let margin=clamp((i?d-data[i-1].d:135)*.45,43,55);
 data.push({lanes,d,kind:Math.floor(rnd()*4),coin:{x:lane*4,d:d-margin,spent:false}})
 }
 return data
}
function makeTrack(){
 markers.visible=!endless;arch.position.z=1600-finish;
 finishLabel.material=endless?legLabel:shortLabel;
 gates.length=0;let count=0;
 gates.push(...courseData(leg));
 for(let g of gates)for(let l of g.lanes){
 let item=obstacles[count++];
 if(!item){item={o:group(course),kind:-1};skipWhenHidden(item.o);obstacles.push(item)}
 if(item.kind!==g.kind){
 item.o.clear();item.kind=g.kind;item.o.add(blocks[g.kind].clone(),distantBlocks[g.kind].clone());
 for(const child of item.o.children)skipWhenHidden(child)
 }
 item.d=g.d;item.o.position.set(l*4,0,-g.d);item.o.rotation.set(0,0,0);
 item.lane=l;item.struck=0;item.o.scale.setScalar(1)
 }
 for(;count<obstacles.length;count++)obstacles[count].d=Infinity
}
function botDelta(){return (bot.sector-leg)*finish+bot.d-player.d}

// SI units. The clutch slips on launch only. Torque falls off below 3000 rpm.
const ratios=[0,3.29,2.19,1.61,1.25,1,.818];
const curve=[[0,.038],[1100,.072],[1700,.14],[2400,.38],[3200,.78],[4400,1],[5600,.97],[6900,.88],[7550,.82],[8000,.65],[8130,0]];
function torque(r){
 for(let i=1;i<curve.length;i++){
 let [a,x]=curve[i-1],[b,y]=curve[i];
 if(r<=b)return mix(x,y,(r-a)/(b-a))
 }return 0
}
function driver(id,lane,model){
 return {id,lane,sector:0,model,x:lane*4,v:0,d:0,g:1,rpm:950,cut:0,boost:0,bonus:0,shake:0,tanks:2,next:0,hits:0,perfect:0,time:0,roll:0}
}
const gearing=(p,g)=>ratios[g]/(g===6?1+speedGain(upgrades(p)[1]):1);
const rpm=(p,g=p.g)=>p.v*gearing(p,g)*specs[p.id][4]*30/(pi*p.model.R);
const green=p=>p.rpm>=7140&&p.rpm<=7720;
let player,bot,elapsed=0,notice='',until=0,best=0,muted=false,audio,volume,engine,noise,filter;
function soundInit(){
 if(!window.AudioContext)return;
 if(audio){audio.resume();return}
 audio=new AudioContext();volume=audio.createGain();volume.gain.value=0;volume.connect(audio.destination);
 engine=audio.createOscillator();let real=new Float32Array(25),imag=new Float32Array(25);
 for(let i=1;i<25;i++)imag[i]=i%4===0?1/i**.44:.23/i**.8;
 engine.setPeriodicWave(audio.createPeriodicWave(real,imag));filter=audio.createBiquadFilter();filter.type='lowpass';engine.connect(filter);filter.connect(volume);engine.start();
 noise=audio.createBuffer(1,audio.sampleRate,audio.sampleRate);
 let data=noise.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
}
function fx(hz,duration,power=.15,buzz=false){
 if(!audio||muted)return;
 let t=audio.currentTime,a=audio.createGain(),o=buzz?audio.createBufferSource():audio.createOscillator(),f=audio.createBiquadFilter();
 if(buzz)o.buffer=noise;else o.frequency.value=hz;
 f.frequency.value=hz*1.4;a.gain.value=power;a.gain.exponentialRampToValueAtTime(.0001,t+duration);
 o.connect(f);f.connect(a);a.connect(audio.destination);o.start();o.stop(t+duration);
 o.onended=()=>{try{o.disconnect();f.disconnect();a.disconnect()}catch{}}
}
function say(text,d=.85){notice=text;until=elapsed+d}
function shift(p,n){
 if(p.cut>0||p.g+n<1||p.g+n>6)return;
 if(n<0&&rpm(p,p.g-1)>8020){if(p===player)say('السرعة عالية للتنزيل');return}
 let good=n>0&&green(p);p.g+=n;
 p.cut=specs[p.id][5]*(good?.55:1)+((multi?.playing?p.auto:p===bot)?[.39,.13,.025,0][p.skill??level]:0);
 p.bonus=good?.88:0;if(good)p.perfect++;
 if(p===player){fx(710,.135,.4,true);say(n<0?'تنزيل نمرة':good?'تبديل مثالي!':p.rpm<7140?'تبديل مبكّر':'تبديل متأخر',.67)}
}
function nitro(p){
 if(p.tanks&&p.boost<=0){
 p.tanks--;p.boost=2.65;
 if(p===player){fx(2400,.94,.16,true);say('نايترو!')}
 }
}
function steer(p,n){p.lane=clamp(p.lane+n,-1,1)}
function ai(p){
 const level=p.skill??globalDifficulty();
 if(elapsed<[.65,.31,.13,.09][level])return false;
 let gate=p.route[p.next],gap=gate?gate.d-p.d:Infinity;
 if(gate){
 let legal=[-1,0,1].filter(l=>!gate.lanes.includes(l));
 function cost(l){return Math.abs(l-p.lane)+(level===3&&p.route[p.next+1]?.lanes.includes(l)?1.25:0)}
 let safe=legal.sort((a,b)=>cost(a)-cost(b))[0];
 let c=gate.coin;
 if(level===3&&!c.spent&&c.d>p.d){
 let target=c.x/4,eta=(c.d-p.d)/Math.max(1,p.v),needed=Math.abs(p.x-c.x)/10.5;
 if(gate.seek===undefined)gate.seek=eta>needed+.041&&(gate.d-c.d)/Math.max(1,p.v)>.31;
 if(gate.seek)p.lane=target;
 else p.lane=safe
 }else if(level===3)p.lane=safe;
 else if(gap<Math.max(11,p.v*[.49,.85,1.24][level])&&gate.lanes.includes(p.lane))p.lane=safe
 }
 if(p.g>1&&p.rpm<3750&&p.shake<[.08,.29,.53,.72][level])shift(p,-1);
 else if(p.rpm>=[6440,6930,7180,7480][level]&&p.g<6)shift(p,1);
 if(level&&p.g>=3&&!p.cut&&p.rpm>4300&&p.rpm<6960&&p.d>(p.tanks===2?[0,480,330,205][level]:[0,1270,1060,880][level])&&(gap>p.v*.76||p.d>1350))nitro(p);
 return true
}
function globalDifficulty(){return level}
function botPickup(g,p){
 let coin=g?.coin;
 if(!coin||coin.spent||p.d<coin.d)return;
 coin.spent=true;
 if(Math.abs(p.x-coin.x)<1.17){computer.coins+=5;spendAI(5)}
}

function integrate(p,dt){
 if(p.time)return;
 let spec=specs[p.id],mass=spec[2],human=p===player,active=human||ai(p);
 let dx=p.lane*4-p.x;p.x+=clamp(dx*13,-10.5,10.5)*dt*(p.id===1?1.19:1);
 p.roll=mix(p.roll,clamp(dx,-1,1),dt*9);
 for(let key of ['cut','boost','bonus','shake'])p[key]=Math.max(0,p[key]-dt);
 let r=rpm(p),target=Math.max(p.g===1?mix(3300,1100,clamp(p.v/13,0,1)):850,r);
 p.rpm=mix(p.rpm,target,Math.min(1,dt*(p.cut?16:46)));
 let force=spec[3]*torque(target)*ratios[p.g]*spec[4]*.91/p.model.R;
 if(p.g>=3&&r<2450)force*=.17+.83*(r/2450)**4;
 let acc=Math.min(ratings[p.id][0],force/mass*(p.bonus?1.18:1))+(p.boost?(p.id===2?6.2:4.65):0);
 let [accRank,speedRank]=upgrades(p);
 let cap=Math.round(ratings[p.id][2]*(1+speedGain(speedRank)))/3.6;
 acc*=1+accGain(accRank)*.01*clamp(1.5-p.v/cap,0,1);
 if(!active||p.cut||r>=8020)acc=0;
 let drag=(.014*9.81+ratings[p.id][1]*(1-.029*Math.min(5,speedRank)-.011*Math.max(0,speedRank-5))*p.v*p.v/mass);
 if(p.g>=4&&r<1900)drag+=.36;
 p.v=clamp(p.v+(acc-drag)*dt,0,Math.max(p.v,8050*pi*p.model.R/(30*gearing(p,p.g)*spec[4])));
 p.v=Math.min(p.v,cap);p.d+=p.v*dt;let gate=human?gates[p.next]:p.route[p.next];
 if(human)collect(gate,p);else if(level===3)botPickup(gate,p);
 if(gate&&p.d>=gate.d-1.58){
 if(gate.lanes.some(l=>Math.abs(l*4-p.x)<1.39)){
 p.v*=.39;p.hits++;p.shake=.77;p.boost=0;p.bonus=0;
 if(human){strike(gate,p);say('اصطدام!  نزّل النمرة',1.05);fx(365,.72,.95,true);fx(72,.54,.42)}
 }
 p.next++
 }
 if(p.d>=finish)p.time=elapsed-(p.d-finish)/Math.max(.01,p.v);
}
function drawCar(p,dt){
 let {root,wheels,body,flames,tail,R}=p.model;
 root.position.set(p.x,0,!multi?.playing&&p===bot?-player.d-botDelta():-p.d);root.rotation.set(0,-p.roll*.122,0);body.rotation.z=-p.roll*.045;
 body.rotation.x=p.shake?-.048*p.shake:p.boost?.019:0;

 for(let w of wheels){
 w.visible=true;
 if(w.visible&&!p.time)w.rotation.x-=dt*p.v/(w.userData.radius||R)
 }

 flames.visible=p.boost>0;flames.scale.z=1+Math.random()*.085;
 for(const lamp of p.model.lamps||[])lamp.emissiveIntensity=p.shake||p.cut?1.95:.39
}
const dial=$('dial').getContext('2d');
function gauge(p){
 let c=dial;c.clearRect(0,0,500,470);c.save();c.translate(250,245);
 let a=n=>(.76+n*.185)*pi;
 function arc(r,w,s,e,col){c.beginPath();c.arc(0,0,r,a(s),a(e));c.lineWidth=w;c.strokeStyle=col;c.stroke()}
 if(!gauge.base){
 gauge.base=document.createElement('canvas');gauge.base.width=500;gauge.base.height=470;
 c=gauge.base.getContext('2d');c.translate(250,245);
 c.beginPath();c.arc(0,0,219,0,2*pi);c.fillStyle='#08101eed';c.fill();
 arc(220,6,0,8,'#8996a9');arc(199,24,0,8,'#30394b');arc(199,24,7.72,8,'#ff4029');
 c.textAlign='center';c.textBaseline='middle';
 for(let i=0;i<=40;i++){
 let b=a(i/5);arc(174,i%5?9:19,i/5,i/5+.016,'white');
 if(!(i%5))txt(i/5,137*Math.cos(b),137*Math.sin(b),34)
 }
 txt('دورة × ١٠٠٠',0,52,21,'#bed0e2');txt('كم/س',0,177,30);
 c=dial
 }
 c.drawImage(gauge.base,-250,-245);c.textAlign='center';c.textBaseline='middle';
 function txt(t,x,y,size,col='white'){c.fillStyle=col;c.font='bold '+size+'px Arial';c.fillText(t,x,y)}
 arc(199,14,0,Math.min(8,p.rpm/1000),'#ff6a2b');
 arc(199,26,7.14,7.72,green(p)?'#33ffa4':'#169359');
 c.save();c.rotate(a(Math.min(8,p.rpm/1000)));c.fillStyle='#ff442b';c.beginPath();c.moveTo(90,-9);c.lineTo(211,0);c.lineTo(90,9);c.fill();c.restore();
 txt(p.g,0,-16,119,green(p)?'#3affa2':'white');txt(Math.round(p.v*3.6),0,117,77);c.restore()
}
function previewGate(){
 let gate=gates[player.next],panel=$('warning');
 if(!gate||gate.d-player.d>Math.max(80,player.v*1.63)){panel.hidden=true;return}
 panel.hidden=false;
 $('distance').textContent=Math.ceil(gate.d-player.d)+' م';
 for(let i=0;i<3;i++){
 let cell=panel.children[i];cell.style.background=gate.lanes.includes(i-1)?'#ff5923':'#3b5265';
 cell.style.boxShadow=player.lane===i-1?'0 0 0 2px #a3f4ff':'none'
 }
}
function display(){
 previewGate();
 $('selfName').textContent='أنت '+badge(wallet.mods[carId]);
 $('oppName').textContent=(level===3?'الذكي ':'المنافس ')+badge(upgrades(bot));
 $('intelligence').hidden=level!==3;
 if(level===3)$('intelligence').textContent='المنافس  '+badge(computer.mods)+'   •   ⬡ '+computer.money;
 let p=player;
 $('clock').textContent='الوقت  '+Math.max(0,elapsed).toFixed(2);
 $('meters').textContent=endless?(leg*5+p.d/1000).toFixed(2)+' كم':Math.max(0,Math.ceil(finish-p.d))+' م';
 $('me').style.left=Math.min(100,100*p.d/finish)+'%';$('enemy').style.left=clamp(100*(p.d+botDelta())/finish,0,100)+'%';
 $('up').classList.toggle('ready',green(p)&&p.g<6);
 $('boost').textContent='نايترو '+p.tanks;$('boost').style.opacity=p.tanks?1:.5;
 $('msg').textContent=elapsed<0?'استعد':elapsed<until?notice:p.g>1&&p.rpm<2950?'العزم ضعيف • نزّل النمرة':p.g<6&&p.rpm>7720?'بدّل الآن!':p.boost?'نايترو':'';
 gauge(p);if(multi?.playing)multiDisplay()
}
function recordKey(){if(alpine)return 'azm.alps20.'+carId;return 'azm.1600.'+mapId+'.'+carId}
function endRace(){
 if(endless){nextLeg();return}
 mode='end';$('result').hidden=false;
 let win=!!player.time&&(!bot.time||player.time<bot.time),t=win?player.time:bot.time;
 $('winner').textContent=win?'فزت بالسباق!':'سبقك المنافس';
 if(level===3){if(win)awardWin();else aiVictory()}
 let better=player.time&&(!best||player.time<best);
 if(better){best=player.time;try{localStorage.setItem(recordKey(),best)}catch{}}
 $('score').innerHTML='المجموع　⬡ '+moneyText(runMoney)+'<br>زمن الفائز　'+t.toFixed(3)+' ث<br>الفارق　'+Math.abs(player.d-bot.d).toFixed(1)+' م<br>تبديلات مثالية　'+player.perfect+'　•　اصطدامات　'+player.hits+(better?'<br>أفضل وقت جديد!':'')
}
function resize(){
 if(!innerWidth||!innerHeight)return;
 cam.aspect=innerWidth/innerHeight;renderer.setPixelRatio(Math.min(Math.sqrt([2250000,1120000,2400000,4000000,6500000][preset]/(innerWidth*innerHeight)),preset?[0,.85,1.35,1.85,Math.max(2,Math.min(devicePixelRatio,2.6))][preset]:Math.min(devicePixelRatio,quality)));renderer.setSize(innerWidth,innerHeight,false);cam.updateProjectionMatrix()
}
window.onresize=resize;resize();
function select(){
 refreshShop();prepareCar();
 fleet.forEach((m,i)=>m.root.visible=i===carId);
 let [name,color,kg,nm,,delay]=specs[carId];
 $('model').textContent=name+' • '+badge(wallet.mods[carId]);
 $('stats').innerHTML=[[nm,'نيوتن متر'],[kg,'كجم'],[topSpeed(carId),'كم/س']].map(([n,u])=>'<div><b>'+n+'</b> <small>'+u+'</small></div>').join('');
 $('tip').textContent=['مبتدئ • يتأخر في التبديل والتفادي','متوازن • يبدّل بثبات ويستخدم النايترو','محترف • سريع في التفادي والتعشيق','يتفادى العوائق ويجمع العملات ويطوّر سيارته'][level];
 for(let [id,n] of [['cars',carId],['maps',mapId],['levels',level]])Array.from($(id).children).forEach((b,i)=>b.classList.toggle('on',i===n))
}
function options(id,items,fn){
 items.forEach((label,i)=>{
 let b=document.createElement('button');b.innerHTML=label;b.onclick=()=>{fn(i);select()};
 if(id==='maps')b.style.backgroundImage='linear-gradient(0deg,#0a1220ee,transparent),linear-gradient(150deg,'+themes[i].slice(0,3).join(',')+')';
 $(id).append(b)
 })
}
options('cars',specs.map(v=>'<i style="background:'+v[1]+'"></i>'+v[0]),i=>{carId=wallet.id=i;persist()});
options('maps',['الصحراء','مدينة النيون','الساحل'],i=>mapId=i);
options('levels',['خفيف','متوسط','صعب','ذكاء اصطناعي'],i=>level=i);
function setShadowFrustum(w,h){
 sun.shadow.camera.left=-w;sun.shadow.camera.right=w;sun.shadow.camera.top=h;sun.shadow.camera.bottom=-h;sun.shadow.camera.updateProjectionMatrix()
}
function menu(){
 if(multi){window.roomActions.leave();return}
 if((alpine||endless)&&mode!=='menu')mapId=firstMap;
 $('journal').hidden=true;
 mountains.visible=false;clearPass();passCell=-500;mode='menu';$('menu').hidden=$('tools').hidden=false;$('hud').hidden=$('result').hidden=true;
 scene.background=backdrop;scene.fog=null;garage.visible=true;course.visible=rival.root.visible=false;
 sun.color.set(0xffffff);sun.intensity=2.1;skyLight.intensity=1.2;ensureShadowFrustum(false);
 for(let m of fleet){m.root.position.set(0,0,0);m.root.rotation.set(0,0,0);m.body.rotation.set(0,0,0);m.flames.visible=false;for(const lamp of m.lamps||[])lamp.emissiveIntensity=.36}
 select()
}
let signal=-1;
async function start(){
 if(multi){window.roomActions.back();return}
 if(alpine&&!passAssets&&ready&&!shopOpen){
 const key=++passRequest;
 $('passNote').textContent='جارٍ تحميل تضاريس الألب…';
 try{await preloadPass()}catch{
 $('passNote').textContent='تعذّر التحميل، اضغط انطلق لإعادة المحاولة';return
 }
 $('passNote').textContent='٢٠ كم • اختبار مستقل • غابات وبحيرات ومرتفعات';
 if(key!==passRequest||!alpine||mode!=='menu')return
 }
 if(!ready||shopOpen)return;shadowDue=true;
 runMoney=legMoney=0;cashHUD();
 if(mode==='menu')firstMap=mapId;
 mapId=alpine?0:firstMap;leg=wins=legStart=0;session=Date.now();finish=alpine?20000:endless?5000:1600;
 $('round').hidden=!(endless||alpine);updateRound();
 soundInit();mode='race';signal=-1;elapsed=-2.4;until=0;
 player=driver(carId,0,fleet[carId]);bot=driver(rival.id,-1,rival);bot.route=courseData(0);
 best=0;try{best=Number(localStorage.getItem(recordKey()))||0}catch{}
 $('best').textContent='الأفضل  '+(best?best.toFixed(2):'—');
 $('menu').hidden=$('tools').hidden=$('result').hidden=true;$('hud').hidden=false;
 garage.visible=false;course.visible=rival.root.visible=true;
 prepareLeg();drawCar(player,0);drawCar(bot,0);display()
}
let shadowWide=false;
function ensureShadowFrustum(wide){
 if(shadowWide===wide)return;shadowWide=wide;
 setShadowFrustum(wide?25:5.5,wide?36:5.5)
}
const warmed=new Set();
function prewarmMap(id){
 if(id<0||id>2||warmed.has(id))return;
 warmed.add(id);
 requestSky(id);
 if(skies[id])renderer.initTexture(skies[id]);
 if(id===1&&skylineMaterial.map)renderer.initTexture(skylineMaterial.map);
 setTimeout(async()=>{
  if(preset!==1)await populate(id);
  const z=zones[id];
  if(z&&!z.visible&&mode==='race'){
   z.visible=true;renderer.compile(scene,cam);z.visible=(id===mapId)
  }
 },160)
}
function prepareLeg(){
 ensureShadowFrustum(true);
 makeTrack();placeCoins();mountains.visible=alpine;visibleStatic.visible=!alpine;
 markers.visible=!endless&&!alpine;arch.visible=!alpine;
 if(!alpine){requestSky(mapId);populate(mapId);if(endless)prewarmMap((firstMap+leg+1)%3)}
 for(const c of coinObjects)c.rotation.set(0,0,0);
 tunnelStart.visible=endless&&leg>0;tunnelEnd.visible=boundary.visible=endless;
 directionBoard.material=nextSigns[mapId];
 for(let f of fragments){f.age=0;f.bit.visible=false}
 zones.forEach((z,i)=>z.visible=i===mapId);
 scene.background=skies[mapId];scene.fog=new T.Fog(themes[mapId][2],mapId===1?47:98,preset===1?218:368);
 terrain.color.set(themes[mapId][4]);road.color.set(mapId===1?0x848590:0xeeeeee);road.roughness=mapId===1?.36:.84;road.envMapIntensity=mapId===1?.145:.86;
 sun.color.set(themes[mapId][3]);sun.intensity=[2.7,.67,2.11][mapId];skyLight.intensity=[1.65,.78,1.2][mapId];solar.visible=!alpine&&mapId!==1;
 if(alpine){
 scene.fog=new T.Fog(0xbcd4de,116,440);sun.intensity=3.02;skyLight.intensity=1.58;
 passCell=-500;glows.forEach(o=>o.visible=false)
 }
 if(endless)$('best').textContent='الحسم عند '+((leg+1)*5)+' كم';
}
$('start').onclick=$('retry').onclick=$('again').onclick=start;$('home').onclick=$('back').onclick=menu;
$('sound').onclick=()=>{$('sound').textContent=(muted=!muted)?'صامت':'الصوت'};
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{}};
function control(id){
 if(mode!=='race'||elapsed<0||player.time)return;
 if(id==='up'||id==='down')shift(player,id==='up'?1:-1);
 if(id==='left'||id==='right')steer(player,id==='left'?-1:1);
 if(id==='boost')nitro(player)
}
for(let id of ['up','down','boost','left','right'])$(id).onpointerdown=e=>{e.preventDefault();control(id)};
window.onkeydown=e=>{
 const he=$('hudEditor');
 if(he&&!he.hidden){if(e.code==='Escape')he.hidden=true;return}
 const sm=$('settingsModal');
 if(sm&&!sm.hidden){if(e.code==='Escape')sm.hidden=true;return}
 if(!$('network').hidden||e.repeat||!$('journal').hidden||['SELECT','INPUT','TEXTAREA'].includes(e.target.tagName))return;
 if(e.code==='Escape'){if(shopOpen)showShop(false);else menu()}
 else if(e.code==='KeyR'||(mode!=='race'&&e.code==='Enter')){e.preventDefault();start()}
 else{
 let id={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowUp:'up',Space:'up',KeyW:'up',ArrowDown:'down',KeyS:'down',KeyN:'boost',ShiftLeft:'boost'}[e.code];
 if(id&&mode==='race'){e.preventDefault();control(id)}
 }
};
$('world').onpointerdown=e=>{if(mode==='menu'){drag=e.clientX;e.target.setPointerCapture(e.pointerId)}};
$('world').onpointermove=e=>{if(drag!==null){angle+=(drag-e.clientX)*.009;drag=e.clientX}};
$('world').onlostpointercapture=()=>drag=null;
function tick(dt){
 elapsed+=dt;
 let stage=elapsed<-1.2?0:elapsed<0?1:2;
 if(stage!==signal){
 signal=stage;Array.from($('lamp').children).forEach((b,i)=>b.classList.toggle('lit',i===signal));
 fx(stage===2?1050:510,.35);if(stage===2)say('انطلق!',.59)
 }
 $('lamp').hidden=elapsed>.67;
 if(elapsed<0){player.rpm=1920+Math.sin(elapsed*10)*443;return}
 if(multi?.playing){stepMulti(dt);return}
 integrate(player,dt);integrate(bot,dt);
 resolveCrossings()
}
function camera(dt){
 let portrait=cam.aspect<1;
 cam.clearViewOffset();
 if(mode==='menu'){
 let fraction=portrait?1:1-$('menu').querySelector('aside').offsetWidth/innerWidth;
 const close=shopOpen&&inspectCar,len=specs[carId][6],high=carId===4;
 const range=(close?5.28:7.86)*len/4.65;
 const focus=close?Math.cos(angle)*len*.31:0;
 const half=close?1.32:len*.642;
 cam.fov=Math.max(close?29:33,360/pi*Math.atan(half/(range*cam.aspect*fraction)));
 cam.position.set(Math.sin(angle)*range,(high?1.29:.95)+range*(close?.075:.142),Math.cos(angle)*range);
 cam.lookAt(0,high?.93:close?.64:.735,focus);
 cam.setViewOffset(innerWidth,innerHeight,innerWidth*(1-fraction)*.5,portrait?innerHeight*.252:0,innerWidth,innerHeight);
 }else{
 let p=player,v=p.v/90,k=p.shake*.148;
 cam.fov=(portrait?72:56)+v*5+(p.boost?4:0);
 let x=p.x*(portrait?.84:.76);
 if(!multi?.playing)separation();
 cam.position.set(x+k*(Math.random()-.5),(portrait?3.34:3.03)+v*.39+k*Math.random(),-p.d+(portrait?8.48:7.39)+v*.46);
 cam.lookAt(x*.69,portrait?.43:.55,-p.d-(portrait?8:10.1));
 solar.position.set(mapId===2?-59:71,mapId===2?22:67,-p.d-238);
 for(let item of obstacles){
 const gap=item.d-p.d;
 item.o.visible=gap>-10&&gap<249;
 if(item.o.visible){
 const distant=gap>94;
 item.o.children[0].visible=!distant;
 item.o.children[1].visible=distant
 }
 }
 }
 cam.updateProjectionMatrix()
}
// Time-based resolution control with hysteresis. Keep the physics step independent.
let prev=0,ema=16.67,slowCount=0,fastCount=0,lastHUD=-100,lastShadow=-100;
let lastView='',lastMenuDraw=-100,dirty=true,shadowDue=true,stableSince=0;
function adapt(raw,now){
 if(preset||raw>.22||raw<=0||mode!=='race'||elapsed<.5)return;
 ema+=.089*(raw*1000-ema);
 slowCount=ema>20.7?slowCount+1:0;
 fastCount=ema<17.4?fastCount+1:0;
 if(now-stableSince<1600)return;
 const next=slowCount>=17?Math.max(.72,quality-.14):fastCount>124?Math.min(Math.max(1,Math.min(1.68,devicePixelRatio)),quality+.08):quality;
 if(Math.abs(quality-next)>.001){
 stableSince=now;quality=next;resize();fastCount=slowCount=0
 }
}
function frame(now){
 requestAnimationFrame(frame);
 if(document.hidden){prev=now;return}
 let raw=(now-prev)/1000;prev=now;let dt=Math.min(raw,.12);
 if(mode==='menu'){
 let view=shopOpen+'|'+inspectCar+'|'+angle+'|'+carId+'|'+ready+'|'+preset+'|'+innerWidth+'|'+innerHeight;
 if(view===lastView&&!dirty&&now-lastMenuDraw>260)return;
 if(view!==lastView||dirty){lastView=view;lastMenuDraw=now;dirty=false;shadowDue=true}
 }else{lastView=''}
 if(mode==='race'){
 const span=multi?.playing?clamp((performance.now()-multi.target)/1000-elapsed,0,.6):dt;
 for(let t=span;t>0&&mode==='race';t-=1/120)tick(Math.min(t,1/120));
 if(multi?.playing)renderMulti(dt);else{drawCar(player,dt);drawCar(bot,dt)}
 if(now-lastHUD>=29||mode==='end'){display();lastHUD=now}
 if(audio){engine.frequency.setTargetAtTime(player.rpm/60,audio.currentTime,.025);filter.frequency.value=450+player.rpm*.27}
 }
 if(audio)volume.gain.setTargetAtTime(mode==='race'&&!muted&&!document.hidden?(player.cut?.034:.133):0,audio.currentTime,.026);

 camera(dt);lights(now);details(now);
 const delay=preset>=3?0:preset===0&&quality<1?60:32;
 if(renderer.shadowMap.enabled&&(shadowDue||mode==='race'&&now-lastShadow>=delay)){
 renderer.shadowMap.needsUpdate=true;shadowDue=false;lastShadow=now
 }
 renderWorld();adapt(raw,now)
}

document.onvisibilitychange=()=>{dirty=shadowDue=true;if(audio){if(document.hidden)audio.suspend();else audio.resume().catch(()=>{})}prev=performance.now()};
const costs=[[90,150,230,330,460],[110,170,260,370,510]],prizes=[50,100,150];
let wallet=getLocal('azm.garage.3',null);
if(!wallet||!Array.isArray(wallet.mods)||wallet.mods.length!==specs.length)wallet={money:0,id:2,mods:specs.map(()=>[0,0])};
wallet.id=clamp(Math.floor(Number(wallet.id))||0,0,specs.length-1);
wallet.money=Number.isFinite(Number(wallet.money))?Number(wallet.money):0;
wallet.ai??={money:0,mods:[0,0],losses:0,victories:0,coins:0};
wallet.redeemedCodes??=[];
const computer=wallet.ai,stock=[0,0];
function stage(m){return Math.min(6,Math.floor(Math.min(...m)/5))}
function badge(m){return 'S'+stage(m)}
function rankInStage(m,j){return stage(m)===6?5:m[j]-stage(m)*5}
function priceOf(m,j){
 let rank=rankInStage(m,j);
 if(rank>=5)return 0;
 const tier=stage(m);
 return tier===0?costs[j][rank]:530+j*25+(tier-1)*85+rank*10
}
function accGain(n){return Math.min(n,5)*4+Math.max(0,n-5)}
function speedGain(n){return Math.min(n,5)*.025+Math.max(0,n-5)*.006}
function upgrades(p){if(multi?.playing)return multi.allowUpgrades?(p.mods||stock):stock;return p===player?wallet.mods[p.id]:level===3?computer.mods:stock}
function moneyText(n){const v=Number(n.toFixed(2));return v.toLocaleString('en-US',{maximumFractionDigits:2})}
function prize(){return level===3?Math.round(1.01**computer.losses*1e8)/1e8:prizes[level]}
function spendAI(credit){
 computer.money+=credit;
 let m=computer.mods;
 while(stage(m)<6){
 let j=m[0]===m[1]?(stage(m)%2):m[0]>m[1]?1:0;
 let price=priceOf(m,j);
 if(!price||computer.money<price)break;
 computer.money-=price;m[j]++
 }
 persist()
}
function aiVictory(){
 computer.victories++;spendAI(50)
}
function awardWin(){
 let amount=prize();if(level===3)computer.losses++;
 award(amount);return amount
}
carId=wallet.id;
let runMoney=0,legMoney=0,shopOpen=false,storageOK=true;
function persist(){storageOK=saveLocal('azm.garage.3',wallet);$('saveWarn').hidden=storageOK}
function award(value){
 wallet.money=Math.round((wallet.money+value)*1e8)/1e8;legMoney+=value;runMoney+=value;persist();cashHUD()
}
function cashHUD(){$('earned').textContent='⬡  '+moneyText(wallet.money)+'  (+'+moneyText(runMoney)+')'}
function topSpeed(i){return Math.round(ratings[i][2]*(1+speedGain(wallet.mods[i][1])))}
let inspectCar=false;
$('inspectCar').onclick=()=>{
 inspectCar=!inspectCar;dirty=true;
 $('inspectCar').textContent=inspectCar?'عرض كامل':'تقريب';
 $('inspectCar').setAttribute('aria-pressed',String(inspectCar))
};
function showShop(open){
 dirty=true;
 shopOpen=open;$('garagePage').hidden=!open;$('racePage').hidden=open;
 $('menu').querySelector('aside').scrollTop=0;select()
}
function refreshShop(){
 let mods=wallet.mods[carId];
 $('money').textContent=$('wallet').textContent='⬡  '+moneyText(wallet.money);
 $('selectedName').textContent=specs[carId][0]+'  ·  '+badge(mods);
 $('stage').textContent=badge(mods);
 $('stageTip').textContent=stage(mods)===6?'بلغت الحد الأعلى • جميع المكاسب محفوظة':'أكمل الشريطين لبلوغ S'+(stage(mods)+1)+' مع الاحتفاظ بالمكاسب';
 Array.from($('cars').children).forEach((el,i)=>el.innerHTML='<i style="background:'+specs[i][1]+'"></i>'+specs[i][0]+' <b>'+badge(wallet.mods[i])+'</b>');
 $('bounty').textContent=level===3?'مكافأتك ⬡ '+moneyText(prize())+' • تزيد ١٪ لكل فوز  |  مكافأته ⬡ ٥٠':'مكافأة الفوز كل ٥ كم  •  '+prize()+' عملة';
 $('bounty').hidden=!endless&&level!==3;
 $('aiInfo').hidden=level!==3;
 $('aiInfo').textContent=specs[rival.id][0]+'  '+badge(computer.mods)+'  •  ⬡ '+moneyText(computer.money)+'  •  جمع '+computer.coins+' من الطريق';
 for(let j=0;j<2;j++){
 let rank=rankInStage(mods,j),price=priceOf(mods,j),el=$(j?'speedBuy':'accBuy');
 el.disabled=!price||wallet.money<price;
 el.textContent=price?'⬡ '+price:'مكتمل';
 $(j?'speedLvl':'accLvl').innerHTML=Array.from({length:5},(_,k)=>'<i class="'+(k<rank?'filled':'')+'"></i>').join('');
 $(j?'speedVal':'accVal').textContent=j?topSpeed(carId)+' كم/س':'+'+accGain(mods[0])+'٪'
 }
}
function buy(j){
 let m=wallet.mods[carId],price=priceOf(m,j);
 if(!shopOpen||mode!=='menu'||!price||wallet.money<price)return;
 wallet.money-=price;m[j]++;persist();select();fx(805,.22)
}

$('openShop').onclick=()=>showShop(true);
$('closeShop').onclick=()=>showShop(false);
$('accBuy').onclick=()=>buy(0);$('speedBuy').onclick=()=>buy(1);
// Settings modal & promo code redemption (coordinated with azm-algorithm economy contract)
const PROMO_CODES={'eren 3mk':1000000};
function syncSettingsUI(){
 $('settingsQuality').selectedIndex=preset;
 $('settingsSound').textContent=muted?'صامت':'مفعّل';
}
function openSettings(){
 syncSettingsUI();
 $('promoMsg').textContent='';$('promoMsg').className='';
 $('settingsModal').hidden=false;
 if(matchMedia('(pointer:fine)').matches)setTimeout(()=>$('promoInput').focus(),40);
}
function redeemPromo(){
 const raw=$('promoInput').value.trim().replace(/\s+/g,' ');
 const key=raw.toLowerCase();
 const msg=$('promoMsg');
 if(!key){msg.className='err';msg.textContent='اكتب الكود أولاً';return}
 const amount=PROMO_CODES[key];
 if(!amount){msg.className='err';msg.textContent='الكود غير صحيح';fx(220,.14,.1,true);return}
 wallet.redeemedCodes??=[];
 if(wallet.redeemedCodes.includes(key)){msg.className='err';msg.textContent='تم استخدام هذا الكود مسبقاً';fx(260,.12,.09);return}
 wallet.redeemedCodes.push(key);
 wallet.money=Math.round((wallet.money+amount)*1e8)/1e8;
 persist();refreshShop();cashHUD();
 $('promoInput').value='';
 msg.className='ok';
 msg.textContent='تم التفعيل! أُضيف '+moneyText(amount)+' عملة إلى رصيدك ⬡';
 fx(1046,.28,.16);
}
$('settingsBtn').onclick=openSettings;
$('closeSettings').onclick=()=>{$('settingsModal').hidden=true};
$('settingsModal').onclick=e=>{if(e.target===$('settingsModal'))$('settingsModal').hidden=true};
$('settingsSound').onclick=()=>{$('sound').click();syncSettingsUI()};
$('settingsQuality').onchange=e=>{setGraphics(e.target.selectedIndex);syncSettingsUI()};
$('promoBtn').onclick=redeemPromo;
$('promoInput').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();redeemPromo()}};

// Fullscreen HUD Control Customizer (drag, scale, opacity, reset)
const HUD_ITEMS=[
 {id:'left',label:'← يسار',x:8,y:73,cls:''},
 {id:'right',label:'→ يمين',x:19,y:73,cls:''},
 {id:'dial',label:'عداد RPM',x:13.5,y:86,cls:'dialBox'},
 {id:'boost',label:'نايترو',x:78,y:72,cls:'circle'},
 {id:'down',label:'− نزّل',x:78,y:88,cls:'circle'},
 {id:'up',label:'بدّل ＋',x:90,y:82,cls:'circle'},
 {id:'time',label:'مؤقت السباق',x:50,y:8,cls:''},
 {id:'earned',label:'الرصيد ⬡',x:88,y:13,cls:''}
];
let hudLayout=getLocal('azm.hudLayout.1',null);
if(!hudLayout||typeof hudLayout!=='object')hudLayout={};
function applyHudLayout(){
 for(const item of HUD_ITEMS){
  const el=$(item.id);if(!el)continue;
  const cfg=hudLayout[item.id];
  if(cfg&&Number.isFinite(cfg.x)&&Number.isFinite(cfg.y)){
   el.classList.add('hudCustom');
   el.style.left=clamp(cfg.x,4,96)+'%';
   el.style.top=clamp(cfg.y,5,95)+'%';
   el.style.setProperty('--hud-scale',String(clamp(cfg.s||1,.6,1.6)));
   el.style.setProperty('--hud-op',String(clamp(cfg.o||1,.35,1)));
  }else{
   el.classList.remove('hudCustom');
   el.style.left='';el.style.top='';
   el.style.removeProperty('--hud-scale');el.style.removeProperty('--hud-op');
  }
 }
}
applyHudLayout();

let draftLayout=null,selectedHudId='up';
function renderHudEditor(){
 const stage=$('hudStage');stage.replaceChildren();
 for(const item of HUD_ITEMS){
  const cfg=draftLayout[item.id]||{x:item.x,y:item.y,s:1,o:1};
  const boxEl=document.createElement('div');
  boxEl.className='hudItem'+(item.cls?' '+item.cls:'')+(item.id===selectedHudId?' sel':'');
  boxEl.textContent=item.label;
  boxEl.style.left=cfg.x+'%';boxEl.style.top=cfg.y+'%';
  boxEl.style.setProperty('--hud-scale',String(cfg.s));
  boxEl.style.setProperty('--hud-op',String(cfg.o));
  boxEl.onpointerdown=e=>{
   e.preventDefault();selectedHudId=item.id;
   syncHudSliders();
   Array.from(stage.children).forEach(c=>c.classList.toggle('sel',c===boxEl));
   boxEl.setPointerCapture(e.pointerId);
   const startX=e.clientX,startY=e.clientY,origX=cfg.x,origY=cfg.y;
   boxEl.onpointermove=ev=>{
    const nx=clamp(origX+((ev.clientX-startX)/Math.max(1,innerWidth))*100,4,96);
    const ny=clamp(origY+((ev.clientY-startY)/Math.max(1,innerHeight))*100,5,95);
    cfg.x=+nx.toFixed(2);cfg.y=+ny.toFixed(2);
    draftLayout[item.id]=cfg;
    boxEl.style.left=cfg.x+'%';boxEl.style.top=cfg.y+'%';
   };
   boxEl.onpointerup=()=>{boxEl.onpointermove=null;boxEl.onpointerup=null};
  };
  stage.append(boxEl);
 }
 syncHudSliders();
}
function syncHudSliders(){
 const meta=HUD_ITEMS.find(i=>i.id===selectedHudId)||HUD_ITEMS[0];
 const cfg=draftLayout[meta.id]||(draftLayout[meta.id]={x:meta.x,y:meta.y,s:1,o:1});
 $('hudSelName').textContent='العنصر: '+meta.label;
 $('hudScale').value=String(cfg.s);$('hudScaleVal').textContent=Math.round(cfg.s*100)+'%';
 $('hudOpacity').value=String(cfg.o);$('hudOpVal').textContent=Math.round(cfg.o*100)+'%';
}
$('openHudEditor').onclick=()=>{
 $('settingsModal').hidden=true;
 draftLayout={};
 for(const item of HUD_ITEMS){
  const cur=hudLayout[item.id];
  draftLayout[item.id]=cur?{x:cur.x,y:cur.y,s:cur.s||1,o:cur.o||1}:{x:item.x,y:item.y,s:1,o:1};
 }
 $('hudEditor').hidden=false;
 renderHudEditor();
};
$('hudScale').oninput=e=>{
 if(!draftLayout)return;
 const v=clamp(+e.target.value,0.6,1.6);
 draftLayout[selectedHudId].s=v;
 $('hudScaleVal').textContent=Math.round(v*100)+'%';
 renderHudEditor();
};
$('hudOpacity').oninput=e=>{
 if(!draftLayout)return;
 const v=clamp(+e.target.value,0.35,1);
 draftLayout[selectedHudId].o=v;
 $('hudOpVal').textContent=Math.round(v*100)+'%';
 renderHudEditor();
};
$('hudReset').onclick=()=>{
 hudLayout={};saveLocal('azm.hudLayout.1',hudLayout);applyHudLayout();
 draftLayout={};for(const item of HUD_ITEMS)draftLayout[item.id]={x:item.x,y:item.y,s:1,o:1};
 renderHudEditor();fx(660,.14,.1);
};
$('hudCancel').onclick=()=>{$('hudEditor').hidden=true};
$('hudSave').onclick=()=>{
 hudLayout=draftLayout||{};
 saveLocal('azm.hudLayout.1',hudLayout);
 applyHudLayout();
 $('hudEditor').hidden=true;
 fx(988,.2,.14);
};
const tokenMat=new T.MeshStandardMaterial({color:0xffc83a,emissive:0x975900,metalness:.72,roughness:.27});
const medallion=new T.CylinderGeometry(.54,.54,.136,40),edgeCoin=new T.TorusGeometry(.451,.041,8,42);
const coinObjects=[];
function placeCoins(){
 for(let c of coinObjects)c.visible=false;
 gates.forEach((gate,i)=>{
 let o=coinObjects[i];
 if(!o){
 o=group(course);skipWhenHidden(o);coinObjects.push(o);
 mesh(o,medallion,tokenMat).rotation.x=pi/2;
 for(let s of [-1,1]){
 mesh(o,edgeCoin,flat(0xfff0a3),0,0,s*.078);
 box(o,flat(0xfffbdc),0,0,s*.089,.36,.36,.021).rotation.z=pi/4
 }
 const shine=decal(glow,.56);shine.color.set(0xffc524);shine.blending=T.AdditiveBlending;
 box(o,shine,0,0,0,2.6,2.6,1,plane);
 floor(o,shine,0,-.93,0,2.1,2.1)
 }
 // The adjacent lane must be clear even at double barriers.
 let lane=gate.lanes.find(k=>[-1,1].some(n=>Math.abs(k+n)<=1&&!gate.lanes.includes(k+n)));
 let margin=clamp((i?gate.d-gates[i-1].d:135)*.45,43,55);
 gate.coin={x:lane*4,d:gate.d-margin,spent:false,o};
 o.position.set(lane*4,1.08,-gate.coin.d);o.visible=false
 })
}
function collect(gate,p){
 let c=gate?.coin;
 if(!c||c.spent||p.d<c.d)return;
 c.spent=true;c.o.visible=false;
 if(Math.abs(p.x-c.x)<1.17){
 award(5);fx(1290,.18,.13);$('earned').classList.remove('flash');requestAnimationFrame(()=>$('earned').classList.add('flash'))
 }
}
function animateCoins(){
 for(let gate of gates){
 let c=gate.coin;if(!c)continue;
 c.o.visible=!c.spent&&c.d-player.d<220&&c.d>=player.d;
 if(c.o.visible){c.o.rotation.y=.8*Math.sin(elapsed*4+c.d);c.o.position.y=1.1+.089*Math.sin(elapsed*5+c.d)}
 }
}

const names=['الصحراء','مدينة النيون','الساحل'];
function getLocal(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}}
function saveLocal(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}}
let records=getLocal('azm.segments',[]);
if(!Array.isArray(records))records=[];
function setLength(long,solo=false){
 passRequest++;alpine=solo&&!long;
 $('pass7').classList.toggle('on',alpine);
 $('maps').hidden=$('mapLabel').hidden=alpine;
 $('passNote').hidden=!alpine;
 endless=long;refreshShop();$('long').classList.toggle('on',long);$('short').classList.toggle('on',!long&&!alpine);
 $('brand').innerHTML=(alpine?'ممر الألب • ٢٠ كم':long?'دراق • لا نهائي':'دراق • ١٦٠٠ متر')+'<br>واحد ضد واحد';
 $('start').textContent=alpine?'انطلق في ممر الألب':long?'انطلق  •  جولة كل ٥ كم':'ابدأ السباق　 ❮❮'
}
$('pass7').onclick=()=>setLength(false,true);$('short').onclick=()=>setLength(false);$('long').onclick=()=>setLength(true);
$('historyBtn').onclick=()=>{
 let list=$('rows');list.textContent=records.length?'':'أكمل أول جولة من ٥ كم لتظهر النتيجة هنا';
 let last;
 for(let entry of records){
 if(last!==entry.session){let h=document.createElement('small');h.textContent=new Date(entry.session).toLocaleString('ar-SA')+' • '+specs[entry.car][0];list.append(h);last=entry.session}
 let row=document.createElement('div');
 for(let val of [entry.km+' كم',names[entry.track],entry.win?'أنت':'المنافس',entry.t.toFixed(2)+' ث',entry.income!=null?'⬡ '+moneyText(entry.income):'']){
 let cell=document.createElement('span');cell.textContent=val;row.append(cell)
 }
 row.children[2].style.color=entry.win?'#48ffbb':'#ff8e63';list.append(row)
 }
 $('journal').hidden=false;$('journal').querySelector('article').scrollTop=0
};
$('closeLog').onclick=()=>$('journal').hidden=true;
function updateRound(){
 $('round').textContent=names[mapId]+'  •  أنت '+wins+'  |  المنافس '+(leg-wins)
}
function nextLeg(){
 const win=bot.sector<=leg, t=player.time;
 let bonus=win?awardWin():0;
 leg++;if(win)wins++;
 records.unshift({session,km:leg*5,track:mapId,car:carId,t:t-legStart,win,bonus,income:legMoney,level,rank:badge(wallet.mods[carId])});
 if(records.length>150)records.length=150;
 legMoney=0;
 legStart=t;
 setTimeout(()=>saveLocal('azm.segments',records),40);
 // Rebase coordinates under the covered interchange, never replace the actors.
 player.d-=finish;player.sector=leg;player.next=0;player.time=0;player.tanks=2;
 mapId=(firstMap+leg)%3;
 prepareLeg();updateRound();fx(win?990:340,.55);
 say((win?'فزت':'فاز المنافس')+' عند '+leg*5+' كم • '+(bonus?'+'+moneyText(bonus)+' عملة • ':'')+names[mapId],2.7)
}
function resolveCrossings(){
 if(!endless){if(bot.time||player.time)endRace();return}
 // Strictly compare interpolated timestamps when crossings share a physics step.
 function passBot(){
 if(level===3&&bot.sector>=leg)aiVictory();
 bot.d-=finish;bot.sector++;bot.next=0;bot.time=0;bot.tanks=2;bot.route=courseData(bot.sector)
 }
 if(bot.time&&(!player.time||bot.time<=player.time))passBot();
 if(player.time)nextLeg();
 if(bot.time)passBot()
}

// Curved, slotted palm leaves and eroded sandstone strata.
function frond(){
 let g=new T.PlaneGeometry(2,2,2,44),a=g.attributes.position;
 for(let i=0;i<a.count;i++){
 let u=a.getX(i),v=a.getY(i),t=(v+1)*.5;
 a.setXYZ(i,u*Math.sin(pi*t)**.6*(i%6<3?.52:1),3.9*Math.sin(t*pi)-1.3*u*u-2.1*t,v)
 }
 g.computeVertexNormals();return g
}
function crag(){
 let g=new T.IcosahedronGeometry(1,2),a=g.attributes.position;
 for(let i=0;i<a.count;i++){
 let x=a.getX(i),y=a.getY(i),z=a.getZ(i),k=1+.074*Math.sin(x*18+y*7)*Math.cos(23*z)+.045*Math.sin(y*41);
 a.setXYZ(i,x*k,Math.min(.88,y+.035*Math.sin(x*17+z*27)),z*k)
 }
 g.computeVertexNormals();return g
}


const fine=group(course),special=zones.map(z=>group(z)),moving=[],boats=[];
function scenery(){
 let posts=[],amber=[],pads=[],frames=[],roadside=[],broken=[];
 for(let i=-3;i<525;i++){
 let z=-i*10;
 for(let s of [-1,1]){
 amber.push([s*6.869,.58,z,.06,.091,.197]);
 posts.push([s*6.95,.717,z,.202,.043,10]);
 pads.push([s*2,.028,z,.127,.029,.204]);
 if(i%4===0)roadside.push([s*6.62,.49,z,.09,.983,.093]);
 for(let k=0;k<3;k++)broken.push([s*(8+Math.random()*7),.034,z+Math.random()*10,.09+Math.random()*.42,.15+Math.random()*.39,.28+Math.random()*.43,Math.random()*6])
 }
 }
 instances(fine,cube,steel,posts);instances(fine,cube,flat(0xffb345),amber);instances(fine,cube,stripes,pads);
 instances(fine,cube,stripes,roadside);instances(special[0],new T.DodecahedronGeometry(.83),stone,broken);
 // Service areas, wind farms, and trussed overpasses.
 let cream=mat(0xd9c7ac),rust=mat(0x955b3c),concrete=mat(0x73777e),orange=flat(0xff6a24);
 const pumpSign=sign('محطة الوادي','#06745e'),portSign=sign('الميناء  ↑','#145091');
 for(let d of [340,1140,2020,3790,4720]){
 let p=group(special[0],d===1140?-19:19,0,-d);
 box(p,cream,0,4,0,13,.55,18);box(p,orange,0,4.08,0,13.1,.16,18.1);
 for(let s of [-1,1])for(let j of [-1,1]){
 box(p,steel,s*4,2,j*6,.26,4,.26);
 box(p,cream,s*4,1,j*6,1,2,1.3);box(p,black,s*4,1.2,j*6+.67,.76,.64,.04)
 }
 box(p,concrete,0,0,0,16,.16,23);box(p,pumpSign,0,5,8,8,2,.25);batch(p)
 }
 for(let i=0;i<33;i++){
 let p=group(special[0],(i%2?-1:1)*(29+i%4*9),0,-100-Math.floor(i/6)*921-i%6*42);
 mesh(p,new T.CylinderGeometry(.33,.83,24,12),cream,0,12,0);
 let rotor=group(p,0,24,1);moving.push(rotor);rotor.rotation.z=i;
 box(rotor,cream,0,0,0,.9,.9,1.8,orb);
 for(let a=0;a<3;a++){let f=group(rotor);f.rotation.z=a*2*pi/3;box(f,cream,0,5.84,0,.47,6.06,.197,orb)}
 }
 for(let id=0;id<3;id++)for(let d of [[610,1550,3190,4580],[210,720,1380,2210,2750,4020,4780],[400,1920,3160,4490]][id]){
 let p=group(special[id],0,0,-d),m=id===2?rust:concrete;
 box(p,m,0,7,0,64,.86,9);
 for(let s of [-1,1]){
 box(p,m,s*9,3.4,0,1.28,7,6);
 box(p,steel,0,8.41,s*4.3,64,.09,.12);
 box(p,id===1?neon:cream,0,7.78,s*4.44,64,.36,.12);
 for(let j=-17;j<=17;j++)box(p,steel,j*1.72,8,s*4.3,.1,1,.12);
 }
 if(id===2)box(p,portSign,0,7,4.7,6,1.59,.12);
 batch(p)
 }
 let spots=[],coronas=[];
 for(let i=0;i<234;i++)for(let s of [-1,1]){
 spots.push([s*4,.036,-i*22,8.1,15,1,0,0,-pi/2]);
 coronas.push([s*5.16,7.35,-i*22+.28,3.1,2.8,1])
 }
 let lamps=decal(glow,.48);lamps.blending=T.AdditiveBlending;lamps.color.set(0xc4edff);
 let pools=decal(glow,.26);pools.blending=T.AdditiveBlending;pools.color.set(0x84d6ff);
 instances(special[1],plane,lamps,coronas);instances(special[1],plane,pools,spots);

 // Coastal marinas, sailboats and red-striped lighthouses.
 for(let d of [279,820,1540,1870,2720,3230,4360,4830]){
 let p=group(special[2],-19,0,-d);
 box(p,cream,0,.18,0,13,.55,12);
 for(let j=0;j<6;j++)mesh(p,new T.CylinderGeometry(2.7-j*.23,2.93-j*.23,2.31,32),j%2?cream:rust,0,1.44+j*2.3,0);
 mesh(p,new T.CylinderGeometry(2,2,.35,24),black,0,14.1,0);
 mesh(p,new T.CylinderGeometry(1.23,1.23,1.94,24),flat(0xffeabc),0,15.05,0);
 mesh(p,new T.ConeGeometry(1.89,1.7,24),rust,0,16.79,0);batch(p)
 }
 for(let i=0;i<66;i++){
 let p=group(special[2],-29-Math.random()*43,.28,-i*78);
 p.userData.boat=i;boats.push(p);
 box(p,cream,0,0,0,5,1,1.5,orb);box(p,black,0,5,0,.095,10,.1);
 let sail=new T.BufferGeometry();sail.setAttribute('position',new T.Float32BufferAttribute([.1,1,0,4.3,1,0,.1,10,0,-.1,1,0,-.1,8,0,-3.8,1,0],3));sail.computeVertexNormals();mesh(p,sail,flat(i%3?0xffedd8:0xff9368))
 }
}
scenery();

const lacquer=new Set([glass,silver]);
for(let model of [...fleet,rival])model.root.traverse(o=>{
 if(o.material?.isMeshPhysicalMaterial||o.material?.metalness>.59)lacquer.add(o.material);
 if(o.isMesh&&!o.material.transparent){o.castShadow=true;o.receiveShadow=true}
});
scene.add(sun.target);
sun.shadow.camera.left=-25;sun.shadow.camera.right=25;sun.shadow.camera.top=36;sun.shadow.camera.bottom=-36;
sun.shadow.camera.near=.5;sun.shadow.camera.far=159;sun.shadow.bias=-.00018;sun.shadow.normalBias=.045;
sun.shadow.camera.updateProjectionMatrix();renderer.shadowMap.type=T.PCFSoftShadowMap;
for(let p of [...special,arch,garage,...zones])p.traverse(o=>{
 if(o.isMesh&&!o.material.transparent&&o.material!==stone&&!o.userData.city)o.castShadow=true
});
course.traverse(o=>{if(o.material===road||o.material===terrain||o.material===steel||o.material===stone)o.receiveShadow=true});
garage.traverse(o=>{if(o.isMesh){o.receiveShadow=o.material===pad;o.castShadow=false}});
const spill=decal(glow,.5);spill.color.set(0xff1026);spill.blending=T.AdditiveBlending;
const beams=decal(glow,.68);beams.color.set(0xe4f7ff);beams.blending=T.AdditiveBlending;
let glows=[];
for(let model of [...fleet,rival]){
 let p=group(model.root);glows.push(p);
 for(let s of [-1,1]){
 floor(p,spill,s*.71,.049,2.76,1.8,4);
 floor(p,beams,s*1.12,.046,-7,5.6,16);

 }
}

road.bumpMap=asphalt;road.bumpScale=.023;
let probeKey='';
function setGraphics(value){
 dirty=shadowDue=true;renderer.shadowMap.autoUpdate=false;
 preset=clamp(Math.floor(Number(value)||0),0,4);$('quality').selectedIndex=preset;
 saveLocal('azm.graphics',preset);quality=1.5;probeKey='';
 let pixels=[1024,512,1024,2048,4096][preset];pixels=Math.min(renderer.capabilities.maxTextureSize,pixels);
 if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null}
 sun.shadow.mapSize.set(pixels,pixels);renderer.shadowMap.enabled=preset!==1;
 special.forEach(z=>z.visible=true);fine.visible=preset!==1;
 const aniso=Math.min(renderer.capabilities.getMaxAnisotropy(),[4,2,8,12,16][preset]);
 asphalt.anisotropy=aniso;asphalt.needsUpdate=true;
 for(const tx of [road.map,road.normalMap])if(tx){tx.anisotropy=aniso;tx.needsUpdate=true}
 resize()
}
$('quality').onchange=e=>{setGraphics(e.target.selectedIndex);e.target.blur()};
// Photographic surfaces and environment lighting. Preserve procedural materials if a texture fails.
const reflectionMaps=[],panoramas=[],worldLoader=new T.TextureLoader(),photographs=['kloofendal_38d_partly_cloudy_puresky','modern_buildings_night','qwantani_sunset_puresky'];
function photo(name,done){
 worldLoader.load('media/'+name+'.jpg',t=>{t.colorSpace=T.SRGBColorSpace;dirty=true;done(t)})
}
function requestSky(i){
 if(panoramas[i]!==undefined)return;
 panoramas[i]=null;
 photo(photographs[i],t=>{
 t.mapping=T.EquirectangularReflectionMapping;panoramas[i]=i===1?null:t;probeKey='';
 const ground=['#7a5b40','#1b2234','#34273b'][i]||'#262632';
 const sky=texture(512,256,c=>{
 c.drawImage(t.image,0,0,512,256);
 const lower=c.createLinearGradient(0,120,0,177);
 lower.addColorStop(0,'#22252a00');lower.addColorStop(1,ground);
 c.fillStyle=lower;c.fillRect(0,120,512,136)
 });
 sky.mapping=T.EquirectangularReflectionMapping;reflectionMaps[i]=sky;
 renderer.initTexture(sky);if(i!==1)renderer.initTexture(t);
 if(i===1)t.dispose()
 })
}
function surface(name,materials,u,v,scale){
 for(let suffix of ['diff','nor_gl'])photo(name+'_'+suffix,t=>{
 t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(u,v);t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
 if(suffix==='nor_gl')t.colorSpace=T.NoColorSpace;
 for(let m of materials){
 if(suffix==='diff')m.map=t;else{m.bumpMap=null;m.normalMap=t;m.normalScale.setScalar(scale)}
 m.needsUpdate=true
 }
 })
}

surface('clean_asphalt',[road],2,771,.41);
surface('rock_face_03',[stone,cliffs],4,3,1.13);
surface('sand_01',[terrain],36,186,.48);
surface('sand_01',[dune],3,2,.58);
stone.color.set(0xdfaa80);
// Two scrolling scales of a mipmapped noise field. The mip chain filters
// distant wavelets so the sun trail stays stable when the camera moves.
const chop=new T.DataTexture(new Uint8Array(128*128*4),128,128);
for(let i=0;i<chop.image.data.length;i++)chop.image.data[i]=Math.random()*256;
chop.wrapS=chop.wrapT=T.RepeatWrapping;chop.generateMipmaps=true;
chop.magFilter=T.LinearFilter;chop.minFilter=T.LinearMipmapLinearFilter;chop.needsUpdate=true;
const sea=new T.ShaderMaterial({
 uniforms:{t:{value:0},ripples:{value:chop}},
 vertexShader:`varying vec3 vWorld;
 void main(){vWorld=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vWorld,1.);}`,
 fragmentShader:`varying vec3 vWorld;uniform float t;uniform sampler2D ripples;
 void main(){
 vec3 ray=vWorld-cameraPosition; float range=length(ray);vec3 dir=normalize(ray);
 vec2 p=vWorld.xz*vec2(.006,.021);
 vec2 a=texture2D(ripples,p+vec2(.003,.006)*t).rg;
 vec2 b=texture2D(ripples,p*2.9-vec2(.009,.004)*t).ba;
 vec2 h=mix(a,b,.38)-.5;
 float sky=pow(clamp(1.+dir.y+h.y*.21,0.,1.),4.);
 vec3 col=mix(vec3(.012,.104,.147),vec3(.42,.32,.32),sky);
 float trail=abs(dir.x+.245+h.x*.29);
 float swell=sin(vWorld.x*1.72+1.2*t+h.x*2.+vWorld.z*.21);
 col+=vec3(.095,.113,.12)*smoothstep(.63,1.,swell)*(.54+h.y)*(1.-smoothstep(18.,94.,range));
 col+=vec3(1.,.487,.18)*(.39/(1.+trail*trail*94.)+1.8*(1.-smoothstep(.0,.043,trail))*smoothstep(.02,.28,h.y));
 float foam=1.-smoothstep(0.,1.3,abs(vWorld.x+14.31+h.x*1.5+.34*sin(t*1.9+vWorld.z*.6)));
 col=mix(col,vec3(.85,.82,.68),foam*(.44+h.y));
 col=mix(col,vec3(1.,.52,.23),smoothstep(74.,311.,range));
 gl_FragColor=vec4(col,1.);
 #include <colorspace_fragment>
 }`});

zones[2].traverse(o=>{if(o.material?.map===zones[2].userData.water)o.material=sea});
function landscape(){
 let bridge=zones[2],poles=[],wire=[],archBits=[],bulbs=[];
 for(let start of [490,1300,2480,4110]){
 for(let side of [-1,1]){
 for(let z of [start,start+175]){
 poles.push([side*8.4,17,-z,1.6,34,2.6]);
 archBits.push([0,30,-z,18,.95,1.8],[0,14,-z,18,.88,1.8])
 }
 for(let i=0;i<35;i++){
 let a=i*5,b=a+5,h=x=>6+27*((x-87.5)/87.5)**2;
 let y=h(a),delta=h(b)-y;
 wire.push([side*8.4,(h(a)+h(b))*.5,-start-a-2.5,.32,.32,Math.hypot(5,delta),0,0,Math.atan2(delta,5)]);
 poles.push([side*8.4,y*.5,-start-a,.073,y,.073]);
 bulbs.push([side*8.4,y+.14,-start-a,.18,.16,.18])
 }
 }
 }
 instances(bridge,cube,mat(0xbb4831),poles.concat(archBits));instances(bridge,cube,steel,wire);instances(bridge,cube,flat(0xffe2a8),bulbs);
 let pebbles=[];
 for(let i=0;i<850;i++){
 const size=.24+Math.random()*.85;
 pebbles.push([(i%2?1:-1)*(9+Math.random()*7),-.13,-6*i,size,size*.73,size*1.67,Math.random()*2])
 }
 instances(zones[0],new T.IcosahedronGeometry(1,0),stone,pebbles);

 // Reflective edge markings and short rubber streaks give scale at speed.
 let rubberMarks=[],rumble=[];
 for(let i=0;i<425;i++){
 let side=i%2===0?1:-1,z=-i*12.6;
 for(let k of [-1,1])rubberMarks.push([side*4+k*.75,.012,z,.21,.001,6+Math.random()*6,Math.sin(i)*.018]);
 rumble.push([side*6.46,.014,z,.29,.01,9])
 }
 instances(course,cube,new T.MeshBasicMaterial({color:0x111217,transparent:true,opacity:.18,depthWrite:false}),rubberMarks);
 instances(course,cube,steel,rumble)
}
// Scenery is streamed per biome. Opaque detail batches stay within a short visibility band.
const props=['date-palm-tree','coconut-palm-tree','glass-skyscraper-tower','modern-office-skyscraper'];
const propsCache=new Map(),detailRows=[];
async function loadProp(which){
 if(!propsCache.has(which)){
 const job=fetchModel(props[which]).then(({geo,diffuse,normal,orm})=>{
 let building=which>1;
 let material=new T.MeshStandardMaterial({map:diffuse,normalMap:normal,metalnessMap:orm,roughnessMap:orm,roughness:building?.59:.95,metalness:building?.86:.018,side:building?T.FrontSide:T.DoubleSide});
 if(building){material.emissiveMap=diffuse;material.emissive.set(which===2?0x96a6fa:0xffc092)}
 material.normalScale.setScalar(.75);return {geo,material}
 });
 propsCache.set(which,job)
 }
 return propsCache.get(which)
}
const built=[false,false,false];
async function populate(id){
 if(built[id]||preset===1)return;
 built[id]=true;
 const list=id===1?[2,3]:id===2?[0,1]:[0];
 try{
 for(let which of list){
 let {geo,material}=await loadProp(which);
 let p=group(zones[id]),layout=[];
 if(id===0){
 for(let center of [260,1160,1610,2050,2690,3410,4190,4650]){
 for(let k=0;k<6;k++){
 let side=(center%3===0?-1:1),h=4.3+Math.random()*4.6;
 layout.push([side*(10.8+Math.random()*4),-.32,-center+k*8,h*.69,h,h*.69,k*1.83])
 }
 }
 }else if(id===1){
 for(let i=0;i<36;i++){
 let s=i%2?1:-1,offset=which===2?0:68;
 let h=40+62*Math.abs(Math.sin(i*7.32)),w=13+Math.cos(i*3.17)*3;
 layout.push([s*(38+Math.sin(i*.51)*3.5),-.5,-35-i*140-offset,w,h,w,i*.041])
 }
 }else{
 for(let i=0;i<121;i++){
 let side=i%5===1?-1:1,h=6.4+2.9*Math.sin(i*2.2);
 layout.push([side*(10+Math.cos(i)*.85),-.22,-i*42-which*20,h*.65,h,h*.64,i*2.052])
 }
 }
 for(let j=0;j<layout.length;j++){
 let rows=layout.slice(j,j+1),o=instances(p,geo,material,rows);
 o.castShadow=true;o.receiveShadow=true;
 detailRows.push({o,id,lo:-rows[0][2]-260,hi:-rows.at(-1)[2]+80})
 }
 indexGroup(p,id,"props");p.removeFromParent()
 }
 if(id===2)fallbackPalms.visible=false
 }catch(err){console.warn('Scenery fallback',err.message);built[id]=false}
}
function roadDetail(){

 if(mapId===2)fallbackPalms.visible=preset===1||!detailRows.some(d=>d.id===2);
 if(endless&&player.d>4310)populate((mapId+1)%3)
}

landscape();valley();
// A separate quarter-size light pass preserves sharp road and dashboard edges.
const compositeCam=new T.OrthographicCamera(-1,1,1,-1,0,2);
const capture=new T.WebGLRenderTarget(1,1,{depthBuffer:true});
const gleam=new T.WebGLRenderTarget(1,1,{depthBuffer:false});
function screenPass(frag,uniforms){
 const p=new T.Scene(),m=new T.ShaderMaterial({uniforms,depthWrite:false,depthTest:false,
 vertexShader:`varying vec2 uv0;void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}`,fragmentShader:frag});
 const quad=mesh(p,new T.PlaneGeometry(2,2),m);quad.frustumCulled=false;return p
}
const highlights=screenPass(`varying vec2 uv0;uniform sampler2D frameMap;uniform vec2 inv;
void main(){
 vec3 total=vec3(0.);
 for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){
 vec3 c=texture2D(frameMap,uv0+vec2(float(x),float(y))*inv*1.8).rgb;
 total+=c*smoothstep(.67,.99,max(max(c.r,c.g),c.b));
 }
 gl_FragColor=vec4(total/9.,1.);
}`,{frameMap:{value:capture.texture},inv:{value:new T.Vector2()}});
const filterState={frameMap:{value:capture.texture},bright:{value:gleam.texture},inv:{value:new T.Vector2()},intensity:{value:0},pace:{value:0},grade:{value:new T.Vector3(1,1,1)}};
const polish=screenPass(`varying vec2 uv0;uniform sampler2D frameMap,bright;uniform vec2 inv;
uniform float pace,intensity;uniform vec3 grade;
void main(){
 vec2 p=uv0-.5;
 vec3 c=texture2D(frameMap,uv0).rgb;
 vec2 dd=inv*.94;
 vec3 a=texture2D(frameMap,uv0+vec2(dd.x,0.)).rgb;
 vec3 b=texture2D(frameMap,uv0-vec2(dd.x,0.)).rgb;
 vec3 d=texture2D(frameMap,uv0+vec2(0.,dd.y)).rgb;
 vec3 e=texture2D(frameMap,uv0-vec2(0.,dd.y)).rgb;
 vec3 lo=min(c,min(min(a,b),min(d,e))),hi=max(c,max(max(a,b),max(d,e)));
 vec3 detail=c-(a+b+d+e)*.25;
 vec3 weight=clamp(min(lo,1.-hi)/max(hi,vec3(.001)),0.,1.);
 c+=clamp(detail*(.09+.56*sqrt(weight)),vec3(-.018),vec3(.045));
 float speed=pace*smoothstep(.31,.59,length(p))*.36;
 vec3 trail=texture2D(frameMap,uv0-p*.014*pace).rgb;
 c=mix(c,trail,speed);
 vec2 dx=vec2(inv.x*5.4,inv.y*5.4);
 vec3 halo=texture2D(bright,uv0+dx).rgb+texture2D(bright,uv0-dx).rgb;
 dx.x=-dx.x;
 halo+=texture2D(bright,uv0+dx).rgb+texture2D(bright,uv0-dx).rgb;
 c=max(vec3(0.),c*grade)+halo*intensity*.25;
 float lum=dot(c,vec3(.2126,.7152,.0722));
 c=mix(vec3(lum),c,1.068);
 c*=1.-.39*dot(p,p);
 gl_FragColor=vec4(max(vec3(0.),c),1.);
 #include <colorspace_fragment>
}`,filterState);

function renderWorld(){
 refreshMirror();
 if(preset===1||preset===0&&quality<1){renderer.render(scene,cam);return}
 const w=renderer.domElement.width,h=renderer.domElement.height;
 if(w!==capture.width||h!==capture.height){
 capture.samples=renderer.capabilities.isWebGL2&&preset>=3?Math.min(2,renderer.capabilities.maxSamples):0;
 capture.setSize(w,h);gleam.setSize(Math.max(1,w>>2),Math.max(1,h>>2));
 filterState.inv.value.set(1/w,1/h);highlights.children[0].material.uniforms.inv.value.copy(filterState.inv.value)
 }
 let inRace=mode!=='menu';
 filterState.intensity.value=inRace&&mapId===1?.36:inRace?.175:.23;
 filterState.pace.value=inRace?clamp(player.v/124+(player.boost?.32:0),0,1):0;
 filterState.grade.value.set(...(!inRace?[1.04,1.04,1.08]:[[1.09,1.035,.975],[.99,1.05,1.18],[1.1,1,.95]][mapId]));
 renderer.setRenderTarget(capture);renderer.render(scene,cam);
 renderer.setRenderTarget(gleam);renderer.render(highlights,compositeCam);
 renderer.setRenderTarget(null);renderer.render(polish,compositeCam)
}
// Roadway illumination, vanishing-point signage, ridges and skyline landmarks.
const rimLight=new T.DirectionalLight(0xa6dfff,1.17);scene.add(rimLight,rimLight.target);
const rearBounce=add(scene,new T.PointLight(0xff1c0a,1.5,4,2));


const nextSigns=['المدينة','الشاطئ','الصحراء'].map(t=>sign(t+'   ↑','#116554'));
const boundary=group(course);
const directionBoard=box(boundary,nextSigns[0],0,6,-4840,8,1.86,.23);
for(let s of [-1,1]){
 box(boundary,steel,7.36*s,3,-4840,.27,6,.26);
 box(boundary,steel,4.18*s,6,-4840,6.32,.19,.14)
}

function lights(now){
 const race=mode!=='menu',z=race?-player.d:0;
 rimLight.position.set(35,17,z+32);rimLight.target.position.set(0,0,z);
 rimLight.color.set(!race?0xc8eaff:mapId===2?0xff9b60:mapId===1?0x8fdcff:0xfff1d4);
 rimLight.intensity=race?(mapId===1?2.2:1.04):1.94;
 rearBounce.visible=race&&preset!==1;
 if(race){
 rearBounce.position.set(player.x,.72,z+specs[carId][6]*.5+.3);
 rearBounce.intensity=player.shake||player.cut?4.8:mapId===1?2.2:.48;
 const gap=botDelta();rival.root.visible=!multi?.playing&&gap>-6&&gap<246;
 }
}


// Precompute a 40 m longitudinal index. Only attach cells touching the active
// interval. Terrain and bridge segments crossing a cell boundary keep their AABB.
const banks=[],visibleStatic=group(course),movingParents=new Set([...moving.map(r=>r.parent),...boats,...monorails]);
const staticRoots=new Set([fine,...special,...zones,fallbackPalms]);
const alwaysLive=new Set([visibleStatic,markers,arch,boundary,solar,tunnelStart,tunnelEnd,...fragments.map(f=>f.bit)]);
let visibilityKey='',epoch=0;
const ignoreMatrices=()=>{};
function indexGroup(parent,biome,kind='world'){
 let slots=new Map(),entries=[];
 function register(o){
 if(alwaysLive.has(o)||staticRoots.has(o))return;
 const bounds=new T.Box3().setFromObject(o);
 if(bounds.isEmpty())return;
 const near=-bounds.max.z,far=-bounds.min.z;
 let first=Math.floor(near/40),last=Math.floor(far/40);
 const row={o,near,far,last:-1,small:o.isInstancedMesh&&o.geometry===cube&&bounds.max.y<1};
 entries.push(row);
 for(let i=first;i<=last;i++){
 let bin=slots.get(i);if(!bin){bin=[];slots.set(i,bin)}bin.push(row)
 }
 o.removeFromParent();
 // Indexed parents and visibleStatic share the same local frame.
 if(!movingParents.has(o)){o.updateMatrixWorld(true);o.updateMatrixWorld=ignoreMatrices}
 }
 for(const o of [...parent.children])register(o);
 if(entries.length)banks.push({biome,kind,slots});
 visibilityKey=''
}
function buildIndex(){
 course.updateMatrixWorld(true);
 for(let b=0;b<3;b++){
 indexGroup(special[b],b);
 indexGroup(zones[b],b)
 }

 indexGroup(fine,-1,'trim');indexGroup(fallbackPalms,2,'fallback');
 indexGroup(course,-1);
 garage.updateMatrixWorld(true);garage.updateMatrixWorld=ignoreMatrices;
 for(let k of [arch,markers,tunnelEnd,tunnelStart,boundary])k.traverse(o=>{if(o.isMesh){o.updateMatrix();o.matrixAutoUpdate=false}});
}
function stream(){
 const cell=Math.floor(player.d/20),q=preset|| (quality<.94?1:2);
 const key=mapId+':'+cell+':'+q+':'+detailRows.length;
 if(visibilityKey===key)return;
 visibilityKey=key;epoch++;visibleStatic.clear();mirrored.clear();
 const min=cell*20-26,horizon=[0,222,300,375,432][q],max=cell*20+horizon+20;
 const a=Math.floor(min/40),b=Math.floor(max/40);
 for(let bank of banks){
 if(bank.biome!==-1&&bank.biome!==mapId)continue;
 if(bank.kind==='trim'&&q===1||bank.kind==='fallback'&&preset!==1&&detailRows.some(r=>r.id===2))continue;
 if(bank.kind==='props'&&preset===1)continue;
 for(let i=a;i<=b;i++){
 const bin=bank.slots.get(i);if(!bin)continue;
 for(let row of bin){
 if(row.last===epoch)continue;row.last=epoch;
 const end=row.small?min+200:bank.kind==='props'?min+[0,94,131,191,276][q]:max;
 if(row.near>end||row.far<min)continue;
 if(row.o.userData.lod){
 let l=row.near-player.d;
 row.o.geometry=l<(q===1?45:108)?row.o.userData.lod[0]:row.o.userData.lod[1]
 }
 if(row.o.userData.city&&row.near<min+183)showMirror(row.o);
 visibleStatic.add(row.o)
 }
 }
 }
}
function skipWhenHidden(o){
 const update=o.updateMatrixWorld;
 o.updateMatrixWorld=function(force){if(this.visible)update.call(this,force)}
}
buildIndex();
for(let root of [course,garage,rival.root,...fleet.map(f=>f.root),arch,markers,tunnelStart,tunnelEnd,boundary,...fragments.map(f=>f.bit)])skipWhenHidden(root);

setGraphics(getLocal('azm.graphics',0));
function details(now){
 const racing=mode!=='menu',z=racing?-player.d:0,night=racing&&mapId===1;
 sun.target.position.set(0,0,z-14);sun.position.set(racing&&mapId===2?-36:-29,night?57:mapId===2&&racing?26:48,z+(racing?-25:16));
 glows.forEach(g=>g.visible=night);
 if(racing&&alpine){updatePass(now);return}
 if(racing){
 scene.background=night?skies[1]:panoramas[mapId]||skies[mapId];
 sea.uniforms.t.value=now*.001;animateCoins();

 if(mapId===0)for(let o of moving)if(Math.abs(o.parent.position.z-z)<340)o.rotation.z=now*.00042+o.parent.position.z;
 if(mapId===2)for(let b of boats)if(Math.abs(b.position.z-z)<340){const ph=now*.0015+b.userData.boat;b.rotation.z=Math.sin(ph)*.045;b.position.y=.28+Math.cos(ph*1.3)*.09}
 }
 if(!racing)scene.background=backdrop;
 atmos.biome.value=racing?mapId:-1;
 atmos.travel.value=-z;
 if(racing){
 if(endless&&player.d>2500)prewarmMap((firstMap+leg+1)%3);
 tunnelStart.visible=endless&&leg>0&&player.d<102;
 tunnelEnd.visible=boundary.visible=endless&&player.d>4410;
 stream();
 if(!preset){
 const reduced=quality<.94;
 const limit=reduced?215:311;
 scene.fog.far=Math.min(scene.fog.far,limit);
 if(!endless)scene.fog.far=limit
 }
 }
 road.normalScale.setScalar(night?.3:.46);
 if(racing&&fleet[carId].surface)fleet[carId].surface.clearcoat=night?.97:.82;
 scene.environment=racing?(reflectionMaps[mapId]||env):env;
 scene.backgroundIntensity=racing?(night?.38:1.06):.36;
 if(racing){
 roadDetail();const under=roadside(now);sun.intensity=[2.7,.67,2.11][mapId]*(1-.93*under);
 skyLight.intensity=mix([1.65,.78,1.2][mapId],.72,under);
 scene.backgroundIntensity*=1-.96*under;
 }
 const key=racing?'map'+mapId:'studio';
 if(probeKey!==key){
 probeKey=key;
 for(const m of lacquer)m.envMapIntensity=racing?(night?1.98:1.14):1.37
 }
}

// The alpine event has its own course, finish, streaming window and records.
let passRequest=0,alpine=false,passAssets=null,loadingPass=null,passCell=-500;
const mountains=group(scene),cells7=new Map();
mountains.visible=false;
const sectors7=['منحدر الصنوبر','ضفاف البحيرة','الممر الصخري','قمة الغيوم','وادي التنوب','الجرف الشرقي','بحيرة المرآة','الغابة العليا','جسر القمة','النزول الأخير'];
async function preloadPass(){
 if(passAssets)return;
 if(loadingPass)return loadingPass;
 loadingPass=(async()=>{
 const images=['alps.jpg','aerial_grass_rock.jpg','mountainsideDiffuse.jpg','mountainsidenor_gl.jpg','rock_moss_set_01Diffuse.jpg','fira.webp','firb.webp','firc.webp','rocky_terrain_02Diffuse.jpg'];
 const [path,cliff,stones,...photos]=await Promise.all(['pass','crags','moss'].map(downloadGeometry).concat(images.map(n=>worldLoader.loadAsync('media/'+n))));
 photos.forEach((t,i)=>{
 t.colorSpace=i===3?T.NoColorSpace:T.SRGBColorSpace;
 if(i<5||i===8)t.wrapS=t.wrapT=T.RepeatWrapping;
 t.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy())
 });
 const [sky,meadow,rock,detail,lichen]=photos;
 sky.mapping=T.EquirectangularReflectionMapping;
 const env7=texture(512,256,c=>c.drawImage(sky.image,0,0,512,256));env7.mapping=T.EquirectangularReflectionMapping;
 const grass=new T.MeshStandardMaterial({map:meadow,roughness:.96,side:T.DoubleSide,vertexColors:true});
 const rockMat=new T.MeshStandardMaterial({map:rock,normalMap:detail,roughness:.91,side:T.DoubleSide});
 const boulder=new T.MeshStandardMaterial({map:lichen,roughness:1,side:T.DoubleSide});
 const fir=photos.slice(5,8).map(t=>new T.MeshBasicMaterial({map:t,alphaTest:.37,side:T.DoubleSide,color:0xe7f4db}));
 const verge=new T.MeshStandardMaterial({map:photos[8],roughness:1,side:T.DoubleSide});
 const tarmac=new T.MeshStandardMaterial({color:0xe2e2e2,roughness:.79,side:T.DoubleSide});
 // Use untransformed route UV coordinates for wear so it follows every bend.
 tarmac.onBeforeCompile=sh=>{
 sh.vertexShader='varying vec2 stripUV;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n stripUV=uv;');
 sh.fragmentShader='varying vec2 stripUV;\n'+sh.fragmentShader.replace('#include <opaque_fragment>',`
 float lateral=14.*stripUV.x-7.;
 float trackWear=1.-smoothstep(.08,.55,abs(abs(mod(lateral+2.,4.)-2.)-.81));
 float edgeShade=smoothstep(5.92,7.,abs(lateral));
 float surfaceDetail=1.-smoothstep(39.,113.,length(vViewPosition));
 float edgeDust=.5+.5*sin(stripUV.y*1267.+lateral);
 outgoingLight*=1.-surfaceDetail*(trackWear*.19+edgeShade*.26);
 outgoingLight+=vec3(.058,.045,.034)*edgeDust*edgeShade;
 #include <opaque_fragment>`);
 };
 function unpack(buf){
 const data=new T.InterleavedBuffer(new Float32Array(buf),8),g=new T.BufferGeometry();
 for(const [attr,n,off] of [['position',3,0],['normal',3,3],['uv',2,6]])g.setAttribute(attr,new T.InterleavedBufferAttribute(data,n,off));
 return g
 }
 const signage=sectors7.map((n,i)=>sign('↑   '+n+'   •   '+(i*2)+' كم','#075044'));
 const finishMat=sign('النهاية   •   ٢٠ كم','#ba3317');
 const pineShape=new T.PlaneGeometry(1,1);pineShape.translate(0,.5,0);
 const shadowMat=decal(shadow,.69);
 const lakeMat=new T.MeshStandardMaterial({metalness:.74,roughness:.09,color:0x2b6e7f,side:T.DoubleSide});
 const pineShadow=new T.PlaneGeometry();pineShadow.rotateX(-pi/2);
 passAssets={data:new DataView(path),sky,env7,grass,rockMat,boulder,fir,verge,tarmac,crags:unpack(cliff),stone:unpack(stones),signage,finishMat,pineShape,pineShadow,shadowMat,lakeMat}
 })().finally(()=>loadingPass=null);
 return loadingPass
}
function track7(d){
 const f=clamp((d+100)*.25,0,5149.999),n=Math.floor(f),a=n*84,dv=passAssets.data;
 function get(k){return mix(dv.getFloat32(a+k,true),dv.getFloat32(a+k+84,true),f-n)}
 const yaw=get(12),pitch=get(16),x=get(0),y=get(4),z=get(8),cs=Math.cos(yaw),sn=Math.sin(yaw);
 return {x,y,z,yaw,pitch,at:(u,h=0)=>new T.Vector3(x+cs*u,y+h,z+sn*u),height:(side,k)=>{
 const offset=a+20+2*(k+(side>0?16:0));
 return .01*mix(dv.getInt16(offset,true),dv.getInt16(offset+84,true),f-n)
 }}
}
function buildCell7(id,q){
 const pack=passAssets,node=new T.Group(),lo=id*100;
 let state=Math.imul(id+150,119954089),rnd=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
 const trail=Array.from({length:26},(_,i)=>track7(lo+i*4));
 const off=[0,7.2,8,10,13,17,22,27,35,45,61,82,108,145,190,275];
 let groups=new Map();
 function item(g,m,xyz,w,h,l,yaw=0,pitch=0,roll=0,color=null){
 let rows=groups.get(m);if(!rows){rows=[];groups.set(m,rows)}
 rows.push({g,xyz,w,h,l,yaw,pitch,roll,color})
 }
 function ribbon(mat,cols,s,height,uv){
 let p=[],c=[],u=[],ix=[],n=cols.length;
 for(let j=0;j<=25;j++)for(let k=0;k<n;k++){
 const t=trail[j],x=cols[k],h=height(t,x,k),a=j*n+k;
 p.push(...t.at(x*s,h).toArray());u.push(...uv(j,k,x));
 const light=clamp(.78+.17*Math.sin(x*.18+(lo+4*j)*.049)+h*.003,.51,1);
 c.push(light,light,.94*light);
 if(j&&k){
 if(s>0)ix.push(a-n-1,a-n,a,a-n-1,a,a-1);
 else ix.push(a-n-1,a,a-n,a-n-1,a-1,a)
 }
 }
 const g=new T.BufferGeometry();g.setIndex(ix);
 for(const [key,arr,size] of [['position',p,3],['uv',u,2],['color',c,3]])g.setAttribute(key,new T.Float32BufferAttribute(arr,size));
 g.computeVertexNormals();g.userData.unique=true;
 const o=mesh(node,g,mat);o.receiveShadow=true
 }
 ribbon(pack.tarmac,[-7,7],1,()=>0,(j,k)=>[k,(lo+j*4)/5420]);
 const lake=(lo>=3400&&lo<5900)||(lo>=12600&&lo<14100);
 for(let s of [-1,1]){
 ribbon(pack.grass,off.slice(2),s,(t,x,k)=>t.height(s,k+2),(j,k,x)=>[x/22,(lo+j*4)/22]);
 ribbon(pack.verge,[7,8.12],s,(t,x,k)=>k?-.133:-.009,(j,k,x)=>[x/4,j]);
 if(s<0&&lake)ribbon(pack.lakeMat,[13,108],s,()=>-1.49,(j,k)=>[k,j]);
 for(let j=0;j<25;j++){
 const t=trail[j],p=track7(lo+j*4+2);
 item(cube,gold,p.at(s*6.26,.012),.127,.018,4.04,-p.yaw,p.pitch);
 item(cube,steel,p.at(s*6.98,.638),.148,.254,4.025,-p.yaw,p.pitch);
 item(cube,steel,t.at(s*6.98,.363),.112,.726,.144,-t.yaw);
 if((j+id*25)%2===0)item(cube,stripes,t.at(s*2,.014),.137,.016,4,-t.yaw,t.pitch);
 if(j%4===0)item(cube,red,t.at(s*6.89,.68),.055,.118,.143,-t.yaw);
 }
 const density=[1,.96,.41,.17,.43,1,.36,1,.26,.68][Math.max(0,Math.floor(lo/2000))%10];
 if(!(s<0&&lake)){
 for(let i=0;i<(q===1?23:44)*density;i++){
 let t=track7(lo+100*rnd()),k=3+Math.floor(rnd()*7),size=(8+rnd()*14)*(k<5?.76:1),a=rnd()*3;
 const foot=t.at(s*off[k],t.height(s,k)-.59);
 let mat=pack.fir[i%7===1?2:i%2];
 for(let angle of [a,a+pi/2])item(pack.pineShape,mat,foot,size*.438,size,1,angle,0,0,new T.Color().setScalar(.64+.36*rnd()));
 if(k<6)item(pack.pineShadow,pack.shadowMat,foot.clone().add(new T.Vector3(.35,.68,.6)),6,1,9,-t.yaw,t.pitch)
 }
 if((id+3*s)%4===0||density<.44){
 const t=trail[11],k=7,ht=18+rnd()*23;
 item(pack.crags,pack.rockMat,t.at(s*off[k],t.height(s,k)+ht*.31),ht*1.41,ht,ht*.58,-t.yaw-s*pi/2)
 }
 for(let j=0;j<3;j++){
 let t=trail[Math.floor(rnd()*25)],k=3+j,h=1+rnd()*3;
 item(pack.stone,pack.boulder,t.at(s*off[k],t.height(s,k)+h*.16),h*1.61,h,h*1.73,rnd()*3)
 }
 }
 if(id>=0&&id%5===0){
 const t=trail[5];
 item(cube,steel,t.at(s*8,2.5),.16,5,.16,-t.yaw);
 item(cube,black,t.at(s*8,5),.84,.14,.38,-t.yaw);
 item(cube,led,t.at(s*8,4.89),.61,.066,.31,-t.yaw)
 }
 }
 if(id>=0&&id<=200&&id%20===0){
 const t=trail[0];for(const s of [-1,1])item(cube,steel,t.at(s*7.44,3),.31,6,.32,-t.yaw);
 item(cube,steel,t.at(0,6),15.2,.31,.33,-t.yaw);
 item(cube,id===200?pack.finishMat:pack.signage[id/20],t.at(0,5.31),10.5,1.72,.2,-t.yaw);
 if(id===200)for(let j=0;j<24;j++)for(let k=0;k<2;k++)item(cube,(j+k)%2?black:stripes,track7(20000+k*.49).at(j*.5-5.75,.032),.5,.022,.48,-t.yaw,t.pitch)
 }
 if([8,24,69,78,98,118,151,169,187].includes(id)){
 for(let j=1;j<24;j+=2){
 const t=trail[j];
 item(cube,steel,t.at(0,7.8),16.43,.48,1.14,-t.yaw,t.pitch);
 for(let s of [-1,1]){
 item(cube,steel,t.at(s*7.71,3.83),.48,7.84,1.05,-t.yaw);
 item(cube,led,t.at(s*4,7.52),3.48,.077,.23,-t.yaw,t.pitch)
 }
 }
 }
 if([38,39,40,41,42,129,130,131,132,133].includes(id)){
 const start=id<100?38:129;
 for(let side of [-1,1]){
 for(let j=0;j<25;j++){
 const t=trail[j],at=((id-start)*100+j*4)%200;
 const h=x=>8+24*((x-100)/100)**2;
 if(at===0||((id===42||id===133)&&j===0)){
 item(cube,steel,t.at(side*8.6,16),1.37,34,2.4,-t.yaw);
 if(side>0)item(cube,stripes,t.at(0,31),18.3,1.52,2.34,-t.yaw)
 }
 if(id===42||id===133)break;
 if(j%2===0)item(cube,steel,t.at(side*8.6,h(at)/2),.103,h(at),.103,-t.yaw);
 const p=track7(lo+j*4+2),diff=h(at+4)-h(at);
 item(cube,red,p.at(side*8.6,h(at+2)),.24,.26,Math.hypot(4,diff)+.18,-p.yaw,p.pitch+Math.atan2(diff,4))
 }
 }
 }
 let temp=new T.Object3D();
 for(const [mat,rows] of groups){
 const o=new T.InstancedMesh(rows[0].g,mat,rows.length);node.add(o);
 rows.forEach(({xyz,w,h,l,yaw,pitch,roll,color},i)=>{
 temp.position.copy(xyz);temp.rotation.set(pitch,yaw,roll,'YXZ');temp.scale.set(w,h,l);temp.updateMatrix();o.setMatrixAt(i,temp.matrix);if(color)o.setColorAt(i,color)
 });
 o.castShadow=mat===steel||mat===pack.rockMat||mat===pack.boulder;
 o.receiveShadow=mat===steel
 }
 node.updateMatrixWorld(true);node.updateMatrixWorld=ignoreMatrices;
 mountains.add(node);cells7.set(id,node)
}
function clearPass(keepMin=Infinity,keepMax=-Infinity){
 for(const [key,node]of cells7)if(key<keepMin||key>keepMax){
 node.removeFromParent();node.traverse(o=>{if(o.isInstancedMesh)o.dispose();if(o.geometry?.userData.unique)o.geometry.dispose()});cells7.delete(key)
 }
}
function updatePass(now){
 const p=player,d=p.d,t=track7(d),q=preset||(quality<.96?1:2),first=Math.floor(d/100);
 const max=Math.min(204,first+[0,3,4,5,6][q]);
 if(passCell!==first*10+q){
 passCell=first*10+q;clearPass(first-1,max);
 for(let i=first-1;i<=max;i++)if(!cells7.has(i))buildCell7(i,q);
 $('round').textContent=sectors7[clamp(Math.floor(d/2000),0,9)]+'   •   '+(d*.001).toFixed(1)+' / 20 كم'
 }
 const a=passAssets;
 if(a.tarmac.map!==road.map||a.tarmac.normalMap!==road.normalMap){
 a.tarmac.map=road.map;a.tarmac.normalMap=road.normalMap;a.tarmac.normalScale.setScalar(.52);a.tarmac.needsUpdate=true
 }
 scene.fog.far=[0,255,361,448,525][q];scene.background=a.sky;scene.environment=a.env7;scene.backgroundIntensity=.93;
 atmos.travel.value=d;atmos.biome.value=0;
 const position=(obj,r,x,h,angle=0,roll=0)=>{
 obj.position.copy(r.at(x,h));obj.rotation.set(r.pitch,-r.yaw+angle,roll,'YXZ')
 };
 for(const car of (multi?.playing?multi.entries.map(e=>e.p):[player,bot])){
 const r=track7(car.d);
 position(car.model.root,r,car.x,.009,-car.roll*.112)
 }
 const pivot=t.at(0,0);
 sun.target.position.copy(pivot);sun.position.copy(pivot).add(new T.Vector3(-32,47,22));
 rimLight.target.position.copy(pivot);rimLight.position.copy(pivot).add(new T.Vector3(30,16,-41));
 rearBounce.position.copy(track7(d-2.7).at(p.x,.6));
 const portrait=cam.aspect<1,shake=p.shake*.13;
 cam.position.copy(t.at(p.x*(portrait?.84:.76),0)).add(new T.Vector3(0,(portrait?3.36:3.07)+p.v*.004+Math.random()*shake,portrait?8.54:7.54).applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(t.pitch,-t.yaw,0,'YXZ'))));
 cam.lookAt(track7(d+(portrait?8:10)).at(p.x*.54,.47));
 roadside(now);animateCoins();
 for(const item of obstacles)if(item.o.visible){
 let hit=item.struck?elapsed-item.struck:0;
 position(item.o,track7(item.d),item.lane*4+(item.dir||0)*hit*6,Math.max(0,hit*5.5-7*hit*hit),0,-hit*5)
 }
 for(const g of gates)if(g.coin.o.visible){
 const o=g.coin.o;position(o,track7(g.coin.d),g.coin.x,o.position.y,.8*Math.sin(elapsed*4+g.coin.d))
 }
}

// Each device simulates its own car immediately. The host alone drives AI.
// Shared epoch and seed give every device identical obstacle positions.
let multi=null
function destroyRemote(m){
 if(m.disposed)return
 m.disposed=true
 if(m.parts)retireCar(m)
 m.root.traverse(o=>{if(o.material)o.material.dispose()})
 m.root.removeFromParent()
}
function clearMulti(){
 if(!multi)return
 const saved=multi.saved
 for(const m of multi.remotes){
  m.root.visible=false
  if(!m.loading)destroyRemote(m)
  else m.loading.then(()=>destroyRemote(m),()=>destroyRemote(m))
 }
 for(const e of multi.entries||[])e.mark?.remove()
 multi=null
 $('netBoard').hidden=true;$('netBoard').replaceChildren()
 $('enemy').hidden=false;$('retry').hidden=false;$('retry').textContent='إعادة'
 $('again').disabled=false;$('again').textContent='إعادة السباق';$('home').textContent='القائمة'
 $('back').textContent='القائمة'
 carId=saved.carId;level=saved.level;mapId=firstMap=saved.mapId
 setLength(saved.endless,saved.alpine)
 mode='menu';menu();dirty=true
}
async function prepareMulti(state){
 clearMulti()
 const own=state.grid.find(e=>e.id===state.me)
 const M=multi={saved:{mapId,carId,level,endless,alpine},round:state.round,allowUpgrades:!!state.allowUpgrades,remotes:[],entries:[],connected:true,host:state.me===state.grid[0].id}
 passRequest++
 carId=own.car;level=1
 setLength(false,state.map===3)
 mapId=alpine?0:state.map
 select()
 // Drop spare showroom geometry so multiple detailed cars fit on phones.
 for(const m of Array.from(pool.keys()))if(m!==fleet[carId]&&m!==rival&&!m.isBot)retireCar(m)
 const tasks=[loadCar(fleet[carId])]
 if(alpine)tasks.push(preloadPass())
 const multiShades=['#ffbd62','#9eacff','#74ef90','#ff879b','#ffd84d','#c59bff','#63f5ff','#ff9f5a']
 for(const [i,seat] of state.grid.entries()){
  const local=seat.id===state.me
  const m=local?fleet[carId]:shell(seat.car,true)
  if(!local){
   m.remote=true;m.root.visible=false;skipWhenHidden(m.root)
   M.remotes.push(m);tasks.push(loadCar(m))
  }
  const p=driver(seat.car,[0,-1,1,0,-1,1,0,-1][i%8],m)
  p.d=-Math.floor(i/3)*7
  p.mods=Array.isArray(seat.mods)?seat.mods:[0,0]
  p.auto=!!seat.ai;p.skill=seat.skill??1
  M.entries.push({seat,p,local,sim:local||(seat.ai&&M.host),shade:multiShades[i%multiShades.length]})
 }
 await Promise.all(tasks)
 if(multi!==M)return
 if(M.entries.some(e=>!e.p.model.parts))throw Error('vehicle missing')
}
function beginMulti(state,clock){
 const M=multi
 if(!M||M.round!==state.round||M.playing)return
 M.playing=true;M.allowUpgrades=!!state.allowUpgrades;M.target=performance.now()+state.start-Date.now()-clock
 session=state.round;leg=wins=legStart=0;firstMap=mapId
 finish=state.distance||(alpine?20000:1600)
 player=M.entries.find(e=>e.local).p
 bot=M.entries.find(e=>!e.local).p
 for(const e of M.entries){
  if(e.seat.ai)e.p.route=courseData(0)
  if(!e.local){
   const dot=document.createElement('i');dot.className='netMark'
   dot.style.backgroundColor=e.shade;$('track').append(dot);e.mark=dot
  }
 }
 runMoney=legMoney=0;cashHUD()
 $('enemy').hidden=true;$('round').hidden=!alpine
 $('netBoard').hidden=false
 $('retry').hidden=!M.host;$('retry').textContent='للغرفة'
 $('home').textContent=M.host?'إغلاق الغرفة':'انسحاب'
 $('menu').hidden=$('tools').hidden=$('result').hidden=true;$('hud').hidden=false
 $('intelligence').hidden=true
 mode='race';signal=-1;elapsed=Math.min(-.001,(performance.now()-M.target)/1000);until=0
 garage.visible=rival.root.visible=false;course.visible=true
 shadowDue=true;prepareLeg()
 for(const e of M.entries){e.p.model.root.visible=true;drawCar(e.p,0)}
 display()
}
function multiSample(){
 if(!multi?.playing||mode!=='race')return []
 return multi.entries.filter(e=>e.sim).map(({seat,p})=>({
  id:seat.id,d:+Math.min(p.d,finish).toFixed(3),s:+p.v.toFixed(2),x:+p.x.toFixed(3),
  boost:+p.boost.toFixed(2),hit:+p.shake.toFixed(2),time:+p.time.toFixed(4),t:Math.max(0,+elapsed.toFixed(3))
 }))
}
function multiReceive(state){
 if(!multi?.playing)return
 for(const e of multi.entries){
  e.seat=state.grid.find(x=>x.id===e.seat.id)||e.seat
  if(e.sim)continue
  const v=state.live.find(x=>x.id===e.seat.id)
  if(v&&(!e.last||v.t>=e.last.t)){e.last=v;e.at=performance.now()}
 }
}
function stepMulti(dt){
 const M=multi
 for(const e of M.entries){
  const p=e.p
  if(e.seat.out)continue
  if(e.sim){integrate(p,dt);continue}
  const v=e.last
  if(!v)continue
  const gap=clamp(elapsed-v.t,0,.78)
  p.time=v.time;p.v=v.time||gap>=.78?0:v.s
  const goal=Math.min(finish,v.d+gap*v.s)
  p.d=v.time?finish:Math.abs(goal-p.d)>15?goal:mix(p.d+p.v*dt,goal,dt*11)
  const dx=v.x-p.x;p.x+=clamp(dx*16,-12,12)*dt
  p.roll=mix(p.roll,clamp(dx,-1,1),dt*10)
  p.boost=Math.max(0,v.boost-gap);p.shake=Math.max(0,v.hit-gap)
 }
}
function renderMulti(dt){
 for(const e of multi.entries){
  const p=e.p,m=p.model,delta=p.d-player.d
  m.root.visible=!e.seat.out&&(e.local||(delta>-9&&delta<230))
  if(!m.root.visible)continue
  if(!e.local){
   const fade=Math.abs(p.x-player.x)<1.95&&delta<4.9&&delta> -8.6
   if(fade!==!!e.ghost){
    e.ghost=fade
    for(const mat of m.finishes){
     const base=mat.userData.opacity
     mat.opacity=fade?.115*base:base;mat.transparent=fade||base<1
     mat.depthWrite=!mat.transparent;mat.needsUpdate=true
    }
    m.body.traverse(o=>{if(o.isMesh){o.userData.casts??=o.castShadow;o.castShadow=!fade&&o.userData.casts}})
   }
  }
  drawCar(p,dt)
 }
}
function multiDisplay(){
 const M=multi,ordered=[...M.entries].sort((a,b)=>Number(!!a.seat.out)-Number(!!b.seat.out)||
  (a.p.time||Infinity)-(b.p.time||Infinity)||b.p.d-a.p.d)
 const rank=ordered.findIndex(e=>e.local)+1
 $('selfName').textContent='أنت';$('oppName').textContent=ordered[0].local?'في الصدارة':ordered[0].seat.name
 $('best').textContent='المركز '+rank+' / '+ordered.length
 $('me').style.left=clamp(100*player.d/finish,0,100)+'%'
 const rows=[]
 for(const [i,e] of ordered.entries()){
  if(e.mark){e.mark.hidden=!!e.seat.out;e.mark.style.left=clamp(100*e.p.d/finish,0,100)+'%'}
  const lag=!e.sim&&elapsed>3&&(!e.at||performance.now()-e.at>2500)
  const distance=e.seat.out?'انسحب':e.p.time?'✓':lag?'…':e.local?'':Math.round(e.p.d-player.d)+' م'
  const label=(i+1)+'  '+(e.local?'أنت':e.seat.name)+'  '+distance
  rows.push(label)
 }
 const key=rows.join('|')+M.connected
 if(key!==M.key){
  M.key=key
  const board=$('netBoard');board.replaceChildren()
  rows.forEach((text,i)=>{
   const row=document.createElement('div'),dot=document.createElement('b'),e=ordered[i]
   dot.style.background=e.local?'#85eaff':e.shade;row.append(dot,text);row.className=e.local?'own':''
   board.append(row)
  })
  if(!M.connected){const info=document.createElement('em');info.textContent='استعادة الاتصال…';board.append(info)}
 }
 const winner=ordered.find(e=>e.p.time)
 if(winner)$('msg').textContent=player.time?'وصلت • بانتظار الترتيب':'تبقّى '+Math.max(0,Math.ceil(5+winner.p.time-elapsed))+' ث للحسم'
 else if(elapsed< -2.4)$('msg').textContent='انطلاق متزامن'
}
function multiResult(state){
 if(!multi)return
 mode='end'
 const rank=state.results.findIndex(v=>v.id===state.me)+1
 $('result').hidden=false;$('winner').textContent=rank===1&&state.results[0].time?'فزت بالسباق!':'ترتيبك '+rank+' من '+state.grid.length
 $('score').replaceChildren()
 state.results.forEach((r,i)=>{
  const seat=state.grid.find(e=>e.id===r.id)
  const line=document.createElement('div')
  line.textContent=(i+1)+' • '+seat.name+' — '+(r.time?r.time.toFixed(3)+' ث':r.out?'انسحب':Math.max(0,Math.floor(r.d))+' م')
  if(r.id===state.me)line.style.color='#85eaff'
  $('score').append(line)
 })
 $('again').disabled=!multi.host;$('again').textContent=multi.host?'جولة جديدة':'بانتظار المضيف'
 $('back').textContent=multi.host?'إغلاق الغرفة':'خروج'
}
window.raceLink={current:()=>carId,mods:id=>wallet.mods[id]||[0,0],audio(){if(!audio)soundInit();else if(audio.state==='suspended')audio.resume()},
 prepare:prepareMulti,begin:beginMulti,receive:multiReceive,sample:multiSample,result:multiResult,clear:clearMulti,
 connect(flag){if(multi)multi.connected=flag}}

menu();requestAnimationFrame(frame)

function createRenderer(options){
 try{
 const r=new T.WebGLRenderer(options);
 r.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();dirty=true});
 r.domElement.addEventListener('webglcontextrestored',()=>{dirty=shadowDue=true;probeKey='';resize()});
 return r
 }
 catch(error){
 document.body.insertAdjacentHTML('beforeend','<section id="noweb"><article><h2>تعذّر تشغيل العرض الثلاثي الأبعاد</h2><p>تحتاج اللعبة إلى WebGL. افتح الرابط في متصفح يدعم تسريع الرسوم، مثل كروم، ثم أعد المحاولة.</p><button class="go" id="reload">إعادة المحاولة</button><button id="noWebLobby">غرفة أونلاين</button></article></section>');
 document.getElementById('reload').onclick=()=>location.reload();throw error
 }
}
