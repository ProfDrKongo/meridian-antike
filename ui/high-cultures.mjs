// City management uses only the viewer's snapshot and validator-approved orders.
const byId = id => document.getElementById(id)
const pages = ['Übersicht', 'Produktion', 'Bevölkerung', 'Wirtschaft', 'Kultur & Religion', 'Versorgung', 'Verteidigung']
const icons = {
  Hafenlager:'⚓', Schreibschule:'✒', Töpferei:'🏺', Werkstatt:'⚒', Lagerhaus:'▥', Karawanserei:'🐪', Münzstätte:'🪙', Brunnen:'⛲', Zisterne:'💧',
  Badeanlage:'♨', Heilhaus:'⚕', Theater:'🎭', Archiv:'📜', Stadtarchiv:'📜', Versammlungshalle:'⚖',
  Heiligtum:'✧', Tempel:'🏛', Festplatz:'☀', Wachturm:'♜', Arsenal:'⚔', Rathaus:'⚖',
  Gerichtshaus:'⚖', Palast:'♛', 'Tempel von Karnak':'☥', 'Königlicher Garten':'🌴',
  'Kaiserliches Observatorium':'☾', 'Tempel von Jerusalem':'✦', 'Monumentales Wasserwerk':'🌊',
}
export const monumentIcon = name => icons[name]
const signed = n => (n > 0 ? '+' : '') + n
const rounds = n => n === 1 ? '1 Runde' : n + ' Runden'

export function highOrder(a, city) {
  const town = city?.name || 'Stadt ' + a.city
  switch (a.type) {
    case 'QUEUE': return town + ' · ' + a.item + ' einreihen'
    case 'PRIORITY': return town + ' · Auftrag ' + (a.index+1) + ' vorziehen'
    case 'CANCEL': return town + ' · Auftrag ' + (a.index+1) + ' abbrechen'
    case 'SPECIALIST': return town + ' · ' + a.role + ' ' + signed(a.delta)
    case 'FESTIVAL': return town + ' · Fest ausrichten'
    case 'GOVERNMENT': return 'Regierungswechsel · ' + a.name
  }
}

export function productionForecast(city,town,costs) {
  let total = 0
  return city.build ? [city.build, ...(city.queue || [])].map((name,index) => {
    const work = index ? town.queueWork?.[index-1] || 0 : city.work || 0
    const cost = !index && city.buildCost || costs[name]?.[0]
    const remaining = Math.max(0,cost-work)
    if (!Number.isFinite(remaining) || !(city.income[1] > 0)) total = null
    else if (total !== null) total += Math.max(1,Math.ceil(remaining / city.income[1]))
    return {name,index,work,cost,total}
  }) : []
}

function victory(parent, data, add, addBar) {
  add(parent,'h4','Siegbedingungen')
  add(parent,'p','Erforsche Signal oder bleibe als einziges Reich bestehen.')
  const win=data.victory
  if (!win?.enabled) return add(parent,'p','Kultursieg ist für diese Partie deaktiviert.','muted')
  add(parent,'strong','Kultursieg · alle Ziele erfüllen')
  const labels={culture:'Kultur',wonders:'Weltwunder',cities:'Entwickelte Städte',developed:'Entwickelte Städte',tech:'Technologien',technologies:'Technologien'}
  for (const [label,[value,goal]] of Object.entries(win.goals)) {
    add(parent,'p',(labels[label]||label)+' · '+value+' / '+goal)
    addBar(parent,value,goal,'progress-work')
  }
}

let previousAge
export function showCourt(state,add,addBar,openCityMenu) {
  const el=byId('court'), data=state.v.culture
  const wasOpen=el.querySelector('details')?.open
  el.replaceChildren()
  el.hidden=!data
  if (!data) return
  const ageKey=state.game+'-'+(state.mode==='arena' ? state.active : state.player)
  if (data.golden>0) {
    add(el,'strong','☀ Goldenes Zeitalter · '+rounds(data.golden),'golden-banner')
    if(previousAge?.key===ageKey && !previousAge.golden && previousAge.n<state.n)
      window.sfx?.play('buildingDone')
  }
  previousAge={key:ageKey,golden:data.golden,n:state.n}
  const panel=add(el,'details')
  panel.open=!!wasOpen
  add(panel,'summary',data.government+' · Siegvorschau')
  add(panel,'p','Prestige '+data.prestige+' · '+data.tradition)
  const id=Object.keys(data.towns)[0]
  if (id) add(panel,'button','Regierung verwalten').onclick=()=>{
    if(openCityMenu(id)) byId('districts').querySelector('[data-page="Kultur & Religion"]').click()
  }
  victory(panel,data,add,addBar)
  if(data.events?.length) add(el,'small',data.events.at(-1),'court-news')
}

