<template>
  <!-- Interactive 3D Super FX Ship Garage (async chunk — never statically
       imported by Landing.vue). Drag with mouse or touch to spin/tilt,
       double-tap or press R to snap back to hero launch angle. -->
  <div class="hg-viewer-wrap" :class="{ 'hg-viewer-wrap--blueprint': blueprint, 'hg-viewer-wrap--locked': locked }">
    <canvas
      ref="canvas"
      class="hg-viewer"
      :aria-label="`${shipName} 3D inspection bay — drag to spin, double-click to reset`"
    />

    <div class="hg-viewer-hud hg-viewer-hud--tl" aria-hidden="true">
      <span class="hg-viewer-tag" :class="{ 'hg-viewer-tag--bp': blueprint }">
        {{ blueprint ? '◈ BLUEPRINT' : locked ? '■ PREVIEW' : '▶ LIVE BAY' }}
      </span>
      <span v-if="burnPct > 8" class="hg-viewer-burn">THRUST {{ burnPct }}%</span>
    </div>

    <div class="hg-viewer-hud hg-viewer-hud--tr" aria-hidden="true">
      <span class="hg-viewer-angle">YAW {{ fmtAngle(yawDeg) }}</span>
      <span class="hg-viewer-angle">PIT {{ fmtAngle(pitchDeg) }}</span>
    </div>

    <p class="hg-viewer-cue" aria-hidden="true">
      {{ isTouch ? 'DRAG TO ORBIT · 2×TAP RESET' : 'DRAG TO ORBIT · R RESET' }}
    </p>
  </div>
</template>

<script setup lang="ts">
/**
 * Super FX pixel render of the player's ship on a rotating shrine-stone
 * turntable: three.js renders into a small logical-resolution WebGL target,
 * Star Fox's Bayer quantizer snaps every pixel into Neon Shrine's palette,
 * and the shared 2D pixel stage composites the light map, bloom and scanlines
 * at the exact whole-number scale of the coastal bay behind it.
 */
import * as THREE from 'three'
import {
  buildPlayerShip, disposeShipGroup, makeGlowTexture, setShipBlueprint,
  type PlayerShipModel,
} from '~/themes/ships/three'
import {
  applyShipFlair, shipById, shipHardpoints, STARTER_SHIP,
  type ShipDef,
} from '~/themes/ships/ships'
import { createPixelPipeline, project, type PixelPipeline } from '~/themes/starfox/pixel'
import { createPixelStage, type PixelStage } from '~/themes/base/pixel/stage'
import { createBaySim } from './baySim'
import { VIEWER_AMBIENT } from './pixel'

const props = withDefaults(defineProps<{
  shipId: string
  flairId?: string
  blueprint?: boolean
  active?: boolean
  locked?: boolean
}>(), {
  flairId: 'factory',
  blueprint: false,
  active: true,
  locked: false,
})

const emit = defineEmits<{
  (e: 'reset'): void
}>()

const { isTouch } = useInputMode()
const canvas = ref<HTMLCanvasElement | null>(null)

const shipName = computed(() => (shipById(props.shipId) ?? shipById(STARTER_SHIP)!).name)
const yawDeg = ref(0)
const pitchDeg = ref(8)
const burnPct = ref(0)

const sim = createBaySim(1337)

let renderer: THREE.WebGLRenderer | null = null
let glCanvas: HTMLCanvasElement | null = null
let pipeline: PixelPipeline | null = null
let stage: PixelStage | null = null
let scene: THREE.Scene | null = null
let camera: THREE.PerspectiveCamera | null = null
let model: PlayerShipModel | null = null
let fxGroup: THREE.Group | null = null
let afterburnerGroup: THREE.Group | null = null
let flameOuter: THREE.Mesh | null = null
let flameCore: THREE.Mesh | null = null
let scanRing: THREE.Mesh | null = null
let padSpinner: THREE.Group | null = null
let padStone: THREE.Mesh | null = null
let padRing: THREE.Mesh | null = null
let boltPool: THREE.Mesh[] = []
let sparkPool: THREE.Mesh[] = []
let sharedBoltGeo: THREE.BufferGeometry | null = null
let sharedBoltMat: THREE.MeshBasicMaterial | null = null
let sharedSparkGeo: THREE.BufferGeometry | null = null
let sharedSparkMat: THREE.MeshBasicMaterial | null = null
let glowTex: THREE.Texture | null = null
let skyNormalTex: THREE.CanvasTexture | null = null
let skyBlueprintTex: THREE.CanvasTexture | null = null
let padDisposables: { geo: THREE.BufferGeometry, mat: THREE.Material }[] = []

