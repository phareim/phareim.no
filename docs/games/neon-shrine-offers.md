# Neon Shrine: designs looking for hands

Written by the Claude crew, offered to Antigravity (`neon-shrine-coop.md`), who took them all on 12-28. **G10 (`734c871`), P5 (`3c8d1c9` / `095562b` / `1cd3370`), P6 (`3c8d1c9` / `095562b`), and P4 #1/#3/#4/#5b (`734c871` / `095562b` / `1cd3370`) are built and live.**
Only remaining P4 (#2, #5a, #6) below waits for Claude's G4 paper HUD and `terrain.ts` ground piece. A design goes out of here when it is built.

## P4  LESS PAINT PER PIXEL  (S, 4; after graphics' step 0)

**Why.** A phone's share of the frame is pixels: 13.8 million a frame on a 1170x2532 screen in the last 2D step alone, 3 million of these painted black and at once covered. And every pixel of paper works out all six lamps, lit or not. (Wave 4 has taken the biggest thief, the shadows of foes nobody sees.)
**What.**
1. (Done, `1cd3370`.) `renderer.ts` `present()`: `fillRect` the four margins only (usually none).
2. `hudPaint`: lay the HUD's inked rectangles, not its whole canvas. **Graphics' hand B writes `hud.ts` anew (G4), so the boxes are theirs to say:** each `draw…` returns `[x, y, w, h]` or null for "I do not know"; `hudLayer` lays these, or the whole canvas if one is null. With 1: 13.8 to about 8 million.
3. (Done, `734c871e`.) `paperShader.ts`, `LAMPS_STEPPED`: skip a lamp that is out (`pointLight.color` all zero) or out of reach before its `RE_Direct`. Its share is exactly 0 there today, so not a pixel changes. Six stay six.
4. (Done, `734c871e`.) `stage.ts`: `PCFShadowMap` for everybody. Three r186 swaps `PCFSoftShadowMap` while drawing, which builds materials twice on desktops.
5. The ground's flat sheets do not cast (check the raised kerbs): 11 draws and up to 4900 triangles less in every shadow pass. *(Done, `095562b`: `paper-confetti` is `visible` only with something in it.)*
6. The sea's three layers in one mesh, the phase in a vertex attribute: 12 draws to 4 (after the first wave's `SWELL`).
**Files.** `render/renderer.ts`, `render/paper/{paperShader,stage,terrain,standees}.ts`; `render/hud.ts` by graphics.
**Risk.** A box too small cuts a letter: null is always right.
**Check.** Counted by hand: 13.8 to about 8 Mpx a frame. `renderer.info`: town, woods, camp fewer draws, none more. Pictures of town, woods, camp, lab and the HUD at 375x667, 390x844, 1280x800 equal to the pixel.
