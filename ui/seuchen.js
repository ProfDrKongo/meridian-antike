// Isoliertes Planspiel. Keine Netzwerkzugriffe oder Speicherzugriffe.
const cases = [
  ['Pest','Weide am Kornspeicher','Ratten huschen über den Markt.','Speicher sichern','−2 Arbeit und −1 Gold'],
  ['Malaria','Sumpf am Stadtrand','Ein Schwarm steht über dem Schilf.','Schilfgürtel pflegen','−2 Arbeit und −1 Wissen'],
  ['Cholera','Überlastetes Brunnenviertel','Der Rat sperrt den Brunnenplatz.','Brunnen instand setzen','−3 Nahrung und −1 Gold'],
  ['Spionage · Pest einschleppen','Memphis','Ratten huschen über den Markt.','Speicher sichern','−2 Arbeit und −1 Gold']
]
const realms=['Persien','China']
function initial(i) {
  return {i, round:i===3?15:1, gold:8, risk:i===3?0:60, left:0, rest:0, shield:0, loss:0,
          spy:i===3?'bereit':null, origin:null, treasury:10, embargo:0}
}
function advance(s,action,origin) {
  if(s.spy==='bereit') {
    if(action!=='mission' || !realms.includes(origin)) return s
    return {...s,spy:'enttarnt',origin,treasury:s.treasury-8,embargo:5,risk:60}
  }
  if(action==='mission' || s.spy==='beendet') return s
  const x={...s,round:s.round+1,embargo:Math.max(0,s.embargo-1)}
  if(s.spy && action==='guard' && !s.left && !s.rest && !s.shield)
    return {...x,risk:0,spy:'beendet',verdict:'Die Stadtwache hat den Spion gefasst. Ein Bauzug entfällt.'}
  if(action==='protect' && !s.shield && s.gold>=4) {
    x.gold-=4; x.shield=4; x.risk=Math.max(0,x.risk-35)
  }
  if(s.rest) {
    x.rest--
    if(s.spy && !x.rest) { x.spy='beendet'; x.verdict='Memphis hat die Pest überstanden.' }
    return x
  }
  if(s.left) {
    x.loss++
    x.left=Math.max(0,s.left-1-(action==='aid'?1:0))
    if(!x.left) { x.rest=3; x.risk=0 }
    return x
  }
  x.risk=Math.max(0,Math.min(100,x.risk+(x.shield?-10:20)))
  if(x.shield) x.shield--
  if(x.risk===100) x.left=3
  if(s.spy && !x.risk) { x.spy='beendet'; x.verdict='Die Vorsorge hat den Ausbruch verhindert.' }
  return x
}
if(typeof module!=='undefined') module.exports={advance,initial}
if(typeof document!=='undefined') {
  const el=id=>document.getElementById(id)
  let s=initial(0)
  function show() {
    const [name,source,note,protection,loss]=cases[s.i]
    const ready=s.spy==='bereit', done=s.spy==='beendet'
    el('brief').hidden=!ready
    el('defense').hidden=ready||done
    el('guard').hidden=!s.spy||!!(s.left||s.rest||s.shield)
    el('report').hidden=!s.origin
    el('report').textContent=s.origin ? s.origin+' enttarnt · '+s.treasury+' Gold im Angreiferreich · '+(s.embargo?'Handelssperre noch '+s.embargo+' Runden':'Handelssperre beendet') : ''
    el('scene').dataset.effect=ready?'spy':s.rest||s.risk<60?'safe':s.spy?0:s.i
    el('title').textContent=name+' · '+source
    el('round').textContent='Runde '+s.round+'   ·   Memphis · '+s.gold+' Gold   ·   '+s.loss+' Schadensrunden'
    el('meter').value=s.risk
    el('phase').textContent=s.rest?'Erholung · '+s.rest+' Runden':s.left?'Krise · noch '+s.left+' Runden':(s.risk>=60?'Warnung':'Ruhig')+' · '+s.risk+'/100'
    el('detail').textContent=(s.risk>=60?note+' ':'')+(s.rest?'Geschützt vor einem Rückfall.':s.left?loss+' pro Runde. Hilfe verkürzt die Krise um eine zusätzliche Runde.':s.shield?'Schutz für '+s.shield+' weitere Runden. Risiko sinkt um 10 je Runde.':'Risiko steigt um 20 je Runde. Ab 100 beginnt die Krise.')
    if(ready) {
      el('phase').textContent='Angreifer wählen · Ziel ist Memphis in Ägypten'
      el('detail').textContent='Ein Spion ist bereit. Dein Reich hat 10 Gold. Nach der Mission übernimmst du die Verteidigung von Memphis.'
    } else if(done) {
      el('phase').textContent='Mission beendet'
      el('detail').textContent=s.verdict+' Über „Neustart“ kannst du eine andere Entscheidung testen.'
    } else if(s.spy) {
      el('title').textContent='Memphis · Eingeschleppte Pest'
      if(!s.shield && !s.left && !s.rest) el('detail').textContent+=' Die Stadtwache kann den Ausbruch noch verhindern.'
    }
    el('protect').textContent=protection+' · 4 Gold'
    el('protect').disabled=!!(s.left||s.rest||s.shield||s.gold<4)
    el('aid').disabled=s.left<2
  }
  for(const [i,c] of cases.entries()) el('scenario').add(new Option(c[0],i))
  el('scenario').onchange=el('reset').onclick=()=>{s=initial(+el('scenario').value);show()}
  el('mission').onclick=()=>{s=advance(s,'mission',el('origin').value);show()}
  for(const action of ['protect','aid','wait','guard']) el(action).onclick=()=>{s=advance(s,action);show()}
  show()
}
