// City management uses only the viewer's snapshot and validator-approved orders.
import {
  DISEASE_BARS, DISEASE_NAMES, MEASURE_NAMES, barHint, chronicle, diseaseState, lossText,
  measureEffect, measureOrder, measureShort, phaseText, turnsText,
} from './seuchen.mjs?v=seuchen3'
const byId = id => document.getElementById(id)
const pages = ['Übersicht', 'Bevölkerung', 'Wirtschaft', 'Kultur & Religion', 'Versorgung', 'Verteidigung']
const icons = {
  Hafenlager:'⚓', Schreibschule:'✒', Töpferei:'🏺', Werkstatt:'⚒', Lagerhaus:'▥', Karawanserei:'🐪', Münzstätte:'🪙', Brunnen:'⛲', Zisterne:'💧',
  Badeanlage:'♨', Heilhaus:'⚕', Theater:'🎭', Archiv:'📜', Stadtarchiv:'📜', Versammlungshalle:'⚖',
  Heiligtum:'✧', Tempel:'🏛', Festplatz:'☀', Wachturm:'♜', Arsenal:'⚔', Rathaus:'⚖',
  Gerichtshaus:'⚖', Palast:'♛', 'Tempel von Karnak':'☥', 'Königlicher Garten':'🌴',
  'Kaiserliches Observatorium':'☾', 'Tempel von Jerusalem':'✦', 'Monumentales Wasserwerk':'🌊',
}
import {victoryLines} from './victory.mjs?v=2'

export const monumentIcon = name => icons[name]

export function formatVictoryRules(state) {
  const p = state?.victory_progress
  if (p) return [
    'Eroberung ' + (p.conquest == null ? 'aus' : 'aktiv'),
    'Forschungssieg (Signal) ' + (p.science ? 'aktiv' : 'aus'),
    'Kultursieg ' + (p.culture ? 'aktiv' : 'aus'),
    p.limit ? 'Remis nach Runde ' + p.limit : 'Kein Rundenlimit',
  ].join(' · ')
  const culture = state?.v?.culture
  const cultureVictory = Boolean(culture?.victory?.enabled)
  const government = culture?.government || 'Fürstenherrschaft'
  const goals = [
    'Eroberung (alle anderen Reiche besiegen)',
    'Wissenschaftssieg (Signal erforschen)',
  ]
  if (cultureVictory) {
    goals.push('Kultursieg (alle Kultur- und Wunderziele erfüllen)')
  }
  const govNote = culture ? ` Herrschaftsform: ${government}.` : ''
  return `Siegbedingungen: ${goals.join(', ')}.${govNote} Kein Rundenlimit – die Partie läuft bis zu einem Sieg.`
}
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
    case 'MEASURE': case 'HELP': case 'ACCEPT_HELP': case 'SPY':
      return measureOrder(a, city)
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

