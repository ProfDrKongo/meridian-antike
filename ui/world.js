import * as T from './vendor/three.module.js'
import {softwareRenderer} from './world-software.js'
import {climate} from './world-climate.js?v=2'
import {resources, visibleResources} from './resources.mjs?v=marine1'
import {routes} from './world-routes.js?v=9'
import {unitAnimator, poseTexture, sheetFrame, UNIT_SHEETS, impactDuration} from './world-unit-anim.mjs?v=5'
import {isNavalUnitKind} from './unit-stack.mjs?v=stack3'
import {paintUnit} from './world-unit-paint.mjs?v=4'
import {terrain} from './world-terrain.js?v=terrain2'
import {models} from './world-models.js?v=civ7'
import {drawCityBanner} from './city-banner.mjs?v=civ6'
import {nature} from './world-nature.js?v=terrain1'
import {loadGrove} from './world-grove.js?v=flight'
import {spriteFoot, readySpriteKinds, allMapSpriteEntries, computeSpriteDrawRect, resolveMapSprite, unitSpriteSlot} from './world-sprites.mjs?v=sprites8'

const clamp = T.MathUtils.clamp
const squareOffsets = [[-1,-1],[1,-1],[1,1],[-1,1]].map(pair=>pair.map(v=>v*Math.sqrt(3)/2))
const step = Math.sqrt(3)
const offsets = Array.from({length:6}, (_, i) => [Math.sin(i*Math.PI/3),-Math.cos(i*Math.PI/3)])
function release(group) {
  const resources = new Set()
  group.traverse(o => {
    if (o.isInstancedMesh) o.dispose()
    if (o.userData.grove) return
    if (o.geometry) resources.add(o.geometry)
    for (const mat of [o.material || []].flat()) {
      resources.add(mat)
      for (const value of Object.values(mat)) if (value?.isTexture) resources.add(value)
    }
  })
  resources.forEach(o => o.dispose())
  group.clear()
}

