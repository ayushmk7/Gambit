import { createBoard, names, pieceUrl } from './board.js'
import { icon } from './icons.js'

const $ = id => document.getElementById(id)
const dialog = document.querySelector('dialog')
const themes = document.querySelectorAll('.themes button')
const queue = []
const board = createBoard($('board'), humanMove, cancelQueue)
const prefs = { theme: 'space', sound: true, coordinates: true, legal: true, premoves: true, delay: 1500 }
let live, archive = [], review, cursor, flipped, pending, timer, toastTimer, audio
let started = performance.now()
const current = () => review || live
const latest = () => cursor === current().moves.length
const playing = () => !review && latest() && !live.result
const canPlay = () => playing() && live.game.turn === live.human

function resetPlans() {
  queue.length = 0
  board.clear()
}
function cancelQueue() {
  if (!queue.length) return false
  queue.length = 0
  render()
  $('announce').textContent = 'Premoves cancelled'
  return true
}

function toast(message) {
  clearTimeout(toastTimer)
  $('toast').textContent = message
  toastTimer = setTimeout(() => $('toast').textContent = '', 2600)
}

function modal(title, content) {
  $('heading').textContent = title
  $('content').innerHTML = content
  if (!dialog.open) dialog.showModal()
}
dialog.querySelector('button').onclick = () => dialog.close()
dialog.onclick = event => {
  if (event.target !== dialog) return
  const { left, right, top, bottom } = dialog.getBoundingClientRect()
  if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) dialog.close()
}

function sound(frequency) {
  if (!prefs.sound || !window.AudioContext) return
  audio ??= new AudioContext()
  const note = audio.createOscillator(), gain = audio.createGain()
  note.type = 'square'
  note.frequency.value = frequency
  gain.gain.value = .038
  gain.gain.exponentialRampToValueAtTime(.0001, audio.currentTime + .16)
  note.connect(gain).connect(audio.destination)
  note.start()
  note.stop(audio.currentTime + .17)
}

const portraits = {
  forest: { title: 'Finn the Fox', opponent: 'Fox in a green scarf', player: 'Forest explorer' },
  space: { title: 'Robo Finn', opponent: 'Robot with glowing blue eyes', player: 'Astronaut in a gold visor' },
  sea: { title: 'Inky Finn', opponent: 'Octopus wearing a starfish', player: 'Diver in a brass helmet' },
  aviation: { title: 'Captain Finn', opponent: 'Eagle in a captain’s uniform', player: 'Tabby pilot in flight goggles' },
}

function setPortrait(img) {
  const character = img.dataset.character
  img.src = `/themes/${prefs.theme}/${character}.png`
  img.alt = portraits[prefs.theme][character]
}

function applyTheme(theme) {
  prefs.theme = theme
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(document.querySelector('header')).backgroundColor
  for (const button of themes) button.setAttribute('aria-pressed', theme === button.id)
  document.querySelector('.opponent h1').textContent = portraits[theme].title
  document.querySelectorAll('[data-character]').forEach(setPortrait)
}
for (const button of themes) button.onclick = () => {
  applyTheme(button.id)
  save()
}

function applySettings() {
  $('sound').innerHTML = icon(prefs.sound ? 'sound' : 'mute')
  const label = prefs.sound ? 'Mute sounds' : 'Enable sounds'
  $('sound').title = label
  $('sound').setAttribute('aria-label', label)
  $('board').classList.toggle('no-coords', !prefs.coordinates)
  $('board').classList.toggle('no-legal', !prefs.legal)
}
$('sound').onclick = () => {
  prefs.sound = !prefs.sound
  applySettings()
  sound(660)
  save()
}
$('settings').onclick = () => {
  modal('Settings', Object.entries({sound: 'Sound effects', coordinates: 'Board coordinates', legal: 'Show legal moves', premoves: 'Allow premoves'})
    .map(([key, text]) => `<label class="option">${text}<input type="checkbox" name="${key}" ${prefs[key] ? 'checked' : ''}></label>`).join('') + `
    <label class="option">Bot delay<select id="delay">
      <option value="680">Fast</option><option value="1500">1.5 sec</option>
      <option value="3000">3 sec</option><option value="5000">5 sec</option>
    </select></label>
    <p>Move during Finn’s turn to queue premoves. Right-click or press Escape to cancel.</p>
    <p>Right-drag for arrows or use Draw. Shift gives green, Alt blue and Ctrl red. Tap a square in Draw to mark it.</p>`)
  $('delay').value = prefs.delay
  $('delay').onchange = () => {
    prefs.delay = Number($('delay').value)
    save()
    if (playing() && !canPlay()) search()
  }
  for (const input of dialog.querySelectorAll('input')) input.onchange = () => {
    prefs[input.name] = input.checked
    if (input.name === 'premoves') {
      queue.length = 0
      render()
    }
    applySettings()
    save()
  }
}

