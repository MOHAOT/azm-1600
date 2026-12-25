(()=>{
'use strict'
const $=id=>document.getElementById(id),engine=window.raceLink
let assetsReady=0,auth=null,room=null,generation=0,timer,active=0,shown='',prepared=0,onlineAt=0,launch=0,loading=false,clock=0,low=Infinity
const names=JSON.parse($('netCar').dataset.names)
for(const [i,name] of names.entries()){
 for(const id of ['netCar','botCar'])$(id).add(new Option(name,i))
}
$('botCar').value='6'
const invite=()=>location.origin+'/#room='+auth.code
const host=()=>room?.me===room?.grid[0].id
const mine=()=>room?.grid.find(x=>x.id===room.me)
const note=s=>$('netError').textContent=s
const posLabels=['صف ١ وسط','صف ١ يسار','صف ١ يمين','صف ٢ وسط','صف ٢ يسار','صف ٢ يمين','صف ٣ وسط','صف ٣ يسار']
function button(label,perform){
 const el=document.createElement('button')
 el.textContent=label
 el.onclick=()=>{el.disabled=true;perform().finally(()=>el.disabled=false)}
 return el
}
function openRoom(){
 $('network').hidden=false;$('joinPane').hidden=!!auth
 $('lobbyPane').hidden=$('waitPane').hidden=true
 $('onlineTitle').textContent='غرفة أونلاين';$('roomExit').textContent='رجوع'
 $('onlineStatus').textContent=engine?'سباق خاص • حتى ٨ متسابقين وتخصيص كامل':'إدارة الغرفة فقط • تشغيل السباق يتطلب WebGL'
 $('netCar').value=String(engine?.current()??2)
 note('')
}
function closeRoom(message=''){
 generation++;clearTimeout(timer);active=0
 auth=room=null;prepared=launch=assetsReady=0;shown='';low=Infinity;clock=0;loading=false
 engine?.clear();$('addBot').disabled=false
 if(location.hash==='#online'||location.hash.startsWith('#room='))history.replaceState(null,'',location.pathname)
 $('network').hidden=true
 if(message){openRoom();note(message)}
}
function paint(){
 const me=mine(),admin=host(),lobby=room.phase==='lobby'
 const maxP=room.maxPlayers||8
 $('network').hidden=false;$('joinPane').hidden=true
 $('waitPane').hidden=!!me;$('lobbyPane').hidden=!me
 $('roomExit').textContent=admin?'إغلاق الغرفة':'خروج'
 $('onlineStatus').textContent=admin?'أنت صاحب الغرفة • حتى '+maxP+' متسابقين':me?'تم قبولك في الغرفة':'طلب انضمام'
 $('onlineTitle').textContent='غرفة السباق • '+room.grid.length+' من '+maxP
 if(!me)return
 $('netCar').value=String(me.car);$('netCar').disabled=!lobby
 $('netMap').selectedIndex=room.map;$('netMap').disabled=!lobby||!admin
 if($('netDist')){$('netDist').value=String(room.distance||1600);$('netDist').disabled=!lobby||!admin}
 if($('netMax')){$('netMax').value=String(maxP);$('netMax').disabled=!lobby||!admin}
 if($('netUpgrades')){$('netUpgrades').checked=!!room.allowUpgrades;$('netUpgrades').disabled=!lobby||!admin}
 if($('netAuto')){$('netAuto').checked=!!room.autoApprove;$('netAuto').disabled=!lobby||!admin}
 $('inviteCode').textContent=auth.code
 $('shareRoom').hidden=!navigator.share
 $('requests').replaceChildren()
 for(const x of room.waiting){
  let row=document.createElement('div');row.className='req';row.append(x.name,
    button('قبول',()=>send('approve',{id:x.id})),button('رفض',()=>send('deny',{id:x.id})))
  $('requests').append(row)
 }
 $('seats').replaceChildren()
 room.grid.forEach((p,i)=>{
  const row=document.createElement('div'),title=document.createElement('span'),desc=document.createElement('small')
  row.className='driver'+(p.id===room.me?' mine':'')
  const pos=document.createElement('b');pos.textContent=posLabels[i]||('مقعد '+(i+1))
  title.textContent=p.name+(p.id===me.id?' • أنت':'')+(!i?' ♛':'')
  desc.textContent=names[p.car]+(p.ai?' • '+['خفيف','متوسط','صعب','ذكي'][p.skill||0]:'');title.append(desc)
  const ok=lobby?p.ready||!i:p.loaded
  const state=document.createElement('em');state.className=ok?'ok':''
  state.textContent=ok?'جاهز':lobby?'ينتظر':'تحميل…'
  row.append(pos,title,state)
  if(i&&admin&&lobby)row.append(button('إزالة',()=>send('remove',{id:p.id})))
  $('seats').append(row)
 })
 $('botPanel').hidden=!admin||room.grid.length>=maxP||!lobby
 $('cancelRound').hidden=lobby||!admin
 const distLabel=room.distance===20000?'الألب ٢٠ كم':room.distance>=5000?'٥ كم':room.distance+' م'
 $('gridHint').textContent='المسافة: '+distLabel+' • '+(room.allowUpgrades?'التطويرات مفعّلة':'متكافئ دون تطويرات')+' • تنتهي الجولة بعد ٥ ثوانٍ من وصول الأول.'
 $('launchRoom').disabled=!lobby||(admin&&(room.grid.length<2||room.grid.slice(1).some(p=>!p.ready)))
 $('launchRoom').textContent=!lobby?'تجهيز السيارات والمضمار…':admin?'ابدأ السباق':me.ready?'إلغاء الجاهزية':'أنا جاهز'
}
function update(){
 const current=room,view=current.phase+'-'+current.rev+'-'+current.me
 if(current.phase==='lobby'||current.phase==='loading'){
  if(!prepared&&current.phase==='loading'){
   prepared=current.round
   const stamp=generation
   if(!engine){note('يتطلب السباق متصفحًا يدعم WebGL');send('fail',{round:prepared});return}
   engine.prepare(current).then(()=>{
    if(stamp===generation&&room?.round===current.round&&room.phase==='loading'){assetsReady=prepared;send('loaded',{round:prepared})}
   }).catch(()=>{
    if(stamp===generation&&room?.round===current.round){
     note('تعذر تحميل إحدى السيارات أو المضمار، أعد المحاولة')
     send('fail',{round:current.round})
    }
   })
  }
  if(current.phase==='lobby'&&prepared){
   prepared=launch=assetsReady=0;engine?.clear();shown=''
  }
  if(current.phase==='loading'&&assetsReady===current.round&&!mine()?.loaded&&active===1)send('loaded',{round:current.round})
  if(shown!==view){shown=view;paint()}
 }else if(current.phase==='race'){
  if(launch!==current.round){
   launch=current.round;engine.begin(current,clock);$('network').hidden=true
  }
  engine.receive(current)
 }else if(current.phase==='done'&&shown!==view){
  shown=view;engine?.result(current)
 }
}
function schedule(){
 clearTimeout(timer)
 if(!auth)return
 const ms=room?.phase==='race'?Math.max(55,235-(performance.now()-onlineAt)):room?.phase==='loading'?440:room?.phase==='done'?1100:1200
 timer=setTimeout(()=>send('sync'),ms)
}
async function send(op,opts={}){
 if(!auth&&op!=='create'&&op!=='join')return
 if(op==='sync'&&active)return
 if(!auth&&loading)return
 if(op==='bot'&&$('addBot').disabled)return
 if(op==='bot')$('addBot').disabled=true
 clearTimeout(timer)
 const stamp=generation,session=auth,started=performance.now()
 const body={op,...auth,...opts}
 if(op==='sync'&&room?.phase==='race'){
  body.round=room.round;body.live=engine.sample()
 }
 if(op!=='sync')note('')
 if(!auth)loading=true
 active++;onlineAt=started
 try{
  const abort=new AbortController(),timeout=setTimeout(()=>abort.abort(),8000)
  let res
  try{
   res=await fetch('/api/grid',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:abort.signal,cache:'no-store'})
  }finally{clearTimeout(timeout)}
  const data=await res.json(),end=performance.now()
  if(generation!==stamp)return
  if(!res.ok){
   if(res.status===410){closeRoom(data.error);return}
   note(data.error||'تعذّر تحديث الغرفة');shown='';return
  }
  if(!session){
   auth={code:data.code,token:data.token}
   $('roomCode').value=data.code
  }
  if(room&&(data.rev<room.rev||(data.rev===room.rev&&data.now<room.now)))return
  const ping=end-started
  if(ping<low||low===Infinity){clock=data.now-Date.now()+ping/2;low=ping}
  else if(ping<low*1.6)clock=.85*clock+.15*(data.now-Date.now()+ping/2)
  if($('netError').textContent.includes('الاتصال'))note('')
  room=data
  engine?.connect(true)
  update()
 }catch(error){
  if(generation!==stamp)return
  console.warn('غرفة السباق',error)
  engine?.connect(false)
  shown='';note(auth?'جارٍ استعادة الاتصال…':'تعذر الاتصال بالموقع، حاول من جديد')
 }finally{
  if(generation===stamp){
   if(op==='bot')$('addBot').disabled=false
   loading=false;active--
   if(!active)schedule()
  }
 }
}
function leave(){
 if(auth)fetch('/api/grid',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...auth,op:'leave'}),keepalive:true}).catch(()=>{})
 closeRoom()
}
function enter(op){
 engine?.audio()
 const name=$('nick').value.trim()||'سائق '+Math.floor(100+Math.random()*900)
 const code=$('roomCode').value.toUpperCase().replace(/[^A-Z0-9]/g,'')
 if(op==='join'&&code.length!==10){note('أدخل رمز الغرفة المكوّن من ١٠ خانات');return}
 const car=+$('netCar').value
 const mods=engine?.mods?.(car)||[0,0]
 send(op,{name,code,car,mods,maxPlayers:8})
}
$('online').onclick=openRoom
if($('noWebLobby'))$('noWebLobby').onclick=openRoom
$('hostRoom').onclick=()=>enter('create')
$('joinRoom').onclick=()=>enter('join')
$('roomExit').onclick=leave
$('netMap').onchange=e=>send('map',{map:e.target.selectedIndex})
$('netCar').onchange=e=>{const car=+e.target.value;send('choose',{car,mods:engine?.mods?.(car)||[0,0]})}
if($('netDist'))$('netDist').onchange=e=>send('settings',{distance:+e.target.value})
if($('netMax'))$('netMax').onchange=e=>send('settings',{maxPlayers:+e.target.value})
if($('netUpgrades'))$('netUpgrades').onchange=e=>send('settings',{allowUpgrades:e.target.checked})
if($('netAuto'))$('netAuto').onchange=e=>send('settings',{autoApprove:e.target.checked})
$('addBot').onclick=()=>send('bot',{car:+$('botCar').value,skill:$('botLevel').selectedIndex})
$('launchRoom').onclick=()=>{
 if(!engine){note('اللعب يحتاج متصفحًا يدعم WebGL');return}
 engine.audio();$('launchRoom').disabled=true
 if(host())send('start');else send('ready',{ready:!mine().ready})
}
$('cancelRound').onclick=()=>send('reset')
$('copyRoom').onclick=async()=>{try{await navigator.clipboard.writeText(invite());note('نُسخ رابط الدعوة')}catch{note('شارك الرمز الظاهر مع أصحابك')}}
$('shareRoom').onclick=()=>navigator.share({title:'عزم',text:'انضم لغرفة السباق',url:invite()}).catch(()=>{})
window.roomActions={leave,back:()=>{if(host())send('reset');else if(room?.phase!=='done')leave()},isHost:host}
window.addEventListener('pagehide',e=>{if(!e.persisted&&auth)leave()})
function parseInvite(){
 if(location.hash==='#online'&&!auth){openRoom();return}
 const found=/^#room=([a-z2-9]{10})$/i.exec(location.hash)
 if(found&&!auth){openRoom();$('roomCode').value=found[1].toUpperCase()}
}
window.addEventListener('hashchange',parseInvite);parseInvite()
})()