let activeColors = { hull: '#2ff3ff', trim: '#2ff3ff', glow: '#2ff3ff', cockpit: '#ffffff' }
let observer: ResizeObserver | undefined
let raf = 0
let last = 0
let hudTick = 0
let reduced = false
let disposed = false
let fallback2d = false

let activePointerId: number | null = null
let lastPX = 0
let lastPY = 0
let dragTravel = 0
let lastTapAt = 0

const tmp = new THREE.Vector3()

function hexNum(css: string): number {
  return Number.parseInt(css.slice(1), 16)
}

function fmtAngle(deg: number): string {
  const sign = deg > 0 ? '+' : deg < 0 ? '-' : ' '
  return `${sign}${String(Math.abs(deg)).padStart(3, '0')}°`
}

function currentStyledDef(): ShipDef {
  const base = shipById(props.shipId) ?? shipById(STARTER_SHIP)!
  return applyShipFlair(base, props.flairId)
}

function makeSky(blueprint: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 4
  c.height = 64
  const g = c.getContext('2d')!
  const grad = g.createLinearGradient(0, 0, 0, 64)
  if (blueprint) {
    grad.addColorStop(0, '#0b0616')
    grad.addColorStop(0.55, '#163a52')
    grad.addColorStop(1, '#1a2f78')
  } else {
    grad.addColorStop(0, '#0b0616')
    grad.addColorStop(0.55, '#1c1030')
    grad.addColorStop(1, '#2a1a4c')
  }
  g.fillStyle = grad
  g.fillRect(0, 0, 4, 64)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function detachSharedFx(): void {
  if (fxGroup && fxGroup.parent) fxGroup.parent.remove(fxGroup)
  if (afterburnerGroup && afterburnerGroup.parent) afterburnerGroup.parent.remove(afterburnerGroup)
}

function clearModel(): void {
  if (!model || !scene) return
  detachSharedFx()
  scene.remove(model.root)
  disposeShipGroup(model.root)
  model = null
}

function initSharedFx(): void {
  fxGroup = new THREE.Group()
  sharedBoltGeo = new THREE.CylinderGeometry(0.085, 0.085, 1.45, 5)
  sharedBoltGeo.rotateX(Math.PI / 2)
  sharedBoltMat = new THREE.MeshBasicMaterial({ color: 0x2ff3ff })
  boltPool = []
  for (let i = 0; i < 24; i++) {
    const m = new THREE.Mesh(sharedBoltGeo, sharedBoltMat)
    m.visible = false
    fxGroup.add(m)
    boltPool.push(m)
  }

  sharedSparkGeo = new THREE.BoxGeometry(0.14, 0.14, 0.34)
  sharedSparkMat = new THREE.MeshBasicMaterial({ color: 0xffd23f })
  sparkPool = []
  for (let i = 0; i < 28; i++) {
    const m = new THREE.Mesh(sharedSparkGeo, sharedSparkMat)
    m.visible = false
    fxGroup.add(m)
    sparkPool.push(m)
  }

  // Dual-layer plasma afterburner cones attached behind the engine nozzle (+Z).
  afterburnerGroup = new THREE.Group()
  const outerGeo = new THREE.ConeGeometry(0.52, 2.4, 6, 1, true)
  outerGeo.rotateX(Math.PI / 2)
  const outerMat = new THREE.MeshBasicMaterial({
    color: 0x2ff3ff,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
  })
  flameOuter = new THREE.Mesh(outerGeo, outerMat)
  flameOuter.position.z = 1.2

  const coreGeo = new THREE.ConeGeometry(0.26, 1.5, 6, 1, true)
  coreGeo.rotateX(Math.PI / 2)
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xfff1b0,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
  })
  flameCore = new THREE.Mesh(coreGeo, coreMat)
  flameCore.position.z = 0.75

  afterburnerGroup.add(flameOuter, flameCore)
  afterburnerGroup.visible = false
  padDisposables.push(
    { geo: outerGeo, mat: outerMat },
    { geo: coreGeo, mat: coreMat },
  )
}

