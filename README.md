# VECTOR MASTER v1.0

**Create. Design. Illustrate.**  
Developed by **Mosaddaq** · Version **1.0**

VECTOR MASTER is a cross-platform professional vector graphics and illustration application featuring a shared TypeScript + SVG vector engine, responsive desktop and touch interfaces, a beginner-friendly Preset & Template Center, full English & Bangla Unicode typography, and automated builds for **Windows (EXE)** and **Android (APK)**.

---

## Key Features

- **Professional Workspace & Adaptive Touch UI**:
  - Desktop workspace with Title Bar, full functional Menu Bar (File, Edit, Object, Type, Select, Effect, View, Window, Help), Contextual Options Bar, 45-tool Left Toolbar with flyout menus, Rulers, Guides, Smart Guides, Grid, and Dockable/Resizable Right Panels.
  - Adaptive Android Phone & Tablet interface with pinch-to-zoom, two-finger canvas pan, touch drag, long-press context menu, and thumb-zone bottom sheets.
  - Three Workspace Modes: **Beginner**, **Standard**, and **Professional**, plus **Dark** and **Light** themes.
- **Core Vector & Pathfinder Engine**:
  - Shapes (`Rectangle`, `Rounded Rectangle`, `Ellipse`, `Polygon`, `Star`, `Line`, `Arc`, `Spiral`), `Pen` & `Curvature` Bezier drawing, `Direct Selection` anchor & handle editing, `Add/Delete/Convert Anchor`, `Scissors`, `Knife`, `Smooth`, `Pencil`, `Paintbrush`, `Blob Brush`, `Shape Builder`.
  - Real boolean geometry operations in **Pathfinder** (`Unite`, `Minus Front`, `Intersect`, `Exclude`, `Divide`, `Merge`, `Crop`, `Outline`).
  - Grouping, Clipping Masks, Compound Paths, Alignment & Distribution, Drop Shadow, Gaussian Blur, and Blend Modes.
- **Beginner-Friendly Preset & Template Center**:
  - 17 Document Presets (A4, A3, A5, Letter, Legal, Business Card, ID Card, Instagram, YouTube, Banner, Presentation) + Custom Size with bleed & PPI.
  - Customizable Templates (Logos, Business Cards, ID Cards, Certificates, YouTube Thumbnails, Social Posts, Bangla Cultural Posters, Infographics, Product Labels, T-Shirt Stickers).
  - 23 Categorized Shapes, 12 Color Palettes, 6 Gradient Presets, and 7 Typography Presets (including **Noto Sans Bengali** & **Hind Siliguri**).
- **Import, Export & Local Persistence**:
  - Native versioned project format (`.vmp`) with IndexedDB local persistence & automatic crash recovery.
  - Sanitized SVG import, DXF import, Raster image import (PNG, JPG, WebP, BMP, GIF).
  - Export to **SVG**, **PDF**, **PNG**, **JPG**, **WebP**, **DXF**, and **`.vmp`**.
- **Optional AI Design Assistant**:
  - Powered server-side via `@google/genai` (`GEMINI_API_KEY` secret) for color palette suggestions, font pairings, tool coaching, and Text-to-Vector generation. Normal offline vector editing works with zero API keys required.

---

## Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `V` | Selection Tool |
| `A` | Direct Selection Tool |
| `P` | Pen Tool |
| `M` / `L` | Rectangle / Ellipse Tool |
| `T` | Type Tool |
| `N` / `B` | Pencil / Paintbrush Tool |
| `I` / `G` | Eyedropper / Gradient Tool |
| `H` or `Space + Drag` | Hand Pan Tool |
| `Z` / Mouse Wheel | Zoom Tool (1% – 6400%) |
| `Ctrl+Z` / `Ctrl+Shift+Z` | Undo / Redo |
| `Ctrl+Y` | Toggle Outline View Mode |
| `Ctrl+C` / `Ctrl+V` / `Ctrl+D` | Copy / Paste / Duplicate |
| `Ctrl+G` / `Ctrl+Shift+G` | Group / Ungroup |
| `Ctrl+0` / `Ctrl+1` | Fit Artboard / Actual Size (100%) |

---

## Beginner Quick-Start Tutorial

1. Click **Templates & Presets** in the top menu bar to choose a ready-made Logo, Business Card, Poster, or Social graphic.
2. Switch to **Beginner** workspace mode in the Title Bar for simplified tools and contextual hints.
3. Open **Window → Assets & Shapes** to drop icons or apply a 1-click Color Palette across your design.
4. Double-click any text object to edit English or **বাংলা** Unicode text.
5. Open **File → Export** to download high-resolution PNG, print-ready PDF, scalable SVG, or `.vmp` project files.

---

## Local Development & Building

```bash
# Install dependencies
npm install

# Run full-stack development server (port 3000)
npm run dev

# Run TypeScript check and automated vector engine tests
npm run lint
npm test

# Build production web bundle
npm run build
```

### Building Windows EXE Locally

```bash
npm install --no-save electron electron-builder
npm run build
npx electron-builder --win --config electron-builder.yml
```
Outputs `release-builds/VECTOR-MASTER-Setup.exe` and `release-builds/VECTOR-MASTER-Portable.exe`.

### Building Android APK Locally

```bash
npm install --no-save @capacitor/core @capacitor/cli @capacitor/android
npm run build
npx cap add android
npx cap sync android
cd android && ./gradlew assembleDebug
```

---

## Downloading Automated Builds from GitHub

1. Push to any branch (or manually run **Build Downloadable APK & Windows EXE** under the **Actions** tab, choosing `both`, `android`, or `windows`) to produce downloadable build artifacts:
   - **`VECTOR-MASTER-Android-APK`** → `VECTOR-MASTER.apk`
   - **`VECTOR-MASTER-Windows-EXE`** → `VECTOR-MASTER-Setup.exe` & `VECTOR-MASTER-Portable.exe`
2. On every branch push or manual workflow run, GitHub Actions also updates the rolling **`latest-build`** pre-release under **Releases** with direct downloads (`VECTOR-MASTER.apk`, `VECTOR-MASTER-Setup.exe`, `VECTOR-MASTER-Portable.exe`, and `SHA256SUMS.txt`).
3. Push a version tag such as `git tag v1.0.0 && git push origin v1.0.0` to publish a full tagged **GitHub Release** with all installers attached.

---

## Troubleshooting

- **AI Assistant says API key required**: Set `GEMINI_API_KEY` in environment secrets. All offline vector drawing, Pathfinder, templates, and export features remain fully functional without an API key.
- **SVG Import missing elements**: Ensure the SVG uses standard geometry tags (`<path>`, `<rect>`, `<circle>`, `<ellipse>`, `<polygon>`, `<line>`, `<text>`). Embedded `<script>` tags are automatically stripped for security.