function victory(parent, state, add, addBar) {
  const data = state.v.culture
  add(parent,'h4','Siegbedingungen')
  for (const line of victoryLines(state)) add(parent, 'p', line)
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
  victory(panel,state,add,addBar)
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
    add(label,'small',work+'/'+cost+' A · '+(total===null?'offen':'~'+total+'R'))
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

function catalog(dialog, add, onTabChange = null) {
  const host=byId('catalog-filter')
  host.replaceChildren()
  const filter=group=>{
    dialog.dataset.group=group
    const optList=byId('city-menu-options')
    if(optList){
      for(const row of optList.children){
        if(group==='Alle') row.hidden=false
        else if(group==='Verfügbar') row.hidden=row.dataset.available!=='1'
        else row.hidden=row.dataset.group!==group
      }
      optList.scrollTop=0
    }
    for(const btn of host.children) btn.setAttribute('aria-pressed',String(btn.textContent===group))
  }
  for(const group of ['Verfügbar','Einheiten','Gebäude','Weltwunder','Alle']){
    const btn=add(host,'button',group)
    btn.type='button'
    btn.onclick=()=>{
      filter(group)
      onTabChange?.()
    }
  }
  filter(dialog.dataset.group || 'Verfügbar')
}

export function showHighCity(ctx) {
  const {state,city,cityId,town,add,addBar,actionButton,options,planLength,undo,maxHp,
         portrait,color,resourceName,productionText,growthTurns,income,yields,foodReport,
         isForeignTurn=false,cityNotice='',onTabChange=null}=ctx
  const dialog=byId('city-menu'), shell=dialog.querySelector('.city-menu-shell')
  const data=state.v.culture, nav=byId('districts'), body=byId('city-pages')
  const legacy=dialog.querySelector('.city-menu-columns'), stats=byId('city-menu-yields')
  const cockpit=byId('city-cockpit')
  const pipeline=byId('city-pipeline'), selector=byId('catalog-filter')
  dialog.classList.toggle('high-city',!!town)
  nav.hidden=body.hidden=pipeline.hidden=selector.hidden=!town
  stats.hidden=legacy.hidden=false
  if(cockpit) cockpit.hidden=false
  if(!town) return
  dialog.dataset.realm=city.c
  dialog.style.setProperty('--leader','url("'+portrait+'")')
  dialog.style.setProperty('--civic',color)
  dialog.classList.toggle('is-golden',data.golden>0)
  byId('city-menu-meta').prepend(town.stage+' · ')
  nav.replaceChildren()
  body.replaceChildren()
  let activeNotice=String(cityNotice || '').trim()
  const switchPage=(page,scroll=true)=>{
    const resolvedPage=pages.includes(page)?page:'Übersicht'
    dialog.dataset.page=resolvedPage
    const isDash=resolvedPage==='Übersicht'
    legacy.hidden=!isDash
    if(cockpit) cockpit.hidden=!isDash
    stats.hidden=false
    body.hidden=isDash && !(planLength>0 || isForeignTurn || Boolean(activeNotice))
    for(const btn of nav.children) btn.setAttribute('aria-pressed',String(btn.dataset.page===resolvedPage))
    for(const section of body.querySelectorAll('[data-page]')) section.hidden=isDash || section.dataset.page!==resolvedPage
    if(scroll) shell.scrollTop=0
  }
  const clearTransientNotice=()=>{
    activeNotice=''
    plan.querySelector('.high-alert')?.remove()
    if(dialog.dataset.page==='Übersicht' && !(planLength>0 || isForeignTurn)) body.hidden=true
    onTabChange?.()
  }
  for(const page of pages){
    const tab=add(nav,'button',page)
    tab.type='button'
    tab.dataset.page=page
    tab.onclick=()=>{
      clearTransientNotice()
      switchPage(page)
    }
  }
  const plan=add(body,'div',undefined,'high-plan')
  if(isForeignTurn){
    add(plan,'small','Fremder Zug läuft · Verwaltungsänderungen wirken sofort')
    if(activeNotice) add(plan,'small',activeNotice,'high-alert')
  } else if(state.mode==='human' && !state.winner && state.active===state.player){
    add(plan,'small','Zugplan '+planLength+'/8 · Ausführung am Zugende')
    if(planLength) add(plan,'button','Letzten Befehl zurücknehmen').onclick=undo
    if(activeNotice) add(plan,'small',activeNotice,'high-alert')
  }
  const sections=pages.map(name=>{
    const section=add(body,'section',undefined,'high-page')
    section.dataset.page=name
    return section
  })
  const [overview,population,economy,ritual,health,defense]=sections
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
  const overviewDisease=diseaseState(city)
  if(overviewDisease){
    signal(metrics,'Seuchenlage',phaseText(overviewDisease))
    add(metrics,'button','Risiko-Leisten und Maßnahmen ›').onclick=()=>switchPage('Versorgung')
  }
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
  add(skyline,'button',productionText(city)+' ›').onclick=()=>switchPage('Übersicht')
  const morale=block(overview,'Zufriedenheit und Stabilität',true)
  const scores=add(morale,'div',undefined,'high-chips')
  for(const [cause,value] of Object.entries(town.causes||{})){
    if(value) add(scores,'span',cause+' '+signed(value),value<0?'negative':'positive')
  }
  if(town.lostWork) add(morale,'p','Unruhen kosten diese Runde '+town.lostWork+' Arbeit.','high-alert')
  if(city.pop>town.capacity) add(morale,'p','Die Stadt ist überlastet ('+city.pop+' / '+town.capacity+' Kapazität). Lagerhaus, Kornspeicher oder Aquädukt schaffen Platz.','high-alert')
  if(foodReport && foodReport.netGrowth<=0 && foodReport.summaryLine) {
    add(morale,'p',foodReport.headline+' · '+foodReport.summaryLine,'high-alert')
  }
  add(morale,'p',town.happiness<0 ? 'Versorgung, öffentliche Bauten oder ein Fest helfen gegen Unruhen.' : 'Halte die Versorgung und den Schutz der Bevölkerung aufrecht.')
  queueView(ctx,pipeline)
  catalog(dialog,add,clearTransientNotice)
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
  victory(block(ritual,'Aufstieg des Reichs'),state,add,addBar)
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
  signal(grain,'Nahrungsertrag','+'+income[0]+'/R')
  signal(grain,'Netto-Wachstum',signed(town.growth)+'/R')
  signal(grain,'Vorrat',city.food+' / '+town.threshold)
  addBar(grain,city.food,town.threshold,'progress-food')
  add(grain,'p',growthTurns===null?(foodReport?.headline || 'Wachstum ruht'):'Bevölkerungszuwachs in '+rounds(growthTurns),
    town.growth<=0?'high-alert':'')
  if(foodReport){
    if(foodReport.positives.length) add(grain,'small','Zufuhr: '+foodReport.positives.join(' · '),'high-effect')
    if(foodReport.deductions.length) add(grain,'small','Abzüge / Drosselung: '+foodReport.deductions.join(' · '),'high-alert')
  }
  const care=block(health,'Gesundheit · '+town.health)
  add(care,'p','Lokale Versorgung · '+(local?.resources.map(resourceName).join(' · ')||'Keine erschlossenen Güter'))
  add(care,'p','Brunnen und Abwasserkanal erhöhen die Hygiene; Speicherhof, Entwässerung und Weidepausen senken die Auslöser.','muted')
  const plage=block(health,'Seuchenlage',true)
  const disease=diseaseState(city)
  if(!disease){
    add(plage,'p','Seuchen sind für diese Partie nicht aktiv.','muted')
  } else {
    const chips=add(plage,'div',undefined,'high-chips')
    const chip=text=>add(chips,'span',text)
    chip('Phase · '+phaseText(disease))
    if(disease.grace) chip('Startschutz · '+turnsText(disease.grace))
    if(disease.paused) chip('Weide ruht · je Weide −1 Nahrung und −1 Arbeit')
    if(disease.helped) chip('Nachbarschaftshilfe in dieser Krise genutzt')
    for(const [bar,turns] of Object.entries(disease.shield||{}))
      chip('Vorsorge '+DISEASE_NAMES[bar]+' · noch '+turnsText(turns))
    if(disease.variant){
      const v=disease.variant
      const vChip=add(chips,'span',v.ready
        ? '✦ '+v.label
        : v.cooldown>0
          ? '✦ '+v.building+' · bereit in '+turnsText(v.cooldown)
          : '✦ '+v.label+' · Vorrat zu gering','disease-variant-chip')
      vChip.title=v.detail
    }
    add(plage,'p','Ertragsabzug dieser Runde · '+lossText(disease.loss)+' – bereits in den Stadterträgen verrechnet.')
    const bars=add(plage,'div',undefined,'disease-bars')
    for(const bar of DISEASE_BARS){
      const value=disease.risk?.[bar] ?? 0
      const row=add(bars,'div',undefined,'disease-row')
      row.dataset.level=value>=100?'crisis':value>=60?'warning':value>=40?'signs':'calm'
      const label=add(row,'div',undefined,'disease-label')
      add(label,'strong',DISEASE_NAMES[bar]+' · '+value+' / 100')
      add(label,'small',barHint(disease,bar))
      addBar(row,value,100,'progress-disease-'+bar)
    }
    const targetName=id=>state.v.cities?.[id]?.name ||
      state.v.visibleEnemies?.find(entry=>entry[0]==='cities:'+id)?.[3] || 'Stadt '+id
    const actions=options.filter(a=>
      (['MEASURE','HELP','ACCEPT_HELP'].includes(a.type) && a.city===cityId) || a.type==='SPY')
    const actionLabel=action=>{
      const v=disease.variant
      if(action.type==='HELP'){
        const satrap=v?.id==='satrapenpalast_hilfe' && v.ready
        return (satrap?'Satrapenpalast · Hilfe → ':'Nachbarschaftshilfe → ')+targetName(action.target)+(satrap?' · 1 Gold':' · 3 Gold')
      }
      if(action.type==='SPY') return 'Spion → '+targetName(action.target)+' · 8 Gold'
      if(action.type==='ACCEPT_HELP') return 'Nachbarschaftshilfe annehmen · '+
        (state.profiles?.[action.other]?.name || action.other)
      return measureShort(action,city)
    }
    if(actions.length){
      const row=add(plage,'div',undefined,'disease-actions')
      for(const action of actions){
        const button=actionButton(row,action,actionLabel(action))
        button.title=measureEffect(action,city)
        button.setAttribute('aria-label',actionLabel(action))
      }
    } else if(disease.measure){
      add(plage,'p','In diesem Zug vorgemerkt · '+(MEASURE_NAMES[disease.measure] || disease.measure)+'.','muted')
    } else if(state.mode==='human' && state.active===state.player && !state.winner){
      add(plage,'p','Zurzeit keine legale Gegenmaßnahme: höchstens eine je Stadt und Zug, Vorsorge nur außerhalb von Krise, Erholung und aktivem Schutz, Nothilfe und Stadtwache nur mit laufendem Bauauftrag.','muted')
    } else {
      add(plage,'p','Gegenmaßnahmen stehen im eigenen Zug zur Verfügung.','muted')
    }
    add(plage,'small','Kosten und Fristen · Vorsorge 4 Gold (−35 Punkte, 4 Züge Schutz) · Nothilfe und Stadtwache kosten den Bauzug · Nachbarschaftshilfe 3 Gold bei Annahme · Spion 8 Gold, ab Runde 15 im Krieg, einmal je Krieg, Handelssperre 5 Runden.','disease-rules')
    add(plage,'small', planLength
      ? 'Rücknahme bis Zugende · '+planLength+(planLength===1?' Befehl':' Befehle')+' im Zugplan; „Befehl zurücknehmen“ nimmt die letzte Maßnahme samt Kosten zurück.'
      : 'Rücknahme bis Zugende · jede Maßnahme wirkt erst am Zugende und bleibt bis dahin über „Befehl zurücknehmen“ rücknehmbar.','disease-rules')
    const book=add(plage,'div',undefined,'disease-chronicle')
    book.setAttribute('role','log')
    book.setAttribute('aria-live','polite')
    add(book,'h4','Seuchen-Chronik')
    const entries=chronicle(state.v.diseaseChronicle,6,state.profiles)
    if(entries.length){
      const list=add(book,'ol')
      for(const line of entries) add(list,'li',line)
    } else add(book,'p','Noch keine Einträge.','muted')
  }
  const fort=block(defense,'Befestigungen')
  signal(fort,'Stadt-LP',city.hp+' / '+maxHp)
  addBar(fort,city.hp,maxHp,'progress-hp')
  signal(fort,'Verteidigung',town.defense)
  const watch=block(defense,'Garnison')
  for(const p of byId('city-menu-garrison').children) watch.append(p.cloneNode(true))
  switchPage(dialog.dataset.page || pages[0],false)
}
