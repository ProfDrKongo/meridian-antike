// Shared instanced primitives. All dimensions below are relative to one city hex.
export const stages=['Siedlung','Dorf','Kleinstadt','Stadt','Großstadt','Metropole']

// Dedicated corners stay fixed when another wonder completes.
export function monument(name,{put,box,ball,stone,wood,gold,plaster,roof,cloth}) {
  const jade='#55894a', water='#43abc4'
  box(stone,0,.03,0,.39,.11,.34)
  box(plaster,0,.093,0,.35,.024,.31)
  function columns(n,h,tint){
    for(let i=0;i<n;i++) for(const z of [-.117,.117]){
      const x=.282*(i/(n-1)-.5)
      put('pole',tint,x,.108+h/2,z,.031,h,.031)
      box(gold,x,.1+h,z,.05,.024,.046)
    }
  }
  switch(name){
    case 'Große Pyramiden':
      for(const [x,z,r] of [[-.042,-.03,.31],[.128,.081,.144],[.125,-.09,.102]]){
        put('pyramid','#f0cd83',x,.105+r*.61,z,r,r*1.22,r)
        put('pyramid',gold,x,.105+r*1.114,z,r*.20,r*.251,r*.20)
      }
      break
    case 'Tempel von Karnak':
      columns(4,.25,stone)
      for(const side of [-1,1]){
        put('roof','#e4bc73',side*.106,.29,.12,.143,.365,.124)
        box(plaster,side*.106,.482,.12,.121,.027,.077)
        box('#d38c37',side*.17,.338,-.14,.043,.48,.043)
        put('pyramid',gold,side*.17,.62,-.14,.043,.09,.043)
      }
      box(wood,0,.305,.123,.119,.074,.042)
      ball(gold,0,.357,.14,.069,.069,.034)
      break
    case 'Apadana von Persepolis':
      columns(5,.368,'#e1dbbf')
      for(let i=-2;i<=2;i++) box('#276075',i*.07,.51,.115,.045,.066,.094)
      box('#217598',0,.555,0,.384,.047,.353)
      box(gold,0,.59,0,.406,.025,.366)
      break
    case 'Königlicher Garten':
    case 'Hängende Gärten':
      for(let i=0;i<(name==='Königlicher Garten'?1:3);i++){
        const s=.361-.068*i
        box(stone,0,.143+i*.087,0,s,.082,s)
        box(jade,0,.19+i*.087,0,s,.018,s)
        for(const a of [0,Math.PI/2]) box(water,0,.204+i*.087,0,s,.015,.034,a)
        for(const x of [-1,1]) for(const z of [-1,1])
          put('spire','#2a653c',x*s*.35,.274+i*.087,z*s*.35,.074,.22,.077)
      }
      break
    case 'Große Mauer':
      for(let i=-2;i<=2;i++) {
        const x=i*.076,z=-Math.cos(i*1.3)*.06
        box('#918475',x,.174,z,.09,.288,.128)
        box(plaster,x,.327,z,.089,.022,.13)
        if(i%2===0) {
          box(stone,x,.367,z,.114,.104,.123)
          put('roof','#205366',x,.46,z,.147,.089,.15)
        }
      }
      break
    case 'Kaiserliches Observatorium':
      for(let i=0;i<4;i++) box(i%2?'#8f4635':stone,0,.145+i*.062,0,.32-.032*i,.075,.29-.024*i)
      put('pole',wood,0,.44,0,.038,.184,.038)
      put('ring',gold,0,.554,0,.284,.284,.284)
      put('ring','#c38440',0,.554,0,.26,.26,.26,.91,.2,.91)
      ball('#64ccef',0,.554,0,.089,.089,.089)
      break
    case 'Tempel von Jerusalem':
      box('#f3e7d0',0,.269,-.037,.214,.332,.274)
      for(const y of [.178,.32,.449]) box(gold,0,y,-.037,.23,.033,.29)
      for(const side of [-1,1]) {
        put('pole','#b06c3f',side*.118,.28,.112,.049,.35,.049)
        ball(gold,side*.118,.46,.112,.075,.064,.075)
      }
      box('#563e4a',0,.226,.103,.106,.236,.018)
      box(gold,0,.485,.08,.314,.048,.118)
      break
    case 'Monumentales Wasserwerk':
      for(let i=-2;i<=2;i++) box(stone,i*.087,.234,-.048,.042,.28,.111)
      box(plaster,0,.376,-.047,.399,.058,.149)
      box(water,0,.408,-.047,.396,.023,.081)
      put('pole',stone,.095,.154,.103,.201,.105,.201)
      put('pole',water,.095,.211,.103,.174,.02,.174)
      box(water,.095,.308,.038,.057,.206,.03)
      break
    case 'Großer Leuchtturm':
      put('roof',plaster,0,.28,0,.213,.37,.213)
      put('pole',gold,0,.524,0,.104,.187,.104)
      put('spire','#cd4a27',0,.699,0,.18,.165,.18)
      break
    case 'Terrakotta-Armee':
      for(const x of [-.12,0,.12]) for(const z of [-.09,.035,.149]){
        put('robe','#ac5e40',x,.19,z,.077,.17,.077)
        ball('#de8662',x,.301,z,.066,.077,.066)
        put('pole',wood,x+.04,.25,z,.012,.31,.012)
      }
      break
    default:
      columns(4,.211,plaster)
      box(cloth,0,.21,0,.195,.214,.16)
      put('roof',roof,0,.393,0,.4,.155,.352)
      put('spire',gold,0,.544,0,.051,.14,.052)
  }
}
