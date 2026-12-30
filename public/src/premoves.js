export const SQUARES = Array.from('87654321', rank =>
  Array.from('abcdefgh', file => file + rank)).flat()

// The opponent can move a blocker or offer a capture. Only test geometry here.
export function premoveTargets(from, piece, color, rights) {
  const back = color === 'w' ? '1' : '8'
  return SQUARES.filter(to => {
    if (from === to) return false
    const x = Math.abs(to.charCodeAt(0) - from.charCodeAt(0))
    const forward = (to[1] - from[1]) * (color === 'w' ? 1 : -1)
    const y = Math.abs(forward)
    switch (piece) {
      case 'p': return forward === 1 && x <= 1 ||
        forward === 2 && !x && from[1] === (color === 'w' ? '2' : '7')
      case 'n': return x * y === 2
      case 'b': return x === y
      case 'r': return !x || !y
      case 'q': return !x || !y || x === y
      case 'k': return Math.max(x, y) === 1 || from === 'e' + back &&
        (rights.k && to === 'g' + back || rights.q && to === 'c' + back)
    }
  })
}

// A preview never changes the game used for search, PGN, or repetition.
export function preview(game, queue) {
  const pieces = new Map(Object.entries(game.pieces))
  for (const { from, to, piece, promotion } of queue) {
    const moving = pieces.get(from)
    if (moving?.type !== piece || moving.color === game.turn) break
    pieces.delete(from)
    pieces.set(to, { color: moving.color, type: promotion || piece })
    if (piece === 'k' && Math.abs(from.charCodeAt(0) - to.charCodeAt(0)) === 2) {
      const kingSide = to[0] === 'g'
      const corner = (kingSide ? 'h' : 'a') + from[1]
      const rook = pieces.get(corner)
      if (rook?.type === 'r' && rook.color === moving.color) {
        pieces.delete(corner)
        pieces.set((kingSide ? 'f' : 'd') + from[1], rook)
      }
    }
  }
  return pieces
}