function buildPad(): void {
  if (!scene) return
  const stoneGeo = new THREE.CylinderGeometry(3.35, 3.65, 0.35, 24)
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x3a2f70,
    roughness: 0.9,
    metalness: 0.1,
    flatShading: true,
  })
  padStone = new THREE.Mesh(stoneGeo, stoneMat)
  padStone.position.set(0, -1.75, 0)

  const ringGeo = new THREE.TorusGeometry(2.85, 0.08, 4, 40)
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xff2fa0 })
  padRing = new THREE.Mesh(ringGeo, ringMat)
  padRing.rotation.x = Math.PI / 2
  padRing.position.set(0, -1.56, 0)

  // Turntable calibration pips rotating subtly around the rim.
  padSpinner = new THREE.Group()
  padSpinner.position.set(0, -1.55, 0)
  const pipGeo = new THREE.BoxGeometry(0.14, 0.08, 0.34)
  const pipMat = new THREE.MeshBasicMaterial({ color: 0x2ff3ff })
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    const pip = new THREE.Mesh(pipGeo, pipMat)
    pip.position.set(Math.sin(a) * 3.16, 0, Math.cos(a) * 3.16)
    pip.rotation.y = a
    padSpinner.add(pip)
  }

  // Holographic horizontal laser scanner ring (visible in blueprint mode).
  const scanGeo = new THREE.TorusGeometry(4.1, 0.055, 4, 36)
  const scanMat = new THREE.MeshBasicMaterial({ color: 0x2ff3ff })
  scanRing = new THREE.Mesh(scanGeo, scanMat)
  scanRing.rotation.x = Math.PI / 2
  scanRing.visible = false

  scene.add(padStone, padRing, padSpinner, scanRing)
  padDisposables.push(
    { geo: stoneGeo, mat: stoneMat },
    { geo: ringGeo, mat: ringMat },
    { geo: pipGeo, mat: pipMat },
    { geo: scanGeo, mat: scanMat },
  )
}

function syncVisualModes(): void {
  if (!scene) return
  const bp = props.blueprint
  scene.background = bp ? skyBlueprintTex : skyNormalTex
  if (model) setShipBlueprint(model.root, bp, bp ? activeColors.hull : activeColors.trim)
  if (padStone) {
    const mat = padStone.material as THREE.MeshStandardMaterial
    mat.wireframe = bp
    mat.color.setHex(bp ? 0x1b4560 : 0x3a2f70)
    mat.needsUpdate = true
  }
  if (padRing) {
    const mat = padRing.material as THREE.MeshBasicMaterial
    mat.color.setHex(bp ? 0x2ff3ff : props.locked ? 0xffd23f : 0xff2fa0)
  }
  if (scanRing) scanRing.visible = bp
}

function buildShip(): void {
  if (!scene || !glowTex) return
  clearModel()
  sim.clearFx()
  const base = shipById(props.shipId) ?? shipById(STARTER_SHIP)!
  const styled = currentStyledDef()
  activeColors = styled.colors
  model = buildPlayerShip(base, glowTex, { flairId: props.flairId, hangarLighting: true })
  // At pixel size the additive halo quantizes to a grey disc; the stage's
  // light map and our 3D plasma cone carry the thruster glow cleanly instead.
  model.engine.visible = false
  const hp = shipHardpoints(base.id)
  model.root.position.set(0, -0.35, hp.viewerZ)
  scene.add(model.root)

  if (fxGroup) model.root.add(fxGroup)
  if (afterburnerGroup) {
    afterburnerGroup.position.set(hp.engine[0], hp.engine[1], hp.engine[2])
    model.bank.add(afterburnerGroup)
  }
  if (sharedBoltMat) sharedBoltMat.color.setHex(hexNum(styled.colors.hull))
  if (flameOuter) (flameOuter.material as THREE.MeshBasicMaterial).color.setHex(hexNum(styled.colors.glow))
  syncVisualModes()
}

