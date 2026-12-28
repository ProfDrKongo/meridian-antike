(() => {
  const radius = 47
  const hexWidth = Math.sqrt(3) * radius
  const squareSize = 79
  const fog = ['#303f40', '#121c23', '#95a092']
  const ground = {
    Aue: ['#9b9c5e', '#506b44', '#e5c886'],
    Forst: ['#597c55', '#304d3c', '#a8ac73'],
    Salz: ['#c19a72', '#775b4c', '#f4d0a6'],
    Glas: ['#6c8190', '#414d6e', '#b0baca'],
    Wüste: ['#cfab71', '#986c4c', '#f4d08e'],
    Gebirge: ['#8d8278', '#55565a', '#d2bd9e'],
    Fluss: ['#999757', '#526747', '#dfc282'],
    Meer: ['#497a81', '#234450', '#8cb4a7'],
    Küste: ['#629592', '#345e69', '#b2cbb1'],
  }
  const views = new WeakMap()

  function randomFor(index) {
    let seed = Math.imul(index + 1, 1199540897)
    return () => {
      seed = Math.imul(seed, 1664525) + 1013904223 | 0
      return (seed >>> 0) / 4294967296
    }
  }

  function path(ctx, points) {
    ctx.beginPath()
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))
    ctx.closePath()
  }

  function stroke(ctx, color, width, ...points) {
    ctx.beginPath()
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.stroke()
  }

  function polygon(ctx, color, ...points) {
    path(ctx, points)
    ctx.fillStyle = color
    ctx.fill()
  }

  function wave(ctx, x, y, width, height, color, weight) {
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.bezierCurveTo(x + width * .31, y - height, x + width * .61, y + height * .8, x + width, y - height * .25)
    ctx.strokeStyle = color
    ctx.lineWidth = weight
    ctx.stroke()
  }

  function tree(ctx, x, y, size, light) {
    stroke(ctx, '#2b382d', 1.4, [x, y - size * .2], [x, y + size * .28])
    polygon(ctx, '#213e34', [x - size * .55, y + 1], [x, y - size], [x + size * .46, y + 1])
    polygon(ctx, light, [x - size * .46, y - 1], [x, y - size], [x + size * .06, y])
    stroke(ctx, '#264b39', .8, [x - size * .22, y - size * .12], [x, y], [x + size * .24, y - size * .04])
  }

  function mountain(ctx, x, y, size) {
    polygon(ctx, '#625a50', [x - size, y], [x - size * .12, y - size * 1.52], [x + size * .91, y - 1], [x + size * .25, y + 3])
    polygon(ctx, '#a99583', [x - size * .93, y], [x - size * .12, y - size * 1.52], [x + size * .12, y - 3], [x - size * .17, y - size * .43])
    polygon(ctx, '#e1cbb0', [x - size * .42, y - size * .97], [x - size * .12, y - size * 1.52], [x + size * .25, y - size * .95],
      [x + size * .1, y - size * 1.02], [x + size * .04, y - size * .83], [x - size * .1, y - size * .97])
    stroke(ctx, '#544c46', 1.2, [x - size, y], [x - size * .12, y - size * 1.52], [x + size * .91, y - 1])
  }

  function terrainDetail(ctx, terrain, random) {
    switch (terrain) {
      case 'Meer':
      case 'Küste':
        for (let i = 0; i < 17; i++) {
          const x = random() * 84 - 49
          const y = random() * 90 - 45
          const width = 8 + random() * 21
          wave(ctx, x, y + 1, width, 3, '#173f535e', 1.5)
          wave(ctx, x, y, width, 3, '#accaab66', .75)
        }
        break
      case 'Wüste':
        for (let i = 0; i < 6; i++) {
          const x = random() * 35 - 30
          const y = random() * 56 - 26
          wave(ctx, x, y + 2, 27 + random() * 16, 11, '#8e624674', 3.2)
          wave(ctx, x - 1, y, 34, 11, '#f3cca37e', 1.1)
        }
        break
      case 'Gebirge':
        mountain(ctx, 10, -5, 23)
        mountain(ctx, -15, 11, 23)
        mountain(ctx, 16, 19, 16)
        break
      case 'Forst':
        for (const [x, y, size] of [[-13, -9, 15], [12, -9, 16], [-25, 4, 12], [25, 6, 12], [-6, 10, 19], [13, 16, 15], [-19, 21, 12]]) {
          tree(ctx, x, y, size, random() < .5 ? '#66805a' : '#9a9d68')
        }
        break
      case 'Salz':
        for (const [x, y, size] of [[-17, -10, 7], [12, -14, 8], [-12, 14, 9], [10, 10, 11], [24, 4, 5]]) {
          polygon(ctx, '#e7c7a8', [x - size, y], [x - size * .24, y - size * .7], [x + size * .64, y - size * .38], [x + size, y + 2], [x - 1, y + size * .5])
          polygon(ctx, '#a6826d', [x - size, y], [x - 1, y + size * .17], [x + size, y + 2], [x - 1, y + size * .5])
          stroke(ctx, '#f6dfbd9e', .8, [x - size, y], [x - 1, y + size * .17], [x + size * .64, y - size * .38])
        }
        break
      case 'Glas':
        for (const [x, y, size] of [[10, 1, 17], [-13, 10, 12], [22, 16, 8], [2, 19, 11]]) {
          polygon(ctx, '#b4c1bc', [x, y - size * 1.5], [x + size * .52, y - size * .26], [x + size * .25, y + size * .5], [x - size * .45, y + size * .3])
          polygon(ctx, '#5e8093', [x, y - size * 1.5], [x + size * .52, y - size * .26], [x + size * .25, y + size * .5], [x, y])
          stroke(ctx, '#d0d5c9', .85, [x - size * .42, y + size * .3], [x, y], [x + size * .52, y - size * .26])
        }
        break
      case 'Fluss':
      case 'Aue':
        for (let i = 0; i < 14; i++) {
          const x = random() * 70 - 35
          const y = random() * 74 - 36
          wave(ctx, x, y, 5 + random() * 9, 3, i % 2 ? '#f0d48b79' : '#344a3885', 1)
          if (i % 3 === 0) stroke(ctx, '#5a593891', .8, [x, y], [x - 3, y - 5], [x - 3, y - 8])
        }
        break
      default:
        for (let i = 0; i < 7; i++) {
          wave(ctx, random() * 55 - 33, random() * 55 - 28, 20, 7, '#89938a1a', 1.3)
        }
    }
  }

  function geom(grid) {
    const hex = grid.layout === 'odd-r'
    const stepX = hex ? hexWidth : squareSize
    const stepY = hex ? radius * 1.5 : squareSize
    const offsets = hex
      ? Array.from({length: 6}, (_, i) => {
        const angle = -Math.PI / 2 + i * Math.PI / 3
        return [radius * Math.cos(angle), radius * Math.sin(angle)]
      })
      : [[-squareSize / 2, -squareSize / 2], [squareSize / 2, -squareSize / 2],
        [squareSize / 2, squareSize / 2], [-squareSize / 2, squareSize / 2]]
    const cells = Array.from({length: grid.width * grid.height}, (_, index) => {
      const row = Math.floor(index / grid.width)
      const col = index % grid.width
      const x = (col + .5 + (hex && row % 2 ? .5 : 0)) * stepX
      const y = (hex ? radius : stepY / 2) + row * stepY
      const points = offsets.map(([dx, dy]) => [x + dx, y + dy])
      const neighbors = points.map(([ax, ay], i) => {
        const [bx, by] = points[(i + 1) % points.length]
        const neighborY = ay + by - y
        const adjacentRow = Math.round((neighborY - (hex ? radius : stepY / 2)) / stepY)
        const adjacentCol = Math.round((ax + bx - x) / stepX - .5 - (hex && adjacentRow % 2 ? .5 : 0))
        return adjacentCol >= 0 && adjacentCol < grid.width && adjacentRow >= 0 && adjacentRow < grid.height
          ? adjacentRow * grid.width + adjacentCol
          : -1
      })
      return {x, y, points, neighbors}
    })
    return {
      cells, stepX, stepY,
      width: stepX * (grid.width + (hex && grid.height > 1 ? .5 : 0)),
      height: stepY * (grid.height - 1) + (hex ? 2 * radius : squareSize),
    }
  }

  function paintTerrain(ctx, cell, kind, index) {
    const [light, dark, texture] = ground[kind] || fog
    const random = randomFor(index)
    ctx.save()
    path(ctx, cell.points)
    ctx.clip()
    ctx.translate(cell.x, cell.y)
    const gradient = ctx.createLinearGradient(-34, -42, 33, 39)
    gradient.addColorStop(0, light)
    gradient.addColorStop(.48, light)
    gradient.addColorStop(1, dark)
    ctx.fillStyle = gradient
    ctx.fillRect(-radius, -radius, 2 * radius, 2 * radius)
    ctx.globalAlpha = kind ? .18 : .08
    for (let i = 0; i < 115; i++) {
      const x = random() * 92 - 46
      const y = random() * 96 - 48
      ctx.fillStyle = i % 3 ? texture : '#191914'
      ctx.fillRect(x, y, .5 + random() * 3, .45 + random() * .9)
    }
    ctx.globalAlpha = 1
    terrainDetail(ctx, kind, random)
    ctx.restore()
    path(ctx, cell.points)
    ctx.strokeStyle = '#181e22a8'
    ctx.lineWidth = 1.2
    ctx.stroke()
  }

  function riverPath(ctx, start, end, twist) {
    const dx = end.x - start.x
    const dy = end.y - start.y
    ctx.beginPath()
    ctx.moveTo(start.x, start.y)
    ctx.bezierCurveTo(start.x + dx * .28 - dy * twist, start.y + dy * .28 + dx * twist,
      start.x + dx * .74 + dy * twist, start.y + dy * .74 - dx * twist, end.x, end.y)
    for (const [width, color] of [[15, '#3759519c'], [11, '#a7b394'], [8, '#467c89'], [2, '#8ebcbdad']]) {
      ctx.lineWidth = width
      ctx.strokeStyle = color
      ctx.stroke()
    }
  }

  function paintRivers(ctx, cells, tiles) {
    for (const [index, tile] of tiles) {
      const cell = cells[index]
      if (!cell || tile[1] !== 'Fluss') continue
      const riverNeighbors = cell.neighbors.filter(other => tiles.get(other)?.[1] === 'Fluss')
      const waterNeighbors = cell.neighbors.filter(other => ['Meer', 'Küste'].includes(tiles.get(other)?.[1]))
      if (riverNeighbors.length === 0 && waterNeighbors.length === 0) {
        riverPath(ctx, {x: cell.x - 26, y: cell.y - 18}, {x: cell.x + 27, y: cell.y + 21}, .27)
      }
      for (const other of riverNeighbors) {
        if (other > index) riverPath(ctx, cell, cells[other], index % 2 ? .16 : -.16)
      }
      for (const other of waterNeighbors.slice(0, 1)) {
        const water = cells[other]
        riverPath(ctx, cell, {x: cell.x * .35 + water.x * .65, y: cell.y * .35 + water.y * .65}, .13)
      }
    }
  }

  function owners(ctx, cell, realm, tiles, colors) {
    const color = colors[realm]
    if (!color) return
    path(ctx, cell.points)
    ctx.fillStyle = color
    ctx.globalAlpha = .12
    ctx.fill()
    ctx.globalAlpha = 1
    cell.points.forEach((start, i) => {
      if (tiles.get(cell.neighbors[i])?.[2] === realm) return
      const end = cell.points[(i + 1) % cell.points.length]
      const inset = ([x, y]) => [cell.x + (x - cell.x) * .945, cell.y + (y - cell.y) * .945]
      stroke(ctx, '#182023b3', 4.6, inset(start), inset(end))
      stroke(ctx, color, 2.4, inset(start), inset(end))
    })
  }

  function bake(view) {
    const {board, tileMap, data} = view
    const layer = document.createElement('canvas')
    layer.width = Math.ceil(board.width + 3)
    layer.height = Math.ceil(board.height + 3)
    const ctx = layer.getContext('2d')
    ctx.translate(1, 1)
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    board.cells.forEach((cell, index) => paintTerrain(ctx, cell, tileMap.get(index)?.[1], index))
    paintRivers(ctx, board.cells, tileMap)
    board.cells.forEach((cell, index) => {
      const realm = tileMap.get(index)?.[2]
      if (realm) owners(ctx, cell, realm, tileMap, data.colors)
    })
    return layer
  }

  function describe(view, index) {
    const terrain = view.tileMap.get(index)?.[1] || 'Unbekannt'
    const pieces = view.pieces.get(index) || []
    return ['Feld ' + index, terrain, ...pieces.map(piece =>
      [piece.name || piece.k, piece.c, piece.hp == null ? '' : piece.hp + ' LP'].filter(Boolean).join(' · ')
    )].join(' · ')
  }

  function paint(view) {
    const {canvas, ctx, data, board, pieces, layer} = view
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (!width || !height || !board) return
    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, width, height)
    ctx.translate(width / 2, height / 2)
    ctx.scale(view.scale, view.scale)
    ctx.translate(-view.centerX, -view.centerY)
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    ctx.drawImage(layer, -1, -1)
    const selected = board.cells[data.selected]
    if (selected) {
      path(ctx, selected.points)
      ctx.fillStyle = '#ffdb842b'
      ctx.fill()
      ctx.strokeStyle = '#362519'
      ctx.lineWidth = 6 / Math.sqrt(view.scale)
      ctx.stroke()
      ctx.strokeStyle = '#ffe0a2'
      ctx.lineWidth = 2.7 / Math.sqrt(view.scale)
      ctx.stroke()
    }
    ctx.font = 'bold 10px Georgia, serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    board.cells.forEach((cell, index) => {
      if (view.scale < .51 && index !== data.selected) return
      const y = cell.y + (data.grid.layout === 'odd-r' ? 31 : 29)
      ctx.lineWidth = 2.2
      ctx.strokeStyle = '#202321bc'
      ctx.strokeText(index, cell.x, y)
      ctx.fillStyle = index === data.selected ? '#ffe4aa' : '#e5d6b3be'
      ctx.fillText(index, cell.x, y)
    })
    for (const [index, occupants] of pieces) {
      const cell = board.cells[index]
      if (!cell) continue
      for (const [position, piece] of occupants.slice(0, 2).entries()) {
        const paired = occupants.length > 1
        const x = cell.x + (paired ? (position === 0 ? -15 : 15) : 0)
        const y = cell.y + (paired ? (position === 0 ? -7 : 6) : -2)
        const size = paired ? 38 : 54
        const color = data.colors[piece.c] || '#dfcda0'
        ctx.save()
        if (window.drawPiece) {
          window.drawPiece(ctx, piece, x, y, size, color)
        } else {
          ctx.fillStyle = '#262725'
          ctx.beginPath()
          ctx.arc(x, y, size * .31, 0, 2 * Math.PI)
          ctx.fill()
          ctx.font = 'bold 16px Georgia, serif'
          ctx.fillStyle = color
          ctx.fillText(piece.k?.[0] || '·', x, y)
        }
        ctx.restore()
      }
    }
  }

  function fit(view) {
    const {canvas, board} = view
    const margin = 28
    view.fitScale = Math.max(.05, Math.min(
      (canvas.clientWidth - margin) / board.width,
      (canvas.clientHeight - margin) / board.height
    ))
    view.scale = view.fitScale
    view.centerX = board.width / 2
    view.centerY = board.height / 2
  }

  function clampCenter(view) {
    const {board} = view
    view.centerX = Math.max(0, Math.min(board.width, view.centerX))
    view.centerY = Math.max(0, Math.min(board.height, view.centerY))
  }

  function zoom(view, amount, x = 0, y = 0) {
    const prev = view.scale
    const next = Math.max(view.fitScale * .75, Math.min(Math.max(2.4, view.fitScale * 5), prev * amount))
    view.scale = next
    view.centerX += x / prev - x / next
    view.centerY += y / prev - y / next
    clampCenter(view)
    view.label.textContent = Math.round(next / view.fitScale * 100) + ' %'
    paint(view)
  }

  function contains(points, x, y) {
    return points.every(([ax, ay], i) => {
      const [bx, by] = points[(i + 1) % points.length]
      return (bx - ax) * (y - ay) - (by - ay) * (x - ax) >= -.00001
    })
  }

  function cellAt(view, offsetX, offsetY) {
    const x = view.centerX + offsetX / view.scale
    const y = view.centerY + offsetY / view.scale
    return view.board.cells.findIndex(cell => contains(cell.points, x, y))
  }

  function canvasPoint(canvas, event) {
    const box = canvas.getBoundingClientRect()
    return {x: event.clientX - box.left - box.width / 2, y: event.clientY - box.top - box.height / 2}
  }

  function pointerSpan(points) {
    const [a, b] = Array.from(points.values())
    return {
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
      distance: Math.hypot(a.x - b.x, a.y - b.y),
    }
  }

  function makeView(container) {
    container.classList.add('atlas-host')
    const frame = document.createElement('div')
    frame.className = 'atlas-frame'
    const canvas = document.createElement('canvas')
    canvas.tabIndex = 0
    canvas.setAttribute('aria-label', 'Karte. Pfeiltasten zum Auswählen, Plus und Minus zum Zoomen, Pos1 für die Übersicht.')
    const controls = document.createElement('div')
    controls.className = 'atlas-controls'
    const label = document.createElement('output')
    label.setAttribute('aria-label', 'Vergrößerung')
    const readout = document.createElement('span')
    readout.className = 'atlas-readout'
    readout.setAttribute('aria-live', 'polite')
    const view = {canvas, frame, ctx: canvas.getContext('2d'), label, readout}
    const control = (text, title, action) => {
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = text
      button.title = title
      button.setAttribute('aria-label', title)
      button.addEventListener('click', action)
      controls.append(button)
    }
    control('−', 'Verkleinern', () => zoom(view, .8))
    control('+', 'Vergrößern', () => zoom(view, 1.25))
    control('⊞', 'Karte einpassen', () => {
      fit(view)
      label.textContent = '100 %'
      paint(view)
    })
    controls.append(label)
    frame.append(canvas, controls, readout)
    container.replaceChildren(frame)

    const pointers = new Map()
    let down
    let moved = false
    canvas.addEventListener('pointerdown', event => {
      if (event.button !== 0) return
      const point = canvasPoint(canvas, event)
      if (!pointers.size) {
        down = point
        moved = false
      } else {
        moved = true
      }
      pointers.set(event.pointerId, point)
      canvas.setPointerCapture(event.pointerId)
      canvas.classList.add('atlas-dragging')
    })
    canvas.addEventListener('pointermove', event => {
      const point = canvasPoint(canvas, event)
      const previous = pointers.get(event.pointerId)
      if (!previous) {
        const index = cellAt(view, point.x, point.y)
        canvas.title = index < 0 ? '' : describe(view, index)
        return
      }
      if (pointers.size === 2) {
        const oldSpan = pointerSpan(pointers)
        pointers.set(event.pointerId, point)
        const span = pointerSpan(pointers)
        view.centerX += (oldSpan.x - span.x) / view.scale
        view.centerY += (oldSpan.y - span.y) / view.scale
        if (oldSpan.distance > 0) zoom(view, span.distance / oldSpan.distance, span.x, span.y)
      } else if (pointers.size === 1) {
        const wasMoved = moved
        moved ||= Math.hypot(point.x - down.x, point.y - down.y) > 4
        if (moved) {
          const from = wasMoved ? previous : down
          view.centerX -= (point.x - from.x) / view.scale
          view.centerY -= (point.y - from.y) / view.scale
          clampCenter(view)
          paint(view)
        }
        pointers.set(event.pointerId, point)
      } else {
        pointers.set(event.pointerId, point)
      }
    })
    function endPointer(event) {
      if (!pointers.has(event.pointerId)) return
      pointers.delete(event.pointerId)
      if (pointers.size) return
      canvas.classList.remove('atlas-dragging')
      if (event.type !== 'pointerup' || moved) return
      const {x, y} = canvasPoint(canvas, event)
      const index = cellAt(view, x, y)
      if (index >= 0) view.data.onSelect(index)
    }
    canvas.addEventListener('pointerup', endPointer)
    canvas.addEventListener('pointercancel', endPointer)
    canvas.addEventListener('lostpointercapture', endPointer)
    canvas.addEventListener('wheel', event => {
      event.preventDefault()
      const {x, y} = canvasPoint(canvas, event)
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? canvas.clientHeight : 1
      zoom(view, Math.exp(-event.deltaY * unit * .0014), x, y)
    }, {passive: false})

    canvas.addEventListener('keydown', event => {
      if (event.key === '+' || event.key === '=') {
        event.preventDefault()
        zoom(view, 1.25)
      } else if (event.key === '-') {
        event.preventDefault()
        zoom(view, .8)
      } else if (event.key === 'Home') {
        event.preventDefault()
        fit(view)
        label.textContent = '100 %'
        paint(view)
      } else {
        const moves = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}
        const move = moves[event.key]
        if (!move && event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        const {grid, selected} = view.data
        const index = selected ?? 0
        const row = Math.floor(index / grid.width)
        const col = index % grid.width
        const nextRow = Math.min(grid.height - 1, Math.max(0, row + (move?.[1] || 0)))
        const nextCol = Math.min(grid.width - 1, Math.max(0, col + (move?.[0] || 0)))
        const next = nextRow * grid.width + nextCol
        const cell = view.board.cells[next]
        if (Math.abs(cell.x - view.centerX) * view.scale > canvas.clientWidth / 2 - 25 ||
            Math.abs(cell.y - view.centerY) * view.scale > canvas.clientHeight / 2 - 25) {
          view.centerX = cell.x
          view.centerY = cell.y
        }
        view.data.onSelect(next)
      }
    })

    view.observer = new ResizeObserver(() => {
      if (!view.board) return
      const prev = view.fitScale
      const zoomRatio = view.scale / prev
      const center = [view.centerX, view.centerY]
      fit(view)
      if (Number.isFinite(zoomRatio)) {
        view.scale *= zoomRatio
        if (view.interacted || view.focused || zoomRatio !== 1) [view.centerX, view.centerY] = center
      }
      label.textContent = Math.round(view.scale / view.fitScale * 100) + ' %'
      paint(view)
    })
    view.observer.observe(canvas)
    canvas.addEventListener('pointerdown', () => { view.interacted = true })
    return view
  }

  function style() {
    if (document.getElementById('atlas-style')) return
    const css = document.createElement('style')
    css.id = 'atlas-style'
    css.textContent = `
      #map.atlas-host, .atlas-host {display:block; min-width:0}
      .atlas-frame {position:relative; isolation:isolate; overflow:hidden; min-width:0; border-radius:12px;
        border:1px solid #9a80514d; background:radial-gradient(ellipse at 42% 34%,#343a34 0%,#242c2c 54%,#151d22 100%); box-shadow:inset 0 0 45px #1016197a}
      .atlas-frame canvas {display:block;width:100%;height:clamp(280px,63vh,695px);touch-action:none;cursor:grab}
      .atlas-frame canvas.atlas-dragging {cursor:grabbing}
      .atlas-frame canvas:focus-visible {outline:2px solid #e6bc76;outline-offset:-3px}
      .atlas-controls {position:absolute;bottom:10px;right:10px;display:flex;align-items:center;gap:4px;
        padding:4px 6px 4px 4px;border:1px solid #9a80516b;border-radius:8px;
        background:#1b2226ed;box-shadow:0 2px 6px #101619a8;color:#e8d1a5}
      .atlas-host .atlas-controls button,#map.atlas-host .atlas-controls button {width:27px;height:26px;
        min-width:27px;margin:0;padding:0;line-height:1;font-family:inherit;font-weight:600;
        font-size:17px;border:1px solid #9a805155;border-radius:5px;background:#393d36;color:#f6deb1;cursor:pointer}
      .atlas-host .atlas-controls button:hover,#map.atlas-host .atlas-controls button:hover {background:#595440}
      .atlas-host .atlas-controls button:focus-visible {outline:2px solid #e6bc76;outline-offset:1px}
      .atlas-controls output {font-size:11px;width:40px;text-align:right;font-variant-numeric:tabular-nums}
      .atlas-readout {position:absolute;width:1px;height:1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
    `
    document.head.append(css)
  }

  window.atlas = {
    draw(container, data) {
      style()
      let view = views.get(container)
      if (!view || view.frame.parentNode !== container) {
        if (view) view.observer.disconnect()
        view = makeView(container)
        views.set(container, view)
      }
      const {grid, colors = {}, tiles = [], pieces = []} = data
      const boardKey = [data.game, grid.width, grid.height, grid.layout].join('/')
      const mapKey = JSON.stringify([tiles, colors])
      const reset = boardKey !== view.boardKey
      view.data = {...data, colors}
      view.pieces = new Map()
      for (const piece of pieces) {
        if (!view.pieces.has(piece.p)) view.pieces.set(piece.p, [])
        view.pieces.get(piece.p).push(piece)
      }
      for (const occupants of view.pieces.values()) {
        occupants.sort((a, b) => Number(b.k === 'Stadt') - Number(a.k === 'Stadt'))
      }
      if (reset) {
        view.board = geom(grid)
        view.boardKey = boardKey
        fit(view)
        view.label.textContent = '100 %'
        view.interacted = false
        view.focused = false
      }
      if (reset || mapKey !== view.mapKey) {
        view.tileMap = new Map(tiles.map(tile => [tile[0], tile]))
        view.layer = bake(view)
        view.mapKey = mapKey
      }
      if (data.focus && view.board.cells[data.selected]) {
        const cell = view.board.cells[data.selected]
        view.centerX = cell.x
        view.centerY = cell.y
        view.focused = true
      }
      view.readout.textContent = data.selected == null ? 'Kein Feld ausgewählt' : describe(view, data.selected)
      paint(view)
    },
  }
})()