function queueView(ctx, pipeline) {
  const {city,cityId,town,add,options,state,actionButton}=ctx
  const queue=productionForecast(city,town,{...state.units,...state.buildings,...state.wonders})
  pipeline.replaceChildren()
  if(!queue.length) return
  add(pipeline,'h4','Baureihenfolge')
  for(const {name,index,work,cost,total} of queue){
    const row=add(pipeline,'div',undefined,'high-line')
    const label=add(row,'div')
    add(label,'strong',(index+1)+' · '+name)
    add(label,'small',work+' / '+cost+' Arbeit · '+(total===null?'Runden offen':'fertig in etwa '+rounds(total)))
    const effect=state.buildingEffects?.[name] || state.wonderEffects?.[name] || state.unitEffects?.[name]
    if(effect) add(label,'small',effect,'high-effect')
    for(const action of options.filter(a=>a.city===cityId && a.index===index && ['CANCEL','PRIORITY'].includes(a.type))){
      const cancel=action.type==='CANCEL'
      const btn=actionButton(row,action,cancel?'Abbrechen':'Vorziehen')
      btn.title=cancel?'Der Baufortschritt geht verloren.':'Dieser Auftrag wird aktiv. Die bisherige Arbeit bleibt erhalten.'
      btn.setAttribute('aria-label',name+' · '+btn.textContent)
    }
  }
  add(pipeline,'small','Schätzung bei aktueller Arbeit pro Runde. Abbrechen verwirft den Baufortschritt.','muted')
}

function catalog(dialog, add) {
  const host=byId('catalog-filter')
  host.replaceChildren()
  const filter=group=>{
    dialog.dataset.group=group
    for(const row of byId('city-menu-options').children) row.hidden=group!=='Alle' && row.dataset.group!==group
    for(const btn of host.children) btn.setAttribute('aria-pressed',String(btn.textContent===group))
  }
  for(const group of ['Alle','Einheiten','Gebäude','Weltwunder'])
    add(host,'button',group).onclick=()=>filter(group)
  filter(dialog.dataset.group || 'Alle')
}

