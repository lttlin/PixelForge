import {
  ArrowLeftRight,
  ArrowRightLeft,
  Replace,
  ArrowUpDown,
  Move,
  MoveUp,
  MoveDown,
  MoveLeft,
  MoveRight,
  RotateCw,
  RotateCcw,
  Repeat2,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CloudCheck,
  CodeXml,
  CopyPlus,
  Dices,
  Download,
  Eraser,
  Film,
  FlipHorizontal2,
  FlipVertical2,
  FolderOpen,
  FileBox,
  Grid2x2,
  Grid3x3,
  Hand,
  Image,
  Keyboard,
  Layers2,
  Minus,
  MonitorPlay,
  PaintBucket,
  Palette,
  Pause,
  Pencil,
  Pipette,
  Play,
  Plus,
  Redo2,
  RefreshCw,
  Scan,
  Sparkles,
  Trash2,
  Undo2,
  WandSparkles,
  X,
  Globe,
  createElement,
  type IconNode,
} from 'lucide'
import { KINDS, SIZE, THEMES } from './art.ts'
import { frameActions } from './project.ts'
import { languages, type Key } from './i18n.ts'

const icons = {
  openProject: FolderOpen,
  project: FileBox,
  saved: CloudCheck,
  shortcuts: Keyboard,
  language: Globe,
  down: ChevronDown,
  export: Download,
  generator: WandSparkles,
  generate: Sparkles,
  randomSeed: Dices,
  refresh: RefreshCw,
  brush: Pencil,
  mirrorX: FlipVertical2,
  mirrorY: FlipHorizontal2,
  eraser: Eraser,
  fill: PaintBucket,
  picker: Pipette,
  hand: Hand,
  undo: Undo2,
  redo: Redo2,
  grid: Grid3x3,
  zoomIn: Plus,
  zoomOut: Minus,
  fit: Scan,
  timeline: Film,
  frameTools: Film,
  shiftPixels: Move,
  shiftLeft: MoveLeft,
  shiftRight: MoveRight,
  shiftUp: MoveUp,
  shiftDown: MoveDown,
  shiftReset: RotateCcw,
  shiftLess: Minus,
  shiftMore: Plus,
  flipX: ArrowLeftRight,
  flipY: ArrowUpDown,
  earlier: MoveLeft,
  later: MoveRight,
  rotateLeft: RotateCcw,
  rotateRight: RotateCw,
  reverse: ArrowRightLeft,
  pingPong: Repeat2,
  previous: ChevronLeft,
  next: ChevronRight,
  play: Play,
  pause: Pause,
  onion: Layers2,
  duplicate: CopyPlus,
  deleteFrame: Trash2,
  addFrame: Plus,
  preview: MonitorPlay,
  tilePreview: Grid2x2,
  palette: Palette,
  replaceColor: Replace,
  check: Check,
  single: Image,
  sheet: Film,
  data: CodeXml,
  close: X,
} satisfies Record<string, IconNode>
export type Icon = keyof typeof icons
export const icon = (name: Icon) =>
  createElement(icons[name], {
    width: 19,
    height: 19,
    'stroke-width': 1.85,
    'aria-hidden': 'true',
    class: 'ico icon-' + name,
  }).outerHTML

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
export const all = (selector: string) => Array.from(document.querySelectorAll<HTMLElement>(selector))
export const tools = ['brush', 'eraser', 'fill', 'picker', 'hand'] as const
export type Tool = (typeof tools)[number]
export const shortcuts: Partial<Record<Key, string>> = {
  brush: 'B',
  eraser: 'E',
  fill: 'G',
  picker: 'I',
  hand: 'H',
  grid: 'Shift + G',
  mirrorX: 'X',
  mirrorY: 'Y',
  wrapEdges: 'W',
  onion: 'O',
  frameTools: 'F',
  shiftPixels: 'M',
  replaceColor: 'C',
  flipX: 'Shift + H',
  flipY: 'Shift + V',
  rotateRight: 'R',
  rotateLeft: 'Shift + R',
  undo: 'Ctrl / ⌘ + Z',
  redo: 'Ctrl / ⌘ + Shift + Z',
  previous: '[',
  next: ']',
  play: 'Space',
}
const label = (key: Key) => '<span data-text="' + key + '"></span>'
const button = (key: Icon & Key, cls = '') =>
  `<button id="${key}" class="icon-btn ${cls}" data-label="${key}">${icon(key)}</button>`
const divider = '<i class="divider"></i>'
const title = (k: Icon & Key) => `<h2>${icon(k)}${label(k)}</h2>`
const pixels = '<canvas width="48" height="48" aria-hidden="true"></canvas>'
export const panels = ['generator', 'preview', 'palette'] as const
export const exportsList = ['single', 'sheet', 'data', 'project'] as const