async function request(action, data, signal) {
  try {
    const response = await fetch('/api/' + action, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data), signal,
    })
    if (!response.ok) throw new Error('Could not process this game')
    const reply = await response.json()
    if (!signal?.aborted) return reply
  } catch {
    if (signal?.aborted) return
    const message = 'Could not load this position. Check the Python server and retry.'
    if (dialog.open) modal('Game unavailable', `<p>${message}</p>`)
    else toast(message)
  }
}

async function restore({ human = 'w', level = 'medium', time = { w: 0, b: 0 }, sans = [], result, date } = {}) {
  const state = await request('game', { human, sans })
  if (state) return { ...state, human, level, time, result: result || state.result, date }
}

function snapshot() {
  const { moves, human, level, time, result, date } = live
  return { sans: moves.map(m => m.san), human, level, time, result, date }
}
function save() {
  try {
    localStorage.setItem('gambit-v1', JSON.stringify({ live: snapshot(), archive, prefs }))
  } catch {
    toast('Local saves unavailable')
  }
}

function tick() {
  const now = performance.now()
  if (live.moves.length && !live.result && !document.hidden && !review && latest()) {
    live.time[live.game.turn] += now - started
  }
  started = now
  for (const el of document.querySelectorAll('[data-clock]')) {
    const t = Math.floor(current().time[el.dataset.clock] / 1000)
    el.textContent = `${String(Math.floor(t / 60)).padStart(2,'0')}:${String(t % 60).padStart(2,'0')}`
  }
}

function player(id, color, position) {
  const game = current()
  const human = color === game.human
  const active = !game.result && !review && latest() && color === position.turn
  const label = active ? position.check ? 'Check!' : human ? 'Your turn' : 'Thinking...' : ''
  const captured = game.moves.slice(0, cursor).filter(m => m.color === color && m.captured)
    .map(m => `<img alt="Captured ${names[m.captured]}" src="${pieceUrl(color === 'w' ? 'b' : 'w', m.captured)}">`).join('')
  $(id).innerHTML = `
    <img class="avatar" data-character="${human ? 'player' : 'opponent'}" alt="">
    <span class="name">${human ? 'You' : 'Finn'} </span>
    ${human ? '' : '<span class="bot">BOT</span>'}
    ${label ? `<span class="turn">${label}</span>` : ''}
    ${human && queue.length ? `<button id="cancel-queue" aria-label="Cancel ${queue.length} queued premoves">Premove${queue.length > 1 ? 's ' + queue.length : ''} ${icon('close')}</button>` : ''}
    <span class="captured">${captured}</span>
    <span class="clock">${icon('clock')}<span data-clock="${color}"></span></span>`
  setPortrait($(id).querySelector('.avatar'))
}