export function createWorld(host, fallback, forceCPU=false) {
  const frame = document.createElement('div')
  frame.className = 'world-frame'
  frame.innerHTML = '<canvas tabindex="0" aria-label="Weltkarte. Enter beendet den Zug. Einheit über mehrere Felder ziehen, um eine Route zu planen; Escape bricht ab. Rechtsziehen dreht die Karte. Pfeiltasten bewegen den Cursor; Leertaste wählt Felder; F verschanzt eine ausgewählte Einheit in der eigenen Stadt."></canvas><canvas aria-hidden="true"></canvas><div class="world-tools"></div><output aria-live="polite"></output>'
  const [canvas, overlay] = frame.querySelectorAll('canvas')
  const ctx = overlay.getContext('2d')
  const tools = frame.querySelector('.world-tools')
  const context = !forceCPU && canvas.getContext('webgl2',{antialias:true,alpha:true})
  const cpu = !context
  const renderer = cpu ? softwareRenderer(T,canvas) : new T.WebGLRenderer({canvas,context,antialias:true,alpha:true})
  frame.dataset.renderer = cpu ? 'cpu' : 'webgl'
  canvas.addEventListener('webglcontextlost', e=>{e.preventDefault();pause();fallback('WebGL-Kontext verloren')})
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(12,1,.08,600)
  const haze = scene.fog = new T.Fog(0xffecc9,40,120)
  let pitch, square, flight, distance, currentLight
  const air = {day:0xc2d8e6, dusk:0xffbd91, dawn:0xffd0a6, night:0x394977}
  const sun = new T.DirectionalLight(0xffedcd,2.15)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048,2048)
  sun.shadow.radius = 2.2
  sun.shadow.normalBias = .014
  sun.shadow.bias = -.00022
  const hemi = new T.HemisphereLight(0xfffaff,0xaaa0a0,1.65)
  scene.add(sun,sun.target,hemi)
  const sky = climate(T,scene,sun,hemi)
  const traffic = new T.Group()
  scene.add(traffic)
  const animation=unitAnimator()
  let travel, routeKey, shifts, library, currentSeason
  function rebuildPlants(){
    release(vegetation)
    flora=nature(T,vegetation,cells,ground.height,library)
    dirty=true
  }
  if(!cpu) loadGrove(T).then(models=>{
    library=models
    if(cells) rebuildPlants()
  })
  const settings = document.createElement('div')
  settings.className = 'world-settings'
  settings.hidden = true
  frame.append(settings)
  function preference(key,title,options) {
    const label=document.createElement('label')
    label.textContent=title
    const select=document.createElement('select')
    const storage='meridian.scene.'+key
    for(const [id,name] of Object.entries(options)) select.add(new Option(name,id))
    const saved=localStorage.getItem(storage)
    if(Object.hasOwn(options,saved)) select.value=saved
    select.onchange=()=>{
      localStorage.setItem(storage,select.value)
      dirty=true
    }
    label.append(select)
    settings.append(label)
    return select
  }
  const daylight=preference('light','Tageszeit',{day:'Tag',dawn:'Morgengrauen',dusk:'Abendrot',night:'Nacht',auto:'Wechselnd'})
  const season=preference('season','Jahreszeit',{summer:'Sommer',autumn:'Herbst',winter:'Winter',spring:'Frühling',auto:'Wechselnd'})
  const weather=preference('weather','Wetter',{clear:'Klar',rain:'Regen',snow:'Schnee',auto:'Wechselnd'})
  const detail=preference('detail','Effekte',{auto:'Automatisch',low:'Sparsam',full:'Voll'})
  const spare=()=>detail.value==='low'||(detail.value==='auto'&&cpu)
  function atmosphere(t){
    const r=Math.max(0,(data.round||1)-1)
    const period=season.value==='auto'?['summer','autumn','winter','spring'][Math.floor(r/6)%4]:season.value
    const light=daylight.value==='auto'?['day','dusk','night','dawn'][r%4]:daylight.value
    const skyMode=weather.value==='auto'?(r%5===2?(period==='winter'?'snow':'rain'):'clear'):weather.value
    currentSeason=period
    if(light!==currentLight){
      currentLight=light
      haze.color.setHex(air[light])
      frame.dataset.light=light
    }
    sky(t,period,skyMode,light,cx,cz,zoom)
    return light
  }
  const vegetation = new T.Group(), land = new T.Group(), armies = new T.Group()
  scene.add(land,vegetation,armies)
  let data,cells,ground,flora,actors,forestKey,landKey,armyKey,loop,last=0,dirty=true
  let spriteDirty=false
  const spriteCache=new Map()
  const spriteEntries=allMapSpriteEntries()
  function loadSpriteUrl(url,fallbackUrl){
    if(!url || typeof Image==='undefined') return null
    if(spriteCache.has(url)) return spriteCache.get(url)
    const img=new Image()
    const record={img,failed:false}
    img.decoding='async'
    img.onload=()=>{
      record.foot=spriteFoot(img)
      spriteDirty=true
      dirty=true
    }
    img.onerror=()=>{
      record.failed=true
      if(fallbackUrl && fallbackUrl!==url){
        loadSpriteUrl(fallbackUrl)
        spriteDirty=true
        dirty=true
      }
    }
    spriteCache.set(url,record)
    img.src=url
    return record
  }
  if(typeof Image!=='undefined'){
    for(const {entry} of spriteEntries){
      loadSpriteUrl(entry.src,entry.fallback)
    }
  }
  function loadedSpriteImage(entry){
    if(!entry) return null
    const primary=spriteCache.get(entry.src)
    if(primary && !primary.failed && primary.img.complete && primary.img.naturalWidth>0){
      return primary.img
    }
    if(primary?.failed && entry.fallback){
      const fallback=spriteCache.get(entry.fallback)
      if(fallback && !fallback.failed && fallback.img.complete && fallback.img.naturalWidth>0){
        return fallback.img
      }
    }
    return null
  }
  function refreshActors() {
    spriteDirty=false
    const readyKinds=readySpriteKinds(data.pieces, loadedSpriteImage)
    const nextSpriteKey=[...readyKinds].sort().join(',')
    const units=JSON.stringify([data.pieces,data.improvements,data.roads,data.resources,nextSpriteKey])
    if(armyKey===units) return
    release(armies)
    actors=models(T,armies,{...data,skipSpriteUnits:readyKinds},cells,ground.height)
    armyKey=units
  }
  let w,h,scale,cx,cz,angle,zoom,grid=false,cursor=-1,hover=-1
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const ray = new T.Raycaster()
  const vec = new T.Vector3()
  function reset(){
    softPan=null
    square=data.grid.layout==='square'
    lattice.textContent=square?'▦':'⬡'
    lattice.title=square?'Quadratraster umschalten':'Hexraster umschalten'
    lattice.setAttribute('aria-label',lattice.title)
    cx = (data.grid.width-(square?1:.5))*step/2
    cz = (data.grid.height-1)*(square?step:1.5)/2
    // Keep the light direction fixed and cover the corners of every map size.
    sun.target.position.set(cx,0,cz)
    sun.position.set(cx-19,26,cz+11)
    const extent = Math.ceil(Math.hypot(cx,cz) + 3)
    Object.assign(sun.shadow.camera,{left:-extent,right:extent,top:extent,bottom:-extent,far:44+extent+8})
    sun.shadow.camera.updateProjectionMatrix()
    zoom = 1
    angle = 0
    dirty = true
  }
  function resize(){
    w = frame.clientWidth
    h = frame.clientHeight
    if (!w || !h) return
    const ratio = Math.min(2,devicePixelRatio)
    renderer.setPixelRatio(Math.min(1.5,ratio))
    renderer.setSize(w,h,false)
    overlay.width = w*ratio
    overlay.height = h*ratio
    ctx.setTransform(ratio,0,0,ratio,0,0)
    dirty = true
  }
  const observer=new ResizeObserver(resize)
  observer.observe(frame)
  function view(){
    const a = Math.sin(angle), b = Math.cos(angle)
    const close=T.MathUtils.smoothstep(zoom,1,5)
    pitch=T.MathUtils.degToRad(56-16*close-(flight?6*close:0))
    scale = Math.min(w/((data.grid.width+1.6)*step),h/((data.grid.height*(square?step:1.5)+3.6)*.83))*zoom
    cx=clamp(cx,0,(data.grid.width-(square?1:.5))*step)
    cz=clamp(cz,0,(data.grid.height-1)*(square?step:1.5))
    camera.aspect=w/h
    distance=Math.max(4.8,h/(2*scale*Math.tan(T.MathUtils.degToRad(5+11*close))))
    camera.fov=T.MathUtils.radToDeg(2*Math.atan(h/(2*scale*distance)))
    camera.far=Math.max(160,distance+100)
    const aim=.23+close*.19
    camera.position.set(cx+distance*a*Math.cos(pitch),aim+distance*Math.sin(pitch),cz+distance*b*Math.cos(pitch))
    camera.lookAt(cx,aim,cz)
    haze.near=distance+.12*h/scale
    haze.far=distance+Math.max(8,h/scale*1.48)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }
  function nearest(x,z){
    if(square){
      const col=Math.round(x/step),row=Math.round(z/step)
      if(col<0||row<0||col>=data.grid.width||row>=data.grid.height) return -1
      return row*data.grid.width+col
    }
    let best=-1, d=1.001
    cells.forEach((c,i)=>{
      const r=(c.x-x)**2+(c.z-z)**2
      if(r<d){best=i;d=r}
    })
    return best
  }
  function pick(e){
    const rect=canvas.getBoundingClientRect()
    ray.setFromCamera({x:2*(e.clientX-rect.left)/w-1,y:1-2*(e.clientY-rect.top)/h},camera)
    // Trace down from above the highest ridge, then refine the first crossing.
    const {origin:o,direction:d}=ray.ray
    let y=4
    for(;y>0;y-=.1){
      ray.ray.at((y-o.y)/d.y,vec)
      if(y<=ground.height(vec.x,vec.z)) break
    }
    let low=y, high=y+.1
    for(let i=0;i<7;i++){
      y=(low+high)/2
      ray.ray.at((y-o.y)/d.y,vec)
      if(y<ground.height(vec.x,vec.z)) low=y
      else high=y
    }
    return nearest(vec.x,vec.z)
  }
  function point(x,z,lift=0){
    vec.set(x,ground.height(x,z)+lift,z).project(camera)
    return [(1+vec.x)*w/2,(1-vec.y)*h/2]
  }
  function combatDistance(cell){
    const c=cells?.[cell]
    if(!c || !w || !h || !ground) return 0
    const [x,y]=point(c.x,c.z)
    return Math.hypot(2*x/w-1,2*y/h-1)
  }
  function line(color,width){
    ctx.strokeStyle=color
    ctx.lineWidth=width
    ctx.stroke()
  }
  function groundRing(c,radius,color,width,alpha=1,lift=.025){
    ctx.save()
    ctx.globalAlpha=alpha
    ctx.beginPath()
    for(let i=0;i<=28;i++){
      const a=i/28*Math.PI*2
      const [x,y]=point(c.x+Math.cos(a)*radius,c.z+Math.sin(a)*radius,lift)
      if(i) ctx.lineTo(x,y)
      else ctx.moveTo(x,y)
    }
    ctx.closePath()
    ctx.strokeStyle='#08131c99'
    ctx.lineWidth=width+2
    ctx.stroke()
    ctx.strokeStyle=color
    ctx.lineWidth=width
    ctx.stroke()
    ctx.restore()
  }
  // Small shield with a battlement glyph: reads at a glance without a letter
  // and stays beside the plinth so the unit silhouette remains clear.
  function fortificationBadge(x,y,r){
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(x-r*.92,y-r*.78)
    ctx.lineTo(x+r*.92,y-r*.78)
    ctx.lineTo(x+r*.92,y+r*.12)
    ctx.quadraticCurveTo(x+r*.86,y+r*.78,x,y+r*1.06)
    ctx.quadraticCurveTo(x-r*.86,y+r*.78,x-r*.92,y+r*.12)
    ctx.closePath()
    ctx.fillStyle='#123547f2'
    ctx.strokeStyle='#ffe09a'
    ctx.lineWidth=Math.max(1,r*.16)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle='#ffedbe'
    ctx.fillRect(x-r*.56,y-r*.06,r*1.12,r*.34)
    for(const dx of [-.56,-.19,.21]) ctx.fillRect(x+r*dx,y-r*.42,r*.35,r*.38)
    ctx.restore()
  }
  function outline(cell,color,width,inset=1,owner){
    const {x,z}=cell
    ctx.beginPath()
    const corners=square?squareOffsets:offsets
    corners.forEach(([a,b],i)=>{
      const [u,v]=corners[(i+1)%corners.length]
      if(owner && cells[nearest(x+a+u,z+b+v)]?.owner===owner) return
      for(let j=0;j<=5;j++){
        const p=point(x+inset*(a+(u-a)*j/5),z+inset*(b+(v-b)*j/5),.035)
        if(j) ctx.lineTo(...p)
        else ctx.moveTo(...p)
      }
    })
    if(owner && showCulture){
      ctx.save()
      ctx.globalAlpha=.13
      line(color,width+7)
      ctx.globalAlpha=.23
      line(color,width+3)
      ctx.restore()
    }
    if(width>1) line(owner?'#10273788':'#091419ab',width+1.6)
    line(color,width)
  }
  function tintTerritory(c){
    // Use current visible ownership. Never project claims onto remembered land.
    const color=data.colors[c.owner]
    if(!color || !c.kind || c.explored) return
    ctx.save()
    ctx.beginPath()
    for(const [a,b] of square?squareOffsets:offsets){
      ctx.lineTo(...point(c.x+.96*a,c.z+.96*b,.035))
    }
    ctx.closePath()
    ctx.fillStyle=color
    ctx.globalAlpha=c.city ? .07 : .15
    ctx.fill()
    ctx.restore()
  }
  function overlayMap(t = 0){
    ctx.clearRect(0,0,w,h)
    if(flight) return
    ctx.lineCap=ctx.lineJoin='round'
    const hoverPreview = (!drag && hover >= 0 && typeof data.previewPath === 'function')
      ? data.previewPath(hover)
      : null
    const draftTurns = draftRoute?.length > 1
      ? Math.max(1, draftRoute.length - 1)
      : 0
    const routes=[
      ...(data.routes||[]),
      ...(hoverPreview?.cells?.length > 1 ? [{
        cells:hoverPreview.cells,
        color:hoverPreview.invalid?'#ff746a':'#a8dcff',
        paused:false,
        preview:true,
        turns:hoverPreview.turns || Math.max(1, hoverPreview.cells.length - 1),
      }] : []),
      ...(draftRoute?.length?[{
        cells:draftRoute,
        color:draftRouteInvalid?'#ff746a':(data.colors[dragUnit?.c]||'#ffe099'),
        paused:false,
        preview:true,
        turns:draftTurns,
      }]:[])
    ]
    for(const route of routes){
      const points=(route.cells||[]).map(i=>cells[i]&&point(cells[i].x,cells[i].z,.08)).filter(Boolean)
      if(!points.length) continue
      ctx.save()
      ctx.beginPath()
      points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y))
      ctx.setLineDash(route.preview?[6,5]:[8,6])
      ctx.strokeStyle=route.paused?'#ff8c68':(route.color||'#ffe099')
      ctx.lineWidth=route.preview?3:3.5
      ctx.stroke()
      ctx.setLineDash([])
      const [x,y]=points[points.length-1]
      ctx.beginPath()
      ctx.arc(x,y,route.preview?5.5:7,0,Math.PI*2)
      ctx.fillStyle='#0d1a26e8'
      ctx.fill()
      ctx.strokeStyle=route.paused?'#ff8c68':(route.color||'#ffe099')
      ctx.lineWidth=2.2
      ctx.stroke()
      if(route.turns > 0){
        const badge = route.turns + 'R'
        ctx.font='bold 11px system-ui, sans-serif'
        const bw = ctx.measureText(badge).width + 10
        const bx = clamp(x + 9, 4, Math.max(4, w - bw - 4))
        const by = clamp(y - 19, 4, Math.max(4, h - 20))
        ctx.fillStyle='#0c1b29f2'
        ctx.fillRect(bx, by, bw, 17)
        ctx.strokeStyle=route.invalid||route.color==='#ff746a'?'#ff746a':'#d4b06a'
        ctx.lineWidth=1.2
        ctx.strokeRect(bx, by, bw, 17)
        ctx.fillStyle='#f4ecda'
        ctx.textAlign='center'
        ctx.textBaseline='middle'
        ctx.fillText(badge, bx + bw / 2, by + 8.5)
      }
      ctx.restore()
    }
    for(const c of cells){
      if(showCulture) tintTerritory(c)
      if(grid) outline(c,'#f8eaca55',.8)
      if(data.colors[c.owner]) outline(c,data.colors[c.owner],showCulture?2.3:1.5,.96,c.owner)
    }
    for(const t of data.targets){
      outline(cells[t.cell],{attack:'#ff5d4a',move:'#66ffa8',embark:'#86dbb3',land:'#efd68a',found:'#ffcf52'}[t.kind],2.7,.84)
    }
    if(showResources && !showCulture && data.resources){
      ctx.save()
      const r=clamp(scale*.34,8,15)
      ctx.textAlign='center'
      ctx.textBaseline='middle'
      ctx.font=(r*1.25)+'px "Segoe UI Emoji", sans-serif'
      for(const [index,name] of visibleResources(cells,data.resources)){
        const c=cells[index]
        const [px,py]=point(c.x,c.z,.19)
        const x=px+scale*.39,y=py
        if(x<0 || y<0 || x>w || y>h) continue
        ctx.fillStyle='#071c23ed'
        ctx.strokeStyle='#f8ce81'
        ctx.lineWidth=1.3
        ctx.beginPath()
        ctx.arc(x,y,r,0,Math.PI*2)
        ctx.fill()
        ctx.stroke()
        ctx.fillStyle='#ffefbc'
        ctx.fillText(resources[name] || '◆',x,y)
      }
      ctx.restore()
    }
    const pulseCell = data.activePulseCell != null ? cells[data.activePulseCell] : null
    if(cells[data.selected]){
      if(pulseCell && data.activePulseCell === data.selected){
        const wave = reduced.matches ? 0.65 : (0.5 + 0.5 * Math.sin(t * (Math.PI * 2 / 1.25)))
        ctx.save()
        ctx.globalAlpha = 0.28 + 0.58 * wave
        outline(pulseCell, '#ffe98a', 2.4 + 2.4 * wave, 1.0 + 0.04 * wave)
        ctx.globalAlpha = 0.92
        outline(pulseCell, '#ffda67', 2.4)
        groundRing(pulseCell,.385+.025*wave,'#ffe98a',2.2+1.4*wave,.30+.55*wave,.03)
        groundRing(pulseCell,.385,'#ffda67',2.2,.92,.03)
        ctx.restore()
      }else{
        outline(cells[data.selected],'#ffda67',3)
      }
    }
    if(cells[hover]) outline(cells[hover],'#fff9de',1.3,.93)
    const cityCells=new Set(data.pieces.filter(p=>p.k==='Stadt').map(p=>p.p))
    const spriteStacks=new Map()
    for(const {piece:p} of animation.poses.values()){
      if(!cells[p.p]) continue
      if(!spriteStacks.has(p.p)) spriteStacks.set(p.p,[])
      spriteStacks.get(p.p).push(p)
    }
    const anchors=new Map()
    for(const [cellIdx,stack] of spriteStacks){
      const c=cells[cellIdx], inside=cityCells.has(cellIdx)
      if(stack.length>5){
        const fighting=p=>['attack','hit','death'].includes(animation.poses.get(p.id).state)
        const priority=p=>p.id===data.activeUnitId ? 2 : Number(fighting(p))
        stack.sort((a,b)=>priority(b)-priority(a))
      }
      stack.slice(0,5).forEach((p,i)=>{
        const slot=unitSpriteSlot(i,stack.length,inside)
        const shift=shifts?.get(p.id)
        const offset=shift?.modelOnly?null:shift?.offset
        const pos=point(c.x+slot.dx+(offset?.x||0),c.z+slot.dz+(offset?.z||0),.04)
        anchors.set(p.id,{pos,slot})
      })
    }
    const drawList=[]
    for(const stack of spriteStacks.values()){
      const visible=stack.slice(0,5)
      visible.forEach(p=>{
        const entry=resolveMapSprite(p.k,p.c)
        const base=animation.poses.get(p.id)
        const {pos:[sx,sy],slot}=anchors.get(p.id)
        const target=base.target ? anchors.get(base.targetId)?.pos || point(base.target.x,base.target.z,.04) : null
        const pose={...base, target}
        if(target) pose.facing=Math.sign(target[0]-sx) || base.facing
        if(base.elapsed<0) pose.state='idle'
        let img=loadedSpriteImage(entry)
        const foot=img && spriteCache.get(img.getAttribute('src'))?.foot
        const sheet=UNIT_SHEETS[p.c+':'+p.k]?.[pose.state] || UNIT_SHEETS[p.k]?.[pose.state]
        if(sheet && img && !pose.reduced){
          const strip=loadSpriteUrl(sheet.src)?.img
          pose.frame=strip?.complete && sheetFrame(sheet,strip,pose.progress,pose.elapsed)
          if(pose.frame) img=strip
        }
        if(img){
          img=poseTexture(base,img,pose.state)
          if(!pose.frame && !spriteCache.get(entry.src)?.failed) pose.nativeFacing=entry.nativeFacing
        }
        const color=data.colors[p.c] || '#eed7a6'
        if(!img){
          if(pose.state!=='idle') paintUnit(ctx,{sx,sy,p,slot},pose,scale)
          return
        }
        const rect=computeSpriteDrawRect({
          x:sx, y:sy, hexScale:scale,
          imgWidth:pose.frame?.[2] || img.naturalWidth, imgHeight:pose.frame?.[3] || img.naturalHeight,
          entry: !pose.frame && foot ? {...entry,footAnchorY:foot-(isNavalUnitKind(p.k) ? .026 : 0)} : entry,
          unitScale:slot.unitScale,
        })
        drawList.push({sx,sy,rect,img,p,slot,color,pose})
      })
    }
    drawList.sort((a,b)=>a.sy-b.sy)
    for(const {sx,sy,rect,img,p,slot,color,pose} of drawList){
      ctx.save()
      const active=p.id===data.activeUnitId
      const radius=Math.max(11,scale*.55*slot.unitScale)
      ctx.save()
      ctx.translate(sx+radius*.08,sy)
      ctx.scale(1,.41)
      const shadow=ctx.createRadialGradient(0,0,0,0,0,radius)
      shadow.addColorStop(0,'#06152291')
      shadow.addColorStop(.52,'#06152259')
      shadow.addColorStop(1,'#06152200')
      ctx.fillStyle=shadow
      ctx.fillRect(-radius,-radius,2*radius,2*radius)
      ctx.restore()
      ctx.beginPath()
      ctx.ellipse(sx,sy,Math.max(8,scale*.34*slot.unitScale),Math.max(4,scale*.15*slot.unitScale),0,0,Math.PI*2)
      ctx.fillStyle=active?'#98ebeb44':'#0a1a241c'
      ctx.fill()
      if(active) line('#103849',5)
      ctx.strokeStyle=active?'#fff5cf':p.used?'#829099':color
      ctx.lineWidth=active?2.8:p.used?1.2:2
      ctx.imageSmoothingQuality='high'
      ctx.stroke()
      if(p.used){
        ctx.globalAlpha=0.72
        ctx.filter='grayscale(45%) brightness(88%)'
      }
      paintUnit(ctx,{sx,sy,rect,img,p,slot,color},pose,scale)
      ctx.restore()
    }
    // Pass 1: unit HP bars, fortification badges, ready/skipped markers.
    const cityOverlays=[]
    for(const p of data.pieces){
      const c=cells[p.p]
      if(!c) continue
      const city=p.k==='Stadt'
      if(city){cityOverlays.push({p,c});continue}
      const anchor=anchors.get(p.id)
      if(!anchor) continue
      const [x,y]=anchor.pos
      const hit=animation.strikes.get(p.id)
      const hp=hit?.elapsed<0 ? hit.hp : p.hp
      const color=data.colors[p.c] || '#eed7a6'
      const base=y-.68*scale*anchor.slot.unitScale
      const length=18
      const top=base
      ctx.fillStyle='#06121d'
      ctx.fillRect(x-length/2-1,top-1,length+2,4)
      if(hit?.elapsed>=0){
        ctx.fillStyle='#ffae91'
        ctx.fillRect(x-length/2,top,length*clamp(hit.hp/p.maxHp,0,1),2)
      }
      ctx.fillStyle=hp<p.maxHp*.4?'#ff855a':color
      ctx.fillRect(x-length/2,top,length*clamp(hp/p.maxHp,0,1),2)
      if(isNavalUnitKind(p.k)){
        ctx.save()
        ctx.fillStyle='#132e40'
        ctx.strokeStyle=color
        ctx.beginPath()
        ctx.arc(x+17,top,7,0,Math.PI*2)
        ctx.fill()
        ctx.stroke()
        ctx.fillStyle='#fff9ea'
        ctx.font='bold 10px system-ui'
        ctx.textAlign='center'
        ctx.textBaseline='middle'
        ctx.fillText(p.c,x+17,top)
        ctx.restore()
      }
      if(p.fortified){
        fortificationBadge(x+.43*scale,y+.12*scale,clamp(scale*.2,7,11))
      }
      if(data.readyCells.includes(p.p)){
        ctx.beginPath()
        ctx.arc(x-length/2-3,top,3.5,0,Math.PI*2)
        ctx.fillStyle='#95ffaf'
        ctx.fill()
        line('#14222b',1.3)
      }else if(data.skippedCells?.includes(p.p)){
        ctx.beginPath()
        ctx.arc(x-length/2-3,top,3.2,0,Math.PI*2)
        ctx.fillStyle='#92abc0'
        ctx.fill()
        line('#14222b',1.2)
      }
    }
    // Pass 2: Civ-3-inspired city banners drawn on top of ALL units so garrisons never hide them.
    for(const {p,c} of cityOverlays){
      const [x,y]=point(c.x,c.z)
      const color=data.colors[p.c] || '#eed7a6'
      const hit=animation.strikes.get(p.id)
      if(hit?.elapsed>=0){
        const age=hit.elapsed/impactDuration
        groundRing(c,.58+.35*age,hit.captured?'#ffdf95':'#ffa28f',3,1-age,.15)
      }
      drawCityBanner(ctx,{
        x, y:y+.56*scale, scale, color,
        piece:hit?.elapsed<0 && !hit.captured ? {...p,hp:hit.hp} : p,
        showCulture, town:data.culture?.towns?.[p.p] || null,
        ready:data.readyCells.includes(p.p),
        canvasWidth:w, canvasHeight:h,
      })
    }
    if(data.stackBadge && cells[data.stackBadge.cell]){
      const sc=cells[data.stackBadge.cell]
      const [sx,sy]=point(sc.x,sc.z,.34)
      const label='⊞ '+data.stackBadge.count+'/'+data.stackBadge.max
      ctx.save()
      ctx.font='bold 11px system-ui, sans-serif'
      const bw=ctx.measureText(label).width+12
      ctx.fillStyle='#0e241df2'
      ctx.strokeStyle='#7ee8b2'
      ctx.lineWidth=1.4
      ctx.fillRect(sx-bw/2,sy-11,bw,18)
      ctx.strokeRect(sx-bw/2,sy-11,bw,18)
      ctx.fillStyle='#dfffe9'
      ctx.textAlign='center'
      ctx.textBaseline='middle'
      ctx.fillText(label,sx,sy-2)
      ctx.restore()
    }
    for(const target of data.targets){
      if(target.kind!=='embark' && target.kind!=='land') continue
      const cell=cells[target.cell], board=target.kind==='embark'
      const [x,y]=point(cell.x,cell.z,.14)
      ctx.save()
      ctx.fillStyle='#132e40'
      ctx.strokeStyle=board?'#86dbb3':'#efd68a'
      ctx.lineWidth=1.6
      ctx.beginPath()
      ctx.arc(x,y+scale*.33,11,0,Math.PI*2)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle=ctx.strokeStyle
      ctx.font='bold 14px "Segoe UI Symbol",sans-serif'
      ctx.textAlign='center'
      ctx.textBaseline='middle'
      ctx.fillText(board?'⚓':'⇩',x,y+scale*.33)
      ctx.restore()
    }
    const hoverTarget = hover >= 0 ? data.targets.find(item => item.cell === hover && item.kind === 'attack' && item.preview) : null
    if (hoverTarget && cells[hover]) {
      const c = cells[hover]
      const [px, py] = point(c.x, c.z, .38)
      const headline = hoverTarget.preview.headline
      const mods = hoverTarget.preview.modifiers
      ctx.save()
      ctx.textAlign = 'left'
      ctx.textBaseline = 'top'
      ctx.font = 'bold 12px Georgia'
      const w1 = ctx.measureText(headline).width
      ctx.font = '11px Georgia'
      const w2 = mods ? ctx.measureText(mods).width : 0
      const boxW = Math.max(w1, w2) + 18
      const boxH = mods ? 40 : 24
      const bx = clamp(px - boxW / 2, 8, Math.max(8, w - boxW - 8))
      const by = clamp(py - boxH - 18, 8, Math.max(8, h - boxH - 8))
      ctx.fillStyle = '#140c0cf0'
      ctx.fillRect(bx, by, boxW, boxH)
      ctx.strokeStyle = hoverTarget.preview.lethal ? '#ff6454' : '#e6a866'
      ctx.lineWidth = 1.6
      ctx.strokeRect(bx, by, boxW, boxH)
      ctx.font = 'bold 12px Georgia'
      ctx.fillStyle = hoverTarget.preview.lethal ? '#ff9387' : '#ffe3b3'
      ctx.fillText(headline, bx + 9, by + 5)
      if (mods) {
        ctx.font = '11px Georgia'
        ctx.fillStyle = '#d6c8ae'
        ctx.fillText(mods, bx + 9, by + 22)
      }
      ctx.restore()
    }
    if (floaters.length) {
      const nowMs = performance.now()
      const dur = reduced.matches ? 900 : 1450
      const colorsByKind = {
        damage: '#ff7a6b',
        kill: '#ff5247',
        capture: '#ffd86b',
        gold: '#ffe27a',
        wonder: '#c9b8ff',
        found: '#8cffb6',
        growth: '#7ef5a6',
        building: '#8ed6ff',
        disease: '#ff946b',
      }
      const alive = []
      ctx.save()
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = 'bold 13px Georgia'
      for (const item of floaters) {
        const age = nowMs - item.start
        if (age >= dur) continue
        alive.push(item)
        if(age<0) continue
        const c = cells[item.cell]
        if (!c) continue
        const u = clamp(age / dur, 0, 1)
        const alpha = u < 0.65 ? 1 : 1 - (u - 0.65) / 0.35
        const rise = reduced.matches ? 0 : (1 - Math.pow(1 - u, 2)) * 34
        const [fx, fy] = point(c.x, c.z, .42)
        const yPos = fy - 14 - item.offsetY - rise
        const tw = ctx.measureText(item.text).width + 14
        ctx.globalAlpha = alpha
        ctx.fillStyle = '#09121ae0'
        ctx.fillRect(fx - tw / 2, yPos - 10, tw, 20)
        ctx.strokeStyle = colorsByKind[item.kind] || '#ffe099'
        ctx.lineWidth = 1.2
        ctx.strokeRect(fx - tw / 2, yPos - 10, tw, 20)
        ctx.fillStyle = colorsByKind[item.kind] || '#ffe099'
        ctx.fillText(item.text, fx, yPos)
      }
      ctx.restore()
      floaters = alive
    }
  }
  let floaters = []
  let lastFeedbackSeq = 0
  function pause(){cancelAnimationFrame(loop);loop=0}
  function tick(now){
    loop=requestAnimationFrame(tick)
    if(!w || !h || !frame.isConnected || document.hidden) return
    const hasPulse = !flight && !reduced.matches && data?.activePulseCell != null && Boolean(cells[data.activePulseCell])
    const hasFloaters = floaters.length > 0
    if(!dirty && !hasPulse && !hasFloaters && ((reduced.matches && !flight) || now-last<(cpu?125:spare()?65:32))) return
    if(!dirty && (hasPulse || hasFloaters) && now-last<(cpu?90:32)) return
    try {
      const dt=last ? (now-last)/1000 : 0
      last=now
      const t=reduced.matches?0:now/1000
      if(flight) flyOver(now)
      if(dirty) view()
      if(spriteDirty) refreshActors()
      ground.animate?.(t)
      shifts=animation.advance(dt,reduced.matches,angle)
      const light=atmosphere(t)
      flora?.(t,zoom,camera,currentSeason)
      actors?.(t,shifts,light,spare())
      travel?.(t)
      renderer.render(scene,camera)
      if(dirty || hasPulse || hasFloaters || !reduced.matches) overlayMap(t)
      dirty=false
    } catch(e){pause();fallback(e)}
  }
  function draw(next){
    if(!frame.isConnected){host.replaceChildren(frame);resize()}
    const fresh=data?.game!==next.game
    const before=data
    const turnChanged=before && before.turn!==next.turn
    data=next
    hover=-1
    frame.querySelector('output').textContent=''
    resourceButton.hidden=!data.resources
    cultureButton.hidden=!data.culture
    if(!data.culture) cultureMode(false)
    if(fresh){stopFlight();reset();cursor=hover=-1}
    else if(turnChanged && next.selected==null) cursor=next.focusCells?.[0]??0
    const occupied=new Set(data.pieces.map(p=>p.p))
    for(const entries of [data.improvements,data.roads]){
      for(const id of Object.keys(entries || {})) occupied.add(Number(id))
    }
    const cities=new Set(data.pieces.filter(p=>p.k==='Stadt').map(p=>p.p))
    if(fresh && data.tiles.length<data.grid.width*data.grid.height){
      const start=[...cities].find(i=>data.tiles.some(t=>t[0]===i && t[2]))
      if(start!=null){
        const row=Math.floor(start/data.grid.width)
        cx=step*(start%data.grid.width+(square?0:.5*(row%2)))
        cz=row*(square?step:1.5)
        zoom=2.55
      }
    }
    const key=JSON.stringify([data.game,data.tiles,data.exploredTiles,data.coast,data.delta,data.ruins,[...cities].sort()])
    if(key!==landKey){
      release(land)
      const visible=new Map(data.tiles.map(t=>[t[0],t]))
      const memory=new Map(data.exploredTiles)
      const coast=new Set(data.coast), delta=new Set(data.delta), ruins=new Set(data.ruins)
      cells=Array.from({length:data.grid.width*data.grid.height},(_,i)=>{
        const row=Math.floor(i/data.grid.width), tile=visible.get(i)
        const kind=tile?.[1]??memory.get(i)
        const ruin=kind==='Ruinen' || kind==='Glas' || (kind==='Aue' && ruins.has(i))
        return {x:step*(i%data.grid.width+(square?0:.5*(row%2))),z:(square?step:1.5)*row,
          kind:ruin?'Aue':kind,ruin,coast:kind==='Meer' && coast.has(i),delta:kind==='Fluss' && delta.has(i),
          owner:tile?.[2],explored:!tile&&memory.has(i),city:cities.has(i)}
      })
      ground=terrain(T,land,cells,cpu?4:10)
      forestKey=null
      landKey=key
      armyKey=routeKey=null
    }
    const locations=JSON.stringify([...occupied].sort())
    if(forestKey!==locations){
      cells.forEach((c,i)=>c.occupied=occupied.has(i))
      rebuildPlants()
      forestKey=locations
    }
    const network=JSON.stringify([
      data.pieces.filter(p=>p.k==='Stadt').map(p=>[p.p,p.c]),
      data.tradeCooldowns,data.tradeLinks,data.wars,
      data.roads,data.improvements,
      Boolean(data.economy?.tech?.includes('Reichsstraße')),
    ])
    if(network!==routeKey){
      release(traffic)
      travel=routes(T,traffic,data,cells,ground.height)
      routeKey=network
    }
    animation.sync(before,data,cells,reduced.matches)
    shifts=animation.advance(0,reduced.matches,angle)
    if(fresh || before.turn>next.turn ||
        (before.turn===next.turn && (before.plan?.length||0)>(next.plan?.length||0))){
      floaters=[]
      lastFeedbackSeq=next.feedback?.seq || 0
    }else if(next.feedback?.seq && next.feedback.seq!==lastFeedbackSeq){
      lastFeedbackSeq=next.feedback.seq
      const counts=new Map()
      const now=performance.now()
      const delays=new Map()
      for(const hit of animation.strikes.values()){
        delays.set(hit.cell,Math.max(delays.get(hit.cell)||0,-hit.elapsed*1000))
      }
      for(const item of next.feedback.items || []){
        const stack=counts.get(item.cell) || 0
        counts.set(item.cell,stack+1)
        const start=now+(delays.get(item.cell)||0)
        floaters.push({...item,start,offsetY:stack*22})
      }
    }
    refreshActors()
    if(flight && data.focus === true && cells[data.selected]) stopFlight()
    if(!flight && data.focus && cells[data.selected]){
      const cell=cells[data.selected]
      if(data.focus==='soft'){
        view()
        vec.set(cell.x,ground.height(cell.x,cell.z),cell.z).project(camera)
        const offscreen = Math.abs(vec.x)>0.72 || Math.abs(vec.y)>0.72
        if(offscreen){
          if(reduced.matches){softPan=null;cx=cell.x;cz=cell.z}
          else{
            const token={}, sx=cx, sz=cz, t0=performance.now(), dur=280
            softPan=token
            const easePan=now=>{
              if(softPan!==token) return
              const u=Math.min(1,(now-t0)/dur)
              const e=1-Math.pow(1-u,3)
              cx=sx+(cell.x-sx)*e;cz=sz+(cell.z-sz)*e;dirty=true
              if(!loop) tick(now)
              if(u<1) requestAnimationFrame(easePan)
              else if(softPan===token) softPan=null
            }
            requestAnimationFrame(easePan)
          }
        }
      }else{
        softPan=null
        cursor=data.selected
        cx=cell.x;cz=cell.z;zoom=Math.max(2,zoom)
      }
    }
    dirty=true
    if(!loop) tick(performance.now())
  }
  let softPan=null
  function pan(dx,dy){
    softPan=null
    const a=Math.sin(angle), b=Math.cos(angle)
    cx-=(dx*b+dy*a/Math.sin(pitch))/scale
    cz-=(dy*b/Math.sin(pitch)-dx*a)/scale
    dirty=true
  }
  function magnify(ratio,x=w/2,y=h/2){
    const old=zoom
    zoom=clamp(zoom*ratio,.75,9)
    pan((x-w/2)*(old/zoom-1),(y-h/2)*(old/zoom-1))
  }
  function button(text,title,fn){
    const b=document.createElement('button')
    b.type='button'
    b.textContent=text
    b.title=title
    b.setAttribute('aria-label',title)
    b.onclick=()=>{if(b!==tour) stopFlight();fn();dirty=true}
    tools.append(b)
    return b
  }
  const skyButton=button('☀','Licht, Jahreszeit und Wetter',()=>{
    settings.hidden=!settings.hidden
    skyButton.setAttribute('aria-expanded',String(!settings.hidden))
  })
  frame.addEventListener('keydown',e=>{
    if(e.key==='Escape' && !settings.hidden){settings.hidden=true;skyButton.setAttribute('aria-expanded','false');skyButton.focus()}
  })
  const lattice=button('⬡','Hexraster umschalten',()=>{
    grid=!grid
    lattice.setAttribute('aria-pressed',String(grid))
  })
  let showResources=true
  const resourceButton=button('🌾','Rohstoffsymbole ein- oder ausblenden',()=>{
    if(showCulture){cultureMode(false);showResources=true}
    else showResources=!showResources
    resourceButton.setAttribute('aria-pressed',String(showResources))
  })
  resourceButton.setAttribute('aria-pressed','true')
  let showCulture=false
  const cultureButton=button('♜','Kulturkarte · Grenzen, Stadtpunkte und Zuwachs',()=>cultureMode(!showCulture))
  function cultureMode(on){
    showCulture=on
    cultureButton.setAttribute('aria-pressed',String(on))
    resourceButton.setAttribute('aria-pressed',String(!on && showResources))
  }
  cultureMode(false)
  button('↶','Nach links drehen',()=>angle-=Math.PI/6)
  button('↷','Nach rechts drehen',()=>angle+=Math.PI/6)
  button('−','Verkleinern',()=>magnify(.75))
  button('+','Vergrößern',()=>magnify(4/3))
  button('⌂','Gesamtansicht',reset)
  // Catmull-Rom flight path passes only through landmarks in the current view.
  function stopFlight(){
    if(!flight) return
    ;({cx,cz,angle,zoom}=flight.saved)
    flight=null
    tour.textContent='Rundflug'
    tour.setAttribute('aria-pressed','false')
    dirty=true
  }
  function flyOver(now){
    // A queued frame may have been timestamped before the click that started the flight.
    const dt=Math.max(0,now-flight.start)/1000
    const p=flight.path.getPointAt((dt/flight.duration)%1)
    const ease=T.MathUtils.smoothstep(dt,0,2.4)
    const from=flight.saved
    cx=T.MathUtils.lerp(from.cx,p.x,ease)
    cz=T.MathUtils.lerp(from.cz,p.y,ease)
    angle=from.angle+dt*.065
    zoom=T.MathUtils.lerp(from.zoom,3.8+.7*Math.sin(dt*.26),ease)
    dirty=true
  }
  const tour=button('Rundflug','Rundflug starten oder beenden',()=>{
    if(flight){stopFlight();return}
    const known=cells.filter(c=>c.kind && !c.explored)
    if(!known.length) return
    const stops=[]
    for(const kind of ['Stadt','Hügel','Gebirge','Fluss','Stadt','Forst','Meer']){
      const candidates=known.filter(c=>(kind==='Stadt'?c.city:c.kind===kind)&&!stops.includes(c))
      if(!candidates.length) continue
      const last=stops.at(-1)
      if(last) candidates.sort((a,b)=>Math.hypot(a.x-last.x,a.z-last.z)-Math.hypot(b.x-last.x,b.z-last.z))
      stops.push(candidates[Math.floor(candidates.length/3)])
    }
    for(const c of known) if(stops.length<4 && !stops.includes(c)) stops.push(c)
    if(stops.length<3) return
    softPan=null
    const path=new T.CatmullRomCurve3(stops.map(c=>new T.Vector3(c.x,c.z,0)),true)
    flight={saved:{cx,cz,angle,zoom},path,start:performance.now(),duration:Math.max(26,path.getLength()*1.25)}
    tour.textContent='Stopp'
    tour.setAttribute('aria-pressed','true')
  })
  function escapeFlight(e){
    if(flight && e.key==='Escape'){stopFlight();e.preventDefault();e.stopPropagation()}
  }
  document.addEventListener('keydown',escapeFlight,true)
  canvas.onwheel=e=>{
    if(flight){stopFlight();view()}
    e.preventDefault()
    magnify(Math.exp(-clamp(e.deltaY,-240,240)*.002),e.offsetX,e.offsetY)
  }
  const pointers=new Map()
  const span=()=>{
    const [a,b]=pointers.values()
    return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)
  }
  let source,drag,moved,rotate,draftRoute,draftRouteInvalid,dragUnit
  function clearRouteDraft(){
    draftRoute=null
    draftRouteInvalid=false
    dragUnit=null
    drag=false
    moved=true
    dirty=true
  }
  canvas.oncontextmenu=e=>{
    e.preventDefault()
    if(drag) clearRouteDraft()
  }
  canvas.onpointerdown=e=>{
    if(flight){stopFlight();return}
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId,e)
    if(pointers.size>1){
      draftRoute=null
      draftRouteInvalid=false
      dragUnit=null
      drag=false
      moved=true
      return
    }
    source=pick(e)
    dragUnit=data.draggableUnits?.find(unit=>unit.cell===source)||null
    rotate=e.button===2||e.shiftKey
    moved=drag=false
  }
  function indicate(i){
    if(hover===i) return
    hover=i
    const target=data.targets.find(t=>t.cell===i)
    frame.querySelector('output').textContent=cells[i]?
      [target?.label, data.terrainTitle?.(i) || cells[i].kind || 'Unerforscht', !cells[i].explored && cells[i].kind ? data.resources?.[i] : null,
        data.improvementTypes?.[data.improvements?.[i]?.kind]?.name,
        data.roads?.[i] && data.improvements?.[i]?.kind !== 'ROAD' ? 'Straße' : null, i].filter(v=>v!=null).join(' · '):''
    dirty=true
  }
  canvas.onpointermove=e=>{
    const prev=pointers.get(e.pointerId)
    if(!prev){if(!flight) indicate(pick(e));return}
    if(pointers.size>1){
      const before=span()
      pointers.set(e.pointerId,e)
      if(before>1) magnify(span()/before)
      return
    }
    const dx=e.clientX-prev.clientX, dy=e.clientY-prev.clientY
    if(!moved && Math.hypot(dx,dy)<5) return
    if(!moved && !rotate && data.draggableCells.includes(source)){
      drag=true
      draftRoute=[source]
      draftRouteInvalid=false
      data.onSelect(source,false,true)
    }
    moved=true
    pointers.set(e.pointerId,e)
    if(drag){
      const index=pick(e)
      const existing=draftRoute.indexOf(index)
      if(existing>=0){
        draftRoute=draftRoute.slice(0,existing+1)
        draftRouteInvalid=false
      }else if(data.extendRoute){
        const extended=data.extendRoute(dragUnit?.id,draftRoute,index)
        if(extended){draftRoute=extended;draftRouteInvalid=false}
        else draftRouteInvalid=true
      }
      indicate(index)
      dirty=true
    }
    else if(rotate){angle+=dx*.009;dirty=true}
    else pan(dx,dy)
  }
  canvas.onpointerleave=()=>indicate(-1)
  canvas.onlostpointercapture=canvas.onpointercancel=e=>{
    pointers.delete(e.pointerId)
    clearRouteDraft()
  }
  canvas.onpointerup=e=>{
    if(!pointers.delete(e.pointerId)||pointers.size||rotate) return
    const i=pick(e)
    const target=data.targets.find(t=>t.cell===i)
    const route=draftRoute, routeUnit=dragUnit?.id, routeInvalid=draftRouteInvalid
    draftRoute=null
    draftRouteInvalid=false
    dragUnit=null
    if((!target || target.kind==='move') && drag && routeUnit && route?.length &&
      data.onRouteComplete?.(routeUnit,route,routeInvalid)) return
    if(i>=0 && (!moved || (drag && target && target.kind!=='found'))){
      cursor=i
      data.onSelect(i,true)
    }
  }
  canvas.onkeydown=e=>{
    if(e.key==='Escape' && drag){
      clearRouteDraft()
      e.preventDefault()
      return
    }
    const key=e.key.toLowerCase(), width=data.grid.width
    const deltas={arrowleft:-1,a:-1,arrowright:1,d:1,arrowdown:width,s:width,arrowup:-width,w:-width}
    if(cursor<0) cursor=data.selected??data.focusCells?.[0]??0
    if(Object.hasOwn(deltas,key)){
      cursor=clamp(cursor+deltas[key],0,cells.length-1)
      indicate(cursor)
      const c=cells[cursor], [x,y]=point(c.x,c.z)
      if(x<20||y<20||x>w-20||y>h-20){cx=c.x;cz=c.z;dirty=true}
    }else if(key===' ') data.onSelect(cursor,true)
    else if(key==='escape'&&data.selected!=null) data.onSelect(data.selected,false)
    else if(key==='home') reset()
    else if(key==='+'||key==='-') magnify(key==='+'?1.35:1/1.35)
    else return
    e.preventDefault()
  }
  const snapCam = new T.PerspectiveCamera(22.5, 960 / 340, .1, 180)
  const snapVec = new T.Vector3()
  function snapshotCity(cityCell, outCanvas, opts = {}) {
    const c = cells?.[cityCell]
    if (!c || !ground || !outCanvas) return null
    const outCtx = outCanvas.getContext('2d')
    if (!outCtx) return null
    const cssW = Math.max(320, Number(opts.width) || 960)
    const cssH = Math.max(150, Number(opts.height) || 340)
    const ratio = cpu ? 1 : Math.min(2, window.devicePixelRatio || 1)
    outCanvas.width = Math.round(cssW * ratio)
    outCanvas.height = Math.round(cssH * ratio)

    const savedFogColor = haze.color.getHex()
    const savedFogNear = haze.near
    const savedFogFar = haze.far

    try {
      const snapPitch = T.MathUtils.degToRad(36)
      const snapYaw = -0.14
      const snapDist = cssH > 220 ? 7.9 : 8.4
      const baseY = ground.height(c.x, c.z)
      const aimY = baseY + 0.28
      const aimZ = c.z + 0.04
      snapCam.aspect = cssW / cssH
      snapCam.fov = cssH > 220 ? 26.5 : 24.5
      snapCam.position.set(
        c.x + snapDist * Math.sin(snapYaw) * Math.cos(snapPitch),
        aimY + snapDist * Math.sin(snapPitch),
        aimZ + snapDist * Math.cos(snapYaw) * Math.cos(snapPitch)
      )
      snapCam.lookAt(c.x, aimY, aimZ)
      snapCam.updateProjectionMatrix()
      snapCam.updateMatrixWorld()

      haze.color.setHex(air.day)
      haze.near = 12.5
      haze.far = 34
      sky(0.35, currentSeason || 'summer', 'clear', 'day', c.x, c.z, 3.6)
      ground.animate?.(0.35)
      flora?.(0.35, 3.6, snapCam, currentSeason || 'summer')
      actors?.(0.35, null, 'day', false)

      if (!cpu) renderer.setPixelRatio(ratio)
      renderer.setSize(cssW, cssH, false)
      renderer.render(scene, snapCam)

      outCtx.clearRect(0, 0, outCanvas.width, outCanvas.height)
      outCtx.drawImage(canvas, 0, 0, outCanvas.width, outCanvas.height)

      const projectPoint = (wx, wz, lift = 0) => {
        snapVec.set(wx, ground.height(wx, wz) + lift, wz).project(snapCam)
        return {
          u: (1 + snapVec.x) * 50,
          v: (1 - snapVec.y) * 50,
          inView: snapVec.z < 1 && Math.abs(snapVec.x) <= 1.02 && Math.abs(snapVec.y) <= 1.02,
        }
      }

      const ringProjections = (opts.ringCells || []).map(cellIdx => {
        const rc = cells[cellIdx]
        if (!rc) return null
        return {cell: cellIdx, ...projectPoint(rc.x, rc.z, 0.12)}
      }).filter(Boolean)

      const buildingProjections = (opts.buildingAnchors || []).map(anchor => ({
        ...anchor,
        ...projectPoint(c.x + (anchor.dx || 0), c.z + (anchor.dz || 0), anchor.lift ?? 0.36),
      }))

      return {
        ok: true,
        mode: cpu ? 'cpu-3d' : 'webgl-3d',
        ringProjections,
        buildingProjections,
      }
    } catch (err) {
      console.warn('3D-Stadtansicht Fallback:', err)
      return null
    } finally {
      haze.color.setHex(savedFogColor)
      haze.near = savedFogNear
      haze.far = savedFogFar
      if (w && h) {
        const mainRatio = Math.min(2, window.devicePixelRatio || 1)
        if (!cpu) renderer.setPixelRatio(Math.min(1.5, mainRatio))
        renderer.setSize(w, h, false)
        const t = reduced.matches ? 0 : performance.now() / 1000
        view()
        const light = atmosphere(t)
        flora?.(t, zoom, camera, currentSeason)
        actors?.(t, shifts, light, spare())
        renderer.render(scene, camera)
        overlayMap(t)
      }
      dirty = true
    }
  }

  function dispose(){
    pause()
    document.removeEventListener('keydown',escapeFlight,true)
    observer.disconnect()
    release(scene)
    renderer.dispose()
  }
  return {draw,pause,dispose,snapshotCity,combatDistance}
}