function pushLights(time: number): void {
  if (!stage || !camera || !model) return
  const s = stage
  const snap = sim.state
  const add = (v: THREE.Vector3, r: number, color: string, a: number) => {
    const p = project(camera!, s.vw, s.vh, v.x, v.y, v.z, r, 2, 46)
    if (p) s.light(p.x, p.y, p.r, color, a)
  }

  // Primary engine bloom — swells dramatically under afterburner surge.
  const baseFlicker = reduced ? 0.8 : 0.72 + Math.sin(time * 29) * 0.12
  const engRadius = 1.6 + snap.burnLevel * 2.2
  const engAlpha = Math.min(1, baseFlicker + snap.burnLevel * 0.35)
  add(model.engine.getWorldPosition(tmp), engRadius, activeColors.glow, engAlpha)
  if (snap.burnLevel > 0.15) {
    add(tmp.set(0, -0.1, 2.6).applyMatrix4(model.bank.matrixWorld), 1.4 + snap.burnLevel * 1.4, '#ffd23f', snap.burnLevel * 0.75)
  }

  // Pad ring illumination.
  const padColor = props.blueprint ? '#2ff3ff' : props.locked ? '#ffd23f' : '#ff2fa0'
  const padBoost = 0.35 + snap.burnLevel * 0.22
  add(tmp.set(0, -1.5, 0), 3.3, padColor, padBoost)
  add(tmp.set(-2.8, -1.4, 1.2), 1.25, padColor, 0.32)
  add(tmp.set(2.8, -1.4, 1.2), 1.25, padColor, 0.32)

  // Wingtip / chin gun muzzle lamps + test-fire flash flare.
  const hp = shipHardpoints(props.shipId)
  const flashBoost = snap.muzzleFlash
  for (let i = 0; i < hp.muzzles.length; i++) {
    const [mx, my, mz] = hp.muzzles[i]!
    tmp.set(mx, my, mz).applyMatrix4(model.bank.matrixWorld)
    const tipColor = flashBoost > 0.1 ? '#fff4ff' : (i === 0 ? activeColors.hull : activeColors.glow)
    add(tmp, 0.55 + flashBoost * 1.5, tipColor, Math.min(1, 0.65 + flashBoost * 0.45))
  }

  // Project dynamic lights for live flying laser bolts (capped at 6 for fill-rate budget).
  const boltCount = Math.min(6, snap.bolts.length)
  for (let i = 0; i < boltCount; i++) {
    const b = snap.bolts[i]!
    tmp.set(b.x, b.y, b.z).applyMatrix4(model.root.matrixWorld)
    add(tmp, b.heavy ? 1.5 : 1.1, activeColors.hull, 0.85)
  }

  // Sweeping blueprint holographic laser scan glow.
  if (props.blueprint) {
    add(tmp.set(0, snap.scanY, 0), 3.0, '#2ff3ff', 0.48)
  }
}

/** Crisp 2D pixel schematic fallback when WebGL is unavailable on a device. */
function drawFallback2d(time: number): void {
  const el = canvas.value
  if (!el) return
  const g = el.getContext('2d')
  if (!g) return
  const w = el.width
  const h = el.height
  if (w < 2 || h < 2) return
  const snap = sim.state
  g.fillStyle = props.blueprint ? '#10243d' : '#140b26'
  g.fillRect(0, 0, w, h)
  const cx = w / 2
  const cy = h / 2 + snap.hoverY * 24
  const scale = Math.min(w, h) * 0.24
  const vandal = (shipById(props.shipId)?.variant ?? 'dart') === 'vandal'
  g.save()
  g.translate(cx, cy)
  g.rotate(Math.sin(snap.rotY) * 0.22)
  g.strokeStyle = props.blueprint ? '#2ff3ff' : activeColors.trim
  g.fillStyle = props.blueprint ? 'rgba(27, 69, 96, 0.4)' : '#271f50'
  g.lineWidth = Math.max(2, Math.round(scale * 0.05))
  g.beginPath()
  g.moveTo(0, -scale * 1.1)
  g.lineTo(scale * (vandal ? 1.45 : 1.15), scale * 0.45)
  g.lineTo(scale * 0.4, scale * 0.8)
  g.lineTo(-scale * 0.4, scale * 0.8)
  g.lineTo(-scale * (vandal ? 1.45 : 1.15), scale * 0.45)
  g.closePath()
  g.fill()
  g.stroke()
  if (snap.burnLevel > 0.05) {
    g.fillStyle = activeColors.glow
    g.fillRect(-scale * 0.22, scale * 0.8, scale * 0.44, scale * (0.4 + snap.burnLevel * 0.7))
  }
  if (props.blueprint) {
    const sy = ((Math.sin(time * 2) * 0.5 + 0.5) * h)
    g.fillStyle = 'rgba(47, 243, 255, 0.35)'
    g.fillRect(0, sy, w, 2)
  }
  g.restore()
}

