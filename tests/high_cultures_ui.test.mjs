import test from 'node:test'
import assert from 'node:assert/strict'
import {productionForecast, highOrder, monumentIcon} from '../ui/high-cultures.mjs'

test('Queue forecast respects work already invested and preserves input', () => {
  const city = {build:'Werkstatt',buildCost:21,work:5,queue:['Archiv','Tempel'],income:[1,8,2,0]}
  const progress = {queueWork:[9,0]}
  const saved = structuredClone([city, progress])
  const entries = productionForecast(city,progress,{Archiv:[24],Tempel:[30]})
  assert.deepEqual(entries.map(row=>[row.index,row.name,row.work,row.total]),[
    [0,'Werkstatt',5,2], [1,'Archiv',9,4], [2,'Tempel',0,8],
  ])
  assert.deepEqual([city,progress],saved)
})

test('Idle or stalled production never reports fictional completion dates', () => {
  assert.deepEqual(productionForecast({}, {}, {}),[])
  const entries = productionForecast({build:'Wache',queue:['Tempel'],income:[4,0,1,1]}, {}, {Wache:[9],Tempel:[30]})
  assert.deepEqual(entries.map(item=>item.total),[null,null])
})

test('Civic orders, queue positions and monuments have human-readable labels', () => {
  assert.match(highOrder({type:'CANCEL',city:'37',index:0},{name:'Memphis'}),/Memphis · Auftrag 1/)
  assert.match(highOrder({type:'SPECIALIST',city:'37',role:'Heiler',delta:-1}),/Heiler -1/)
  assert.match(highOrder({type:'GOVERNMENT',name:'Ratsverfassung'}),/Ratsverfassung/)
  assert.equal(highOrder({type:'MOVE'}),undefined)
  assert.ok(monumentIcon('Tempel von Karnak'))
})
