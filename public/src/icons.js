const icons = 'play history sound mute settings clock list copy down first prev next last hint undo flip flag plus close'.split(' ')

export function icon(name) {
  return `<i class="pixel" aria-hidden="true" style="--column:${icons.indexOf(name)}"></i>`
}
for (const el of document.querySelectorAll('[data-icon]')) {
  el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon))
}