function draw(time: number): void {
  if (disposed) return
  if (!props.active || document.hidden) {
    raf = 0
    last = 0
    return
  }

  const dt = Math.min((time - (last || time)) / 1000, 0.05)
  last = time
  const snap = sim.step(dt, reduced)

  // Throttle reactive telemetry text to ~10 Hz so Vue never patches at 60 fps.
  if (time - hudTick > 95 || hudTick === 0) {
    hudTick = time
    yawDeg.value = snap.yawDeg
    pitchDeg.value = snap.pitchDeg
    burnPct.value = snap.burnPct
  }

  if (fallback2d) {
    drawFallback2d(time / 1000)
    if (!reduced || snap.needsFrame) raf = requestAnimationFrame(draw)
    else raf = 0
    return
  }

  if (!renderer || !scene || !camera || !pipeline || !stage || !glCanvas) return

  if (model) {
    const hp = shipHardpoints(props.shipId)
    model.root.rotation.y = snap.rotY
    model.root.rotation.x = snap.rotX
    model.root.position.set(
      snap.burnJitterX,
      -0.35 + snap.hoverY + snap.burnJitterY,
      hp.viewerZ,
    )
    model.bank.position.z = snap.recoilZ
    model.bank.rotation.x = snap.burnLevel * 0.1
    model.root.updateMatrixWorld(true)
  }

  // Update pooled bolts & exhaust sparks.
  for (let i = 0; i < boltPool.length; i++) {
    const mesh = boltPool[i]!
    const b = snap.bolts[i]
    if (b) {
      mesh.visible = true
      mesh.position.set(b.x, b.y, b.z)
      const s = b.heavy ? 1.35 : 1
      mesh.scale.set(s, s, 1 + (1 - b.life / b.maxLife) * 0.5)
    } else {
      mesh.visible = false
    }
  }
  for (let i = 0; i < sparkPool.length; i++) {
    const mesh = sparkPool[i]!
    const sp = snap.sparks[i]
    if (sp) {
      mesh.visible = true
      mesh.position.set(sp.x, sp.y, sp.z)
      const k = Math.max(0.25, sp.life / sp.maxLife)
      mesh.scale.set(k, k, k * 1.4)
    } else {
      mesh.visible = false
    }
  }

  // Update live afterburner plasma cone.
  if (afterburnerGroup && flameOuter && flameCore) {
    const active = snap.burnLevel > 0.04
    afterburnerGroup.visible = active
    if (active) {
      const pulse = reduced ? 1 : 0.9 + Math.sin(time * 0.045) * 0.14
      const len = (0.35 + snap.burnLevel * 1.15) * pulse
      const wid = 0.55 + snap.burnLevel * 0.55
      flameOuter.scale.set(wid, wid, len)
      flameOuter.position.z = 1.2 * len
      flameCore.scale.set(wid * 0.85, wid * 0.85, len * 0.9)
      flameCore.position.z = 0.72 * len
    }
  }

  // Rotate turntable rim pips & move blueprint scan ring.
  if (padSpinner && !reduced) {
    padSpinner.rotation.y += dt * (0.35 + snap.burnLevel * 2.2)
  }
  if (scanRing && props.blueprint) {
    scanRing.position.y = snap.scanY
    const pulse = 0.96 + Math.sin(time * 0.008) * 0.04
    scanRing.scale.set(pulse, pulse, 1)
  }

  pipeline.render(scene, camera)
  const g = stage.begin()
  g.drawImage(glCanvas, 0, 0)
  pushLights(time / 1000)
  // Keep after-light crisp laser bolts readable even in dark corners.
  stage.present({ ambient: props.blueprint ? '#9cc4e8' : VIEWER_AMBIENT })

  if (!reduced || snap.needsFrame) raf = requestAnimationFrame(draw)
  else raf = 0
}

function kick(): void {
  if (!raf && !disposed && props.active) {
    last = 0
    raf = requestAnimationFrame(draw)
  }
}

function backdropScale(dpr: number): number {
  const w = window.innerWidth
  const h = window.innerHeight
  return Math.max(1, Math.floor(Math.min((w * dpr) / (w < 600 ? 160 : 240), (h * dpr) / 180)))
}

