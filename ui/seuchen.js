// Isoliertes Planspiel. Keine Netzwerkzugriffe oder Speicherzugriffe.
const cases = [
  ['Pest','Weide am Kornspeicher','Ratten huschen über den Markt.','Speicher sichern','−2 Arbeit und −1 Gold'],
  ['Malaria','Sumpf am Stadtrand','Ein Schwarm steht über dem Schilf.','Schilfgürtel pflegen','−2 Arbeit und −1 Wissen'],
  ['Cholera','Überlastetes Brunnenviertel','Der Rat sperrt den Brunnenplatz.','Brunnen instand setzen','−3 Nahrung und −1 Gold'],
  ['Aschensiegel','Fiktiver Angriff','Ein violettes Siegel liegt auf dem Stadttor.','Siegel brechen','−2 Arbeit']
]
function initial(i) {
  return {i, round:1, gold:8, risk:60, left:0, rest:0, shield:0, loss:0}
}
function advance(s,action) {
  const x={...s,round:s.round+1}
  if(action==='protect' && !s.shield && s.gold>=4) {
    x.gold-=4; x.shield=4; x.risk=Math.max(0,x.risk-35)
  }
  if(s.rest) { x.rest--; return x }
  if(s.left) {
    x.loss++
    x.left=Math.max(0,s.left-1-(action==='aid'?1:0))
    if(!x.left) { x.rest=3; x.risk=0 }
    return x
  }
  x.risk=Math.max(0,Math.min(100,x.risk+(x.shield?-10:20)))
  if(x.shield) x.shield--
  if(x.risk===100) x.left=x.i===3?2:3
  return x
}
if(typeof module!=='undefined') module.exports={advance,initial}
if(typeof document!=='undefined') {
  const el=id=>document.getElementById(id)
  let s=initial(0)
  function show() {
    const [name,source,note,protection,loss]=cases[s.i]
    el('scene').dataset.effect=s.rest||s.risk<60?'safe':s.i
    el('title').textContent=name+' · '+source
    el('round').textContent='Runde '+s.round+'   ·   '+s.gold+' Gold   ·   '+s.loss+' Schadensrunden'
    el('meter').value=s.risk
    el('phase').textContent=s.rest?'Erholung · '+s.rest+' Runden':s.left?'Krise · noch '+s.left+' Runden':(s.risk>=60?'Warnung':'Ruhig')+' · '+s.risk+'/100'
    el('detail').textContent=(s.risk>=60?note+' ':'')+(s.rest?'Geschützt vor einem Rückfall.':s.left?loss+' pro Runde. Hilfe verkürzt die Krise um eine zusätzliche Runde.':s.shield?'Schutz für '+s.shield+' weitere Runden. Risiko sinkt um 10 je Runde.':'Risiko steigt um 20 je Runde. Ab 100 beginnt die Krise.')
    el('protect').textContent=protection+' · 4 Gold'
    el('protect').disabled=!!(s.left||s.rest||s.shield||s.gold<4)
    el('aid').disabled=s.left<2
  }
  for(const [i,c] of cases.entries()) el('scenario').add(new Option(c[0],i))
  el('scenario').onchange=el('reset').onclick=()=>{s=initial(+el('scenario').value);show()}
  for(const action of ['protect','aid','wait']) el(action).onclick=()=>{s=advance(s,action);show()}
  show()
}
