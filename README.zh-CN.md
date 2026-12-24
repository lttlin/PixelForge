# PixelForge

[English](README.md) · [原创示例](#原创示例) · [MIT 许可证](LICENSE)

PixelForge 是面向独立游戏开发者的浏览器像素素材与动画编辑器。输入种子生成素材，逐帧修改，再导出精灵图和帧坐标。生成、绘制、预览和导出均在本机完成，无需账号、云服务或 API 密钥。

![PixelForge 中文工作台，展示果园橡树、六帧时间轴、生成器和 24 色调色板](docs/editor.zh-CN.png)

## 本地运行

使用 Node.js 22.18 或更高版本和 npm，在仓库根目录执行

```sh
npm ci
npm run dev
```

打开 [127.0.0.1:4318](http://127.0.0.1:4318/)。要预览生产版本，请先停止开发服务，再依次运行 `npm run build` 和 `npm run preview`。开发和预览服务都只监听本机，共用 4318 端口。

## 制作素材

1. **生成**。选择树木、宝箱、晶石或地块，输入 0 到 999999 的整数种子，点击「生成素材」。骰子会填入随机种子，点击变体会直接应用。同一版本下，相同类型和种子可复现初始六帧和调色板。
2. **绘制**。用鼠标、触控笔或手指操作画笔、橡皮擦、填充和吸管。可按整数倍缩放、平移或恢复适合画布的大小。选择色块后输入十六进制色值，或打开系统选色器。所有帧共用一套 24 色索引调色板，修改色值会同步更新每一帧。
3. **制作动画**。在时间轴中复制当前帧、插入空白帧或删除帧。开启洋葱皮叠影可以对照上一帧。右侧预览可独立循环播放。滑块统一控制预览、主画布播放和导出时序，范围为 1–24 FPS。
4. **检查接缝**。点击预览标题旁的四宫格按钮，查看当前帧的 3 × 3 重复效果。地块生成时会跨边界绘制。手工编辑只改动笔触覆盖的像素。
5. **导出**。从顶部菜单选择格式。手机上的「生成器」「预览」「调色板」位于时间轴下方，点击工具栏色块可直接进入调色板。

每个浏览器来源只自动保存一份当前工程。重新生成、切换素材类型或打开工程都会替换当前作品，均可撤销。最多保留 64 步历史，刷新后历史清空。清理站点数据或更换浏览器前，请下载工程文件。

点击「时间轴」或按 **F** 打开帧工具。可以翻转或旋转当前帧，保留每个像素的调色板索引。也可以前移或后移当前帧，或反转整个序列。每次操作可单独撤销。「往返循环」把 1、2、3、4 帧扩展为 1、2、3、4、3、2，新增帧可独立编辑。为满足 24 帧上限，原动画需有 3–13 帧。

### 导出格式

| 菜单项 | 文件内容 |
| --- | --- |
| 当前帧 | 48 × 48 原始尺寸 RGBA PNG，保留透明像素。棋盘底纹、网格和叠影不会写入文件。 |
| 精灵图 | PNG 单行横排，宽度为 48 × 帧数，高度为 48 像素。按时间轴从左到右排列，无间隔。 |
| 帧数据 | JSON，包含精灵图文件名、尺寸、调色板、帧率、循环标志及每帧的 `index`、`x`、`y`、`w`、`h`、`durationMs`。序号从 0 开始，坐标原点在左上角。 |
| 可编辑工程 | 带版本号的 `.pixelforge` 文件，包含像素索引、颜色、素材类型、种子、帧率和当前帧。点击顶部文件夹按钮可重新打开。 |

导入游戏引擎时，请同时下载精灵图和帧数据。建议使用最近邻采样并关闭多级渐远纹理，保持像素边缘清晰。首版固定为 48 × 48 单图层，每份工程支持 1–24 帧，所有帧共用一个帧率。种子可复现初始素材，手工修改请用工程文件保留。

### 快捷键

| 操作 | 按键 |
| --- | --- |
| 画笔、橡皮擦、填充、吸管、平移 | B、E、G、I、H |
| 像素网格、洋葱皮叠影 | Shift+G、O |
| 帧工具 | F |
| 水平翻转、垂直翻转 | Shift+H、Shift+V |
| 右转 90°、左转 90° | R、Shift+R |
| 上一帧、下一帧 | [、] |
| 播放或暂停 | 画布获得焦点时按空格 |
| 移动光标、绘制 | 画布获得焦点时按方向键、回车 |
| 撤销、重做 | Ctrl/⌘+Z、Ctrl/⌘+Shift+Z |

鼠标右键可直接擦除。桌面端顶部的键盘按钮可查看快捷键列表。

## 原创示例

以下精灵图来自工作台的实际导出，帧率均为 6 FPS。点击图片可打开 PNG，选择对应类型并输入种子即可复现。

| 素材 | 种子 | 精灵图 | 帧数据 |
| --- | ---: | --- | --- |
| 果园橡树 | 4820 | [![六帧树木](examples/pixelforge-tree-4820-sheet.png)](examples/pixelforge-tree-4820-sheet.png) | [JSON](examples/pixelforge-tree-4820.json) |
| 鎏金宝箱 | 1208 | [![六帧宝箱](examples/pixelforge-chest-1208-sheet.png)](examples/pixelforge-chest-1208-sheet.png) | [JSON](examples/pixelforge-chest-1208.json) |
| 星辉晶簇 | 9086 | [![六帧晶石](examples/pixelforge-crystal-9086-sheet.png)](examples/pixelforge-crystal-9086-sheet.png) | [JSON](examples/pixelforge-crystal-9086.json) |
| 繁花草甸 | 3360 | [![六帧地块](examples/pixelforge-tile-3360-sheet.png)](examples/pixelforge-tile-3360-sheet.png) | [JSON](examples/pixelforge-tile-3360.json) |

## 界面语言

支持 English、简体中文、繁體中文、日本語、한국어 和 Español。首次访问按 `navigator.languages` 的偏好顺序匹配，再检查 `navigator.language`。中文优先识别简繁脚本标记，其次识别地区。未匹配或个别翻译缺失时使用英文。通过顶部地球菜单手动选择后，优先采用保存的语言。切换会更新文档语言并保留编辑状态。

## 开发与验证

- `npm test` 运行生成器、工程、示例和翻译测试。
- `npm run build` 检查 TypeScript 并将静态站点构建到 `dist/`。
- `npm run test:browser` 使用 Playwright 和已安装的 Google Chrome 验证生产构建。如果本机已有 Playwright Chromium，可设置环境变量 `PIXELFORGE_BROWSER=chromium`。测试会启动临时本地服务，隔离浏览器存储，截图与下载文件保存到 `output/playwright/pixelforge/`。
- `npm run check` 依次检查格式、运行单元测试、构建并执行浏览器测试。使用 `npm run format` 统一格式。

欢迎贡献。程序绘图在 [art.ts](src/art.ts)，工程状态和文件校验在 [project.ts](src/project.ts)，像素输出在 [render.ts](src/render.ts)。修改翻译时，编辑对应的[独立语言文件](src/locales/)，与英文键名保持一致，并保留 `{n}` 等占位符。行为变更请补充测试，提交前运行完整检查。

## 许可证

[MIT](LICENSE) © PixelForge contributors。随应用分发的 [Inter 字体](public/licenses/inter.txt) 和 [Lucide 图标](public/licenses/lucide.txt) 遵循各自的许可证。