function render(motion) {
  const { moves, game, level, result } = current()
  const last = moves[cursor - 1]
  const position = latest() ? game : last?.after || current().initial
  const playerColor = playing() && (game.turn === live.human || prefs.premoves) ? live.human : null
  board.draw(position, flipped, playerColor, last, motion, queue)
  player('top', flipped ? 'w' : 'b', position)
  player('bottom', flipped ? 'b' : 'w', position)
  if (queue.length) $('cancel-queue').onclick = cancelQueue
  tick()
  $('empty').querySelector('span').textContent = live.human === 'w' ? 'Make your first move to begin.' : 'Finn is choosing an opening.'
  $('level').value = level
  $('level').disabled = !!review || !!result
  $('first').disabled = $('prev').disabled = !cursor
  $('last').disabled = $('next').disabled = latest()
  $('hint').disabled = !canPlay()
  $('undo').disabled = !!review || !latest() || !!result || !moves.some(m => m.color === live.human)
  $('resign').disabled = !!review || !latest() || !!result || moves.length === 0
  $('copy').disabled = !moves.length
  $('empty').hidden = moves.length > 0
  const panel = $('notation')
  panel.hidden = !moves.length
  const buttons = moves.map(({ san }, i) =>
    `<button data-ply="${i + 1}" class="${cursor === i + 1 ? 'chosen' : ''}">${san}</button>`)
  panel.innerHTML = Array.from({ length: Math.ceil(buttons.length / 2) }, (_, i) =>
    `<div><span>${i + 1}.</span>${buttons[2 * i]}${buttons[2 * i + 1] || ''}</div>`).join('')
  const chosen = panel.querySelector('.chosen')
  if (!chosen) panel.scrollTop = 0
  else if (chosen.offsetTop < panel.scrollTop || chosen.offsetTop + chosen.offsetHeight > panel.scrollTop + panel.clientHeight)
    panel.scrollTop = chosen.offsetTop - (panel.clientHeight - chosen.offsetHeight) / 2
  $('resume').hidden = !review
  $('play').classList.toggle('active', !review)
  $('history').classList.toggle('active', !!review)
  for (const id of ['play','history']) $(id).setAttribute('aria-current', $(id).classList.contains('active') ? 'page' : 'false')
  const status = !latest() || review ? `Review · ${cursor}/${moves.length}` : result || ''
  $('status').textContent = status
  $('announce').textContent = [last?.san, status || (canPlay() ? 'Your turn' : 'Finn is thinking'), position.check && 'Check', ...queue.map(m => 'Queued ' + m.from + ' to ' + m.to)].filter(Boolean).join('. ')
}

function cancelPending() {
  pending?.abort()
  clearTimeout(timer)
  pending = null
  $('hint').removeAttribute('aria-busy')
}

// Ignore old responses after undo, replay, or starting another game.
async function query(action, data) {
  cancelPending()
  pending = new AbortController()
  const { signal } = pending
  const reply = await request(action, data, signal)
  if (!signal.aborted) {
    pending = null
    return reply
  }
}

async function search(hint = false) {
  if (!playing() || canPlay() !== hint) return cancelPending()
  const start = performance.now()
  const reply = query('search', { sans: snapshot().sans, level: hint ? 'hard' : live.level })
  if (hint) $('hint').setAttribute('aria-busy', 'true')
  const data = await reply
  if (hint) $('hint').removeAttribute('aria-busy')
  if (!data) return
  if (hint) {
    board.hint(data)
    toast(`Try ${data.from} → ${data.to}`)
  } else {
    timer = setTimeout(() => move(data), Math.max(0, prefs.delay - (performance.now() - start)))
  }
}

function finish(result, motion) {
  cancelPending()
  resetPlans()
  live.result = result
  live.date = Date.now()
  archive.unshift(snapshot())
  archive.length = Math.min(30, archive.length)
  cursor = live.moves.length
  render(motion)
  save()
  modal(result, '<button class="primary" id="again">Play again</button><button id="review">Review game</button>')
  $('again').onclick = startDialog
  $('review').onclick = () => dialog.close()
}
async function move(input, dropped = false) {
  tick()
  const premove = queue[0]
  const state = await query('game', { human: live.human, sans: snapshot().sans, move: input, premove })
  if (!state) return
  const played = state.moves[cursor]
  if (premove) {
    if (state.moves.length === cursor + 2) queue.shift()
    else {
      queue.length = 0
      if (!state.result) toast('Premove no longer legal')
    }
  }
  Object.assign(live, state)
  cursor = live.moves.length
  const last = live.moves.at(-1)
  sound(live.game.check ? 780 : last.captured ? 180 : last.color === live.human ? 480 : 360)
  board.clearMarks()
  const motion = dropped ? null : played
  if (state.result) return finish(state.result, motion)
  render(motion)
  save()
  search()
}

function humanMove(from, to, dropped, piece) {
  if (!playing()) return
  if (!canPlay()) {
    if (!prefs.premoves) return
    const promotion = piece === 'p' && '18'.includes(to[1]) ? 'q' : undefined
    queue.push({ from, to, piece, promotion })
    render()
    return
  }
  cancelPending()
  if (piece !== 'p' || !'18'.includes(to[1])) return move({ from, to }, dropped)
  modal('Promote pawn', '<div class="promote">' + ['q','r','b','n'].map(t =>
    `<button data-piece="${t}"><img src="${pieceUrl(live.human, t)}" alt="${names[t]}"></button>`).join('') + '</div>')
  for (const b of dialog.querySelectorAll('[data-piece]')) b.onclick = () => {
    dialog.close()
    move({from, to, promotion: b.dataset.piece})
  }
}

