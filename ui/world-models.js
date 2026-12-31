import {stages, monument} from './world-civic.js?v=high7'
import {visibleResources,visibleRoads} from './resources.mjs?v=marine1'
import {buildRoadMeshes} from './world-roads.mjs?v=roads3'

// One draw call per shape, including buildings and tiny details across all realms.
export function models(T, group, data, cells, height) {
  let unitId
  const moving = [], animated=[]
  const batches = new Map()
  const transform = new T.Object3D()
  const chimneys = []
  const gold = '#ffbd43', wood = '#66391d', stone = '#e0b583', iron = '#263448'
  const silk = {A:'#154ec0', B:'#ae1941', C:'#078882', D:'#4238b8', E:'#26666b', X:'#382e35'}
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
    const woodTone={A:'#9d693a',B:'#a95b3a',C:'#ae3824',D:'#815739',E:'#344e62'}[c]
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
    const plaster=c==='E'?'#f2e7ca':c==='D'?'#f7f0df':c==='C'?'#f2dfc1':'#ffe1a0'
    const roof=c==='E'?'#26767b':c==='D'?'#c9973e':c==='C'?'#193f50':c==='B'?'#1c6788':'#c88340'
    const tier=stages.indexOf(piece.stage)+1
    const has=b=>piece.buildings?.includes(b)
    const hasMarket=has('Markt')||has('Karawanserei')
    const spokes=tier===1?2:tier>=4?8:4
    for (let i=0;i<spokes;i++) road((i+.5*(spokes===2?1:0))*pi*2/spokes)
    if(tier) scale=Math.min(1,.51+tier*.098)
    // Raised central court and ascending steps.
    for (let i=0;i<4;i++) box(i===3?plaster:stone,0,-.045+i*.039,0,.84-i*.06,.155,.75-i*.055)
    for (let i=0;i<5;i++) box(plaster,0,.025+i*.028,.45-.035*i,.2,.04,.055)
    // Civ-3-style ancient settlement base pads & cluster growth (Stage 1 / 2 / 3+).
    const clusterLevel = tier || (piece.pop || 1)
    if (clusterLevel >= 1) {
      // Stage 1: warm clay courtyard pad & small mudbrick/thatch settlement edge.
      box('#a98055', 0, .012, 0, 1.06, .024, .96)
    }
    if (clusterLevel >= 2) {
      // Stage 2: denser inner courtyard walls & warm sandstone flanking wings.
      for (const side of [-1, 1]) {
        box(stone, side * .41, .06, -.08, .12, .12, .34)
        put('roof', '#b55634', side * .41, .145, -.08, .16, .06, .38)
      }
    }
    if (clusterLevel >= 3) {
      // Stage 3+: slender corner district watchtowers rising from the denser urban cluster.
      for (const [tx, tz] of [[-.44, .34], [.44, -.34]]) {
        box(stone, tx, .18, tz, .11, .36, .11)
        box(plaster, tx, .37, tz, .13, .035, .13)
        put('roof', roof, tx, .425, tz, .15, .085, .15)
      }
    }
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
    } else if (c==='E') {
      // Raised limestone platform with a jade cornice and a broad stairway.
      const tiers = has('Stufenpyramide') ? 6 : 3
      for (let i=0;i<tiers;i++) {
        const w=.72-i*.073
        box(plaster,0,.19+i*.078,-.05,w,.08,w*.86)
        box(stone,0,.223+i*.078,-.05,w+.012,.017,w*.86+.012)
        box(plaster,0,.19+i*.078,.31-i*.036,.145,.076,.085)
      }
      const top=.15+tiers*.078
      box('#235e67',0,top+.1,-.05,.275,.2,.2)
      box(iron,0,top+.075,.054,.084,.15,.02)
      box(roof,0,top+.215,-.05,.32,.045,.25)
      box(plaster,0,top+.27,-.1,.204,.082,.046)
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
    if (has('Stadtmauer') || (tier ? tier >= 3 : pop >= 2)) {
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
        if(tower && (pop>=3 || has('Stadtmauer'))) {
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
    civicStructures(piece,cell,tier,{put,box,ball,stone,wood,gold,plaster,roof,cloth})
    banner(.34,tier?Math.min(1.04,.546+.115*tier):1.04,-.23,cloth)
    sickness(piece,cell)
  }

  // Dedicated 3D architectural miniatures for individual city buildings so every
  // constructed civic, health, military, storage, or scholarly structure is
  // physically recognizable inside the 3D city and 3D city-menu snapshot.
  function civicStructures(piece, cell, tier, palette) {
    const built = piece.buildings || []
    if (!built.length && (tier || !piece.wonders?.length)) return
    const {c} = piece
    const {cloth, roof, plaster} = palette
    const has = b => built.includes(b)
    const at = (x, z, s = 1) => origin(cell.x + x, cell.z + z, s)
    const woodTone = {A: '#9d693a', B: '#a95b3a', C: '#ae3824', D: '#815739', E: '#344e62'}[c] || wood

    // Ensure non-tiered cities also display Palace, Fountain, Temple/Shrine & Wonders
    if (!tier) {
      if (has('Brunnen')) {
        at(.116, .535)
        put('pole', stone, 0, .078, 0, .17, .12, .17)
        put('pole', '#4ba8bb', 0, .142, 0, .146, .016, .146)
        put('pole', plaster, 0, .193, 0, .043, .105, .043)
      }
      if (has('Palast') || has('Rathaus') || has('Gerichtshaus')) {
        at(.44, -.319)
        box(plaster, 0, .088, 0, .24, .18, .19)
        put('roof', roof, 0, .21, 0, .30, .08, .24)
        banner(.07, .48, 0, cloth)
      }
      if (has('Tempel') || has('Heiligtum')) {
        at(.19, -.538)
        box(plaster, 0, .055, 0, .23, .12, .23)
        for (const x of [-.08, .08]) for (const z of [-.08, .08]) {
          put('pole', woodTone, x, .20, z, .026, .22, .026)
        }
        put('roof', roof, 0, .35, 0, .27, .11, .27)
      }
      const wonders = piece.wonders || []
      wonders.forEach((name, i) => {
        const angle = Math.PI * (.73 + i * 2 / Math.max(4, wonders.length))
        at(.572 * Math.cos(angle), .572 * Math.sin(angle), .96)
        box(stone, 0, .129, 0, .369, .298, .299)
        oy += .274 * scale
        monument(name, palette)
      })
    }

    // Versammlungshalle: stepped peristyle colonnade hall with pediment & bronze brazier
    if (has('Versammlungshalle')) {
      at(-.43, -.14)
      box(stone, 0, .035, 0, .28, .07, .22)
      box(plaster, 0, .135, 0, .22, .14, .16)
      for (const x of [-.10, 0, .10]) for (const z of [-.085, .085]) {
        put('pole', plaster, x, .135, z, .024, .15, .024)
      }
      put('roof', roof, 0, .245, 0, .29, .095, .23)
      metal('pole', gold, .0, .08, .135, .042, .07, .042)
    }

    // Speicherhof / Lagerhaus / Hafenlager: enclosed courtyard storehouse with twin vaults & amphorae
    if (has('Speicherhof') || has('Lagerhaus')) {
      at(-.36, -.45)
      box(stone, 0, .085, 0, .27, .17, .21)
      for (const dx of [-.068, .068]) {
        put('roof', '#b86839', dx, .205, 0, .135, .08, .22)
      }
      for (const ax of [-.08, 0, .08]) {
        put('robe', '#a85a32', ax, .052, .128, .046, .095, .046)
      }
    }
    // Hafenlager / Großer Leuchtturm: coastal wooden quay & stone breakwater facing adjacent Meer
    if ((has('Hafenlager') || has('Hafen')) || piece.wonders?.includes('Großer Leuchtturm')) {
      const seaNeighbor = cells.find(q => q !== cell && q.kind === 'Meer' && Math.hypot(q.x - cell.x, q.z - cell.z) < 1.76)
      if (seaNeighbor) {
        const ang = Math.atan2(seaNeighbor.z - cell.z, seaNeighbor.x - cell.x)
        const hx = Math.cos(ang) * .76, hz = Math.sin(ang) * .76
        at(hx, hz)
        box(wood, 0, .065, 0, .34, .045, .19, -ang)
        for (const sx of [-.12, .12]) for (const sz of [-.08, .08]) {
          put('pole', '#4c2c16', sx * Math.cos(ang) - sz * Math.sin(ang), .03, sx * Math.sin(ang) + sz * Math.cos(ang), .035, .12, .035)
        }
        box(stone, -Math.cos(ang) * .18, .10, -Math.sin(ang) * .18, .18, .16, .16, -ang)
        put('roof', '#9e5330', -Math.cos(ang) * .18, .21, -Math.sin(ang) * .18, .22, .07, .20, -ang)
      } else if ((has('Hafenlager') || has('Hafen'))) {
        at(-.36, -.45)
        box(stone, 0, .085, 0, .27, .17, .21)
        put('roof', '#b86839', 0, .205, 0, .29, .08, .23)
      }
    }

    // Kaserne / Arsenal / Wachturm: fortified drill compound with stone gatehouse, twin turrets & banner
    if (has('Kaserne') || has('Arsenal') || has('Wachturm')) {
      at(.50, .11)
      box(stone, -.05, .10, 0, .20, .20, .18)
      put('roof', roof, -.05, .235, 0, .24, .085, .21)
      for (const tz of [-.07, .06]) {
        box(plaster, .09, .185, tz, .09, .37, .09)
        box(stone, .09, .385, tz, .11, .035, .11)
      }
      metal('spire', gold, .09, .44, -.07, .11, .08, .11)
      box(wood, -.05, .06, .115, .15, .09, .025)
      banner(-.14, .42, -.06, cloth)
    }

    // Bibliothek / Schreibschule / Archiv / Stadtarchiv / Akademie / Lehrhaus: colonnaded hall of scrolls
    if (has('Bibliothek') || has('Schreibschule') || has('Archiv') || has('Stadtarchiv') || has('Akademie') || has('Lehrhaus') || has('Observatorium')) {
      at(-.19, -.54)
      box(stone, 0, .04, 0, .26, .08, .21)
      box(plaster, 0, .15, -.01, .21, .16, .16)
      for (const x of [-.075, -.025, .025, .075]) {
        put('pole', stone, x, .145, .082, .022, .15, .022)
      }
      if (c === 'C') put('roof', roof, 0, .275, -.01, .28, .11, .23)
      else {
        put('roof', roof, 0, .255, -.01, .25, .07, .20)
        ball(gold, 0, .305, -.01, .11, .09, .11)
      }
    }

    // Aquädukt: 3-arch stone viaduct carrying gleaming azure water channel
    if (has('Aquädukt')) {
      at(-.57, .08)
      for (const dz of [-.14, -.045, .05, .145]) {
        box(stone, 0, .135, dz, .075, .27, .045)
      }
      box(plaster, 0, .275, 0, .095, .055, .36)
      box('#54cde0', 0, .308, 0, .058, .022, .35)
    }

    // Zisterne / Badeanlage / Abwasserkanal: vaulted bath & recessed azure water basin
    if (has('Zisterne') || has('Badeanlage') || has('Abwasserkanal')) {
      at(.30, .48)
      box(stone, 0, .045, 0, .24, .09, .20)
      box('#3da9bf', 0, .096, .01, .17, .02, .13)
      for (const x of [-.095, .095]) for (const z of [-.075, .075]) {
        put('pole', plaster, x, .135, z, .024, .13, .024)
      }
      if (has('Badeanlage')) put('roof', roof, 0, .225, -.03, .22, .075, .13)
    }

    // Heilhaus: whitewashed infirmary courtyard with green medicinal herb beds
    if (has('Heilhaus')) {
      at(-.33, .45)
      box(plaster, 0, .095, -.02, .21, .19, .15)
      put('roof', '#56887d', 0, .225, -.02, .25, .08, .19)
      for (const x of [-.065, .065]) box('#5fa352', x, .035, .085, .075, .045, .055)
    }

    // Werkstatt / Töpferei / Münzstätte / Theater
    if (has('Theater')) {
      at(.49, -.11)
      put('disc', stone, 0, .055, 0, .24, .11, .20)
      put('disc', '#8b6843', 0, .115, .01, .15, .03, .12)
    } else if (has('Werkstatt') || has('Töpferei') || has('Münzstätte')) {
      at(.49, -.11)
      box(stone, 0, .09, 0, .21, .18, .17)
      put('roof', '#9e472f', 0, .21, 0, .25, .08, .21)
      put('pole', '#7d4430', .07, .23, -.05, .048, .22, .048)
    }

    // Nilometer / Satrapenpalast
    if (has('Nilometer')) {
      at(-.49, .26)
      box(stone, 0, .045, 0, .20, .09, .20)
      box('#3ca9bf', 0, .096, 0, .13, .02, .13)
      box(plaster, 0, .25, -.05, .058, .36, .058)
      put('pyramid', gold, 0, .465, -.05, .062, .095, .062)
    } else if (has('Satrapenpalast')) {
      at(-.49, .26)
      box('#1c6788', 0, .12, 0, .23, .24, .18)
      box(gold, 0, .25, 0, .25, .03, .20)
      for (const x of [-.08, 0, .08]) put('pole', plaster, x, .12, .10, .024, .23, .024)
    }

    // Entwässerung: stone-lined sluice channel at outer marsh rim
    if (has('Entwässerung')) {
      at(.05, .67)
      box(stone, 0, .03, 0, .26, .05, .085)
      box('#58c6d8', 0, .058, 0, .24, .016, .048)
    }

    at(0, 0)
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

  // Miniature-style unit: stepped basalt & sandstone plinth with soft contact
  // shadow, bevelled bronze faction rim, front crest stud, dimmed finish when
  // used, and six-stake palisade bastion when fortified.
  function unit(piece,x,z,s) {
    origin(x,z,s)
    const {c,k}=piece, cloth=silk[c] || iron, accent=data.colors?.[c] || gold
    const rimColor=piece.used?'#6f685c':accent
    put('shadow','#0b120e',0,.004,0,.84,.012,.84)
    put('disc',piece.used?'#262420':'#302b24',0,.026,0,.68,.046,.68)
    put('disc',piece.used?'#3a352e':'#4a4135',0,.052,0,.58,.026,.58)
    metal('ring',rimColor,0,.058,0,.67,.67,.67,Math.PI/2)
    metal('disc',piece.used?'#695b45':'#a8834c',0,.070,0,.52,.020,.52)
    put('disc',piece.used?'#4e463b':'#75634b',0,.079,0,.45,.012,.45)
    fabric('box',cloth,0,.084,.225,.17,.018,.040)
    metal('ball',rimColor,0,.091,.242,.042,.042,.032)
    if(piece.fortified){
      // Clear fortification bastion ring + earthwork berm + six bronze-tipped stakes.
      put('ring','#6b583e',0,.074,0,.73,.73,.73,Math.PI/2)
      metal('ring','#e0bc72',0,.098,0,.76,.76,.76,Math.PI/2)
      for(const [sx,sz] of [[-.30,.12],[.30,.12],[-.25,-.16],[.25,-.16],[-.095,-.30],[.095,-.30]]){
        put('pole','#6b4a2b',sx,.062,sz,.036,.185,.036)
        metal('spire','#d4aa5c',sx,.175,sz,.056,.10,.056)
      }
    }
    oy+=.084*s
    const t=unitKit(c,cloth,accent)
    if(k==='Streitwagen') return unitChariot(t)
    if(k==='Katapult') return unitSiege(t)
    if(k==='Reiter') return unitRider(t)
    if(k==='Königsbote') return unitRoyalCourier(t)
    if(k==='Nil-Bote') return unitNileScout(t)
    if(k==='Unsterbliche') return unitImmortal(t)
    if(k==='Makkabäer') return unitMaccabee(t)
    if(k==='Bote'||k==='Späher') return unitCourier(t,k)
    if(k==='Siedler') return unitSettler(t)
    if(k==='Bauarbeiter'||k==='Han-Pionier') return unitWorker(t,k)
    if(k==='Schütze'||k==='Armbrustschütze') return unitArcher(t,k)
    if(k==='Schleuderer') return unitSlinger(t)
    unitGuard(t)
  }

  // Shared figure kit with authentic cultural silhouettes, headgear, shields,
  // spoked wheels, and sculpted mounts for Egypt (A), Persia (B), Han China (C),
  // and Ancient Israel (D).
  function unitKit(c,cloth,accent){
    const skin={A:'#c68858',B:'#c89268',C:'#d6a577',D:'#c79064',X:'#b88962'}[c] || '#c99265'
    const hair={A:'#1f1814',B:'#261b14',C:'#191615',D:'#2a1d15',X:'#2b211a'}[c] || '#2b1f17'
    const leather='#5e432a', woodTone='#70472a'
    const ironTone='#56626d', steel='#cfd7df', bronze='#b68642'
    const tunic={A:'#efe2c0',B:'#d4b689',C:'#b6c6b2',D:'#ece6d6',X:'#b3a390'}[c] || '#d8c7a1'
    let px=0, pz=0
    return {
      c, cloth, accent, skin, hair, leather, woodTone, ironTone, steel, bronze, tunic,
      place(x,z){px=x;pz=z},
      pennant(x,h,z,width=.27,height=.165){
        put('pole',woodTone,x,h/2,z,.024,h,.024)
        metal('ball',bronze,x,h+.018,z,.052,.068,.052)
        metal('disc',accent,x,h-.01,z,.07,.016,.07)
        put('flag',cloth,x,h-.135,z,width,height,width*.34)
      },
      wheel(wx,wy,wz,diam=.225,thick=.048){
        put('disc','#5b3d23',wx,wy,wz,diam,thick,diam,0,Math.PI/2)
        metal('ring',bronze,wx,wy,wz,diam+.014,diam+.014,diam+.014,0,Math.PI/2)
        box(woodTone,wx,wy,wz,thick*.72,diam*.84,.024)
        box(woodTone,wx,wy,wz,thick*.72,.024,diam*.84)
        metal('ball',bronze,wx+(wx>=0?.026:-.026),wy,wz,.068,.068,.046)
      },
      travelHat(){
        if(c==='A'){
          fabric('robe','#efe4c6',px,.582,pz-.008,.235,.115,.22)
          fabric('box',cloth,px,.594,pz+.01,.22,.024,.20)
          metal('ball',gold,px,.605,pz+.105,.038,.05,.038)
          return
        }
        if(c==='C'){
          put('spire','#bfa065',px,.638,pz+.005,.38,.115,.38)
          put('ring','#8c6e3d',px,.586,pz+.005,.37,.37,.37,Math.PI/2)
          return
        }
        put('disc','#5a452e',px,.612,pz+.012,.35,.028,.35)
        put('pole','#6b5335',px,.652,pz+.012,.20,.085,.185)
        put('pole',cloth,px,.628,pz+.012,.214,.026,.196)
      },
      helm(elite=false){
        if(c==='A'){
          // Egyptian Nemes war-headcloth / Blue Khepresh war crown + Uraeus cobra
          ball(elite?cloth:'#efe3c2',px,.595,pz-.01,.235,.155,.225)
          for(const side of [-1,1]){
            fabric('box','#efe3c2',px+side*.102,.505,pz+.025,.046,.135,.075,0,side*.12)
            fabric('box',cloth,px+side*.104,.512,pz+.028,.048,.026,.078,0,side*.12)
          }
          metal('ring',gold,px,.578,pz+.004,.222,.222,.222,Math.PI/2)
          metal('ball',gold,px,.608,pz+.108,.042,.058,.042)
          return
        }
        if(c==='B'){
          // Persian fluted tiara / saffron-hooded war helm
          ball(elite?'#e0ae48':'#c89e54',px,.604,pz-.008,.23,.165,.22)
          put('spire',elite?'#e6b64e':'#cfa55c',px,.668,pz+.015,.15,.11,.15,0,0,-.35)
          fabric('box',cloth,px,.576,pz+.008,.224,.032,.214)
          for(const side of [-1,1]) fabric('box',elite?cloth:'#b88e4a',px+side*.10,.505,pz-.01,.042,.12,.11)
          return
        }
        if(c==='C'){
          // Han lacquered iron lamellar helm with side flaps & crimson plume
          metal('ball',elite?'#363d45':ironTone,px,.602,pz-.004,.232,.158,.226)
          metal('box',bronze,px,.578,pz+.095,.195,.026,.065)
          for(const side of [-1,1]) metal('box','#3a4048',px+side*.108,.522,pz-.006,.038,.11,.125)
          metal('ball',bronze,px,.676,pz-.006,.058,.048,.058)
          put('spire',elite?'#d63028':cloth,px,.728,pz-.012,.068,.105,.068)
          return
        }
        // Israel / default: burnished conical Judaean ridge bronze helm + cheekplates
        metal('ball',elite?bronze:ironTone,px,.598,pz-.002,.232,.156,.226)
        metal('spire',bronze,px,.668,pz-.002,.185,.105,.185)
        metal('box',bronze,px,.582,pz+.096,.205,.028,.075)
        for(const side of [-1,1]) metal('box',bronze,px+side*.104,.518,pz+.02,.034,.095,.085)
        if(elite) fabric('box',cloth,px,.705,pz-.012,.042,.115,.205)
      },
      cuirass(scaleColor='#b08543'){
        metal('robe',scaleColor,px,.368,pz+.006,.268,.172,.232)
        metal('ring',bronze,px,.442,pz+.006,.225,.225,.225,Math.PI/2)
        for(const side of [-1,1]){
          metal('box',scaleColor,px+side*.142,.418,pz,.086,.056,.156,0,side*.16)
        }
        if(c==='A'){
          metal('disc','#29a9a6',px,.432,pz+.065,.185,.022,.14,0,0,.45)
        }else if(c==='D'){
          fabric('box',cloth,px,.345,pz+.106,.205,.045,.026,0,.52)
        }
      },
      shield(sx,sy,sz,scaleS=1){
        if(c==='A'){
          // Tall Egyptian arch-topped rawhide & gold shield
          box('#d9c49a',sx,sy-.035*scaleS,sz,.23*scaleS,.23*scaleS,.034,0,0,0)
          put('disc','#d9c49a',sx,sy+.08*scaleS,sz,.23*scaleS,.034,.23*scaleS,0,0,Math.PI/2)
          metal('box',bronze,sx,sy-.035*scaleS,sz+.012,.25*scaleS,.24*scaleS,.018)
          box('#efe2c0',sx,sy-.03*scaleS,sz+.022,.19*scaleS,.20*scaleS,.014)
          fabric('box',cloth,sx,sy+.02*scaleS,sz+.03,.15*scaleS,.038*scaleS,.014)
          metal('ball',gold,sx,sy+.02*scaleS,sz+.042,.085*scaleS,.085*scaleS,.045)
          return
        }
        if(c==='B'){
          // Tall Persian woven wicker & bronze gerron shield
          box('#9c7343',sx,sy,sz,.235*scaleS,.33*scaleS,.036)
          metal('box',bronze,sx,sy,sz-.006,.258*scaleS,.352*scaleS,.022)
          for(const dy of [-.11,0,.11]) box('#75522c',sx,sy+dy*scaleS,sz+.02,.205*scaleS,.022,.012)
          fabric('box',cloth,sx,sy+.115*scaleS,sz+.022,.19*scaleS,.032*scaleS,.014)
          fabric('box',cloth,sx,sy-.115*scaleS,sz+.022,.19*scaleS,.032*scaleS,.014)
          metal('ball',bronze,sx,sy,sz+.038,.095*scaleS,.095*scaleS,.048)
          return
        }
        if(c==='C'){
          // Han lacquered rectangular/octagonal tower shield
          box('#7a221d',sx,sy,sz,.235*scaleS,.31*scaleS,.036)
          metal('box',bronze,sx,sy,sz-.005,.256*scaleS,.33*scaleS,.02)
          fabric('box',cloth,sx,sy,sz+.02,.175*scaleS,.24*scaleS,.014)
          metal('ball',gold,sx,sy,sz+.038,.092*scaleS,.092*scaleS,.046)
          return
        }
        // Israel / classic embossed round bronze shield with concentric ring & studs
        put('disc','#7b532f',sx,sy,sz,.315*scaleS,.038,.315*scaleS,0,0,Math.PI/2)
        metal('disc',bronze,sx,sy,sz+.012,.30*scaleS,.022,.30*scaleS,0,0,Math.PI/2)
        metal('ring',accent,sx,sy,sz+.022,.335*scaleS,.335*scaleS,.335*scaleS)
        metal('ring',gold,sx,sy,sz+.028,.205*scaleS,.205*scaleS,.205*scaleS)
        metal('ball',gold,sx,sy,sz+.048,.095*scaleS,.095*scaleS,.05)
      },
      pack(){
        box(leather,px,.335,pz-.145,.235,.255,.14)
        box('#8b643a',px,.455,pz-.145,.245,.03,.15)
        metal('box',bronze,px,.39,pz-.218,.055,.045,.018)
      },
      bedroll(){
        put('pole','#cbb68a',px,.505,pz-.16,.125,.33,.125,0,Math.PI/2)
      },
      legs(boot=leather,greaves=false){
        for(const side of [-1,1]){
          box(boot,px+side*.064,.084,pz,.072,.168,.086)
          box('#3b2818',px+side*.064,.026,pz+.048,.078,.052,.142)
          if(greaves) metal('box',bronze,px+side*.064,.098,pz+.052,.064,.12,.042)
        }
      },
      torso(){
        fabric('robe',tunic,px,.258,pz,.276,.345,.236)
        fabric('box',cloth,px,.112,pz,.262,.042,.224)
        put('pole',leather,px,.24,pz,.288,.04,.246)
        metal('box',bronze,px,.24,pz+.128,.062,.048,.024)
        // Side dagger scabbard on belt
        box('#4a311d',px+.142,.205,pz+.03,.032,.14,.044,0,0,-.28)
        metal('ball',bronze,px+.148,.275,pz+.05,.036,.036,.036)
        for(const side of [-1,1]){
          box(leather,px+side*.134,.408,pz,.088,.05,.152)
          box(cloth,px+side*.134,.438,pz,.074,.02,.158,0,side*.12)
        }
        box(cloth,px,.352,pz+.106,.194,.042,.024,0,.55)
      },
      arms(sleeve=tunic){
        for(const side of [-1,1]){
          put('pole',sleeve,px+side*.16,.318,pz+.012,.06,.235,.06,0,side*.18)
          box(leather,px+side*.172,.235,pz+.028,.062,.058,.062,0,side*.18)
          ball(skin,px+side*.182,.184,pz+.042,.06,.066,.06)
        }
      },
      head(bearded=(c==='B'||c==='D')){
        put('pole',skin,px,.454,pz,.076,.072,.076)
        ball(skin,px,.524,pz+.014,.196,.214,.188)
        ball(hair,px,.562,pz-.024,.20,.132,.188)
        for(const side of [-1,1]) ball('#241911',px+side*.042,.534,pz+.096,.024,.022,.018)
        if(bearded){
          ball(hair,px,.478,pz+.068,.125,.088,.095)
        }
        put('pole',cloth,px,.554,pz+.006,.206,.028,.198)
      },
      horse(hx=0,hz=0,coat='#8f4f26',dark='#362419',plume=false){
        // Muscular chest, barrel & hindquarters
        ball(coat,hx,.415,hz+.01,.272,.298,.54)
        ball(coat,hx,.432,hz+.165,.245,.268,.26)
        ball(coat,hx,.422,hz-.165,.248,.272,.26)
        // Arched neck & sculpted head + muzzle + blaze
        put('ball',coat,hx,.575,hz+.20,.182,.355,.225,0,0,.44)
        ball(coat,hx,.722,hz+.325,.152,.174,.275)
        ball(dark,hx,.702,hz+.448,.098,.108,.118)
        box('#f3e7cf',hx,.734,hz+.395,.036,.062,.135,0,0,.35)
        // Bridle straps, bronze bit rings & reins
        box(leather,hx,.724,hz+.355,.158,.024,.155,0,0,.22)
        for(const side of [-1,1]){
          metal('ball',bronze,hx+side*.056,.692,hz+.415,.034,.034,.034)
          box(leather,hx+side*.066,.64,hz+.22,.016,.022,.38,0,0,-.28)
          put('spire',coat,hx+side*.054,.805,hz+.245,.048,.088,.036,0,side*.18)
          // Sculpted upper & lower legs + hooves
          for(const [dz,lean] of [[-.18,-.06],[.175,.06]]){
            box(coat,hx+side*.088,.245,hz+dz,.062,.17,.068,0,0,lean)
            box(dark,hx+side*.088,.112,hz+dz+.01*lean,.05,.15,.055)
            box('#231913',hx+side*.088,.024,hz+dz+.016,.068,.048,.078)
          }
        }
        // Flowing tail & layered mane
        box(dark,hx,.395,hz-.315,.064,.31,.076,0,0,-.26)
        box(dark,hx,.635,hz+.14,.042,.32,.095,0,0,.44)
        // Fringed realm saddlecloth, chest strap & leather saddle
        fabric('box',cloth,hx,.566,hz-.015,.308,.065,.33)
        fabric('box',accent,hx,.542,hz-.015,.316,.022,.342)
        box(leather,hx,.465,hz+.235,.262,.034,.11)
        metal('ball',gold,hx,.465,hz+.292,.058,.058,.036)
        box(leather,hx,.605,hz-.095,.22,.065,.048)
        box(leather,hx,.602,hz+.065,.20,.058,.042)
        if(plume){
          metal('disc',gold,hx,.828,hz+.275,.075,.022,.075,0,Math.PI/2)
          put('spire',accent,hx,.895,hz+.265,.055,.135,.075,0,0,-.25)
        }
      }
    }
  }

  function unitCourier(t,k){
    const {leather,bronze,steel,woodTone,cloth,accent}=t
    t.place(0,0)
    t.legs(); t.torso(); t.arms(); t.head(false)
    t.travelHat(); t.pack(); t.bedroll()
    // Hooded travel cloak & shoulder clasp
    fabric('robe',cloth,0,.34,-.055,.29,.26,.20)
    metal('ball',accent,.122,.445,.045,.052,.052,.046)
    // Walking staff in right hand
    put('pole',woodTone,.195,.39,.055,.026,.78,.026,0,-.08)
    metal('ball',bronze,.195,.79,.055,.048,.054,.048)
    if(k==='Späher'){
      metal('pole',bronze,-.185,.375,.125,.046,.24,.046,0,.55)
      metal('disc',steel,-.248,.477,.125,.064,.018,.064,0,.55)
    }else{
      put('pole','#f2e3ba',-.178,.365,.118,.084,.32,.084,0,.42)
      metal('pole',bronze,-.245,.515,.118,.094,.03,.094,0,.42)
      metal('pole',bronze,-.11,.215,.118,.094,.03,.094,0,.42)
    }
    t.pennant(.105,.74,-.14,.26,.16)
  }

  function unitNileScout(t){
    // Egyptian Nil-Bote: sleek bound papyrus-reed skiff + Nemes scout with steering paddle
    const {woodTone,bronze,cloth,accent}=t
    const hull='#caa85e', bind='#2b9e9b'
    // Curved papyrus reed hull + upturned lotus prow & stern
    put('ball',hull,0,.095,0,.28,.115,.76)
    box('#dfc27d',0,.132,0,.19,.036,.52)
    for(const z of [-.22,-.07,.08,.22]) box(bind,0,.105,z,.275,.098,.026)
    put('spire',hull,0,.215,.375,.105,.19,.11,0,0,.62)
    ball('#d8b668',0,.285,.445,.078,.078,.078)
    put('spire',hull,0,.205,-.365,.095,.17,.10,0,0,-.58)
    // Scout aboard skiff
    oy+=.085*scale
    t.place(0,-.02)
    t.legs('#d8c49c'); t.torso(); t.arms(); t.head(false)
    t.helm(false)
    metal('disc','#29a9a6',0,.435,.065,.19,.022,.14,0,0,.45)
    // Long broad-bladed wooden Nile steering oar
    put('pole',woodTone,-.205,.38,.08,.026,.82,.026,0,.26,.18)
    box('#9e6838',-.295,.07,.15,.075,.22,.022,0,.26,.18)
    // Sealed royal papyrus scroll tube & bronze horn
    put('pole','#f5e7c0',.185,.35,.09,.072,.26,.072,0,-.35)
    metal('ball',accent,.185,.47,.09,.08,.035,.08)
    t.pennant(.095,.74,-.20,.24,.15)
  }

  function unitRoyalCourier(t){
    // Persian Königsbote: swift Nisean courser + hooded royal rider with decree cylinder & herald horn
    const {skin,leather,bronze,cloth,accent,tunic}=t
    t.horse(0,.02,'#b88248','#47301f',true)
    // Royal saddlebags
    for(const side of [-1,1]){
      box('#6d2238',side*.158,.505,-.09,.065,.135,.13)
      metal('box',gold,side*.162,.515,-.09,.07,.024,.135)
    }
    fabric('robe',tunic,0,.705,-.03,.224,.275,.195)
    fabric('box',cloth,0,.735,.048,.18,.04,.026,0,.55)
    for(const side of [-1,1]){
      put('pole',cloth,side*.145,.695,.005,.054,.22,.054,0,side*.18)
      ball(skin,side*.165,.58,.035,.056,.06,.056)
    }
    t.place(0,-.03)
    oy+=.345*scale
    t.head(true)
    t.helm(true)
    oy-=.345*scale
    // Gilded royal message cylinder + raised curved bronze herald horn
    metal('pole',gold,.185,.645,.08,.07,.24,.07,0,-.35)
    metal('ring',bronze,-.185,.785,.14,.19,.19,.06,0,.35)
    metal('spire',bronze,-.185,.865,.22,.075,.12,.075,0,0,Math.PI/2)
    t.pennant(-.13,.88,-.25,.26,.16)
  }

  function unitSettler(t){
    const {woodTone,bronze,cloth,accent}=t
    // Covered pioneer wagon at rear-right
    const wx=.075, wz=-.145
    box(woodTone,wx,.235,wz,.33,.082,.23)
    box('#946a3c',wx,.288,wz,.348,.024,.246)
    for(const side of [-1,1]) for(const dx of [-.105,.11]){
      t.wheel(wx+dx,.115,wz+side*.132,.22,.048)
    }
    put('disc','#efe2c4',wx,.392,wz,.275,.34,.275,0,Math.PI/2)
    for(const dx of [-.09,0,.09]){
      fabric('disc',dx===0?'#d9c59a':cloth,wx+dx,.392,wz,.288,.026,.288,0,Math.PI/2)
    }
    // Draft pole + sturdy pack ox/donkey pulling the wagon forward
    box(woodTone,wx,.205,wz+.22,.042,.038,.26)
    const oxX=.095, oxZ=.205, oxCoat='#b99672', oxHead='#6d4c32'
    ball(oxCoat,oxX,.225,oxZ,.21,.19,.34)
    ball(oxHead,oxX,.295,oxZ+.185,.135,.135,.16)
    for(const side of [-1,1]){
      box('#efe0ba',oxX+side*.082,.345,oxZ+.195,.085,.026,.026,0,0,side*.35)
      for(const dz of [-.10,.10]) box(oxHead,oxX+side*.062,.095,oxZ+dz,.042,.19,.044)
    }
    box(cloth,oxX,.295,oxZ,.225,.05,.18)
    metal('ball',accent,wx,.455,wz+.142,.078,.075,.055)
    t.pennant(.21,.68,-.23,.23,.145)
    // Pioneer leader walking beside the ox & wagon with staff
    t.place(-.145,.115)
    t.legs(); t.torso(); t.arms(); t.head()
    t.travelHat(); t.pack(); t.bedroll()
    put('pole',woodTone,-.285,.37,.17,.024,.74,.024)
  }

  function unitGuard(t){
    const {bronze,steel,woodTone,cloth}=t
    t.place(0,0)
    t.legs(t.leather,true)
    t.torso()
    t.cuirass('#a88246')
    t.arms(); t.head()
    t.helm(false)
    t.shield(.208,.365,.112,1)
    put('pole',woodTone,-.208,.44,.058,.028,.88,.028)
    metal('spire',steel,-.208,.915,.058,.084,.165,.084)
    metal('ball',bronze,-.208,.025,.058,.048,.055,.048)
    fabric('box',cloth,-.208,.825,.058,.085,.095,.024)
    t.pennant(.105,.75,-.13,.27,.165)
  }

  function unitImmortal(t){
    // Persian Unsterbliche: golden scale armor, saffron hooded tiara, woven gerron shield,
    // apple-butted spear + bow & quiver on back!
    const {bronze,steel,leather,woodTone,cloth}=t
    t.place(0,0)
    t.legs('#5a3923',true)
    t.torso()
    fabric('robe','#8f1d38',0,.19,0,.288,.22,.246)
    t.cuirass('#cc9e42')
    t.arms('#8f1d38'); t.head(true)
    t.helm(true)
    // Back quiver with arrows + composite bow tip over shoulder
    put('pole',leather,.115,.43,-.145,.085,.30,.085,0,-.24)
    for(const dx of [-.025,0,.025]) box(woodTone,.135+dx,.60,-.145,.014,.16,.014,0,-.24)
    box(woodTone,.165,.58,-.125,.026,.25,.03,0,-.42)
    // Tall Persian gerron shield
    t.shield(.215,.365,.115,1.06)
    // Long spear with golden-bronze leaf blade & silver apple counterweight at butt
    put('pole',woodTone,-.208,.46,.06,.029,.92,.029)
    metal('spire',gold,-.208,.955,.06,.088,.18,.088)
    metal('ball',steel,-.208,.038,.06,.062,.065,.062)
    fabric('box',cloth,-.208,.85,.06,.09,.10,.024)
    t.pennant(.10,.78,-.14,.28,.17)
  }

  function unitMaccabee(t){
    // Judaean Makkabäer: crested conical bronze helm, flowing royal blue-gold cape,
    // golden scale cuirass, embossed round bronze shield, raised broadsword + back spear!
    const {bronze,steel,woodTone,cloth}=t
    t.place(0,0)
    t.legs('#593d25',true)
    // Flowing royal indigo & gold-trimmed war cloak behind shoulders
    fabric('box',cloth,0,.315,-.128,.285,.39,.036,0,0,.14)
    fabric('box',gold,0,.122,-.154,.292,.028,.04)
    t.torso()
    t.cuirass('#c49644')
    t.arms(); t.head(true)
    t.helm(true)
    // Embossed round Judaean bronze shield on left arm
    t.shield(.215,.37,.118,1.05)
    // Raised broadsword in right hand (crossguard + polished double-edged steel blade)
    metal('pole',bronze,-.205,.38,.11,.04,.11,.04,0,-.18,.22)
    metal('box',gold,-.215,.435,.125,.125,.026,.042,0,-.18,.22)
    metal('box',steel,-.242,.605,.165,.058,.31,.018,0,-.18,.22)
    metal('spire',steel,-.268,.785,.208,.058,.095,.02,0,-.18,.22)
    // Secondary heavy javelin strapped diagonally across back
    put('pole',woodTone,.04,.46,-.155,.024,.82,.024,0,-.38)
    metal('spire',steel,.195,.82,-.155,.068,.14,.068,0,-.38)
    t.pennant(.11,.78,-.14,.28,.17)
  }

  function unitWorker(t,k){
    const {woodTone,steel,bronze,cloth}=t
    const pioneer=k==='Han-Pionier'
    t.place(0,0)
    t.legs('#4f3a26'); t.torso(); t.arms(); t.head(false)
    // Craftsman apron & belt
    box(pioneer?'#25655e':'#5e432a',0,.295,.11,.22,.275,.036)
    box(cloth,0,.255,.134,.23,.036,.022)
    if(pioneer){
      // Wide woven bamboo douli conical hat
      put('spire','#d4b36a',0,.648,.006,.42,.13,.42)
      put('ring','#9c7c42',0,.59,.006,.41,.41,.41,Math.PI/2)
      // Red-lacquered imperial tool chest with brass clasps + surveyor rod
      box('#8c231c',0,.35,-.155,.245,.25,.15)
      metal('box',bronze,0,.478,-.155,.258,.028,.16)
      put('pole','#d2b26d',.205,.44,.06,.026,.86,.026)
      box('#c82822',.205,.76,.06,.09,.065,.022)
      box('#e6dec8',.205,.68,.06,.09,.065,.022)
    }else{
      put('disc','#9a7c4e',0,.588,.012,.29,.024,.29)
      put('pole','#aa8a58',0,.632,.008,.205,.095,.19)
      put('pole',cloth,0,.604,.008,.215,.028,.198)
      box('#8a6237',0,.345,-.155,.24,.245,.15)
      box('#6f4a26',0,.475,-.155,.255,.028,.16)
      box('#8f8574',0,.515,-.155,.155,.08,.11)
    }
    // Heavy steel two-sided pickaxe + dressed masonry stone blocks
    put('pole',woodTone,-.198,.395,.09,.032,.78,.032,0,.18)
    metal('box',steel,-.26,.775,.09,.245,.072,.052,0,.18)
    metal('spire',steel,-.10,.802,.09,.072,.13,.062,0,.18-Math.PI/2)
    metal('spire',steel,-.422,.748,.09,.072,.13,.062,0,.18+Math.PI/2)
    box('#b7ad9d',.185,.055,.12,.15,.11,.145)
    box('#d6cdb8',.185,.122,.12,.16,.026,.155)
    t.pennant(.105,.73,-.135,.25,.155)
  }

  function unitArcher(t,k){
    const {leather,woodTone,steel,bronze,cloth}=t
    const crossbow=k==='Armbrustschütze'
    t.place(0,0)
    t.legs(leather,crossbow); t.torso()
    if(crossbow){
      // Han dark iron lamellar armor over jade-teal tunic + topknot cap + hip bolt quiver
      t.cuirass('#474f57')
      t.arms('#385c57'); t.head(false)
      ball('#1b1817',0,.615,-.008,.205,.12,.20)
      ball('#1b1817',0,.692,-.018,.085,.078,.085)
      put('pole',cloth,0,.655,-.018,.095,.024,.095)
      put('pole',leather,.158,.245,-.04,.075,.24,.075,0,0,.45)
      // Cho-Ko-Nu repeating crossbow with top wooden bolt magazine & lever
      box(woodTone,-.125,.405,.175,.058,.062,.42)
      box('#9e6d3b',-.125,.475,.205,.072,.095,.22)
      box(woodTone,-.125,.53,.11,.028,.085,.14,0,0,-.35)
      metal('box',steel,-.125,.41,.365,.46,.038,.048)
      box('#efe2c2',-.125,.41,.305,.32,.012,.014)
      metal('spire',steel,-.125,.425,.435,.056,.105,.056,0,0,Math.PI/2)
    }else{
      // Composite bow archer with leather scale vest, bracer, back quiver & recurve bow
      metal('robe','#7c5b38',0,.362,.005,.258,.155,.222)
      t.arms(); t.head()
      t.helm(false)
      put('pole',leather,-.125,.405,-.15,.088,.31,.088,0,.22)
      for(const [ax,az] of [[-.17,-.14],[-.125,-.165],[-.08,-.14]]){
        box(woodTone,ax,.595,az,.015,.185,.015,0,.18)
        box(cloth,ax+.02,.675,az,.052,.078,.022,0,.18)
      }
      // Recurve composite limbs + grip + taut bowstring + drawn bronze-tipped arrow
      box(woodTone,-.206,.57,.135,.03,.265,.036,0,-.28)
      box(woodTone,-.206,.31,.135,.03,.265,.036,0,.28)
      metal('box',bronze,-.238,.44,.13,.05,.082,.04)
      box('#efe2c2',-.156,.44,.135,.012,.51,.012)
      box('#d8bd86',-.182,.44,.26,.018,.018,.32)
      metal('spire',bronze,-.182,.44,.43,.062,.105,.062,0,0,Math.PI/2)
    }
    t.pennant(.105,.73,-.135,.25,.155)
  }

  function unitSlinger(t){
    const {leather,bronze,cloth}=t
    t.place(0,0)
    t.legs(); t.torso(); t.arms(); t.head(true)
    // Headband tails + bulging stone pouch + forearm buckler + overhead whirling sling
    fabric('box',cloth,.06,.548,-.115,.045,.028,.12,0,.25,-.2)
    box(leather,.16,.245,.10,.098,.11,.08)
    ball('#9f978b',.155,.308,.105,.058,.058,.058)
    ball('#b5ada0',.182,.302,.12,.05,.05,.05)
    metal('disc',bronze,.195,.33,.06,.16,.024,.16,0,0,Math.PI/2)
    put('pole','#8f6a42',-.208,.43,.10,.026,.41,.026,0,-.24)
    put('ring','#c8b48e',-.238,.71,.12,.32,.36,.065,0,.45)
    ball('#9c9488',-.238,.58,.13,.08,.08,.08)
    t.pennant(.105,.72,-.135,.25,.155)
  }

  function unitRider(t){
    const {skin,leather,woodTone,steel,cloth,tunic}=t
    const horseCoat={A:'#9a5529',B:'#7f4624',C:'#6b3b20',D:'#9e6032'}[t.c] || '#96562b'
    t.horse(0,.01,horseCoat,'#362419',false)
    for(const side of [-1,1]) box(leather,side*.132,.555,.02,.065,.22,.095,0,side*.12)
    fabric('robe',tunic,0,.705,-.03,.228,.275,.198)
    metal('robe','#a98143',0,.735,-.026,.234,.145,.202)
    for(const side of [-1,1]){
      put('pole',leather,side*.148,.695,.005,.054,.22,.054,0,side*.16)
      ball(skin,side*.168,.58,.035,.056,.06,.056)
    }
    t.place(0,-.03)
    oy+=.342*scale
    t.head()
    t.helm(true)
    oy-=.342*scale
    t.shield(.185,.70,.085,.82)
    put('pole',woodTone,-.218,.52,.03,.028,1.02,.028,0,0,.14)
    metal('spire',steel,-.218,1.04,.10,.078,.16,.078,0,0,.14)
    fabric('box',cloth,-.218,.92,.085,.085,.105,.024,0,0,.14)
    t.pennant(-.13,.84,-.27,.23,.145)
  }

  function unitSiege(t){
    // Torsion onager catapult with heavy timber frame, bronze skeins, loaded boulder sling,
    // stone ammunition stack & siege engineer crewman!
    const {woodTone,bronze,ironTone,cloth}=t
    const cx=.045
    for(const side of [-1,1]){
      box(woodTone,cx+side*.118,.14,0,.086,.10,.52)
      metal('box',ironTone,cx+side*.122,.14,.23,.092,.106,.045)
      metal('box',ironTone,cx+side*.122,.14,-.23,.092,.106,.045)
      box(woodTone,cx+side*.118,.28,-.05,.068,.37,.074)
      for(const dz of [-.165,.165]){
        t.wheel(cx+side*.188,.105,dz,.205,.05)
      }
    }
    box(woodTone,cx,.14,.23,.315,.088,.072)
    box(woodTone,cx,.14,-.23,.315,.088,.072)
    // Torsion rope skein & bronze washers + rear winch drum
    box(woodTone,cx,.45,-.05,.305,.072,.078)
    put('pole','#cbb282',cx,.32,.08,.095,.28,.095,0,Math.PI/2)
    for(const side of [-1,1]) metal('disc',bronze,cx+side*.155,.32,.08,.115,.028,.115,0,Math.PI/2)
    put('pole',woodTone,cx,.21,-.19,.07,.24,.07,0,Math.PI/2)
    // Throwing arm + leather sling + loaded stone projectile
    box(woodTone,cx,.51,-.04,.068,.72,.072,0,0,.70)
    fabric('box',cloth,cx,.77,.20,.11,.055,.11)
    ball('#968e82',cx,.825,.20,.135,.135,.135)
    // Pyramid stack of 3 stone boulders beside catapult
    for(const [bx,by,bz] of [[.245,.055,-.15],[.315,.055,-.09],[.278,.125,-.12]]){
      ball('#8d8579',bx,by,bz,.095,.092,.095)
    }
    // Siege engineer operating the catapult
    t.place(-.235,-.10)
    oy+=0
    const crewS=.78
    scale*=crewS
    t.legs('#4d3824'); t.torso(); t.arms(); t.head(false)
    metal('ball',bronze,-.235/.78,.595,-.10/.78,.22,.14,.22)
    scale/=crewS
    t.pennant(cx-.15,.70,-.26,.22,.14)
  }

  function unitChariot(t){
    // Royal Twin-Horse War Chariot: two plumed bay horses under bronze yoke,
    // spoked bronze wheels, ornate gold-trimmed cab, side quiver & armed royal crew!
    const {woodTone,bronze,steel,cloth}=t
    const cx=0, cz=-.115
    // Twin spoked chariot wheels + axle
    put('pole',woodTone,cx,.125,cz-.02,.042,.42,.042,0,Math.PI/2)
    for(const side of [-1,1]){
      t.wheel(cx+side*.205,.125,cz-.02,.25,.046)
      box(woodTone,side*.158,.295,cz,.036,.185,.23)
      fabric('box',cloth,side*.178,.315,cz,.022,.10,.20)
      metal('box',gold,side*.18,.388,cz,.026,.024,.225)
    }
    // Chariot floor, curved front shield-wall & winged sun bronze crest + side quiver
    box(woodTone,cx,.215,cz,.33,.065,.24)
    fabric('box',cloth,cx,.305,cz+.11,.31,.185,.042)
    metal('box',gold,cx,.398,cz+.112,.33,.028,.055)
    metal('disc',gold,cx,.315,cz+.136,.12,.02,.08,0,0,Math.PI/2)
    put('pole','#6e4826',.195,.315,cz-.04,.068,.24,.068,0,0,.28)
    // Central draught pole & bronze double-horse yoke
    box(woodTone,cx,.205,cz+.30,.046,.042,.42)
    metal('box',gold,cx,.495,.40,.34,.032,.045)
    // Twin warhorses side-by-side with royal plumes!
    const savedScale=scale
    for(const hs of [-.125,.125]){
      origin(ox+hs*savedScale,oz+.28*savedScale,savedScale*.76)
      oy+=.084*savedScale
      t.horse(0,0,hs<0?'#965228':'#844520','#342218',true)
    }
    origin(ox,oz,savedScale)
    oy+=.084*savedScale
    t.pennant(.175,.68,cz-.13,.23,.145)
    // Royal warrior / charioteer in the cab with composite bow & spear
    oy+=.155*savedScale
    t.place(0,cz-.01)
    t.torso(); t.arms(); t.head(false)
    t.helm(true)
    t.cuirass('#c89c42')
    // Drawn bow in front + reserve spear angled behind cab
    box(woodTone,-.185,.43,cz+.15,.026,.34,.03,0,-.15)
    box('#efe2c2',-.145,.43,cz+.15,.01,.34,.01)
    put('pole',woodTone,.165,.42,cz-.06,.024,.68,.024,0,0,-.16)
    metal('spire',steel,.165,.76,cz-.115,.068,.13,.068,0,0,-.16)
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
    }else if(['Perlenbänke','Korallenriffe','Meersalz'].includes(name) && !kind){
      origin(cell.x-.22,cell.z+.12)
      for(let j=-1;j<=1;j++){
        if(name==='Meersalz') put('pyramid','#edf5f2',j*.12,.07,0,.18,.17,.14)
        else if(name==='Perlenbänke') ball('#e5eeff',j*.11,.07,j*.05,.10,.10,.10)
        else box('#6ac1b1',j*.12,.09,.04,.055,.32,.08,0,j*.57)
      }
    }else if(['Fische','Fischschwarm','Thunfisch'].includes(name) && !kind){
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
    }else if(imp.kind==='SALT_WORKS'){
      for(const s of [-1,1]) box('#e4edea',s*.13,.09,0,.24,.055,.42)
    }else if(imp.kind==='PEARL_DIVER'){
      ball('#2c6e7c',0,.08,0,.63,.17,.23)
      for(const s of [-1,0,1]) ball('#f6f3e7',s*.1,.18,0,.09,.09,.09)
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
  buildRoadMeshes(T, group, data, cells, height, roads)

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
  const STACK_FORMATIONS = {
    1: [[0, 0]],
    2: [[-.26, .04], [.26, -.04]],
    3: [[0, .21], [-.27, -.16], [.27, -.16]],
    4: [[-.24, .19], [.24, .19], [-.26, -.19], [.26, -.19]],
    5: [[0, .02], [-.28, .22], [.28, .22], [-.28, -.22], [.28, -.22]],
  }
  const CITY_GARRISON_SLOTS = [
    [.36, .53], [-.36, .53], [.0, .61], [.52, .22], [-.52, .22],
  ]
  const skipKinds = data.skipSpriteUnits instanceof Set
    ? data.skipSpriteUnits
    : Array.isArray(data.skipSpriteUnits) ? new Set(data.skipSpriteUnits) : null
  for(const [p,stack] of stacks) {
    const {x,z}=cells[p], inside=towns.has(p)
    const visible=stack.slice(0,5)
    const n=visible.length
    const unitScale=inside ? (n>2?.56:n>1?.61:.67) : (n===1?1 : n===2?.82 : n===3?.75 : n===4?.70 : .65)
    visible.forEach((piece,i)=>{
      if(skipKinds?.has(piece.k) || skipKinds?.has(piece.c+':'+piece.k)) return
      const [dx,dz]=inside ? CITY_GARRISON_SLOTS[i] : STACK_FORMATIONS[n][i]
      unitId=piece.id
      unit(piece,x+dx,z+dz,unitScale)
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
