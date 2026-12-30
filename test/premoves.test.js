import test from 'node:test'
import assert from 'node:assert/strict'
import { premoveTargets, preview } from '../public/src/premoves.js'

test('preview chains the same piece without changing the live position', () => {
  const game = { turn: 'b', pieces: { g1: { type: 'n', color: 'w' } } }
  const queue = [
    { from: 'g1', to: 'f3', piece: 'n' },
    { from: 'f3', to: 'g5', piece: 'n' },
  ]
  assert.equal(preview(game, queue).get('g5').type, 'n')
  assert.equal(game.pieces.g1.type, 'n')
})

test('a pawn can anticipate en passant and preview a promotion', () => {
  assert.ok(premoveTargets('e5', 'p', 'w').includes('f6'))
  const game = { turn: 'b', pieces: { a7: { type: 'p', color: 'w' } } }
  const queue = [{ from: 'a7', to: 'a8', piece: 'p', promotion: 'q' }]
  assert.equal(preview(game, queue).get('a8').type, 'q')
})

test('black castling previews the rook and respects lost rights', () => {
  const game = { turn: 'w', pieces: { e8: { type: 'k', color: 'b' }, h8: { type: 'r', color: 'b' } } }
  const targets = premoveTargets('e8', 'k', 'b', { k: true, q: false })
  assert.ok(targets.includes('g8'))
  assert.ok(!targets.includes('c8'))
  const plan = preview(game, [{ from: 'e8', to: 'g8', piece: 'k' }])
  assert.equal(plan.get('f8').type, 'r')
  assert.ok(!plan.has('h8'))
})

test('a same-type capture never previews a move for the opposing piece', () => {
  const game = { turn: 'b', pieces: { a8: { type: 'r', color: 'b' } } }
  const plan = preview(game, [{ from: 'a8', to: 'a7', piece: 'r' }])
  assert.equal(plan.get('a8').color, 'b')
  assert.ok(!plan.has('a7'))
})
