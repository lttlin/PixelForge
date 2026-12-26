# SprigFrames

**[Animate the oak ↗](https://lttlin.github.io/SprigFrames/)** · [简体中文](README.zh-CN.md) · [Example sprites](#example-sprites) · [MIT license](LICENSE)

![SprigFrames showing a green oak, six animation frames, generator controls and a 24-color palette](docs/editor.png)

<details>
<summary>View the worked example</summary>

![A grass tile before and after shifting four pixels to the right and up, with a tiled preview](docs/practice.png)

</details>

## Six frames of wind

Start with the oak tree at seed **4820**. Leave the trunk alone. Move a few bright leaves in the middle frames, then watch the preview loop. The previous frame stays visible if you turn on onion skin.

For a different exercise, open a ground tile and paint across the edge with **Wrap edges** on. The neighboring copy catches the rest of the stroke.

**Existing projects** · SprigFrames still reads and writes `.pixelforge` files. Keep that file if you plan to edit the palette or timing later.

## Make a sprite

1. **Generate** a tree, chest, crystal or ground tile. Pick the asset type, enter an integer seed from 0 to 999999 and press Generate. The dice button fills the seed field. Choosing a variation applies it immediately. Each type and seed reproduces six initial frames and a palette in this release.
2. **Edit** with the pencil, eraser, flood fill or eyedropper. Drag on the canvas with a mouse, stylus or finger. Use integer zoom, the hand and the fit button for precise placement. Choose a swatch and edit its hex value or open the color picker. All frames share the same 24 indexed colors.
3. **Animate** with the timeline. Duplicate the selected frame, insert a blank one or remove a frame. Onion skin shows the previous frame. The preview can loop independently of the editing canvas. Its slider controls both players and export timing, from 1 to 24 FPS.
4. **Paint seamless tiles** with **Wrap edges** below the canvas or press **W**. The four-square button in Preview independently toggles a 3 × 3 repeat.
5. **Export** from the top bar. On phones, Generator, Preview and Palette are tabs below the timeline. Tap the toolbar swatch to jump to Palette.

The browser keeps one autosaved project per origin. Generating, changing asset type and opening files replace the current work and can be undone. The most recent 64 changes stay in memory until reload. Download a project before clearing site data or moving between browsers.

Click **Timeline** or press **F** for frame tools. Flip or rotate the selected frame without changing its palette. Move the frame earlier or later, or reverse the entire sequence. Each action is one undo step. **Ping-pong loop** turns frames 1, 2, 3, 4 into 1, 2, 3, 4, 3, 2. The return frames are editable copies. Start with 3–13 frames to stay within the 24-frame limit.

### Shift pixels

Open **Timeline → Shift pixels** or press **M**. Use the arrow buttons or arrow keys to move by 1–48 pixels per step. X increases to the right and Y increases downward. While editing the step field, arrow keys move the text cursor. Tab out to resume shifting. The center button resets both offsets.

Start with **Current frame** for a single pose or choose **All frames** to move the animation as a unit. Compare the original and preview, browse the frames with the arrows between them, or toggle **3 × 3** to check tile seams. **Wrap around** is the default. **Transparent fill** shows how many opaque pixels would be cropped. Moving back before applying restores them.

Try the tile at seed **3360**. Select all six frames, set the step to **4**, then move right and up once each. With wrapping, the first frame’s pixel at `(45, 4)` lands at `(1, 0)`. With transparent fill, that spot is empty and 2,208 opaque pixels would be cropped across the six frames. **Apply shift** records one undo step. **Cancel** or **Esc** discards the preview. The palette, frame selection, playback order and FPS stay intact.

### Replace a color index

Select a swatch in **Palette** and click **Replace color index**, or press **C**. The selected swatch becomes the source. Choose the target in the second grid. The numbered slots stay distinct even when two hex values match. Index 0 is reserved for transparency and cannot be selected.

Try **10 → 21** on the first frame of the oak at seed **4820**. **Current frame** matches 232 pixels. Switch to **All frames** to match 1,372 pixels across six frames. Compare Before and After and use the arrows to check other matching frames. Browsing the preview keeps your timeline selection in place.

**Replace** changes the matching pixels in one undo step. It preserves the palette, frame order and FPS. **Cancel** or **Esc** discards the preview. If Replace is unavailable, check that the target is different and the source occurs in the chosen scope. Use **Tab** between groups, arrow keys to change the selection and **Space** to select a focused swatch.

### Mirror strokes

Use **Mirror** beside the brush size, on the second toolbar row on phones. Toggle **X** for left and right, **Y** for top and bottom, or both for four-way symmetry. Both start off. With both on, try a 1 px pencil on a blank frame at `(2, 3)`. The other marks land at `(45, 3)`, `(2, 44)` and `(45, 44)`, counting from zero at the top left.

The dashed guides sit between pixels 23 and 24. The outlines show the exact pencil or eraser footprint, including even brush sizes and **Wrap edges**. Overlapping copies merge. Undo or redo affects the whole stroke on the current frame, and **Esc** cancels a drag. Fill and eyedropper work as usual. Switching frames or languages keeps the settings until reload. Guides and switches stay out of project files and exports.

### Paint across tile edges

**Wrap edges** starts off. To try it, choose Tile, switch it on, select a 3 px pencil and paint at the top-left corner. The brush outline splits across all four corners. Drag past the right edge to continue from the left, or past both edges to continue from the opposite corner. Start each stroke on the canvas. The eraser and right-click erase to full transparency. With the canvas focused, arrow keys also wrap for the pencil and eraser.

**Tiled preview** shows all nine copies of the current frame while you draw. Only the selected 48 × 48 frame changes. One undo or redo covers the entire stroke. Fill and eyedropper retain their usual behavior. The switch stays set across frame and language changes and resets on reload. Exported images keep their original dimensions.

### Edit an existing PNG

Use the **folder** button to open a single 48 × 48 PNG or one horizontal strip of 1–24 frames with no margins or gaps. Try the [six-frame chest](examples/pixelforge-chest-1208-sheet.png). Each frame becomes editable. Playback continues at the editor's current FPS because a still PNG carries no frame timing. Undo returns to the previous project.

Use a static PNG up to 2 MiB with at most 8 bits per channel. The entire strip can have 24 opaque colors plus full transparency. The editor rejects partial alpha, extra colors, incompatible dimensions and animated PNGs before replacing your work. Matching colors share a palette index. Unused slots get default colors. Save a `.pixelforge` file to preserve palette order, unused colors and timing.

Only decoded pixels enter the sprite. The source filename, metadata and hidden colors behind fully transparent pixels stay out. Exports use `pixelforge-import`. The frame JSON marks the source as `png` and omits generator parameters. Selecting a generator preset starts a new sprite, which you can undo.

### Export formats

| Menu item | Output |
| --- | --- |
| Current frame | Native 48 × 48 RGBA PNG. The checkerboard, grid and onion skin stay in the editor. |
| Sprite sheet | One horizontal PNG strip in timeline order, 48 × frame count pixels wide and 48 high, without padding. |
| Frame data | JSON with the sheet filename, size, palette, FPS, loop flag and zero-based frame rectangles. Each frame includes `index`, `x`, `y`, `w`, `h` and `durationMs`. Coordinates start at the top left. |
| Editable project | A versioned `.pixelforge` file with indexed pixels, colors, asset type, seed, speed and current frame. Use the folder button to open it again. |

Download both the sprite sheet and frame data for an engine import. Use nearest-neighbor sampling without mipmaps for crisp pixels. The first release uses one 48 × 48 layer per frame, up to 24 frames and one global speed. The seed reproduces the generated base. Save a project to preserve manual changes.

### Keyboard

| Action | Keys |
| --- | --- |
| Pencil, eraser, fill, eyedropper, hand | B, E, G, I, H |
| Mirror left and right, top and bottom | X, Y |
| Wrap edges | W |
| Pixel grid, onion skin | Shift+G, O |
| Replace color index | C |
| Frame tools | F |
| Shift pixels | M, then arrow keys |
| Flip horizontally or vertically | Shift+H or Shift+V |
| Rotate right or left by 90° | R or Shift+R |
| Previous or next frame | [ or ] |
| Play or pause | Space with the canvas focused |
| Move the cursor and draw | Arrow keys and Enter with the canvas focused |
| Undo or redo | Ctrl/⌘+Z or Ctrl/⌘+Shift+Z |

Right-click to erase. The keyboard button lists shortcuts on desktop.

## Example sprites

These original sheets were exported from the editor at 6 FPS. Click a sheet to open its PNG. To recreate one, select its type and enter its seed.

| Asset | Seed | Sprite sheet | Frame data |
| --- | ---: | --- | --- |
| Orchard Oak | 4820 | [![Six oak frames](examples/pixelforge-tree-4820-sheet.png)](examples/pixelforge-tree-4820-sheet.png) | [JSON](examples/pixelforge-tree-4820.json) |
| Gilded Chest | 1208 | [![Six chest frames](examples/pixelforge-chest-1208-sheet.png)](examples/pixelforge-chest-1208-sheet.png) | [JSON](examples/pixelforge-chest-1208.json) |
| Star Shard | 9086 | [![Six crystal frames](examples/pixelforge-crystal-9086-sheet.png)](examples/pixelforge-crystal-9086-sheet.png) | [JSON](examples/pixelforge-crystal-9086.json) |
| Flower Meadow | 3360 | [![Six tile frames](examples/pixelforge-tile-3360-sheet.png)](examples/pixelforge-tile-3360-sheet.png) | [JSON](examples/pixelforge-tile-3360.json) |

## Localization

English, 简体中文, 繁體中文, 日本語, 한국어 and Español are included. On first visit, SprigFrames checks `navigator.languages` in preference order and then `navigator.language`. Chinese script tags take priority over regions. English is the default and fallback for unsupported languages and missing strings. The globe menu saves an explicit preference and updates the document language without resetting the editor.

Select **Follow browser** to remove the saved language. Subsequent browser language changes update the editor in place, keeping your frames and undo history.

## Set up the sprite editor

Use Node.js 22.18+ and npm. From the repository root, run

```sh
npm ci
npm run dev
```

Open [127.0.0.1:4318](http://127.0.0.1:4318/). To serve the production build, stop the dev server first, then run `npm run build` and `npm run preview`. Both commands that serve the app use the same loopback address and port.

## Develop and test

- `npm test` runs the generator, project, example and translation tests.
- `npm run build` checks TypeScript and builds a static site in `dist/`.
- `npm run test:browser` tests that build with Playwright using an installed Google Chrome. For a locally installed Playwright Chromium, set `PIXELFORGE_BROWSER=chromium`. The tests start a temporary local server, isolate browser storage and write screenshots and downloads under `output/playwright/pixelforge/`.
- `npm run check` checks formatting, runs the unit tests, builds and runs the browser suite. `npm run format` applies the formatter.

Contributions are welcome. Procedural drawing lives in [art.ts](src/art.ts), state and file validation in [project.ts](src/project.ts), and pixel output in [render.ts](src/render.ts). To improve a translation, edit the corresponding [locale file](src/locales/), match the English keys and preserve placeholders such as `{n}`. Include tests for changed behavior and run the complete check before submitting.

## License

[MIT](LICENSE) © PixelForge contributors. The editor bundles [Inter](public/licenses/inter.txt) and [Lucide icons](public/licenses/lucide.txt) under their respective licenses.

---

[Field guide](https://lttlin.github.io/tools/sprigframes/) · [Other projects](https://lttlin.github.io/)