function show(record) {
  resetPlans()
  review = record
  cursor = current().moves.length
  flipped = current().human === 'b'
  render()
  search()
}
function startDialog() {
  modal('New game', `
    <label class="option">Play as<select id="side"><option value="w">White</option><option value="b">Black</option><option value="any">Random</option></select></label>
    <label class="option">Difficulty<select id="strength">${$('level').innerHTML}</select></label>
    ${live.moves.length && !live.result ? '<p>This will replace your current game.</p>' : ''}
    <button class="primary" id="start">Start game</button>`)
  $('side').value = live.human
  $('strength').value = live.level
  $('start').onclick = async () => {
    const side = $('side').value
    const human = side === 'any' ? Math.random() < .5 ? 'w' : 'b' : side
    const next = await restore({ human, level: $('strength').value })
    if (!next) return
    live = next
    dialog.close()
    show()
    save()
  }
}
$('new').onclick = startDialog
$('resume').onclick = () => show()
$('play').onclick = () => { if (review || !latest()) show(); else $('board').querySelector('[tabindex="0"]').focus() }
$('history').onclick = () => {
  modal('Game history', archive.length ? archive.map(({ date, sans }, i) =>
    `<button class="game" data-index="${i}">${new Date(date).toLocaleDateString()} · ${Math.ceil(sans.length / 2)} moves<br><span></span></button>`).join('')
    : '<p>Completed games will appear here.</p>')
  for (const b of dialog.querySelectorAll('[data-index]')) {
    const entry = archive[b.dataset.index]
    b.querySelector('span').textContent = entry.result
    b.onclick = async () => {
      const game = await restore(entry)
      if (!game) return
      dialog.close()
      show(game)
    }
  }
}
$('level').onchange = () => {
  live.level = $('level').value
  save()
  search()
}
$('resign').onclick = () => {
  modal('Resign game?', '<p>Finn will win this game.</p><button class="primary" id="give-up">Resign</button><button id="cancel">Keep playing</button>')
  $('give-up').onclick = () => finish('Finn wins by resignation')
  $('cancel').onclick = () => dialog.close()
}
$('hint').onclick = () => search(true)
$('flip').onclick = () => { flipped = !flipped; render() }
$('undo').onclick = async () => {
  resetPlans()
  const end = live.moves.findLastIndex(m => m.color === live.human)
  const state = await query('game', { human: live.human, sans: snapshot().sans.slice(0, end) })
  if (!state) return
  Object.assign(live, state)
  cursor = live.moves.length
  render()
  save()
  sound(285)
}
function go(ply) {
  resetPlans()
  const step = ply - cursor
  const m = current().moves[Math.max(cursor, ply) - 1]
  cursor = ply
  render(step === 1 ? m : step === -1 ? { from: m.to, to: m.from } : null)
  search()
}
$('notation').onclick = e => { if (e.target.dataset.ply) go(Number(e.target.dataset.ply)) }
$('first').onclick = () => go(0)
$('prev').onclick = () => go(cursor - 1)
$('next').onclick = () => go(cursor + 1)
$('last').onclick = () => go(current().moves.length)
$('copy').onclick = async () => {
  const { moves, human, result } = current()
  const pgn = await request('pgn', {
    sans: moves.map(m => m.san), human, resigned: result === 'Finn wins by resignation',
  })
  if (!pgn) return
  try {
    await navigator.clipboard.writeText(pgn)
    toast('Game copied as PGN')
  } catch {
    modal('Copy PGN', '<textarea readonly aria-label="Game PGN"></textarea>')
    const field = dialog.querySelector('textarea')
    field.value = pgn
    field.select()
  }
}

try {
  const saved = JSON.parse(localStorage.getItem('gambit-v1'))
  live = await restore(saved?.live)
  archive = saved?.archive || []
  Object.assign(prefs, saved?.prefs)
} catch {
  live = await restore()
  toast('Could not load the saved game')
}
// Old Midnight saves and any retired themes use the black star field.
applyTheme([...themes].some(button => button.id === prefs.theme) ? prefs.theme : 'space')
applySettings()
if (live) {
  show()
  setInterval(tick, 500)
  document.addEventListener('visibilitychange', () => { started = performance.now(); save() })
} else {
  modal('Game unavailable', '<p>Your saved game is unchanged. Check the Python server and reload.</p>')
}
