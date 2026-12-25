import type { Frame } from './art.ts'
import type { Key } from './i18n.ts'
import { planReplacement, type Project } from './project.ts'
import { paint } from './render.ts'
import { $ } from './view.ts'

interface ReplaceOptions {
  project(): Project
  ink(): number
  t(key: Key, args?: Record<string, string | number>): string
  beforeOpen(): void
  apply(frames: Frame[]): void
}

// Palette colors are editable, so choose readable numbers for custom colors too.
function indexText(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255
    return v < 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return r * 0.2126 + g * 0.7152 + b * 0.0722 > 0.179 ? 'black' : 'white'
}

export function attachReplace({ project, ink, t, beforeOpen, apply }: ReplaceOptions) {
  const dialog = $<HTMLDialogElement>('replaceDialog')
  const current = $<HTMLInputElement>('replaceCurrent')
  const confirm = $<HTMLButtonElement>('replaceApply')
  const swatches = Array.from(dialog.querySelectorAll<HTMLInputElement>('.index-choices input'))
  let plan: ReturnType<typeof planReplacement>
  let frame: number

  function preview() {
    const p = project()
    $('replacePreviewFrame').textContent = t('frame', { n: frame + 1 })
    $('replaceBrowse').hidden = plan.affected.length < 2
    paint($<HTMLCanvasElement>('replaceBefore'), [p.frames[frame]], p.colors)
    paint($<HTMLCanvasElement>('replaceAfter'), [(plan.frames ?? p.frames)[frame]], p.colors)
  }
  function browse(step: number) {
    const { affected } = plan
    if (affected.length < 2) return
    frame = affected[(affected.indexOf(frame) + step + affected.length) % affected.length]
    preview()
  }
  $('replacePrevious').onclick = () => browse(-1)
  $('replaceNext').onclick = () => browse(1)

  function selection(name: string) {
    const index = Number($(name).querySelector<HTMLInputElement>('input:checked')?.value)
    const color = project().colors[index - 1]
    $(name + 'Value').textContent = color ? index + ' · ' + color.toUpperCase() : '—'
    return index
  }
  function update() {
    const p = project()
    const source = selection('replaceSource')
    const target = selection('replaceTarget') || null
    plan = planReplacement(p, source, target, current.checked ? 'current' : 'all')
    if (!plan.affected.includes(frame)) frame = plan.affected[0] ?? p.current
    preview()
    $('replaceMatches').textContent = t('replaceMatches', { n: plan.matches })
    $('replaceAffected').textContent = t('replaceAffected', { n: plan.affected.length })
    let message: Key = 'replaceSafe'
    if (!plan.matches) message = 'replaceNone'
    else if (target === null) message = 'replacePick'
    else if (source === target) message = 'replaceSame'
    else if (p.colors[source - 1].toLowerCase() === p.colors[target - 1].toLowerCase())
      message = 'replaceIdentical'
    $('replaceHint').textContent = t(message)
    confirm.disabled = !plan.frames
  }
  function refresh() {
    const { colors } = project()
    for (const radio of swatches) {
      const n = Number(radio.value)
      const hex = colors[n - 1].toUpperCase()
      radio.parentElement!.style.backgroundColor = hex
      radio.parentElement!.style.color = indexText(hex)
      radio.title = t('swatch', { n, hex })
      radio.setAttribute('aria-label', radio.title)
    }
    update()
  }
  $('replaceColor').onclick = () => {
    beforeOpen()
    const p = project()
    frame = p.current
    current.checked = true
    $('replaceFrame').textContent = String(frame + 1)
    $('replaceTotal').textContent = String(p.frames.length)
    for (const radio of swatches)
      radio.checked = radio.name === 'replaceSource' && Number(radio.value) === ink()
    refresh()
    dialog.showModal()
  }
  dialog.onchange = update
  $('replaceCancel').onclick = $('replaceClose').onclick = () => dialog.close()
  confirm.onclick = () => {
    if (!plan.frames) return
    dialog.close()
    apply(plan.frames)
  }
  return { dialog, refresh }
}