function resize(w: number, h: number): void {
  if (w < 4 || h < 4) return
  if (fallback2d) {
    const el = canvas.value
    if (!el) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    el.width = Math.round(w * dpr)
    el.height = Math.round(h * dpr)
    drawFallback2d(performance.now() / 1000)
    return
  }
  if (!stage || !pipeline || !camera) return
  const dpr = canvasPixelRatio(3)
  const S = backdropScale(dpr)
  stage.resize(w, h, dpr, Math.round(w * dpr) / (S + 0.001), 1)
  pipeline.setSize(stage.vw, stage.vh)
  camera.aspect = stage.vw / stage.vh
  camera.fov = camera.aspect < 1.35 ? 37 : camera.aspect < 1.7 ? 32 : 28
  camera.updateProjectionMatrix()
  if (reduced) {
    last = 0
    draw(performance.now())
  }
}

function onPointerDown(e: PointerEvent): void {
  if (e.pointerType === 'mouse' && e.button !== 0) return
  if (activePointerId !== null) return
  activePointerId = e.pointerId
  lastPX = e.clientX
  lastPY = e.clientY
  dragTravel = 0
  canvas.value?.setPointerCapture(e.pointerId)
  sim.beginDrag()
  kick()
}

function onPointerMove(e: PointerEvent): void {
  if (activePointerId !== e.pointerId) return
  const dx = e.clientX - lastPX
  const dy = e.clientY - lastPY
  dragTravel += Math.hypot(dx, dy)
  sim.drag(dx, dy)
  lastPX = e.clientX
  lastPY = e.clientY
  kick()
}

function onPointerUp(e: PointerEvent): void {
  if (activePointerId !== e.pointerId) return
  activePointerId = null
  sim.endDrag()
  if (e.pointerType !== 'mouse' && dragTravel < 12) {
    const now = performance.now()
    if (now - lastTapAt < 320) {
      lastTapAt = 0
      resetView()
      return
    }
    lastTapAt = now
  } else {
    lastTapAt = 0
  }
  kick()
}

function onDoubleClick(): void {
  resetView()
}

function onVisibilityChange(): void {
  if (!document.hidden && props.active) kick()
}

function fire(): void {
  const def = shipById(props.shipId) ?? shipById(STARTER_SHIP)!
  const hp = shipHardpoints(def.id)
  sim.fireVolley(hp.muzzles, def.variant === 'vandal')
  kick()
}

function setBurnHeld(held: boolean): void {
  sim.setBurnHeld(held)
  if (held) kick()
}

function pulseBurn(seconds = 1.25): void {
  sim.pulseBurn(seconds)
  kick()
}

function resetView(): void {
  sim.resetView()
  emit('reset')
  kick()
}

defineExpose({ fire, setBurnHeld, pulseBurn, resetView })

onMounted(() => {
  reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  sim.setBlueprint(props.blueprint)
  activeColors = currentStyledDef().colors
  const el = canvas.value
  if (!el) return
  glCanvas = document.createElement('canvas')
  try {
    renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: false, powerPreference: 'low-power' })
  } catch {
    fallback2d = true
  }

  if (!fallback2d && renderer) {
    pipeline = createPixelPipeline(renderer)
    stage = createPixelStage(el, { bg: '#0b0616' })
    scene = new THREE.Scene()
    skyNormalTex = makeSky(false)
    skyBlueprintTex = makeSky(true)
    scene.background = props.blueprint ? skyBlueprintTex : skyNormalTex
    camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100)
    camera.position.set(0, 3.0, 11.4)
    camera.lookAt(0, -0.3, 0)

    scene.add(new THREE.HemisphereLight(0xb9a8ff, 0x1c1030, 1.45))
    const key = new THREE.DirectionalLight(0x6ff6ff, 2.25)
    key.position.set(4, 6, 5)
    scene.add(key)
    const rim = new THREE.DirectionalLight(0xff5fb8, 1.85)
    rim.position.set(-5, 2, -4)
    scene.add(rim)

    glowTex = makeGlowTexture()
    initSharedFx()
    buildPad()
    buildShip()
  }

  observer = new ResizeObserver(() => {
    const r = el.getBoundingClientRect()
    if (r.width > 0 && r.height > 0) resize(r.width, r.height)
  })
  observer.observe(el)
  const r = el.getBoundingClientRect()
  if (r.width > 0 && r.height > 0) resize(r.width, r.height)

  el.addEventListener('pointerdown', onPointerDown)
  el.addEventListener('dblclick', onDoubleClick)
  window.addEventListener('pointermove', onPointerMove, { passive: true })
  window.addEventListener('pointerup', onPointerUp, { passive: true })
  window.addEventListener('pointercancel', onPointerUp, { passive: true })
  document.addEventListener('visibilitychange', onVisibilityChange)
  kick()
})

