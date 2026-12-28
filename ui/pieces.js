// Local miniature reliefs. All coordinates use a 100-unit square.
(() => {
  const tones = { A: '#f6cc79', B: '#ef8c72', C: '#7bd5d2' }
  const ink = '#182729', ivory = '#fff0bd', bronze = '#ae773b'
  function tools(g) {
    const path = (d, fill, line = ink, width = 3) => {
      const p = new Path2D(d)
      if (fill) {g.fillStyle = fill; g.fill(p)}
      if (line) {g.lineWidth = width; g.strokeStyle = line; g.stroke(p)}
    }
    const circle = (x,y,r,fill,line=ink,width=3) => {
      g.beginPath(); g.arc(x,y,r,0,Math.PI*2)
      if (fill) {g.fillStyle=fill;g.fill()}
      if (line) {g.strokeStyle=line;g.lineWidth=width;g.stroke()}
    }
    return {path,circle}
  }
  function capital(g,c,tone,stage=1) {
    const {path,circle}=tools(g)
    path('M4 78L48 56L97 76L51 96Z',tone,ink,5)
    if(stage===1){
      if(c==='A'){
        path('M7 72L50 16L93 72L51 84Z',ivory,ink,5)
        path('M50 16L51 84L93 72Z',bronze)
      } else if(c==='B'){
        path('M17 76V39H31V76ZM69 76V39H83V76Z',ivory,ink,5)
        path('M8 40L50 19L92 40Z',tone,ink,5)
      } else {
        path('M21 75V47H79V75H60V56H40V75Z',ivory,ink,5)
        path('M5 36Q30 42 50 16Q70 42 95 36L83 50H17Z',tone,ink,5)
      }
      return
    }
    if(stage===3){
      circle(50,47,45,'#433829',ivory,5)
      for(let x of [3,83]) {
        g.save();g.translate(x,0)
        path('M0 68V22L7 9L14 22V68Z',tone,ink,3)
        g.restore()
      }
    }
    if(c==='A'){
      path('M6 69L42 9L75 66L44 81Z',ivory,ink,4)
      path('M42 9L44 81L75 66Z',bronze)
      path('M51 74L72 33L94 71L72 82Z',ivory)
      path('M72 33L72 82L94 71Z',bronze)
      path('M12 86V50L16 39L20 50V84Z',tone)
    }else if(c==='B'){
      path('M9 74H87L94 83H4Z',ivory)
      for(const x of [16,36,56,76]){
        g.save();g.translate(x,0)
        path('M0 72V32H9V72ZM-3 31L-8 22H17L12 31Z',ivory)
        g.restore()
      }
      path('M5 22L50 9L95 22V31H5Z',tone)
      path('M10 15L15 5L20 15M80 15L85 5L90 15',null,ink,4)
    }else{
      path('M23 77V38H77V77Z',ivory)
      path('M39 78V56H61V78Z',ink)
      for(const y of [0,24]){
        g.save();g.translate(0,y)
        path('M7 25Q28 30 50 6Q72 30 93 25L81 38H19Z',tone,ink,4)
        g.restore()
      }
      path('M10 78H90L96 85H4Z',ivory)
    }
    if(stage===3) {
      path('M3 72H21V79H33V72H45V79H57V72H69V79H81V72H97V91H3Z',tone,ink,4)
      path('M42 92V86Q50 76 58 86V92Z',ink)
    }else circle(50,90,4,ink,null)
  }
  window.drawPiece=(g,piece,x,y,size,color)=>{
    const tone=color||tones[piece.c]||ivory
    g.save()
    g.translate(x-size/2,y-size/2); g.scale(size/100,size/100)
    g.lineJoin='round';g.lineCap='round'
    const {path,circle}=tools(g)
    if(piece.k==='Stadt') capital(g,piece.c,tone,piece.growth)
    else {
      circle(50,51,46,ink,ink,5);circle(50,49,43,tone,ivory,3)
      switch(piece.k) {
        case 'Wache':
          path('M23 26L49 18L77 26V50Q74 69 50 82Q25 68 23 50Z',ink)
          path('M50 25L69 31V49Q66 64 50 73Z',ivory,null)
          break
        case 'Bote':
          path('M16 40L42 39L80 20L65 44L78 42L51 63L36 65L26 78L21 74L33 56Z',ink)
          path('M35 51L60 39M41 57L56 52',null,ivory,4)
          break
        case 'Siedler':
          path('M13 68L51 19L85 68Z',ivory,ink,6)
          path('M33 68L51 38L64 68Z',ink)
          path('M39 16L53 32L63 16',null,ink,6)
          break
        case 'Streitwagen':
          path('M15 30H52L62 50L76 23H87L75 37L66 59H27Z',ink)
          for(const xx of [34,68])circle(xx,66,12,ivory,ink,6)
          break
        case 'Unsterbliche':
          path('M22 30H62V50Q62 67 42 79Q22 67 22 50Z',ink)
          path('M42 35L47 47L56 51L46 55L42 68L38 55L28 51L38 47Z',ivory,null)
          path('M74 76V22M66 31L74 16L82 31',null,ink,6)
          break
        case 'Armbrustschütze':
          path('M50 77V19M19 48Q50 12 81 48',null,ink,9)
          path('M19 48L50 60L81 48',null,ink,4)
          break
        default:
          path('M27 18Q82 50 27 82M25 50H79L68 40M79 50L68 60',null,ink,6)
          path('M27 18L27 82',null,ink,4)
      }
    }
    g.restore()
  }

  // Stylized rulers in profile, styled after engraved bronze coins.
  window.drawPortrait=(canvas,c)=>{
    canvas.width=canvas.height=240
    const g=canvas.getContext('2d'), tone=tones[c]||ivory
    g.scale(2.4,2.4);g.lineJoin='round';g.lineCap='round'
    const {path,circle}=tools(g)
    const metal=g.createLinearGradient(10,12,85,90)
    for(const [n,col] of [[0,ivory],[.33,tone],[.76,bronze],[1,ivory]])metal.addColorStop(n,col)
    circle(50,50,48,ink,metal,3);circle(50,50,41,'#243838',metal,1)
    for(let i=0;i<48;i++){
      const a=i*Math.PI/24
      circle(50+44*Math.cos(a),50+44*Math.sin(a),.8,metal,null)
    }
    path('M26 78L41 69L43 59Q33 49 37 34L56 25L68 38L67 46L74 55L68 56L67 60L64 61L67 63L65 69L56 70L56 74L70 82Q48 95 26 78Z',metal,ink,2)
    path('M56 44L65 43M57 47L62 48L60 49M45 47Q38 44 43 54L46 53M61 60L66 60',null,ink,1.5)
    if(c==='A'){
      path('M23 76L31 48Q21 27 51 18L67 32L70 40L46 39L45 81Z',tone,ink,2)
      path('M30 50L43 53M28 56L43 59M27 62L43 65M25 68L43 71M30 37L67 34',null,ink,3)
      circle(59,25,5,ivory)
      path('M58 34Q53 18 61 16Q70 16 62 25L63 34Z',metal,ink,1.3)
      path('M59 70L60 79L65 78L64 69Z',tone,ink,1.4)
    }else if(c==='B'){
      path('M29 40L27 21L37 27L42 15L51 25L61 17L66 36Z',metal)
      path('M27 38L66 34',null,ivory,2)
      for(let i=0;i<5;i++)circle(33+i%2*4,43+i*6,5,bronze,ink,1.5)
      path('M46 51Q55 62 65 64L61 81L47 72Z',bronze,ink,2)
      path('M51 61L53 72M57 65L58 76',null,ivory,1.4)
    }else{
      circle(31,35,10,bronze)
      path('M29 43L35 26L60 24L69 37L44 41L37 59L31 55Z',ink,tone,2)
      path('M21 25L67 18L72 23L24 31Z',metal,ink,2)
      for (let x=59;x<=74;x+=5){
        path('M'+x+' 23v17',null,metal,.8)
        circle(x,41,1.4,ivory,null)
      }
      path('M52 67L62 70L60 81Z',bronze,ink,1)
      path('M56 58L63 57L68 59',null,ink,1.8)
    }
    path('M33 76Q50 85 61 78',null,ivory,2)
  }
})()