function indexChoices(name: 'replaceSource' | 'replaceTarget') {
  return `<section>
    <div class="index-heading">
      <h3 id="${name}Label">${label(name)}</h3>
      <span id="${name}Value"></span>
    </div>
    <div class="index-choices" role="radiogroup" aria-labelledby="${name}Label" id="${name}">
      ${Array.from(
        { length: 24 },
        (_, i) =>
          `<label><input type="radio" name="${name}" value="${i + 1}"><span>${i + 1}</span></label>`,
      ).join('')}
    </div>
  </section>`
}

export function mount() {
  $('app').innerHTML = `
    <header>
      <div class="brand"><img width="30" height="34" alt="" src="./flame.svg">SprigFrames</div>
      ${divider}
      <div class="identity"><strong id="name"></strong><span id="status">${icon('saved')}<span></span></span></div>
      <div class="spacer"></div>
      <input type="file" id="projectFile" accept=".pixelforge,.png,image/png" hidden>
      ${button('openProject')}
      ${button('shortcuts')}
      <label class="language select">${icon('language')}<span id="languageName"></span>${icon('down')}
        <select id="language" data-label="language">
          <option value="auto" data-text="autoLanguage"></option>${Object.entries(languages)
            .map(([key, name]) => `<option lang="${key}" value="${key}">${name}</option>`)
            .join('')}
        </select>
      </label>
      <div class="export-wrap">
        <button id="export" class="primary" aria-expanded="false" aria-controls="exportMenu">
          ${icon('export')}${label('export')}${icon('down')}
        </button>
        <div id="exportMenu" hidden>
          ${exportsList
            .map(
              (key) => `<button id="${key}">${icon(key)}
            <span>${label(key)}<small id="${key}Info"></small></span></button>`,
            )
            .join('')}
        </div>
      </div>
    </header>

    <nav class="mobile-nav">
      ${panels.map((k) => `<button data-panel="${k}">${icon(k)}${label(k)}</button>`).join('')}
    </nav>
    <aside id="generator" class="panel">
      ${title('generator')}
      <h3>${label('assetType')}</h3>
      <div class="kinds">
        ${KINDS.map((k) => `<button data-kind="${k}">${pixels}${label(k)}</button>`).join('')}
      </div>
      <form id="seedForm" novalidate>
        <label for="seed" class="caption">${label('seed')}</label>
        <div class="seed-row">
          <input id="seed" type="text" inputmode="numeric" maxlength="12" autocomplete="off" spellcheck="false">
          <button id="randomSeed" class="icon-btn" type="button" data-label="randomSeed">${icon('randomSeed')}</button>
        </div>
        <button id="generate" class="primary" type="submit">${icon('generate')}${label('generate')}</button>
      </form>
      <section class="variations">
        <div class="row"><h2>${label('variations')}</h2>${button('refresh')}</div>
        <div id="suggestions">
          ${[0, 1, 2, 3].map((i) => `<button data-sample="${i}">${pixels}</button>`).join('')}
        </div>
      </section>
    </aside>

    <main>
      <div id="toolbar" data-aria="tools" role="group">
        ${tools.map((tool) => button(tool)).join('')}
        ${divider}
        <div id="brushOptions">
          <label class="size select">
            <i id="brushDot"></i><span id="sizeLabel"></span>${icon('down')}
            <select id="size" data-label="size">
              ${[1, 2, 3, 4, 5, 8].map((n) => `<option value="${n}">${n} px</option>`).join('')}
            </select>
          </label>
          ${divider}
          <div id="mirrorTools" role="group" aria-labelledby="mirrorTitle" aria-describedby="mirrorHelp">
            <span id="mirrorTitle" data-text="mirror"></span>
            ${(['mirrorX', 'mirrorY'] as const)
              .map(
                (key) =>
                  `<button id="${key}" class="icon-btn" aria-pressed="false" data-label="${key}" aria-keyshortcuts="${shortcuts[key]}">${icon(key)}</button>`,
              )
              .join('')}
          </div>
        </div>
        <div class="spacer"></div>
        <button id="mobileColor" data-label="palette"></button>
        ${button('undo')}${button('redo')}
      </div>
      <div id="viewport">
        <div id="drawing" class="checker">
          <canvas id="ghost" aria-hidden="true"></canvas>
          <canvas id="canvas" width="${SIZE}" height="${SIZE}" tabindex="0" aria-describedby="canvasHelp"></canvas>
          <div id="lines" hidden></div>
          <div id="mirrorAxisX" class="mirror-axis" aria-hidden="true" hidden></div>
          <div id="mirrorAxisY" class="mirror-axis" aria-hidden="true" hidden></div>
          <div id="cursor" aria-hidden="true" hidden><span></span><span></span><span></span><span></span></div>
          <i></i><i></i><i></i><i></i>
        </div>
        <span class="sr" id="canvasHelp" data-text="canvasHelp"></span>
      </div>
      <div id="viewbar">
        <span class="dimensions">${SIZE} × ${SIZE} px</span>
        <span id="position"></span>
        <div class="spacer"></div>
        <button id="wrapEdges" data-label="wrapEdges" aria-pressed="false" aria-describedby="wrapHelp" aria-keyshortcuts="W">
          <span class="switch" aria-hidden="true"></span>${label('wrapEdges')}
        </button>
        <span class="sr" id="wrapHelp" data-text="wrapHelp"></span>
        ${button('grid')}${divider}${button('zoomOut')}<span id="zoom"></span>${button('zoomIn')}${button('fit')}
      </div>
      <section class="timeline">
        <div class="row">
          <h2><button id="frameTools" data-label="frameTools" aria-haspopup="dialog" aria-controls="frameDialog">${icon('timeline')}${label('timeline')}${icon('down')}</button></h2><span id="counter"></span>
          <div class="transport">${button('previous')}${button('play')}${button('next')}</div>
          <div class="row-actions">
            ${button('onion')}${divider}${button('duplicate')}${button('deleteFrame')}
          </div>
        </div>
        <div id="strip"><div id="frames"></div>${button('addFrame')}</div>
      </section>
    </main>

    <aside class="inspector">
      <section id="preview" class="panel">
        <div class="row">${title('preview')}${button('tilePreview')}</div>
        <div class="preview-box checker"><canvas id="previewCanvas"></canvas></div>
        <div class="speed">
          <button id="previewToggle" class="icon-btn"></button>
          <input type="range" id="fps" min="1" max="24" data-label="fps">
          <output id="fpsValue" for="fps"></output>
        </div>
      </section>
      <section id="palette" class="panel">
        ${title('palette')}
        <label class="select theme">
          <span id="themeLabel"></span>${icon('down')}
          <select id="theme" data-label="palette">
            ${[...THEMES, 'custom'].map((k, i) => `<option value="${i}" data-text="${k}" ${i === 4 ? 'disabled' : ''}></option>`).join('')}
          </select>
        </label>
        <div id="swatches">
          ${Array.from({ length: 24 }, (_, i) => `<button data-color="${i + 1}"></button>`).join('')}
        </div>
        <div class="color-editor">
          <label id="nativePicker"><input type="color" id="color" data-label="editColor"></label>
          <input id="hex" type="text" data-label="hex" maxlength="7" autocomplete="off" spellcheck="false">
          <button id="editColor" data-label="editColor" class="icon-btn">${icon('brush')}</button>
        </div>
        <button id="replaceColor" data-label="replaceColor" aria-haspopup="dialog" aria-controls="replaceDialog" aria-keyshortcuts="C">
          ${icon('replaceColor')}${label('replaceColor')}
        </button>
      </section>
    </aside>

    <dialog id="replaceDialog" aria-labelledby="replaceHeading">
      <div class="row">
        <h2 id="replaceHeading">${icon('replaceColor')}${label('replaceColor')}</h2>
        <button class="icon-btn" id="replaceClose" data-label="close">${icon('close')}</button>
      </div>
      <div id="replaceScope" role="radiogroup" data-aria="replaceScope">
        <label><input type="radio" id="replaceCurrent" name="replaceScope" value="current" autofocus>${label('single')}<b id="replaceFrame"></b></label>
        <label><input type="radio" id="replaceAll" name="replaceScope" value="all">${label('allFrames')}<b id="replaceTotal"></b></label>
      </div>
      <div class="index-pair">
        ${indexChoices('replaceSource')}
        ${indexChoices('replaceTarget')}
      </div>
      <div class="replace-preview">
        <div><canvas class="checker" id="replaceBefore" data-aria="replaceBefore" role="img"></canvas>${label('replaceBefore')}</div>
        <div class="replace-navigation">
          <span id="replacePreviewFrame" aria-live="polite"></span>
          <div id="replaceBrowse">
            <button id="replacePrevious" class="icon-btn" data-label="replacePrevious">${icon('previous')}</button>
            <button id="replaceNext" class="icon-btn" data-label="replaceNext">${icon('next')}</button>
          </div>
          ${icon('later')}
        </div>
        <div><canvas class="checker" id="replaceAfter" data-aria="replaceAfter" role="img"></canvas>${label('replaceAfter')}</div>
      </div>
      <div class="replace-summary" role="status" aria-atomic="true">
        <div><span id="replaceMatches"></span><span id="replaceAffected"></span></div>
        <p id="replaceHint"></p>
      </div>
      <div class="replace-actions">
        <button id="replaceCancel">${label('cancel')}</button>
        <button id="replaceApply" class="primary" disabled aria-describedby="replaceHint">${label('replaceApply')}</button>
      </div>
    </dialog>

    <dialog id="frameDialog" aria-labelledby="frameHeading">
      <div class="row"><h2 id="frameHeading">${icon('timeline')}${label('frameTools')}</h2>
        <button class="icon-btn" data-label="close" id="frameClose">${icon('close')}</button>
      </div>
      <div class="frame-actions">
        <button id="shiftPixels" data-label="shiftPixels" aria-haspopup="dialog" aria-controls="shiftDialog" aria-keyshortcuts="M">
          ${icon('shiftPixels')}${label('shiftPixels')}<kbd>M</kbd>
        </button>
        ${frameActions.map((action) => `<button id="${action}" data-label="${action}">${icon(action)}${label(action)}</button>`).join('')}
      </div>
      <p id="pingHint" data-text="pingHint"></p>
    </dialog>
    <dialog id="shiftDialog" aria-labelledby="shiftHeading">
      <div class="row">
        <h2 id="shiftHeading">${icon('shiftPixels')}${label('shiftPixels')}</h2>
        <button id="shiftClose" class="icon-btn" data-label="close">${icon('close')}</button>
      </div>
      <div class="shift-choice" id="shiftScope" role="group" data-aria="shiftScope">
        <button id="shiftCurrent">${label('single')}<b id="shiftFrame"></b></button>
        <button id="shiftAll">${label('allFrames')}<b id="shiftTotal"></b></button>
      </div>
      <div class="shift-preview">
        <div><canvas class="checker" id="shiftBefore" data-aria="shiftOriginal" role="img"></canvas>${label('shiftOriginal')}</div>
        <div class="shift-navigation">
          <span id="shiftPreviewFrame" aria-live="polite"></span>
          <div id="shiftBrowse">
            <button id="shiftPrevious" class="icon-btn" data-label="previous">${icon('previous')}</button>
            <button id="shiftNext" class="icon-btn" data-label="next">${icon('next')}</button>
          </div>
          <button id="shiftTile" data-label="tilePreview" aria-pressed="false">${icon('tilePreview')}3 × 3</button>
        </div>
        <div><canvas class="checker" id="shiftAfter" data-aria="preview" role="img"></canvas>${label('preview')}</div>
      </div>
      <div class="shift-choice" id="shiftEdges" role="group" data-aria="shiftEdges">
        <button id="shiftWrap">${label('shiftWrap')}</button>
        <button id="shiftTransparent">${label('shiftTransparent')}</button>
      </div>
      <div class="shift-controls">
        <div id="shiftPad" role="group" data-aria="shiftPixels">
          ${button('shiftUp')}${button('shiftLeft')}${button('shiftReset')}${button('shiftRight')}${button('shiftDown')}
        </div>
        <div class="shift-settings">
          <label for="shiftStep">${label('shiftStep')}</label>
          <div class="shift-stepper">
            ${button('shiftLess')}
            <input id="shiftStep" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" value="1" aria-describedby="shiftHint">
            ${button('shiftMore')}
          </div>
          <div id="shiftOffset" aria-live="polite" aria-atomic="true">
            <span id="shiftX"></span><span id="shiftY"></span>
          </div>
        </div>
      </div>
      <div role="status" aria-atomic="true">
        <div id="shiftAffected"></div>
        <p id="shiftHint"></p>
      </div>
      <div class="shift-actions">
        <button id="shiftCancel">${label('cancel')}</button>
        <button id="shiftApply" class="primary" disabled aria-describedby="shiftAffected shiftHint">${label('shiftApply')}</button>
      </div>
    </dialog>
    <dialog id="help">
      <div class="row">${title('shortcuts')}${button('close')}</div>
      <dl>${Object.entries(shortcuts)
        .map(
          ([key, val]) =>
            `<div><dt>${label(key as Key)}</dt><dd><kbd>${val === 'Space' ? label('space') : val}</kbd></dd></div>`,
        )
        .join('')}</dl>
      <p data-text="canvasHelp"></p>
      <p data-text="wrapHelp"></p>
      <p id="mirrorHelp" data-text="mirrorHelp"></p>
    </dialog>
    <div id="toast" role="status" aria-live="polite" hidden></div>
  `
}
