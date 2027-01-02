/** The view west from the terrace. The still coast is printed once. Only the light moves. */
import * as THREE from 'three'

function coast() {
  const canvas = document.createElement('canvas')
  const w = canvas.width = 576
  canvas.height = 224
  const g = canvas.getContext('2d')!
  const horizon = 140
  g.translate(0, horizon)
  let seed = 598
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const dot = (x: number, y: number, ink: string, width = 1, height = 1) => {
    g.fillStyle = ink
    g.fillRect(Math.floor(x), Math.floor(y), width, height)
  }
  const wash = (start: number, end: number, from: string, to: string) => {
    const grad = g.createLinearGradient(0, start, 0, end)
    grad.addColorStop(0, from)
    grad.addColorStop(1, to)
    g.fillStyle = grad
    g.fillRect(0, start, w, end - start)
  }
  wash(-horizon, -62, '#0d0925', '#121031')
  wash(-62, 0, '#121031', '#423669')
  wash(0, 84, '#232459', '#100f2b')
  for (let i = 0; i < 400; i++) {
    dot(rand() * w, rand() * 64, i % 2 ? '#6b72a427' : '#0d0a2b3f', 2 + Math.floor(rand() * 22))
  }

  // Long, flat banks of cloud. The last light catches their tops.
  for (const [x, y, length, height] of [
    [22, -15, 115, 8], [134, -12, 84, 4], [252, -22, 91, 4],
    [355, -21, 140, 9], [454, -32, 100, 5], [509, -45, 174, 12], [576, -36, 65, 7],
  ] as const) {
    for (let i = -length / 2; i < length / 2; i++) {
      const t = i / length
      const h = Math.round((1 - 4 * t * t) * height * (0.51 + 0.26 * Math.cos(17 * t) + 0.19 * Math.sin(49 * t + y) + rand() * 0.1))
      if (!h) continue
      dot(x + i, y - h, '#473b72', 1, h)
      dot(x + i, y - h, '#65558c', 1, Math.ceil(h * 0.34))
      if (h > 3 && i % 7) dot(x + i, y - h, '#977197')
    }
    for (let i = 0; i < 8; i++) dot(x + (rand() - 0.6) * length, y + rand() * 4, '#52457a', 6 + Math.floor(rand() * 18))
  }

  // Layered ridges and a few small islands, then the lights on each shore.
  const ridge = (cx: number, base: number, radius: number, height: number, ink: string, rim: string) => {
    let rough = 0
    for (let dx = -radius; dx < radius; dx++) {
      if (dx % 3 === 0) rough = rough * 0.65 + rand() * 2 - 1
      const x = cx + dx
      const scale = 1 - Math.abs(dx / radius)
      const h = Math.round(scale * (height * (0.9 + 0.17 * Math.sin(0.17 * x) + 0.11 * Math.sin(0.38 * x)) + rough))
      dot(x, base - h, ink, 1, h + 1)
      if (h > 2) dot(x, base - h, rim)
    }
  }
  for (let x = 0; x < w + 65; x += 60) ridge(x, 0, 92, 10 + Math.round(rand() * 14), '#292350', '#9f5681')
  for (let x = -10; x < w + 62; x += 83) ridge(x, 0, 84, 9 + Math.round(rand() * 13), '#171538', '#383262')

  // Reflections are broken rows of amber pixels. The shader rocks the rows in the water.
  for (const [x, y, r, h] of [
    [65, 1, 55, 9], [472, 0, 38, 6], [550, 0, 61, 16], [15, 18, 38, 10],
    [94, 15, 27, 7], [519, 23, 31, 7], [580, 14, 35, 9], [144, 33, 44, 11],
  ] as const) {
    ridge(x, y, r, h, '#0e0e2b', '#201d48')
    for (let i = 0; i < r / 3; i++) {
      const at = x + (rand() - 0.5) * r
      dot(at, y - 1 - rand() * h * 0.25, i % 3 ? '#ffac4b' : '#fff7b5', 1 + i % 2)
      for (let j = 1; j < 14; j++) {
        if (rand() < 0.38) dot(at + rand() * 3 - 1, y + j, j < 4 ? '#db865b' : '#a36e72', 1 + j % 2)
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.magFilter = tex.minFilter = THREE.NearestFilter
  tex.generateMipmaps = false
  return tex
}

const vertexShader = /* glsl */ `
varying vec2 vPoint;
varying float vAspect;
void main() {
  vPoint = vec2(uv.x, 1.0 - uv.y);
  vAspect = projectionMatrix[1][1] / projectionMatrix[0][0];
  gl_Position = vec4(position.xy, 1.0, 1.0);
}
`

// Like the paper sheets, keep the stair-step edges and shimmer on the same low-resolution grid.
// The texture holds display inks directly, matching the stage's sRGB output.
const fragmentShader = /* glsl */ `
uniform sampler2D uCoast;
uniform float uTime;
uniform float uFront;
varying vec2 vPoint;
varying float vAspect;

float hash(vec2 p) {
  vec3 q = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

void main() {
  float narrow = 1.0 - smoothstep(1.0, 1.32, vAspect);
  float line = 0.44 + 0.055 * narrow;
  vec2 uv = vPoint + vec2(0., (1.0 - uFront) * 0.34);
  float y = uv.y - line;
  vec2 grid = vec2(320.0 * vAspect, 320.0);
  vec2 px = floor(uv * grid);
  vec2 p = (px + 0.5) / grid;
  vec2 paper = vec2(uv.x, 1.0 - (140.0 + (320.0 + narrow * 155.0) * y) / 224.0);
  float t = uTime;
  if (y > 0.) {
    float wave = hash(vec2(px.y, 2.0));
    paper.x += floor(1.4 * sin(1.35*t + wave * 16.0) + 0.5) / 576.0;
  }
  vec3 ink = texture2D(uCoast, paper).rgb;
  if (y < -0.07) {
    // Sparse small stars. Only a few catch the light at once.
    vec2 cell = floor(px / 19.);
    float star = hash(cell);
    vec2 d = abs(mod(px, 19.) - floor(vec2(hash(cell+1.), hash(cell+2.)) * 15.) - 2.);
    float light = 1.0 - step(0.5, d.x + d.y);
    if (star > 0.95) light += 0.4 * (1.0 - step(1.5, d.x + d.y));
    ink += vec3(.86,.84,1.) * light * step(.54, star) * smoothstep(.39,.68,p.x)
      * (.44 + .29 * sin(t * (0.9 + star) + 60.0 * star));

    // A curtain of sea-green light, lilac at the high edge, folded in the wind.
    float x = p.x;
    float low = 0.323 + narrow * 0.066 - (x - 0.53) * (0.58 - narrow * 0.46)
      + 0.013 * sin(38.0*x + t*.22) + 0.006 * sin(83.0*x - t*.31);
    float h = low - p.y;
    float fade = smoothstep(.48 - .27*narrow,.65 - .14*narrow,x) * (1.0 - smoothstep(.76,.9,x));
    float ray = .63 + .24 * sin(182.*x + .91*t) + .48 * hash(vec2(px.x, 1.));
    ink += fade * ray * smoothstep(.067 + .21*narrow, .15 + .18*narrow, p.y) * smoothstep(-.008,.011,h) * (
      vec3(.32,.77,.48) * exp(-18.0 * abs(h)) + vec3(.23,.06,.39) * exp(-32.0 * abs(h-.05))
    );

    vec2 m = (p - vec2(.91, .14 + narrow * .19)) * vec2(vAspect, 1.);
    float r = .032 - .01 * narrow;
    ink += vec3(.13, .08, .04) * exp(-24. * length(m));
    if (length(m) < r && length(m + vec2(.33,.27)*r) > .99*r) ink = vec3(1.,.933,.69);
  }
  gl_FragColor = vec4(ink, smoothstep(.08, .85, uFront));
}
`

/** Behind the opaque town, after the regular outdoor sky but before the glass, lamps and sprites. */
export function terraceSky() {
  const sheet = coast()
  const uniforms = { uCoast: { value: sheet }, uFront: { value: 0 }, uTime: { value: 0 } }
  const mat = new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, transparent: true, depthWrite: false })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat)
  mesh.frustumCulled = false
  mesh.renderOrder = -10
  mesh.name = 'terrace-sky'
  return {
    mesh,
    update(front: number, time: number) {
      mesh.visible = front > 0
      uniforms.uFront.value = front
      uniforms.uTime.value = time
    },
    dispose() {
      sheet.image.width = sheet.image.height = 0
      sheet.dispose()
      mat.dispose()
      mesh.geometry.dispose()
    },
  }
}