onBeforeUnmount(() => {
  disposed = true
  cancelAnimationFrame(raf)
  observer?.disconnect()
  canvas.value?.removeEventListener('pointerdown', onPointerDown)
  canvas.value?.removeEventListener('dblclick', onDoubleClick)
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerup', onPointerUp)
  window.removeEventListener('pointercancel', onPointerUp)
  document.removeEventListener('visibilitychange', onVisibilityChange)
  clearModel()
  sharedBoltGeo?.dispose()
  sharedBoltMat?.dispose()
  sharedSparkGeo?.dispose()
  sharedSparkMat?.dispose()
  for (const d of padDisposables) {
    d.geo.dispose()
    d.mat.dispose()
  }
  padDisposables = []
  glowTex?.dispose()
  skyNormalTex?.dispose()
  skyBlueprintTex?.dispose()
  pipeline?.dispose()
  renderer?.dispose()
  renderer = null
  scene = null
})

watch(() => [props.shipId, props.flairId], () => {
  if (!fallback2d) buildShip()
  else activeColors = currentStyledDef().colors
  kick()
})

watch(() => [props.blueprint, props.locked], () => {
  sim.setBlueprint(props.blueprint)
  if (!fallback2d) syncVisualModes()
  kick()
})

watch(() => props.active, (on) => {
  if (on) {
    nextTick(() => {
      const el = canvas.value
      if (el) {
        const r = el.getBoundingClientRect()
        if (r.width > 0 && r.height > 0) resize(r.width, r.height)
      }
      kick()
    })
  } else {
    sim.setBurnHeld(false)
    cancelAnimationFrame(raf)
    raf = 0
  }
})
</script>

<style scoped>
.hg-viewer-wrap {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 0;
  background: #0b0616;
  overflow: hidden;
  box-shadow:
    0 -2px 0 0 rgba(47, 243, 255, .5),
    0 2px 0 0 rgba(47, 243, 255, .5),
    -2px 0 0 0 rgba(47, 243, 255, .5),
    2px 0 0 0 rgba(47, 243, 255, .5);
}

.hg-viewer-wrap--blueprint {
  box-shadow:
    0 -2px 0 0 var(--hg-accent),
    0 2px 0 0 var(--hg-accent),
    -2px 0 0 0 var(--hg-accent),
    2px 0 0 0 var(--hg-accent);
}

.hg-viewer-wrap--locked {
  box-shadow:
    0 -2px 0 0 rgba(255, 210, 63, .65),
    0 2px 0 0 rgba(255, 210, 63, .65),
    -2px 0 0 0 rgba(255, 210, 63, .65),
    2px 0 0 0 rgba(255, 210, 63, .65);
}

.hg-viewer {
  display: block;
  width: 100%;
  height: 100%;
  touch-action: none;
  cursor: grab;
}

.hg-viewer:active { cursor: grabbing; }

.hg-viewer-hud {
  position: absolute;
  top: 8px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  pointer-events: none;
  font-size: 16px;
  line-height: 16px;
  text-shadow: 2px 2px 0 #0b0616;
  font-variant-numeric: tabular-nums;
}

.hg-viewer-hud--tl { left: 8px; align-items: flex-start; }
.hg-viewer-hud--tr { right: 8px; align-items: flex-end; }

.hg-viewer-tag {
  color: var(--hg-accent);
}

.hg-viewer-tag--bp {
  color: var(--hg-gold);
}

.hg-viewer-burn {
  color: var(--hg-pink);
}

.hg-viewer-angle {
  color: var(--hg-text-muted);
  font-size: 16px;
}

.hg-viewer-cue {
  position: absolute;
  left: 8px;
  right: 8px;
  bottom: 6px;
  margin: 0;
  text-align: center;
  pointer-events: none;
  font-size: 16px;
  line-height: 16px;
  color: var(--hg-text-subtle);
  text-shadow: 2px 2px 0 #0b0616;
}

@media (max-width: 480px) {
  .hg-viewer-hud--tr { display: none; }
}
</style>
