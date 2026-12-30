import { createArrows, mark } from './arrows.js'
import { SQUARES, premoveTargets, preview } from './premoves.js'

export const names = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
export const pieceUrl = (color, type) => `/pieces/${color}${type}.png`

export function createBoard(board, play, cancelQueue) {
  const cells = new Map()
  const arrows = createArrows(board)
  const drawTool = document.getElementById('draw')
  let game, pieces, human, premoving, flipped, selected, drag, drawing, arrowStart
  let focus = 'e2'
  for (const square of SQUARES) {
    const cell = document.createElement('button')
    cell.dataset.square = square
    cell.tabIndex = -1
    cell.onfocus = () => {
      cells.get(focus).tabIndex = -1
      focus = square
      cell.tabIndex = 0
    }
    cell.onclick = e => {
      if (e.detail) return
      if (drawing) {
        if (arrowStart) {
          arrows.toggle(mark(arrowStart, square, e))
          arrowStart = null
        } else arrowStart = square
      } else {
        arrows.clear()
        activate(square)
      }
    }
    cells.set(square, cell)
  }

  function select(square) {
    selected = square
    for (const cell of cells.values()) {
      cell.classList.remove('selected', 'target', 'capture', 'hint')
      cell.removeAttribute('aria-pressed')
    }
    if (!square) return
    cells.get(square).classList.add('selected')
    cells.get(square).setAttribute('aria-pressed', 'true')
    if (premoving) {
      const type = pieces.get(square).type
      for (const to of premoveTargets(square, type, human, game.rights)) {
        cells.get(to).classList.add(pieces.has(to) ? 'capture' : 'target')
      }
      return
    }
    for (const move of game.legal) {
      if (move.from !== square) continue
      cells.get(move.to).classList.add(move.captured ? 'capture' : 'target')
    }
  }

  function activate(square, dropped = false) {
    if (!human) return
    if (square && cells.get(square).matches('.target, .capture')) {
      const from = selected
      select()
      play(from, square, dropped, pieces.get(from).type)
    } else {
      const own = square && pieces.get(square)?.color === human
      select(own && selected !== square ? square : null)
      if (square && !own) cancelQueue()
    }
  }

  function setDrawing(on) {
    drawing = on
    arrowStart = null
    drawTool.setAttribute('aria-pressed', on)
    board.classList.toggle('drawing', on)
    select()
  }
  drawTool.onclick = () => setDrawing(!drawing)
  function clear() {
    cancelDrag()
    setDrawing(false)
    arrows.clear()
  }
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !document.querySelector('dialog[open]')) {
      clear()
      cancelQueue()
    }
  })
  board.onkeydown = e => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -8, ArrowDown: 8 }[e.key]
    if (!step) return
    e.preventDefault()
    const index = SQUARES.indexOf(focus)
    const next = index + (flipped ? -step : step)
    if (Math.abs(step) === 1 && (index >> 3) !== (next >> 3)) return
    cells.get(SQUARES[next])?.focus({ preventScroll: true })
  }

  const squareAt = e => document.elementFromPoint(e.clientX, e.clientY)?.closest('#board button')?.dataset.square
  board.oncontextmenu = e => e.preventDefault()
  board.onpointerdown = e => {
    if (![0, 2].includes(e.button) || !e.isPrimary || drag) return
    const cell = e.target.closest('button')
    if (!cell) return
    const square = cell.dataset.square
    if (e.button === 2 || drawing) {
      drag = { id: e.pointerId, square, arrow: true, right: !!e.button }
      board.setPointerCapture(e.pointerId)
      return
    }
    arrows.clear()
    if (!human) return
    const img = cell.matches('.own:not(.capture)') && cell.querySelector('img:not(.vanishing)')
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, square, img, deselect: selected === square }
    if (img) select(square)
    board.setPointerCapture(e.pointerId)
  }
  board.onpointermove = e => {
    if (drag?.id !== e.pointerId) return
    if (drag.arrow) {
      const end = squareAt(e)
      arrows.paint(end && mark(drag.square, end, e))
      return
    }
    if (!drag.img) return
    const x = e.clientX - drag.x, y = e.clientY - drag.y
    if (!drag.moved && Math.hypot(x, y) < 5) return
    drag.moved = true
    drag.img.style.transform = `translate(${x}px,${y}px) scale(1.1)`
    drag.img.classList.add('dragging')
    board.querySelector('.over')?.classList.remove('over')
    cells.get(squareAt(e))?.classList.add('over')
  }
  function cancelDrag() {
    if (drag?.arrow) arrows.paint()
    if (drag?.img) {
      drag.img.style.transform = ''
      drag.img.classList.remove('dragging')
    }
    board.querySelector('.over')?.classList.remove('over')
    drag = null
  }
  board.onpointercancel = board.onlostpointercapture = cancelDrag
  board.onpointerup = e => {
    if (drag?.id !== e.pointerId) return
    const { img, moved, deselect, square, arrow, right } = drag
    const end = squareAt(e)
    cancelDrag()
    if (arrow) {
      if (right && square === end) {
        select()
        if (cancelQueue()) return
      }
      if (end) arrows.toggle(mark(square, end, e))
    } else if (moved) {
      if (end !== square) activate(end, true)
    } else if (!img) activate(end)
    else if (deselect) select()
  }

  function draw(position, blackBottom, player, last, motion, queue) {
    game = position
    pieces = preview(game, queue)
    human = player
    premoving = human && human !== game.turn
    const keep = human && motion && motion.color !== human && selected && pieces.get(selected)?.color === human
    if (!keep) {
      cancelDrag()
      select()
    }
    const planned = new Set(queue.flatMap(m => [m.from, m.to]))
    const animate = !matchMedia('(prefers-reduced-motion: reduce)').matches
    if (flipped !== blackBottom) {
      if (animate && flipped !== undefined) board.animate([{ opacity: .45 }, { opacity: 1 }], 240)
      flipped = blackBottom
      const order = flipped ? SQUARES.slice().reverse() : SQUARES
      order.forEach((square, i) => {
        const cell = cells.get(square)
        cell.dataset.rank = i % 8 ? '' : square[1]
        cell.dataset.file = i < 56 ? '' : square[0]
        board.append(cell)
      })
    }
    arrows.draw(flipped, queue)
    const checked = game.check
    for (const [square, cell] of cells) {
      const piece = pieces.get(square)
      const danger = checked && piece?.type === 'k' && piece.color === game.turn
      cell.className = [
        last && [last.from, last.to].includes(square) ? 'last' : '',
        danger ? 'check' : '',
        human && piece?.color === human ? 'own' : '',
        planned.has(square) ? 'planned' : '',
      ].join(' ')
      const description = piece ? `${piece.color === 'w' ? 'White' : 'Black'} ${names[piece.type]}` : 'empty'
      cell.setAttribute('aria-label', square + ', ' + description + (danger ? ', check' : ''))
      const old = cell.querySelector('img:not(.vanishing)')
      const url = piece && pieceUrl(piece.color, piece.type)
      if (old?.getAttribute('src') === url) continue
      if (old && animate && motion?.captured && (motion.to === square || motion.enPassant && square === motion.to[0] + motion.from[1])) {
        const captured = old.cloneNode()
        captured.className = 'vanishing'
        cell.append(captured)
        captured.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(.35)' }],
          { duration: 180, easing: 'steps(6)' }).onfinish = () => captured.remove()
      }
      old?.remove()
      if (!piece) continue
      const img = new Image()
      img.src = url
      img.alt = ''
      img.draggable = false
      cell.append(img)
      if (!animate || !motion) continue
      let from = motion.to === square && (!motion.color || piece.color === motion.color) && motion.from
      if (motion.castle && piece.type === 'r' && piece.color === motion.color) {
        from = (square[0] === 'f' ? 'h' : 'a') + square[1]
      }
      if (!from) continue
      const origin = cells.get(from)
      const x = origin.offsetLeft - cell.offsetLeft, y = origin.offsetTop - cell.offsetTop
      img.animate([
        { transform: `translate(${x}px,${y}px)`, zIndex: 4 },
        { transform: 'translate(0,0)', zIndex: 4 },
      ], { duration: 210, easing: 'steps(12, end)' })
    }
    if (keep) select(selected)
    cells.get(focus).tabIndex = 0
  }

  function hint({from, to}) {
    if (drag) return
    select(from)
    cells.get(to).classList.add('hint')
  }

  function clearMarks() {
    arrowStart = null
    arrows.clear()
  }

  return { draw, hint, clear, clearMarks }
}
