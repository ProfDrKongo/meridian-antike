const $=id=>document.getElementById(id), write=(id,t)=>$(id).textContent=t
const colors={A:'#ffe099',B:'#ff9284',C:'#79e0ff'}
let state,head=0,plan=[],busy=false,auto=false,selected=null
const human=()=>state.mode==='human'&&state.active===state.player
async function api(url,body){
 const r=await fetch('/'+url,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json','X-Meridian':'1'},body:JSON.stringify(body)})
 const data=await r.json()
 if(!r.ok)throw Error(JSON.stringify(data.detail))
 return data
}
async function run(fn){
 if(busy)return
 busy=true
 controls()
 write('msg','Zug wird verarbeitet …')
 try{await fn();write('msg','')}
 catch(e){auto=false;write('msg',e.message)}
 finally{busy=false;if(state)render();else controls()}
 if(auto&&!state.winner)setTimeout(()=>{if(auto&&!busy)step()},500)
}
function controls(){
 for(const id of ['arena','human','back','next','slider','live','go','undo','debug','auto'])
   $(id).disabled=busy||auto||!state
 $('human').disabled=$('arena').disabled=busy||auto
 if(!state)return
 $('auto').disabled=state.mode!=='arena'||state.n!==head||!!state.winner
 write('auto',auto?'Pause':'Automatik')
 $('go').disabled||=state.n!==head||!!state.winner
 $('undo').disabled||=!plan.length
 $('undo').hidden=!human()
 $('auto').hidden=state.mode!=='arena'
 write('go',human()?'Zug beenden':'KI-Zug')
}
function start(mode){
 run(async()=>{state=await api('new?mode='+mode+'&player='+$('realm').value+'&seed='+encodeURIComponent($('seed').value),{})
 localStorage.antike=state.game;head=0;plan=[];selected=null})
}
function seek(n){
 run(async()=>{state=await api('frame?game='+state.game+'&n='+Math.min(head,Math.max(0,n)));plan=[];selected=null})
}
function step(){
 run(async()=>{state=await api('step?game='+state.game+'&n='+head,plan);head=state.n;plan=[];selected=null
 if(state.winner)auto=false})
}
function preview(p){
 run(async()=>{state=await api('step?game='+state.game+'&n='+head+'&preview=true',p);plan=p;selected=null})
}
function render(){
 controls()
 const {v,event:e,profiles,active,round,winner,mode,n}=state
 $('slider').max=head;$('slider').value=n
 write('status',(winner?'Ende · '+(profiles[winner]?.name||winner):'Runde '+round+' · '+profiles[active].name)+'   /   '+n+' von '+head)
 write('title',mode==='arena'?'Beobachter':state.player+' · '+profiles[state.player].name)
 const show=mode==='arena'?Object.keys(profiles):[state.player]
 $('traits').replaceChildren()
 for(const c of show){
   const line=document.createElement('p')
   line.style.borderLeft='3px solid '+colors[c]
   line.textContent=profiles[c].name+' · '+profiles[c].capital+' — '+profiles[c].trait
   $('traits').append(line)
 }
 const stats=f=>f.gold+' Gold · '+f.science+' Wissen · '+(f.goal||'Forschung frei')+'\n'+f.tech.join(', ')
 write('stats',(v.civs?Object.entries(v.civs).map(([c,f])=>c+' '+profiles[c].name+' · '+stats(f)).join('\n'):v.economy?stats(v.economy):'')+
 '\nKrieg '+(v.wars?.join(', ')||'–')+' · Angebote '+(v.offers?.join(' / ')||'–'))
 const pieces=[...Object.entries(v.units||{}).map(([id,u])=>({...u,id})),...Object.entries(v.cities||{}).map(([id,t])=>({...t,id,k:'Stadt'})),
 ...(v.visibleEnemies||[]).map(([id,c,p,k,hp])=>({id,c,p,k:k||'Stadt',hp}))]
 $('map').replaceChildren()
 for(let p=0;p<81;p++){
   const b=document.createElement('button'),tile=v.tiles?.find(t=>t[0]===p),here=pieces.filter(u=>u.p===p)
   b.className=(tile?.[1]||'fog')+(selected===p?' selected':'')
   if(tile&&tile[2])b.style.setProperty('--owner',colors[tile[2]])
   const num=document.createElement('small');num.textContent=p;b.append(num)
   for(const u of here){
     const x=document.createElement('b');x.style.color=colors[u.c];x.textContent=u.k==='Stadt'?'♜':u.k==='Schütze'?'↑':u.k[0];b.append(x)
   }
   if(!here.length)b.append(tile?{Aue:'≈',Forst:'♠',Salz:'∴',Glas:'◇'}[tile[1]]:'·')
   b.title=tile?[p,tile[1],state.yields[tile[1]],...here.map(u=>u.id+' '+u.k+' '+u.hp+' HP')].join(' · '):'Unbekannt'
   b.onclick=()=>{selected=p;write('info',b.title+' '+here.map(u=>u.build?u.build+' '+u.work+' Arbeit':'').join(' '));render()}
   $('map').append(b)
 }
 if(selected===null)write('info','Feld anklicken für Erträge und Besatzung. Rahmen zeigen Grenzen.')
 write('legend','≈ Aue · ♠ Forst · ∴ Salz · ◇ Glas   /   ♜ Stadt · W Wache · B Bote · S Siedler · ↑ Schütze')
 $('choices').replaceChildren()
 if(human()&&head===n&&!winner){
   for(const a of v.options.filter(a=>a.type!=='END_TURN')){
     const b=document.createElement('button')
     b.textContent=Object.values(a).join(' · ')
     b.disabled=plan.length>=8||!!a.other&&plan.some(x=>x.other===a.other)
     b.onclick=()=>preview([...plan,a]);$('choices').append(b)
   }
 }
 write('reason',plan.length?'Vorschau · '+plan.length+'/8':(e.actor||'')+' '+(e.source||'')+' '+(e.reason||''))
 write('log',plan.length?JSON.stringify(plan,null,2):[...(e.actions||[]).map(a=>Object.values(a).join(' ')),...(e.attempts||[]).map(a=>a.ms+' ms · Tokens '+(a.tokensIn??'–')+'/'+(a.tokensOut??'–')+' '+(a.error||'OK'))].join('\n'))
 write('rules','Signal erforschen oder letzte Civ bleiben. Remis nach Runde 60.\nErtrag: Nahrung, Arbeit, Gold, Wissen.\nEinheiten (eigenes bzw. aktives Reich): Arbeit, Gold, Schaden, Reichweite, Technik.\n'+JSON.stringify([state.yields,state.units,state.tech,profiles],null,2))
 write('dump',JSON.stringify(state,null,2))
}
$('debug').onclick=()=>$('modal').showModal()
$('human').onclick=()=>start('human');$('arena').onclick=()=>start('arena')
$('go').onclick=step;$('undo').onclick=()=>preview(plan.slice(0,-1))
$('auto').onclick=()=>{auto=!auto;controls();if(auto)step()}
$('back').onclick=()=>seek(state.n-1);$('next').onclick=()=>seek(state.n+1)
$('slider').onchange=e=>seek(+e.target.value);$('live').onclick=()=>seek(head)
if(localStorage.antike)run(async()=>{state=await api('frame?game='+localStorage.antike);head=state.n})
else start('human')