export function showHighCity(ctx) {
  const {state,city,cityId,town,add,addBar,actionButton,options,planLength,undo,maxHp,
         portrait,color,resourceName,productionText,growthTurns,income,yields}=ctx
  const dialog=byId('city-menu'), shell=dialog.querySelector('.city-menu-shell')
  const data=state.v.culture, nav=byId('districts'), body=byId('city-pages')
  const legacy=dialog.querySelector('.city-menu-columns'), stats=byId('city-menu-yields')
  const pipeline=byId('city-pipeline'), selector=byId('catalog-filter')
  dialog.classList.toggle('high-city',!!town)
  nav.hidden=body.hidden=pipeline.hidden=selector.hidden=!town
  stats.hidden=legacy.hidden=false
  if(!town) return
  dialog.dataset.realm=city.c
  dialog.style.setProperty('--leader','url("'+portrait+'")')
  dialog.style.setProperty('--civic',color)
  dialog.classList.toggle('is-golden',data.golden>0)
  byId('city-menu-meta').prepend(town.stage+' · ')
  nav.replaceChildren()
  body.replaceChildren()
  const switchPage=(page,scroll=true)=>{
    dialog.dataset.page=page
    stats.hidden=page!=='Übersicht'
    legacy.hidden=page!=='Produktion'
    for(const btn of nav.children) btn.setAttribute('aria-pressed',String(btn.dataset.page===page))
    for(const section of body.querySelectorAll('[data-page]')) section.hidden=section.dataset.page!==page
    if(scroll) shell.scrollTop=0
  }
  for(const page of pages){
    const tab=add(nav,'button',page)
    tab.dataset.page=page
    tab.onclick=()=>switchPage(page)
  }
  const plan=add(body,'div',undefined,'high-plan')
  if(state.mode==='human' && !state.winner && state.active===state.player){
    add(plan,'small','Zugplan '+planLength+'/8 · Ausführung am Zugende')
    if(planLength) add(plan,'button','Letzten Befehl zurücknehmen').onclick=undo
    if(byId('msg').textContent) add(plan,'small',byId('msg').textContent,'high-alert')
  }
  const sections=pages.map(name=>{
    const section=add(body,'section',undefined,'high-page')
    section.dataset.page=name
    return section
  })
  const [overview,,population,economy,ritual,health,defense]=sections
  const block=(parent,title,wide=false)=>{
    const card=add(parent,'article',undefined,'high-card'+(wide?' wide':''))
    add(card,'h3',title)
    return card
  }
  const signal=(parent,label,value)=>{
    const row=add(parent,'div',undefined,'high-line')
    add(row,'span',label)
    add(row,'strong',value)
    return row
  }
  const metrics=block(overview,'Stadtleben')
  signal(metrics,'Kultur',town.culture+' · '+signed(town.rate)+'/R')
  signal(metrics,'Zufriedenheit',signed(town.happiness))
  signal(metrics,'Stabilität',town.stability)
  signal(metrics,'Gesundheit',town.health)
  signal(metrics,'Unterhalt',town.upkeep+' Gold/R')
  const skyline=block(overview,'Stadtbild')
  const district=add(skyline,'div',undefined,'high-skyline')
  const built=[...(city.buildings||[]), ...(city.wonders||[])]
  const projects=[city.build,...(city.queue||[])].filter(Boolean)
  const tile=(name,planned)=>{
    const place=add(district,'div',undefined,planned?'planned':'')
    const icon=state.units?.[name] ? window.MeridianScreens.unitIcon(name) :
      monumentIcon(name) || (state.wonders?.[name]?window.MeridianScreens.wonderIcon(name):window.MeridianScreens.buildingIcon(name))
    add(place,'b',icon)
    add(place,'span',name)
    place.title=(planned?'Geplant · ':'Errichtet · ')+(state.buildingEffects?.[name] || state.wonderEffects?.[name] || name)
  }
  for(const name of built) tile(name,false)
  for(const name of projects) tile(name,true)
  if(!district.children.length) add(skyline,'p','Deine ersten Bauplätze sind frei.','muted')
  if(projects.length) add(skyline,'small','Gestrichelt · in Arbeit oder geplant')
  add(skyline,'button',productionText(city)+' ›').onclick=()=>switchPage('Produktion')
  const morale=block(overview,'Zufriedenheit und Stabilität',true)
  const scores=add(morale,'div',undefined,'high-chips')
  for(const [cause,value] of Object.entries(town.causes||{})){
    if(value) add(scores,'span',cause+' '+signed(value),value<0?'negative':'positive')
  }
  if(town.lostWork) add(morale,'p','Unruhen kosten diese Runde '+town.lostWork+' Arbeit.','high-alert')
  if(city.pop>town.capacity) add(morale,'p','Die Stadt ist überlastet. Lagerhaus, Kornspeicher oder Aquädukt schaffen Platz.','high-alert')
  add(morale,'p',town.happiness<0 ? 'Versorgung, öffentliche Bauten oder ein Fest helfen gegen Unruhen.' : 'Halte die Versorgung und den Schutz der Bevölkerung aufrecht.')
  queueView(ctx,pipeline)
  catalog(dialog,add)
  const citizens=block(population,'Spezialisten',true)
  signal(citizens,'Bevölkerung / Versorgungskapazität',city.pop+' / '+town.capacity)
  const roles=city.specialists||[]
  add(citizens,'p',roles.length+' / '+town.slots+' Plätze belegt · Spezialisten verzichten auf Feldarbeit.')
  for(const [role,effect] of Object.entries(data.roles)){
    const row=add(citizens,'div',undefined,'high-line')
    const who=add(row,'div')
    add(who,'strong',role+' × '+roles.filter(x=>x===role).length)
    add(who,'small',effect)
    for(const a of options.filter(a=>a.type==='SPECIALIST' && a.city===cityId && a.role===role)){
      actionButton(row,a,a.delta>0?'Zuweisen':'Freistellen')
    }
  }
  const local=state.v.citySupply?.[cityId]
  const treasury=block(economy,'Stadthaushalt')
  add(treasury,'p',yields(income))
  signal(treasury,'Unterhalt',town.upkeep+' Gold/R')
  signal(treasury,'Nach Unterhalt',signed(income[2]-town.upkeep)+' Gold/R')
  const markets=block(economy,'Rohstoffe')
  add(markets,'p','Vor Ort · '+(local?.resources.map(resourceName).join(' · ') || 'Keine'))
  add(markets,'p','Reich · '+(Object.entries(state.v.supply||{}).map(([name,n])=>resourceName(name)+' × '+n).join(' · ')||'Keine'))
  if(local?.bonus) add(markets,'small','Wirtschaftsbonus · '+yields(local.bonus))
  const faith=block(ritual,'Tradition und Feste')
  add(faith,'p',data.tradition)
  signal(faith,'Kultur',town.culture+' · '+signed(town.rate)+'/R')
  signal(faith,'Prestige',data.prestige)
  if(town.nextBorder!=null) {
    signal(faith,'Nächste Grenzerweiterung',town.nextBorder+' Kultur')
    addBar(faith,town.culture,town.nextBorder,'progress-work')
  }
  const festival=options.find(a=>a.type==='FESTIVAL' && a.city===cityId)
  if(festival) actionButton(faith,festival,'Fest · 3 Runden für 5 Gold')
  else add(faith,'p',city.festival_until>state.round?'Fest im Gange':'Ein Fest benötigt ein Heiligtum oder einen Festplatz und 5 Gold.','muted')
  if(data.golden) add(faith,'strong','☀ Goldenes Zeitalter · '+rounds(data.golden),'golden-banner')
  victory(block(ritual,'Aufstieg des Reichs'),data,add,addBar)
  const court=block(ritual,'Regierung des Reichs',true)
  add(court,'p',data.cooldown ? 'Wechsel wieder möglich in '+rounds(data.cooldown) : 'Ein Wechsel bindet das Reich acht Runden lang.')
  for(const [name,description] of Object.entries(data.governments)){
    const row=add(court,'div',undefined,'high-line')
    const detail=add(row,'div')
    add(detail,'strong',name)
    add(detail,'small',description)
    const a=options.find(a=>a.type==='GOVERNMENT' && a.name===name)
    if(a) actionButton(row,a,'Wählen')
    if(name===data.government) add(row,'b','Aktiv','high-effect')
  }
  const grain=block(health,'Ernährung und Wachstum')
  signal(grain,'Nahrung',income[0]+'/R')
  signal(grain,'Wachstum',signed(town.growth)+'/R')
  signal(grain,'Vorrat',city.food+' / '+town.threshold)
  addBar(grain,city.food,town.threshold,'progress-food')
  add(grain,'p',growthTurns===null?'Wachstum ruht':'Bevölkerungszuwachs in '+rounds(growthTurns))
  const care=block(health,'Gesundheit · '+town.health)
  add(care,'p','Lokale Versorgung · '+(local?.resources.map(resourceName).join(' · ')||'Keine erschlossenen Güter'))
  add(care,'p','Brunnen und Gesundheitsbauten verbessern die Versorgung. Seuchen bleiben im separaten Planspiel.','muted')
  const fort=block(defense,'Befestigungen')
  signal(fort,'Stadt-LP',city.hp+' / '+maxHp)
  addBar(fort,city.hp,maxHp,'progress-hp')
  signal(fort,'Verteidigung',town.defense)
  const watch=block(defense,'Garnison')
  for(const p of byId('city-menu-garrison').children) watch.append(p.cloneNode(true))
  switchPage(dialog.dataset.page || pages[0],false)
}
