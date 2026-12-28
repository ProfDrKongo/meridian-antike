import {stages, monument} from './world-civic.js?v=high7'
import {visibleResources,visibleRoads} from './resources.mjs'

// One draw call per shape, including buildings and tiny details across all realms.
export function models(T, group, data, cells, height) {
  let unitId
  const moving = [], animated=[]
  const batches = new Map()
  const transform = new T.Object3D()
  const chimneys = []
  const gold = '#ffbd43', wood = '#66391d', stone = '#e0b583', iron = '#263448'
  const silk = {A:'#154ec0', B:'#ae1941', C:'#078882', D:'#4238b8', X:'#382e35'}
  const pi = Math.PI
  let ox, oy, oz, scale
  function origin(x,z,s=1) {
    ox=x; oz=z; oy=height(x,z)+.02; scale=s
  }
  function put(shape,color,x,y,z,w,h,d,yaw=0,roll=0,pitch=0) {
    const key=typeof unitId==='object'?'live:'+shape:shape
    if (!batches.has(key)) batches.set(key, [])
    transform.position.set(ox+x*scale, oy+y*scale, oz+z*scale)
    transform.rotation.set(pitch,yaw,roll,'YXZ')
    transform.scale.set(w*scale,h*scale,d*scale)
    transform.updateMatrix()
    batches.get(key).push([transform.matrix.clone(),new T.Color(color),unitId])
  }
  const box = (...args) => put('box',...args)
  const ball = (...args) => put('ball',...args)
  const metal = (shape,...args) => put(shape+'@metal',...args)
  const fabric = (shape,...args) => put(shape+'@cloth',...args)
  function banner(x,y,z,cloth) {
    put('pole',wood,x,y/2,z,.028,y,.028)
    ball(gold,x,y+.015,z,.065,.09,.065)
    put('flag',cloth,x,y-.16,z,.42,.27,.12)
  }

  function road(angle) {
    const dx=Math.cos(angle), dz=Math.sin(angle)
    let last=oy
    for (let i=1;i<=8;i++) {
      const r=i*.101
      const next=height(ox+dx*r,oz+dz*r)+.022
      const rise=next-last
      box('#d7b481',dx*(r-.05),(next+last)/2-oy,dz*(r-.05),
          Math.hypot(.101,rise)+.018,.012,.09,-angle,Math.atan2(rise,.101))
      last=next
    }
  }

  // The animation tag lives on an instance, never on a game entity.
  function activity(kind,phase,fn) {
    unitId={kind,phase}
    fn()
    unitId=undefined
  }
  function district(piece,cell,tier,palette) {
    const {c}=piece, {cloth,roof,plaster}=palette
    const has=b=>piece.buildings?.includes(b)
    const festival=piece.golden||piece.festival
    const at=(x,z,s=1)=>origin(cell.x+x,cell.z+z,s)
    const woodTone={A:'#9d693a',B:'#a95b3a',C:'#ae3824',D:'#815739'}[c]
    // A plaza with paving and a raised civic platform. Rooflines follow the local style.
    if(tier>=3||has('Festplatz')){
      for(let j=0;j<5;j++) for(let k=0;k<3;k++){
        at((j-2)*.079,.455+k*.076)
        box((j+k)%2?plaster:stone,0,.024,0,.077,.037,.074)
      }
    }
    if(has('Brunnen')||has('Badeanlage')||has('Zisterne')||has('Aquädukt')){
      at(.116,.535)
      put('pole',stone,0,.078,0,.17,.12,.17)
      put('pole','#4ba8bb',0,.142,0,.146,.016,.146)
      put('pole',plaster,0,.193,0,.043,.105,.043)
      for(let i=0;i<5;i++) activity('water',i/5,()=>ball('#abeaff',0,.245,0,.025,.043,.027))
    }
    const palace=has('Palast')
    if(palace||tier>=4||has('Rathaus')||has('Gerichtshaus')){
      at(.44,-.319)
      const levels=palace?3:tier>=5?2:1
      for(let i=0;i<levels;i++) {
        const w=.243-i*.038,y=.177*i
        box(c==='C'?woodTone:plaster,0,y+.078,0,w,.179,w*.78)
        for(const x of [-.35,0,.35]) box(wood,x*w,y+.094,w*.401,.041,.092,.012)
        if(c==='A'||c==='D') {
          box(c==='A'?stone:woodTone,0,y+.175,0,w+.028,.034,w*.92)
          for(const x of [-1,1]) box(plaster,x*w*.49,y+.21,0,.035,.065,w*.93)
        }else put('roof',roof,0,y+.187,0,w+.087,c==='C' ? .089 : .043,w+.066)
      }
      if(palace) banner(.072,.754,0,cloth)
    }
    if(has('Tempel')||has('Heiligtum')){
      at(.19,-.538)
      const temple=has('Tempel')
      box(plaster,0,.05,0,.236,.127,.241)
      for(const x of [-.087,.087]) for(const z of [-.084,.084])
        put('pole',woodTone,x,.226,z,.027,.257,.027)
      if(c==='A'||c==='D'){
        box(stone,0,.358,0,.24,.048,.22)
        box(gold,0,.394,0,.253,.023,.24)
        if(c==='A') put('pyramid',gold,0,.468,0,.12,.146,.12)
        else box(plaster,0,.45,0,.152,.113,.156)
      }else if(c==='C'){
        for(let i=0;i<(temple?2:1);i++) put('roof',roof,0,.399+i*.092,0,.29-i*.08,.137,.29-i*.08)
      }else{
        put('robe','#994624',0,.223,0,.131,.217,.132)
        put('spire','#fa7124',0,.432,0,.114,.219,.114)
        put('lamp','#ffea84',0,.391,0,.06,.074,.061)
      }
      if(temple) banner(-.128,.628,-.094,cloth)
    }
    if(tier>=5){
      for(const z of [-.47,.47]) for(const x of [-.47,.47]){
        at(x,z)
        put('pole',plaster,0,.17,0,.057,.332,.057)
        ball(gold,0,.373,0,.07,.092,.07)
      }
    }
    if(tier===6){
      for(let i=0;i<28;i++){
        const a=i*pi/14
        at(.808*Math.cos(a),.808*Math.sin(a))
        box(i%2?plaster:stone,0,.022,0,.063,.029,.183,-a)
      }
    }
    const shoppers=(has('Markt')||has('Karawanserei'))?2:0
    for(let i=0;i<Math.min(3,tier)+shoppers+(festival?3:0);i++){
      const merchant=i<shoppers
      at(merchant ? .426 : 0, merchant?.462:.61+i*.012)
      activity(merchant?'market':'walk',i*2.35+cell.x,()=>{
        put('robe',i%2?cloth:festival?gold:woodTone,0,.094,0,.048,.087,.048)
        ball('#b87c54',0,.155,0,.044,.047,.044)
        if(merchant) put('spire',stone,0,.19,0,.066,.049,.066)
      })
    }
    if(piece.build){
      at(-.118,.585)
      put('pole',wood,-.104,.314,0,.022,.635,.022)
      box(wood,0,.624,0,.32,.021,.036)
      activity('winch',cell.z,()=>{
        put('pole',wood,.115,.489,0,.009,.222,.009)
        box(stone,.115,.365,0,.076,.045,.089)
      })
    }
    if(festival){
      for(let side of [-1,1]){
        at(side*.34,.514)
        put('pole',wood,0,.262,0,.019,.523,.019)
        put('flag',piece.golden?gold:cloth,0,.435,0,.167,.152,.085)
        put('glow','#ffdc72',0,.549,0,.057,.08,.057)
      }
      for(let i=0;i<12;i++){
        const a=i*pi/6
        at(.677*Math.cos(a),.677*Math.sin(a))
        activity('spark',i/12,()=>put('glow','#ffe598',0,.352,0,.024,.044,.024))
      }
      if(piece.golden){
        at(0,0)
        put('halo','#ffbf3b',0,.076,0,1.597,1.597,1.597,0,0,pi/2)
      }
    }
    const wonders=piece.wonders||[]
    wonders.forEach((name,i)=>{
      const angle=Math.PI*(.73+i*2/Math.max(4,wonders.length))
      at(.572*Math.cos(angle),.572*Math.sin(angle),wonders.length>8 ? .57 : wonders.length>5 ? .86 : 1.04)
      // A plinth elevates monuments above the surrounding domestic roofline.
      box(stone,0,.129,0,.369,.298,.299)
      oy+=.274*scale
      monument(name,palette)
    })
    at(0,0)
  }

  function city(piece,cell) {
    origin(cell.x,cell.z)
    const {c}=piece, cloth=silk[c] || iron
    const plaster=c==='D'?'#f7f0df':c==='C'?'#f2dfc1':'#ffe1a0'
    const roof=c==='D'?'#c9973e':c==='C'?'#193f50':c==='B'?'#1c6788':'#c88340'
    const tier=stages.indexOf(piece.stage)+1
    const has=b=>piece.buildings?.includes(b)
    const hasMarket=has('Markt')||has('Karawanserei')
    const spokes=tier===1?2:tier>=4?8:4
    for (let i=0;i<spokes;i++) road((i+.5*(spokes===2?1:0))*pi*2/spokes)
    if(tier) scale=Math.min(1,.51+tier*.098)
    // Raised central court and ascending steps.
    for (let i=0;i<4;i++) box(i===3?plaster:stone,0,-.045+i*.039,0,.84-i*.06,.155,.75-i*.055)
    for (let i=0;i<5;i++) box(plaster,0,.025+i*.028,.45-.035*i,.2,.04,.055)
    if (c==='A') {
      if(!tier) {
        put('pyramid','#f2ca7b',-.075,.45,-.04,.62,.62,.62)
        put('pyramid',gold,-.075,.716,-.04,.105,.105,.105)
      } else {
        // Reserve the pyramid silhouette for the completed wonder.
        for(let side of [-1,1]){
          put('roof','#e8b36a',side*.174,.36,-.09,.308,.461,.47)
          box(plaster,side*.174,.599,-.09,.21,.045,.367)
          box('#227594',side*.174,.559,.092,.146,.039,.037)
          box(gold,side*.174,.51,.092,.115,.019,.04)
        }
        box('#976135',0,.311,-.057,.154,.32,.282)
        box(stone,0,.485,-.02,.246,.059,.346)
        ball(gold,0,.55,.145,.093,.092,.032)
      }
      for (const x of [-.235,.235]) {
        box('#d4994d',x,.264,.296,.147,.25,.13)
        box(plaster,x,.4,.296,.17,.04,.15)
        box(cloth,x,.31,.363,.072,.15,.01)
        box(gold,x,.36,.37,.075,.016,.01)
      }
      box(wood,0,.255,.261,.14,.18,.03)
      box(plaster,0,.36,.291,.34,.06,.105)
      for(const x of [-.136,.136]) {
        box(stone,x,.28,.412,.048,.42,.048)
        put('pyramid',gold,x,.54,.412,.048,.1,.048)
      }
    } else if (c==='B') {
      box(roof,0,.34,-.07,.42,.38,.28)
      for(const x of [-.27,-.09,.09,.27]) for(const z of [-.23,.23]) {
        put('pole',plaster,x,.365,z,.055,.44,.055)
        for(const y of [.185,.54]) box(gold,x,y,z,.097,.06,.097)
        box(iron,x,.595,z,.092,.055,.16)
      }
      box(roof,0,.65,0,.73,.079,.62)
      box(gold,0,.70,0,.756,.025,.66)
      box(plaster,0,.733,0,.69,.038,.58)
      for(let i=-3;i<=3;i++) box(stone,i*.099,.79,.246,.05,.083,.05)
    } else if (c==='D') {
      // Jerusalem limestone Temple sanctuary with cedar bands & bronze pillars Boaz and Jachin
      box(plaster,0,.35,-.04,.46,.42,.56)
      box(wood,0,.28,-.04,.475,.04,.575)
      box(wood,0,.44,-.04,.475,.04,.575)
      box(gold,0,.58,-.04,.49,.045,.59)
      // Elevated Ulam entrance porch
      box(plaster,0,.42,.24,.28,.54,.14)
      box(cloth,0,.34,.315,.13,.24,.015)
      box(gold,0,.70,.24,.31,.045,.17)
      // Twin bronze pillars Boaz & Jachin with golden lily capitals
      for (const x of [-.145, .145]) {
        put('pole','#a86c32',x,.34,.35,.065,.44,.065)
        ball(gold,x,.58,.35,.095,.09,.095)
      }
      // Parapet crenellations around sanctuary roof
      for (let i=-2;i<=2;i++) box(plaster,i*.10,.63,-.30,.05,.07,.05)
    } else {
      for(let i=0;i<3;i++) {
        const y=.15+i*.245, w=.52-i*.105
        box('#b63622',0,y+.105,0,w,.21,w*.86)
        for(const u of [-.36,-.12,.12,.36]) box('#49261b',u*w,y+.1,w*.435,w*.14,.128,.012)
        box(gold,0,y+.19,0,w+.12,.028,w+.12)
        put('roof',roof,0,y+.258,0,w+.23,.15,w+.23)
        for(const a of [-1,1]) for(const b of [-1,1]) {
          put('spire',gold,a*(w+.2)/2,y+.232,b*(w+.2)/2,.057,.108,.057)
        }
      }
      put('spire',gold,0,1.036,0,.073,.21,.073)
    }
    scale=1
    const pop = tier || piece.pop || 1
    // Fixed plots keep older homes in place as new districts appear.
    const houses = tier ? [0,3,6,9,12,14,16][tier] : Math.min(16, 4 + pop * 3)
    for (let i=0;i<houses;i++) {
      const angle=(i%4 + [.125,.625,.375,.875][Math.floor(i/4)])*pi/2
      if (piece.build && i===1) continue
      if (piece.buildings?.length && i===5) continue
      if (pop>=3 && i===2) continue
      const x=.608*Math.cos(angle),z=.608*Math.sin(angle)
      if(tier && piece.wonders?.some((_,j)=>{
        const a=pi*(.73+j*2/Math.max(4,piece.wonders.length))
        return Math.hypot(x-.572*Math.cos(a),z-.572*Math.sin(a))<.245
      })) continue
      if(tier && ((hasMarket && x>.26 && z>.20) ||
        ((tier>=4||has('Palast')||has('Rathaus')||has('Gerichtshaus')) && x>.27 && z<-.15) ||
        ((has('Tempel')||has('Heiligtum')) && x>0 && x<.34 && z<-.4))) continue
      const y=height(ox+x,oz+z)-oy+.15+(i%3)*.035+(tier>4&&i%2 ? .089 : 0)
      box(i%2?stone:plaster,x,y-.146,z,.158,.29,.15,-angle)
      box(wood,x,y-.068,z+.05,.044,.08,.063)
      put('lamp',i%2?'#ffcd68':'#ff9636',x,y-.058,z+.061,.059,.071,.085)
      if(tier>=5&&i%2) box(plaster,x,y-.3,z,.16,.17,.153,-angle)
      if(c==='A') box('#f9d896',x,y,z,.18,.04,.177,-angle)
      else if(c==='D'&&tier) {
        box(plaster,x,y,z,.178,.043,.166,-angle)
        box(wood,x,y+.027,z,.163,.012,.151,-angle)
      }
      else put('roof',i%3?roof:'#bd5737',x,y+.03,z,.22,.11,.21,-angle)
      if(i===0) chimneys.push([ox+x,oy+y+.09,oz+z])
    }
    if (piece.buildings?.length) {
      box(stone,-.49,.23,.23,.182,.46,.184)
      put('roof',roof,-.49,.51,.23,.24,.14,.24)
      ball(gold,-.49,.622,.23,.074,.1,.074)
    }
    if(hasMarket){
      for(let j=-2;j<=2;j++){
        box(j%2?(tier?cloth:'#b3402b'):'#f9da99',.433+.065*j,.226,.337,.067,.028,.208,0,0,.32)
        put('robe','#98512b',.433+.065*j,.07,.407,.056,.12,.064)
      }
      for(const x of [.3,.568]) box(wood,x,.119,.292,.02,.231,.02)
    }
    if(piece.buildings?.includes('Kornspeicher')){
      for(const x of [-.526,-.37]){
        put('pole',stone,x,.168,-.38,.152,.34,.152)
        put('spire','#cf9837',x,.387,-.38,.182,.129,.182)
      }
    }
    // Terraced plots fit between the gate roads, following the height field.
    for (let i=0;i<Math.min(4,pop+1);i++) {
      const a=pi/4+[0,2,1,3][i]*pi/2
      const crop=['#d99d2b','#94a939','#c2b544','#77922f'][i]
      for (let j=-3;j<=3;j++) {
        const x=.822*Math.cos(a)-j*.043*Math.sin(a)
        const z=.822*Math.sin(a)+j*.043*Math.cos(a)
        const level=height(ox+x,oz+z)
        if (level<=.04) continue
        box('#82542a',x,level-oy-.025,z,.151,.067,.044,-a)
        box(crop,x,level-oy+.026,z,.139,.043,.031,-a)
      }
    }

    // Four gate openings remain aligned with the radial roads.
    if (tier?tier>=3||has('Stadtmauer'):pop>=2) {
      const wallColor=c==='D'?'#e6dcc4':c==='C'?'#9a8a74':c==='B'?'#cf9162':'#dfbb82'
      const wallH=Math.min(.235,.108+.028*(pop-2))+(tier&&has('Stadtmauer') ? .078 : 0)
      for (let i=0;i<32;i++) {
        if (i%8===0) continue
        const a=i*pi/16
        const x=.727*Math.cos(a), z=.727*Math.sin(a)
        const y=height(ox+x,oz+z)-oy
        const tower=i%8===1 || i%8===7
        const h=wallH+(tower ? .103:0)
        box(wallColor,x,y+h/2-.05,z,tower ? .107:.055,h+.1,.15,-a)
        box(plaster,x,y+h,z,tower ? .119:.067,.026,.153,-a)
        if(tower && pop>=3) {
          if(c==='A') box(gold,x,y+h+.035,z,.089,.04,.127,-a)
          else put('roof',roof,x,y+h+.055,z,.141,.091,.18,-a)
        } else box(wallColor,x,y+h+.027,z,.06,.044,.058,-a)
      }
    }

    // A mature city gains a second, realm-specific ceremonial landmark.
    if (pop>=3) {
      const x=-.575,z=-.118,y=height(ox+x,oz+z)-oy
      box(plaster,x,y+.04,z,.2,.125,.213)
      if (c==='A') {
        box(stone,x,y+.43,z,.088,.66,.088)
        put('pyramid',gold,x,y+.845,z,.088,.17,.088)
        box(cloth,x,y+.626,z+.046,.05,.14,.008)
      } else if(c==='B') {
        put('pole',plaster,x,y+.33,z,.117,.46,.117)
        put('robe',gold,x,y+.608,z,.215,.103,.215)
        put('spire','#fa5721',x,y+.753,z,.154,.247,.154)
        put('spire','#ffdf69',x+.028,y+.73,z+.032,.096,.18,.096)
      } else if(c==='D') {
        // Golden seven-branched Temple Menorah monument on limestone base
        put('pole',gold,x,y+.36,z,.05,.52,.05)
        for (const span of [.09, .16, .23]) {
          box(gold,x,y+.34+span*.7,z,span*2,.032,.032)
          for (const side of [-1, 1]) {
            box(gold,x+side*span,y+.43+span*.35,z,.03,.18,.03)
            put('lamp','#ffe47a',x+side*span,y+.54+span*.35,z,.042,.055,.042)
          }
        }
        put('lamp','#ffe47a',x,y+.64,z,.048,.065,.048)
      } else {
        for(let i=0;i<4;i++) {
          const w=.217-.027*i
          box('#b63622',x,y+.17+i*.15,z,w*.67,.162,w*.67)
          put('roof',roof,x,y+.252+i*.15,z,w,.087,w)
        }
        put('spire',gold,x,y+.797,z,.054,.137,.054)
      }
    }

    if (piece.build) {
      const x=-.118,z=.585,y=height(ox+x,oz+z)-oy
      const progress=Math.min(1,(piece.work||0)/(piece.buildCost||20))
      const rising=.087+progress*.27
      box(stone,x,y+rising/2,z,.17,rising,.145)
      for (const dx of [-.103,.103]) for (const dz of [-.09,.09]) {
        box(wood,x+dx,y+.202,z+dz,.021,.418,.021)
      }
      for (const h of [.147,.322]) {
        box('#ce8740',x,y+h,z+.094,.251,.022,.066)
        box(wood,x,y+h+.04,z-.091,.232,.021,.021)
      }
      box(wood,x,y+.211,z+.097,.019,.416,.021,0,.51)
      box(cloth,x,y+.417,z,.264,.021,.216,0,0,.12)
    }
    if(tier) district(piece,cell,tier,{put,box,ball,stone,wood,gold,plaster,roof,cloth})
    banner(.34,tier?Math.min(1.04,.546+.115*tier):1.04,-.23,cloth)
    sickness(piece,cell)
  }

  // Seuchenhinweis am Stadtrand: kleine Warnzeichen für Vorzeichen, Warnung und
  // Krise, dazu feine Miasma-Punkte bei laufender Krise. Bei reduzierter
  // Bewegung steht die Zeit still (t=0); die Zeichen bleiben lesbar.
  function sickness(piece, cell) {
    const info=piece.disease
    const phase=info?.phase
    if(!phase || phase==='calm' || phase==='recovery') return
    const tint={pest:'#a8532b', malaria:'#2e7d70', cholera:'#3a6f9e'}[info.focus] || '#9a6b38'
    const level=phase==='crisis' ? 2 : phase==='warning' ? 1 : 0
    const rim=[[-.33,-.32],[.02,-.43],[.36,-.3]]
    for(let i=0;i<=level;i++) {
      const [x,z]=rim[i]
      origin(cell.x+x, cell.z+z)
      put('pole',wood,0,.085,0,.015,.17,.015)
      put('ball',tint,0,.185,0,.05,.062,.05)
    }
    if(level===2) {
      origin(cell.x, cell.z)
      for(let i=0;i<3;i++) activity('spark',i/3,()=>
        put('glow',tint,i*.085-.085,.3,0,.036,.082,.036))
    }
    origin(cell.x, cell.z)
  }

  // Miniature-style unit: a shared stone/bronze plinth with a soft contact
  // shadow, crisp faction accent rim, dimmed rim when used, and bastion ring
  // when fortified so every unit stays readable at strategic zoom.
  function unit(piece,x,z,s) {
    origin(x,z,s)
    const {c,k}=piece, cloth=silk[c] || iron, accent=data.colors?.[c] || gold
    const rimColor=piece.used?'#6f685c':accent
    put('shadow','#0d1410',0,.004,0,.80,.012,.80)
    put('disc',piece.used?'#2c2a26':'#39342d',0,.03,0,.64,.052,.64)
    metal('ring',rimColor,0,.056,0,.66,.66,.66,Math.PI/2)
    metal('disc',piece.used?'#695b45':'#9c7947',0,.068,0,.51,.022,.51)
    fabric('box',cloth,0,.082,.208,.16,.016,.034)
    if(piece.fortified){
      // Clear fortification bastion ring + six wooden stakes with bronze caps.
      metal('ring','#d8b56c',0,.095,0,.74,.74,.74,Math.PI/2)
      for(const [sx,sz] of [[-.29,.12],[.29,.12],[-.24,-.16],[.24,-.16],[-.09,-.29],[.09,-.29]]){
        put('pole','#6b4a2b',sx,.055,sz,.034,.17,.034)
        metal('spire','#c89f55',sx,.16,sz,.054,.095,.054)
      }
    }
    oy+=.078*s
    const t=unitKit(c,cloth,accent)
    if(k==='Streitwagen') return unitChariot(t)
    if(k==='Katapult') return unitSiege(t)
    if(k==='Reiter') return unitRider(t)
    if(k==='Bote'||k==='Königsbote'||k==='Nil-Bote'||k==='Späher') return unitCourier(t,k)
    if(k==='Siedler') return unitSettler(t)
    if(k==='Bauarbeiter'||k==='Han-Pionier') return unitWorker(t)
    if(k==='Schütze'||k==='Armbrustschütze') return unitArcher(t,k)
    if(k==='Schleuderer') return unitSlinger(t)
    unitGuard(t,cloth,accent)
  }

  // Shared figure kit: neutral wool, leather and iron so realm colour only
  // appears on cloth trims, shield rims and banners.
  function unitKit(c,cloth,accent){
    const skin='#c99265', leather='#5e432a', woodTone='#70472a'
    const ironTone='#5b6772', steel='#c6ced6', bronze='#a97b3d'
    const tunic={A:'#e4d2a8',B:'#cdb58a',C:'#b9c4ae',D:'#e4dfd2',X:'#b3a390'}[c] || '#d8c7a1'
    let px=0, pz=0
    return {
      cloth, accent, skin, leather, woodTone, ironTone, steel, bronze, tunic,
      place(x,z){px=x;pz=z},
      pennant(x,h,z,width=.27,height=.165){
        put('pole',woodTone,x,h/2,z,.024,h,.024)
        metal('ball',bronze,x,h+.018,z,.05,.066,.05)
        put('flag',cloth,x,h-.135,z,width,height,width*.34)
      },
      travelHat(){
        put('disc','#5a452e',px,.612,pz+.012,.35,.028,.35)
        put('pole','#6b5335',px,.652,pz+.012,.20,.085,.185)
        put('pole',cloth,px,.628,pz+.012,.214,.026,.196)
      },
      pack(){
        box(leather,px,.335,pz-.145,.235,.255,.14)
        box('#8b643a',px,.455,pz-.145,.245,.03,.15)
      },
      bedroll(){
        put('pole','#cbb68a',px,.505,pz-.16,.125,.33,.125,0,Math.PI/2)
      },
      legs(boot=leather){
        for(const side of [-1,1]){
          box(boot,px+side*.062,.082,pz,.07,.164,.085)
          box(boot,px+side*.062,.026,pz+.05,.076,.052,.139)
        }
      },
      torso(){
        fabric('robe',tunic,px,.255,pz,.27,.34,.23)
        put('pole',leather,px,.238,pz,.286,.038,.243)
        metal('box',bronze,px,.238,pz+.126,.058,.045,.024)
        for(const side of [-1,1]){
          box(leather,px+side*.132,.408,pz,.088,.05,.15)
          box(cloth,px+side*.132,.438,pz,.072,.018,.156,0,side*.12)
        }
        box(cloth,px,.352,pz+.104,.19,.04,.024,0,.55)
      },
      arms(sleeve=leather){
        for(const side of [-1,1]){
          put('pole',sleeve,px+side*.158,.315,pz+.01,.058,.235,.058,0,side*.18)
          ball(skin,px+side*.18,.185,pz+.04,.058,.065,.058)
        }
      },
      head(){
        put('pole',skin,px,.452,pz,.075,.07,.075)
        ball(skin,px,.522,pz+.014,.195,.212,.186)
        ball('#3b2a1e',px,.562,pz-.022,.198,.128,.185)
        put('pole',cloth,px,.552,pz+.006,.204,.03,.196)
      }
    }
  }

  function unitCourier(t,k){
    const {leather,bronze,steel,cloth,accent}=t
    t.place(0,0)
    t.legs(); t.torso(); t.arms(); t.head()
    t.travelHat(); t.pack(); t.bedroll()
    metal('ball',accent,.132,.442,.02,.05,.05,.046)
    if(k==='Späher'){
      metal('pole',bronze,-.185,.365,.12,.045,.24,.045,0,.55)
      metal('disc',steel,-.248,.467,.12,.062,.018,.062,0,.55)
    }else{
      put('pole','#efe0b6',-.175,.36,.115,.085,.33,.085,0,.42)
      put('pole','#9c7646',-.244,.515,.115,.095,.028,.095,0,.42)
      put('pole','#9c7646',-.106,.205,.115,.095,.028,.095,0,.42)
    }
    t.pennant(.105,.72,-.135,.26,.16)
  }

  function unitSettler(t){
    const {woodTone,bronze,cloth,accent}=t
    const wx=.045, wz=-.155
    box(woodTone,wx,.235,wz,.335,.085,.215)
    box('#946a3c',wx,.288,wz,.35,.022,.23)
    for(const side of [-1,1]) for(const dx of [-.10,.115]){
      put('disc','#5b3d23',wx+dx,.115,wz+side*.125,.225,.052,.225,0,Math.PI/2)
      metal('ball',bronze,wx+dx,.115,wz+side*.155,.075,.075,.045)
    }
    put('disc','#e9dcbc',wx,.385,wz,.265,.33,.265,0,Math.PI/2)
    fabric('disc',cloth,wx-.075,.385,wz,.281,.03,.281,0,Math.PI/2)
    fabric('disc',cloth,wx+.075,.385,wz,.281,.03,.281,0,Math.PI/2)
    box(woodTone,wx,.205,wz+.14,.05,.045,.15)
    metal('ball',accent,wx,.445,wz+.132,.085,.075,.055)
    t.pennant(.19,.66,-.22,.22,.14)
    t.place(-.085,.165)
    t.legs(); t.torso(); t.arms(); t.head()
    t.travelHat(); t.pack(); t.bedroll()
  }


  function unitGuard(t,cloth,accent){
    const {bronze,steel,ironTone,leather,woodTone}=t
    t.place(0,0)
    t.legs()
    for(const side of [-1,1]) metal('box',ironTone,side*.062,.095,.055,.062,.115,.075)
    t.torso()
    metal('robe','#9a7b46',0,.37,.008,.262,.16,.226)
    box(leather,0,.292,.105,.235,.06,.028)
    t.arms(); t.head()
    metal('ball',ironTone,0,.603,0,.232,.16,.232)
    metal('box',bronze,0,.588,.095,.21,.032,.088)
    fabric('box',cloth,0,.692,-.008,.042,.115,.205)
    const sx=.205, sy=.365, sz=.11
    put('disc','#6a4629',sx,sy,sz,.31,.04,.31,0,0,Math.PI/2)
    metal('ring',accent,sx,sy,sz+.022,.34,.34,.34)
    box(cloth,sx,sy,sz+.028,.06,.25,.014)
    metal('ball',bronze,sx,sy,sz+.052,.105,.105,.055)
    put('pole',woodTone,-.205,.43,.055,.027,.86,.027)
    metal('spire',steel,-.205,.895,.055,.082,.16,.082)
    box(cloth,-.205,.815,.055,.082,.10,.024)
    t.pennant(.105,.74,-.125,.27,.165)
  }

  function unitWorker(t){
    const {woodTone,steel,cloth}=t
    t.place(0,0)
    t.legs('#4f3a26'); t.torso(); t.arms(); t.head()
    box('#5e432a',0,.30,.108,.215,.27,.036)
    box(cloth,0,.255,.133,.225,.036,.022)
    put('disc','#9a7c4e',0,.588,.012,.29,.024,.29)
    put('pole','#aa8a58',0,.632,.008,.205,.095,.19)
    put('pole',cloth,0,.604,.008,.215,.028,.198)
    put('pole',woodTone,-.195,.39,.09,.032,.78,.032,0,.18)
    metal('box',steel,-.259,.772,.09,.24,.07,.05,0,.18)
    metal('spire',steel,-.10,.80,.09,.07,.125,.06,0,.18-Math.PI/2)
    metal('spire',steel,-.42,.745,.09,.07,.125,.06,0,.18+Math.PI/2)
    box('#8a6237',0,.345,-.155,.24,.245,.15)
    box('#6f4a26',0,.475,-.155,.255,.028,.16)
    box('#8f8574',0,.515,-.155,.155,.08,.11)
    box('#b7ad9d',.185,.055,.11,.145,.11,.14)
    box('#cfc6b2',.185,.12,.11,.155,.022,.15)
    t.pennant(.105,.72,-.135,.25,.155)
  }

  function unitArcher(t,k){
    const {leather,woodTone,steel,cloth}=t
    t.place(0,0)
    t.legs(); t.torso(); t.arms(); t.head()
    put('spire','#7d6a4c',0,.665,-.005,.225,.17,.21)
    put('pole',cloth,0,.602,0,.212,.028,.20)
    put('pole',leather,-.125,.40,-.15,.085,.30,.085,0,.22)
    for(const [ax,az] of [[-.17,-.14],[-.125,-.165],[-.08,-.14]]){
      box(woodTone,ax,.59,az,.014,.18,.014,0,.18)
      box(cloth,ax+.02,.67,az,.05,.075,.022,0,.18)
    }
    if(k==='Armbrustschütze'){
      box(woodTone,-.13,.40,.17,.055,.06,.40)
      box(cloth,-.13,.40,.155,.064,.066,.07)
      metal('box',steel,-.13,.405,.355,.44,.036,.045)
      box('#efe2c2',-.13,.405,.305,.30,.01,.012)
      box('#e2cfa0',-.13,.445,.20,.016,.014,.38)
      metal('spire',steel,-.13,.445,.42,.055,.10,.055,0,0,Math.PI/2)
    }else{
      box(woodTone,-.206,.565,.13,.028,.26,.034,0,-.26)
      box(woodTone,-.206,.315,.13,.028,.26,.034,0,.26)
      box(cloth,-.238,.44,.125,.048,.075,.036)
      box('#efe2c2',-.158,.44,.13,.011,.50,.011)
      box('#d8bd86',-.18,.44,.255,.017,.017,.30)
      metal('spire',steel,-.18,.44,.415,.06,.10,.06,0,0,Math.PI/2)
    }
    t.pennant(.105,.72,-.135,.25,.155)
  }

  function unitSlinger(t){
    const {leather}=t
    t.place(0,0)
    t.legs(); t.torso(); t.arms(); t.head()
    box(leather,.155,.245,.10,.09,.10,.07)
    ball('#9a9286',.155,.305,.11,.06,.06,.06)
    put('pole','#8f6a42',-.205,.42,.10,.026,.40,.026,0,-.22)
    put('ring','#8f6a42',-.235,.70,.12,.30,.34,.06,0,.45)
    ball('#8f877c',-.235,.575,.13,.075,.075,.075)
    t.pennant(.105,.72,-.135,.25,.155)
  }
  function unitRider(t){
    const {skin,leather,woodTone,bronze,steel,ironTone,cloth,accent,tunic}=t
    const coat='#96562b', dark='#3c2a20'
    ball(coat,0,.41,.01,.27,.30,.55)
    put('ball',coat,0,.555,.17,.18,.34,.22,0,0,.45)
    ball(coat,0,.705,.30,.15,.17,.28)
    ball(dark,0,.688,.425,.10,.11,.115)
    for(const side of [-1,1]){
      put('spire',coat,side*.055,.79,.215,.05,.085,.035,0,side*.18)
      for(const dz of [-.17,.16]){
        box(dark,side*.088,.155,dz,.055,.31,.06)
        box('#2a1f18',side*.088,.022,dz,.068,.045,.075)
      }
    }
    box(dark,0,.40,-.30,.06,.30,.07,0,-.22)
    box(dark,0,.62,.115,.036,.30,.09,0,0,.45)
    box(cloth,0,.572,-.015,.292,.055,.31)
    fabric('box',accent,0,.602,-.015,.30,.016,.24)
    for(const side of [-1,1]) box(leather,side*.125,.555,.02,.065,.22,.095,0,side*.12)
    fabric('robe',tunic,0,.70,-.03,.22,.27,.19)
    box(cloth,0,.73,.045,.17,.038,.024,0,.55)
    for(const side of [-1,1]){
      put('pole',leather,side*.14,.69,0,.052,.22,.052,0,side*.16)
      ball(skin,side*.16,.575,.03,.055,.06,.055)
    }
    put('pole',skin,0,.815,-.03,.062,.06,.062)
    ball(skin,0,.865,-.03,.175,.19,.165)
    metal('ball',ironTone,0,.925,-.03,.205,.135,.205)
    fabric('box',cloth,0,.99,-.045,.036,.095,.17)
    const sx=.165, sy=.70, sz=.08
    put('disc','#6a4629',sx,sy,sz,.22,.032,.22,0,0,Math.PI/2)
    metal('ring',accent,sx,sy,sz+.018,.245,.245,.245)
    metal('ball',bronze,sx,sy,sz+.04,.075,.075,.045)
    put('pole',woodTone,-.215,.48,.02,.026,.96,.026)
    metal('spire',steel,-.215,.99,.02,.075,.15,.075)
    box(cloth,-.215,.88,.02,.075,.10,.022)
    t.pennant(-.14,.82,-.27,.22,.14)
  }

  function unitSiege(t){
    const {woodTone,bronze,cloth}=t
    for(const side of [-1,1]){
      box(woodTone,side*.115,.14,0,.085,.10,.50)
      box(woodTone,side*.115,.27,-.06,.065,.36,.07)
      for(const dz of [-.16,.16]){
        put('disc','#5b3d23',side*.185,.10,dz,.20,.055,.20,0,Math.PI/2)
        metal('ball',bronze,side*.225,.10,dz,.065,.065,.04)
      }
    }
    box(woodTone,0,.14,.225,.31,.085,.07)
    box(woodTone,0,.14,-.225,.31,.085,.07)
    box(woodTone,0,.445,-.06,.30,.07,.075)
    metal('pole',bronze,0,.445,-.06,.085,.34,.085,0,Math.PI/2)
    box(woodTone,0,.50,-.05,.065,.70,.07,0,0,.72)
    box('#5d5852',0,.25,-.27,.20,.18,.17)
    metal('pole',bronze,0,.79,.19,.16,.075,.16)
    fabric('box',cloth,0,.634,.068,.082,.062,.082,0,0,.72)
    box(cloth,0,.14,.266,.23,.028,.022)
    t.pennant(-.16,.68,-.26,.22,.14)
  }

  function unitChariot(t){
    const {woodTone,bronze,steel,ironTone,cloth,accent}=t
    const coat='#96562b', dark='#3c2a20'
    const cx=0, cz=-.07
    box(woodTone,cx,.235,cz,.34,.075,.24)
    for(const side of [-1,1]){
      for(const dx of [-.105,.105]){
        put('disc','#5b3d23',cx+dx,.115,cz+side*.125,.225,.05,.225,0,Math.PI/2)
        metal('ball',bronze,cx+dx,.115,cz+side*.153,.07,.07,.04)
      }
      box(woodTone,side*.165,.305,cz,.035,.165,.22)
      fabric('box',cloth,side*.186,.325,cz,.022,.075,.20)
      box(woodTone,side*.145,.265,.19,.03,.04,.34)
    }
    fabric('box',cloth,cx,.305,cz+.105,.30,.16,.04)
    metal('box',bronze,cx,.392,cz+.105,.325,.024,.055)
    box(woodTone,cx,.20,cz+.14,.05,.045,.16)
    t.pennant(.185,.64,-.20,.22,.14)
    // Pferd
    ball(coat,0,.41,.29,.255,.29,.46)
    put('ball',coat,0,.55,.42,.17,.32,.21,0,0,.45)
    ball(coat,0,.70,.53,.15,.17,.27)
    ball(dark,0,.685,.655,.095,.10,.10)
    for(const side of [-1,1]){
      put('spire',coat,side*.052,.785,.455,.05,.085,.035,0,side*.18)
      for(const dz of [.14,.42]){
        box(dark,side*.085,.155,dz,.055,.31,.06)
        box('#2a1f18',side*.085,.022,dz,.068,.045,.075)
      }
    }
    box(dark,0,.40,.055,.055,.28,.06,0,-.22)
    box(dark,0,.615,.37,.036,.30,.09,0,0,.45)
    fabric('box',cloth,0,.572,.30,.275,.05,.28)
    // Fahrer
    oy+=.17*scale
    t.place(0,-.06)
    t.torso(); t.arms(); t.head()
    metal('ball',ironTone,0,.603,0,.232,.16,.232)
    metal('box',bronze,0,.588,.095,.21,.032,.088)
    fabric('box',cloth,0,.692,-.008,.042,.115,.205)
    put('pole',woodTone,-.215,.36,-.02,.026,.64,.026)
    metal('spire',steel,-.215,.73,-.02,.075,.14,.075)
    box(cloth,-.215,.66,-.02,.075,.10,.022)
    const sx=.20, sy=.55, sz=.075
    put('disc','#6a4629',sx,sy,sz,.23,.032,.23,0,0,Math.PI/2)
    metal('ring',accent,sx,sy,sz+.018,.255,.255,.255)
    metal('ball',bronze,sx,sy,sz+.04,.078,.078,.045)
  }


  // Player-built improvements share the existing building batches. A stone
  // highway follows the local height field up to the edge of each road tile.
  // Keep economic details in the existing instanced batches, also on the CPU renderer.
  function herd(name){
    const horse=name==='Pferde', sheep=name==='Schafe'
    const coat=sheep?'#fff5d5':horse?'#944922':'#e5c7a6'
    const head=sheep?'#543e35':horse?coat:'#603620'
    const rise=horse?.095:sheep?-.047:0
    ball(coat,0,.194+rise,0,.35,.195,.184)
    ball(coat,.119,.242+rise,0,.11,.203,.122,0,-.4)
    ball(head,.195,.304+rise,0,.165,.112,.12,0,-.25)
    for(const z of [-.055,.055]){


      box(head,.164,.361+rise,z,.032,.069,.023,0,.18)
      for(const x of [-.108,.102])
        box(head,x,.09+rise/2,z,.031,.18+rise,.032,0,x*.88)
    }
    if(horse){
      box('#392821',.068,.263+rise,0,.048,.207,.06,0,-.4)
      box('#392821',-.176,.133+rise,0,.047,.208,.044,0,-.3)
    }else if(!sheep){
      ball(head,-.046,.214,0,.135,.17,.194)
      box('#eedbb0',.176,.358,0,.024,.021,.242)
    }
  }
  function orchard(){
    for(const x of [-.17,.145]) for(const z of [-.14,.14]){
      box(wood,x,.122,z,.039,.248,.041)
      ball(x<0?'#5c8029':'#739335',x,.26,z,.277,.296,.242)
      for(const side of [-1,1]) ball('#f2a22d',x+side*.075,.296,z+.088,.05,.058,.052)
    }
  }
  const roads = visibleRoads(cells,data.improvements,data.roads)
  for(const [index,name] of visibleResources(cells,data.resources)){
    const cell=cells[index], kind=data.improvements?.[index]?.kind
    if(cell.city) continue
    const scale=kind==='PASTURE'?.78:.97
    if(['Pferde','Schafe','Rinder'].includes(name)){
      origin(cell.x+.22,cell.z+.12,scale)
      herd(name)
      origin(cell.x-.21,cell.z-.13,scale*.78)
      herd(name)
    }else if(['Weizen','Gerste'].includes(name) && !kind){
      for(let j=-2;j<=2;j++){
        origin(cell.x+j*.104,cell.z+.14)
        box(j%2?'#dab247':'#b99b32',0,.045,0,.092,.116,.395)
        for(let i=-1;i<=1;i++) ball('#fde290',0,.131,i*.131,.045,.093,.05)
      }
    }else if(name==='Datteln' && !kind){
      origin(cell.x+.24,cell.z+.12)
      put('pole',wood,0,.16,0,.062,.36,.065)
      for(let j=0;j<6;j++){
        const a=j*pi/3
        ball('#6f8b25',.115*Math.cos(a),.341,-.115*Math.sin(a),.331,.071,.105,a,-.31)
      }
      ball('#ce642a',.046,.261,.046,.09,.122,.084)
    }else if(name==='Papyrus' && !kind){
      origin(cell.x-.253,cell.z+.192)
      for(let j=-2;j<=2;j++){
        put('pole','#92a937',j*.047,.111,0,.022,.22,.022)
        ball('#70962c',j*.047,.214,0,.08,.094,.069)
      }
    }else if(['Gold','Edelsteine','Kupfer','Eisen','Zinn','Salz','Stein'].includes(name) && !kind){
      const ore={Gold:gold,Edelsteine:'#47d8c7',Kupfer:'#e2763d',Eisen:'#524b46',Zinn:'#99adbf',Salz:'#fff7db'}
      origin(cell.x+.254,cell.z+.22)
      for(let i=-1;i<=1;i++)
        put('pyramid',ore[name] || '#ac9479',i*.102,.079,i*.039,.165,i?.22:.325,.183,.47,i*.32)
    }else if(name==='Fische' && !kind){
      origin(cell.x-.233,cell.z+.16)
      for(const s of [-1,1]){
        ball('#c6e7ea',s*.082,.025,s*.075,.209,.078,.079,.26)
        put('pyramid','#87b7c8',s*.082-.103,.035,s*.075+.026,.081,.099,.099,.26,1.56)
      }
    }
  }
  for (const [index,imp] of Object.entries(data.improvements || {})) {
    const cell = cells[index]
    if (!cell?.kind || cell.explored) continue
    if (imp.kind==='ROAD' || imp.pillaged) continue
    const offset = cell.city ? .59 : .34
    origin(cell.x-offset,cell.z+offset,cell.city ? .63 : .89)
    if(imp.kind==='PASTURE'){
      origin(cell.x,cell.z)
      for(const side of [-1,1]){
        for(let j=-2;j<=2;j++){
          const x=j*.224,z=side*.382
          const y=height(ox+x,oz+z)-oy
          box(wood,x,y+.094,z,.039,.184,.039)
          if(j<2) box('#be8648',x+.112,y+.134,z,.23,.034,.028)
        }
      }
    }else if(imp.kind==='ORCHARD'){
      orchard()
    }else if(imp.kind==='QUARRY'){
      for(let j=0;j<3;j++) for(let i=0;i<3-j;i++)
        box(j%2?'#c5ad90':'#e0cba6',i*.217-.21,.065+j*.121,-j*.104,.206,.119,.271)
      box(wood,.223,.201,-.16,.031,.427,.031)
      box(wood,.117,.392,-.16,.327,.029,.031,0,-.27)
    }else if(imp.kind==='IRRIGATION'){
      for(let j=-2;j<=2;j++){
        box('#829735',j*.118,.054,0,.09,.097,.482)
        box('#56bfd2',j*.118+.057,.058,0,.029,.051,.502)
      }
      box('#56bfd2',0,.055,.237,.633,.067,.067)
    }else if(imp.kind==='FISHERY'){
      for(let j=-3;j<=3;j++) box('#b77a41',j*.081,.095,0,.074,.035,.28)
      for(const s of [-1,1]) box(wood,s*.204,.168,-.094,.039,.383,.039)
      for(let j=-3;j<=3;j++) box('#cde2d2',j*.063,.216+j*j*.006,-.094,.051,.153,.018)
      ball(wood,0,.071,.253,.401,.136,.152)
      ball('#408e97',0,.103,.253,.324,.098,.094)
    }else if(imp.kind==='LUMBER_CAMP'){
      for(let j=0;j<3;j++) for(let i=0;i<3-j;i++){
        const z=(i-1+j*.5)*.117
        put('pole',wood,0,.067+j*.099,z,.12,.47,.12,0,pi/2)
        put('pole','#eac283',.238,.067+j*.099,z,.096,.011,.096,0,pi/2)
      }
    }else if(imp.kind==='TRADING_POST' || imp.kind==='WORKS'){
      const trade=imp.kind==='TRADING_POST'
      box(stone,0,.113,-.077,.476,.248,.289)
      put('roof',trade?'#417273':'#9e432e',0,.304,-.077,.594,.157,.394)
      for(const x of [-.213,.213]) box(wood,x,.105,.174,.022,.259,.022)
      for(let j=-2;j<=2;j++)
        box(j%2?(trade?'#b93f26':'#25578b'):'#f5e1b4',j*.103,.262,.148,.104,.033,.234,0,0,.31)
      for(const x of [-.12,0,.12]) put('robe','#ad663c',x,.054,.134,.075,.117,.077)
      if(!trade) box('#8b4935',.164,.314,-.16,.091,.331,.08)
    }else if (imp.kind==='FARM') {
      box('#79492b',0,.015,0,.61,.09,.46)
      for(let j=-3;j<=3;j++) {
        box(j%2?'#e4ac29':'#8eb635',j*.081,.095,0,.058,.094,.405)
      }
      box('#4aaec7',.3,.063,0,.05,.033,.46)
      box(stone,-.15,.149,-.13,.21,.206,.17)
      put('roof','#b74e29',-.15,.296,-.13,.263,.104,.206)
    } else if (imp.kind==='MINE') {
      for (let j=-2;j<=2;j++) {
        ball('#786c61',j*.101,.123,-.089,.284,.499-.077*Math.abs(j),.345)
      }
      box('#201919',0,.137,.106,.251,.275,.109)
      for(const side of [-1,1]) {
        box(wood,side*.132,.144,.158,.054,.308,.065)
        box(iron,side*.061,.038,.313,.018,.036,.296)
        ball(gold,side*.22,.11,.09,.098,.126,.112)
      }
      box('#af7637',0,.302,.16,.385,.066,.079)
    }
  }
  for(const cell of roads) {
    origin(cell.x,cell.z)
    const links=roads.filter(q=>q!==cell && Math.hypot(q.x-cell.x,q.z-cell.z)<1.76)
    const angles=links.map(q=>Math.atan2(q.z-cell.z,q.x-cell.x))
    if(!angles.length) angles.push(0,pi)
    for(const angle of angles) {
      for(let j=0;j<7;j++) {
        const r=(j+.5)*.124
        const x=Math.cos(angle)*r,z=Math.sin(angle)*r
        const y=height(ox+x,oz+z)-oy+.042
        box('#625343',x,y-.025,z,.137,.065,.247,-angle)
        box(j%2?'#e7d2aa':'#c3ab84',x,y+.016,z,.116,.048,.193,-angle)
      }
    }
  }

  const towns=new Set(), stacks=new Map()
  for (const piece of data.pieces) {
    if(!cells[piece.p]) continue
    if(piece.k==='Stadt') {
      towns.add(piece.p)
      city(piece,cells[piece.p])
    } else {
      if(!stacks.has(piece.p)) stacks.set(piece.p,[])
      stacks.get(piece.p).push(piece)
    }
  }
  for(const [p,stack] of stacks) {
    const {x,z}=cells[p], inside=towns.has(p)
    stack.slice(0,2).forEach((piece,i)=>{
      const offset=stack.length>1 ? (i?-.27:.27) : inside ? .36 : 0
      unitId=piece.id
      unit(piece,x+offset,z+(inside ? .53 : 0),inside ? .66 : stack.length>1 ? .8 : 1)
    })
  }
  const shapes={
    glow:()=>new T.IcosahedronGeometry(.5),
    ring:()=>new T.TorusGeometry(.5,.041,5,21),
    halo:()=>new T.TorusGeometry(.5,.017,6,40),
    lamp:()=>new T.BoxGeometry(),
    box:()=>new T.BoxGeometry(),
    pole:()=>new T.CylinderGeometry(.5,.5,1,10),
    robe:()=>new T.CylinderGeometry(.325,.5,1,8),
    ball:()=>new T.IcosahedronGeometry(.5,1),
    spire:()=>new T.ConeGeometry(.5,1,6),
    pyramid:()=>new T.ConeGeometry(Math.SQRT1_2,1,4).rotateY(pi/4),
    roof:()=>new T.CylinderGeometry(.245,Math.SQRT1_2,1,4).rotateY(pi/4),
    flag:()=>new T.PlaneGeometry(1,1,9,2).translate(.5,0,0),
    disc:()=>new T.CylinderGeometry(.5,.5,1,16),
    shadow:()=>new T.CylinderGeometry(.5,.5,1,20)
  }
  let cloth,smoke,lights
  for(const [tag,items] of batches) {
    const [key,finish]=tag.replace(/^live:/,'').split('@')
    const geo=shapes[key]()
    if(key==='flag') cloth=geo.attributes.position
    // Three finishes keep materials readable: polished bronze/steel, matte
    // wool/linen, and the shared stone/wood/leather default.
    const mat=key==='shadow'?new T.MeshBasicMaterial({transparent:true,opacity:.44,depthWrite:false})
      :['lamp','glow','halo'].includes(key)?new T.MeshBasicMaterial()
      :finish==='metal'?new T.MeshStandardMaterial({roughness:.34,metalness:.55,flatShading:true})
      :finish==='cloth'?new T.MeshStandardMaterial({roughness:.97,flatShading:true,side:key==='flag'?T.DoubleSide:T.FrontSide})
      :new T.MeshStandardMaterial({roughness:.86,flatShading:true,side:key==='flag'?T.DoubleSide:T.FrontSide})
    const mesh=new T.InstancedMesh(geo,mat,items.length)
    if(key==='lamp') lights=mesh
    else if(key==='shadow') mesh.renderOrder=1
    else mesh.castShadow=mesh.receiveShadow=true
    items.forEach(([matrix,color,id],i)=>{
      mesh.setMatrixAt(i,matrix)
      mesh.setColorAt(i,color)
      if(typeof id==='object') animated.push({mesh,i,matrix,...id})
      else if(id) moving.push({mesh,i,matrix,id})
    })
    group.add(mesh)
  }
  if(chimneys.length) {
    smoke=new T.InstancedMesh(new T.IcosahedronGeometry(.5),new T.MeshBasicMaterial({
      color:'#efe2c7',transparent:true,opacity:.23,depthWrite:false
    }),chimneys.length*5)
    smoke.frustumCulled=false
    group.add(smoke)
  }
  let displaced=false
  const pose = new T.Matrix4()
  function animate(time, shifts, light, spare=false) {
    for(const {mesh,i,matrix,kind,phase} of animated){
      mesh.visible=!spare
      if(spare) continue
      pose.copy(matrix)
      const m=pose.elements
      if(kind==='market'||kind==='walk'){
        m[12]+=Math.sin(time*1.35+phase)*(kind==='market' ? .124 : .274)
        m[13]+=.008*Math.abs(Math.sin(time*7+phase))
      }else if(kind==='water'){
        const t=(time*1.15+phase)%1
        m[12]+=(phase-.4)*.109*t
        m[13]+=t*(.33-.432*t)
      }else if(kind==='spark'){
        m[13]+=(time*.42+phase)%1*.395
      }else if(kind==='winch') m[13]+=.047*Math.cos(time*2.35+phase)
      mesh.setMatrixAt(i,pose)
      mesh.instanceMatrix.needsUpdate=true
    }
    if(smoke) smoke.visible=!spare
    if(lights) lights.visible=light==='night'||light==='dusk'||light==='dawn' 
    if (shifts || displaced) {
      for (const {mesh,i,matrix,id} of moving) {
        const delta=shifts?.get(id)?.offset
        pose.copy(matrix)
        if (delta) {
          pose.elements[12]+=delta.x
          pose.elements[13]+=delta.y
          pose.elements[14]+=delta.z
        }
        mesh.setMatrixAt(i,pose)
        mesh.instanceMatrix.needsUpdate=true
      }
      displaced=!!shifts
    }
    if(cloth) {
      for(let i=0;i<cloth.count;i++) {
        const x=cloth.getX(i)
        cloth.setZ(i,Math.sin(7*x-time*4)*x*.68)
      }
      cloth.needsUpdate=true
    }
    if(smoke && !spare) {
      for(let i=0;i<smoke.count;i++) {
        const [x,y,z]=chimneys[Math.floor(i/5)]
        const t=(time*.37+i*.217)%1
        transform.position.set(x+t*t*.27,y+t*.65,z+.038*Math.cos(t*9))
        transform.scale.setScalar(.141*Math.sin(t*pi))
        transform.rotation.set(t*3,i,0)
        transform.updateMatrix()
        smoke.setMatrixAt(i,transform.matrix)
      }
      smoke.instanceMatrix.needsUpdate=true
    }
  }
  animate(0)
  return animate
}
