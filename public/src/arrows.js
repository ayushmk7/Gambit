import { SQUARES } from './premoves.js'

export function mark(from, to, event) {
  const color = event.shiftKey ? '#39d777' : event.altKey ? '#439aff' :
    event.ctrlKey || event.metaKey || from === to ? '#f34852' : '#ffab25'
  return { from, to, color }
}

export function createArrows(board) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 384
  canvas.setAttribute('aria-hidden', 'true')
  const ctx = canvas.getContext('2d')
  const marks = new Map()
  let flipped, queue = []

  function point(square) {
    const i = SQUARES.indexOf(square)
    const index = flipped ? 63 - i : i
    return [index % 8 * 48 + 24, Math.floor(index / 8) * 48 + 24]
  }

  function arrow({ from, to, color = '#ff4870' }) {
    let [x, y] = point(from)
    const [u, v] = point(to)
    ctx.fillStyle = color
    if (from === to) {
      ctx.globalAlpha = .58
      ctx.fillRect(x - 24, y - 24, 48, 48)
      return
    }
    ctx.globalAlpha = .88
    ctx.strokeStyle = color
    ctx.lineWidth = 7
    ctx.beginPath()
    ctx.moveTo(x, y)
    // A knight travels the long leg first.
    if (Math.abs((u - x) * (v - y)) === 2 * 48 ** 2) {
      if (Math.abs(u - x) === 96) x = u
      else y = v
      ctx.lineTo(x, y)
    }
    const len = Math.hypot(u - x, v - y)
    const dx = (u - x) / len, dy = (v - y) / len
    const a = u - 16 * dx, b = v - 16 * dy
    ctx.lineTo(a, b)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(u, v)
    ctx.lineTo(a + 10 * dy, b - 10 * dx)
    ctx.lineTo(a - 10 * dy, b + 10 * dx)
    ctx.fill()
  }

  function paint(draft) {
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    marks.forEach(arrow)
    queue.forEach(arrow)
    if (draft) arrow(draft)
  }

  function toggle(m) {
    const key = m.from + m.to
    if (marks.get(key)?.color === m.color) marks.delete(key)
    else marks.set(key, m)
    paint()
  }

  function draw(blackBottom, premoves) {
    flipped = blackBottom
    queue = premoves
    // Keep the overlay after all 64 squares so grid parity survives a flip.
    if (board.lastChild !== canvas) board.append(canvas)
    paint()
  }

  return { draw, paint, toggle, clear() { marks.clear(); paint() } }
}
