/**
 * Decorative cut-paper art for the page.
 *
 * Every piece is a standalone SVG document served as a data-URI image, so the
 * paper, crumple and paint filters are rasterised once by the browser and then
 * cached like any other image. Nothing here is a live filter in the DOM, which
 * keeps scrolling and the hold-to-scream animation cheap.
 *
 * The shapes are generated from small seeded generators, so they are lopsided
 * and hand-made looking, but identical on every render.
 */

const toDataUri = (svg: string): string =>
  `data:image/svg+xml,${encodeURIComponent(svg)}`

const svgDocument = (
  viewBox: string,
  width: number,
  height: number,
  body: string,
): string =>
  toDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${width}" height="${height}">${body}</svg>`,
  )

const round = (value: number): number => Math.round(value * 10) / 10

type Point = readonly [number, number]

const pathFrom = (points: ReadonlyArray<Point>): string =>
  `M${points.map(([x, y]) => `${round(x)} ${round(y)}`).join('L')}Z`

/** Park–Miller generator; `between(a, b)` returns a number in [a, b). */
const seeded = (seed: number) => {
  let state = seed * 9973 + 12345
  const next = (): number => {
    state = (state * 16807) % 2147483647
    return state / 2147483647
  }
  for (let warmUp = 0; warmUp < 8; warmUp++) next()
  return (from: number, to: number): number => from + next() * (to - from)
}

// PALETTE

const INK = '#141310'
const YELLOW = '#F6F45A'
const GOLD = '#FFCF00'
const PINK = '#EDBDB4'
const BRICK = '#A8402F'
const ROSE = '#D46F6C'
const SAGE = '#9FB08A'
const OLIVE = '#6C6A2C'
const CREAM = '#FFF8DC'

// FILTERS

/** Scissor-cut edge with a slight wobble, plus soft crumple shading. */
const PAPER_FILTER = `<filter id="paper" x="-8%" y="-8%" width="116%" height="116%" color-interpolation-filters="sRGB">
<feTurbulence type="fractalNoise" baseFrequency=".6" numOctaves="2" seed="2" result="fine"/>
<feDisplacementMap in="SourceGraphic" in2="fine" scale="1.6" xChannelSelector="R" yChannelSelector="G" result="cut"/>
<feTurbulence type="fractalNoise" baseFrequency=".045" numOctaves="3" seed="5" result="big"/>
<feDiffuseLighting in="big" surfaceScale="1.3" lighting-color="#fff" result="light"><feDistantLight azimuth="235" elevation="62"/></feDiffuseLighting>
<feComposite in="light" in2="cut" operator="arithmetic" k1="1.12" k2="0" k3="0" k4="0"/>
</filter>`

/** Crumpled tissue paper for the pink women. */
const CRUMPLE_FILTER = `<filter id="crumple" x="-4%" y="-4%" width="108%" height="108%" color-interpolation-filters="sRGB">
<feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="1" seed="9" result="fine"/>
<feDisplacementMap in="SourceGraphic" in2="fine" scale="1.4" xChannelSelector="R" yChannelSelector="G" result="cut"/>
<feTurbulence type="turbulence" baseFrequency=".022" numOctaves="4" seed="12" result="big"/>
<feDiffuseLighting in="big" surfaceScale="2" lighting-color="#fff" result="light"><feDistantLight azimuth="225" elevation="58"/></feDiffuseLighting>
<feComposite in="light" in2="cut" operator="arithmetic" k1="1.14" k2="0" k3="0" k4="0"/>
</filter>`

/** A cut-paper shadow: a crisp offset plus a soft lift. */
const LIFT_FILTER = `<filter id="lift" x="-15%" y="-15%" width="135%" height="140%" color-interpolation-filters="sRGB">
<feDropShadow dx="1" dy="2" stdDeviation="0" flood-color="${INK}" flood-opacity=".22" result="crisp"/>
<feDropShadow in="crisp" dx="2" dy="5" stdDeviation="3" flood-color="${INK}" flood-opacity=".12"/>
</filter>`

/**
 * Gouache on paper: a brushy outline, dry-brush gaps where the bristles ran
 * out of paint (so some paper shows through), and a soft raised ripple lit
 * from the top left. It runs once per swatch, over all of its strokes; the
 * region is the swatch's own viewBox.
 */
const gouacheFilter = (seed: number): string => `<filter id="gouache" filterUnits="userSpaceOnUse" x="-24" y="-24" width="248" height="226" color-interpolation-filters="sRGB">
<feTurbulence type="fractalNoise" baseFrequency=".022 .045" numOctaves="2" seed="${seed}" result="wobble"/>
<feDisplacementMap in="SourceGraphic" in2="wobble" scale="24" xChannelSelector="R" yChannelSelector="G" result="shape"/>
<feTurbulence type="fractalNoise" baseFrequency=".007 .12" numOctaves="2" seed="${seed + 1}" result="bristle"/>
<feColorMatrix in="bristle" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 -10 0 7.3" result="bristleMask"/>
<feComposite in="shape" in2="bristleMask" operator="in" result="dry"/>
<feTurbulence type="fractalNoise" baseFrequency=".018 .05" numOctaves="2" seed="${seed + 2}" result="ridges"/>
<feDiffuseLighting in="ridges" surfaceScale=".8" lighting-color="#fff" result="light"><feDistantLight azimuth="245" elevation="58"/></feDiffuseLighting>
<feComposite in="light" in2="dry" operator="arithmetic" k1="1.1" k2="0" k3="0" k4="0"/>
</filter>`

// STARS

/** A lopsided eight-point star in a 100×100 box. */
const starPath = (seed: number): string => {
  const between = seeded(seed)
  const rotation = between(0, 45)
  const points: Array<Point> = []
  for (let index = 0; index < 16; index++) {
    const angle = ((rotation + index * 22.5 + between(-6, 6)) * Math.PI) / 180
    const radius = index % 2 ? between(15, 21) : between(36, 50)
    points.push([50 + Math.cos(angle) * radius, 50 + Math.sin(angle) * radius])
  }
  return pathFrom(points)
}

export const STAR_PATHS: ReadonlyArray<string> = Array.from(
  { length: 12 },
  (_, index) => starPath(index + 1),
)

const starD = (index: number): string => STAR_PATHS[index % STAR_PATHS.length] ?? ''

/** A cut-paper star with its own shadow, as an image. */
const starDocument = (index: number, fill: string): string =>
  svgDocument(
    '-6 -6 116 116',
    116,
    116,
    `<defs>${PAPER_FILTER}${LIFT_FILTER}</defs><g filter="url(#lift)"><path filter="url(#paper)" fill="${fill}" d="${starD(index)}"/></g>`,
  )

const STAR_IMAGES: ReadonlyArray<string> = STAR_PATHS.map((_, index) =>
  starDocument(index, YELLOW),
)
const GOLD_STAR_IMAGES: ReadonlyArray<string> = STAR_PATHS.map((_, index) =>
  starDocument(index, GOLD),
)

/** One of the twelve star images, built once when the module loads. */
export const starImage = (index: number, gold = false): string =>
  (gold ? GOLD_STAR_IMAGES : STAR_IMAGES)[index % STAR_PATHS.length] ?? ''

/** A fat sixteen-point seal, like a price sticker, with room for a label. */
const burstPath = (seed: number): string => {
  const between = seeded(seed)
  const points: Array<Point> = []
  for (let index = 0; index < 32; index++) {
    const angle = ((index * 11.25 + between(-2, 2)) * Math.PI) / 180
    const radius = index % 2 ? between(38, 41) : between(47, 50)
    points.push([50 + Math.cos(angle) * radius, 50 + Math.sin(angle) * radius])
  }
  return pathFrom(points)
}

/** The hold-to-scream sticker. */
export const HOLD_STAR_IMAGE = svgDocument(
  '-6 -6 116 116',
  116,
  116,
  `<defs>${PAPER_FILTER}${LIFT_FILTER}</defs><g filter="url(#lift)"><path filter="url(#paper)" fill="${YELLOW}" d="${burstPath(21)}"/></g>`,
)

// MOUTH

/*
 * The mouth comes in three layers so it can really open: the black throat at
 * the back, the lower jaw (bottom lip and tongue) and the upper jaw (top lip
 * and teeth). While the scream is held, CSS drops the lower jaw, lifts the
 * upper one a little and stretches the throat behind them. All three share
 * one viewBox, so they stack exactly at rest.
 */

const MOUTH_VIEWBOX = '-6 -6 416 340'

const INNER_MOUTH =
  'M44 156C52 92 126 66 200 72C276 66 350 92 356 156C352 232 292 278 200 280C110 280 48 232 44 156Z'

type Cubic = readonly [Point, Point, Point, Point]

const UPPER_INNER_EDGE: ReadonlyArray<Cubic> = [
  [[44, 156], [52, 92], [126, 66], [200, 72]],
  [[200, 72], [276, 66], [350, 92], [356, 156]],
]

const cubicAt = ([p0, p1, p2, p3]: Cubic, t: number): Point => {
  const u = 1 - t
  const a = u * u * u
  const b = 3 * u * u * t
  const c = 3 * u * t * t
  const d = t * t * t
  return [
    a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0],
    a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1],
  ]
}

/** Where the top lip's inner edge is at `x`, found by bisection. */
const upperEdgeY = (x: number): number => {
  const curve = UPPER_INNER_EDGE[x < 200 ? 0 : 1] ?? UPPER_INNER_EDGE[0]!
  let low = 0
  let high = 1
  for (let step = 0; step < 24; step++) {
    const middle = (low + high) / 2
    if (cubicAt(curve, middle)[0] < x) low = middle
    else high = middle
  }
  return cubicAt(curve, (low + high) / 2)[1]
}

/**
 * Uneven, separately cut top teeth with ink gaps between them. Each one starts
 * well up under the lip, so only its bottom shows, and tilts a little.
 */
const topTeeth = (): { readonly teeth: string; readonly gem: Point } => {
  const between = seeded(77)
  const widths = [31, 35, 41, 39, 34, 30]
  const gaps = [5, 4.5, 6, 4, 5.5]
  const total =
    widths.reduce((sum, width) => sum + width, 0) +
    gaps.reduce((sum, gap) => sum + gap, 0)
  let left = 200 - total / 2 - 3
  let gem: Point = [0, 0]
  const teeth = widths
    .map((width, index) => {
      const right = left + width
      const centre = (left + right) / 2
      const edge = upperEdgeY(centre)
      const isFront = index === 2 || index === 3
      const top = edge - 22
      const bottom = edge + (isFront ? between(25, 28) : between(17, 23))
      const lean = between(-1.6, 1.6)
      const tilt = round(between(-4, 4))
      const corner = Math.min(9, width / 3.4)
      const d =
        `M${round(left)} ${round(top)}` +
        `L${round(right)} ${round(top + between(-2, 2))}` +
        `L${round(right + lean)} ${round(bottom - corner)}` +
        `Q${round(right + lean)} ${round(bottom)} ${round(right + lean - corner)} ${round(bottom + between(-1.5, 1.5))}` +
        `L${round(left + lean + corner)} ${round(bottom)}` +
        `Q${round(left + lean)} ${round(bottom - 1)} ${round(left + lean)} ${round(bottom - corner)}Z`
      if (index === 3) gem = [centre - 7, bottom - 14]
      left = right + (gaps[index] ?? 0)
      return `<path transform="rotate(${tilt} ${round(centre)} ${round(top)})" d="${d}"/>`
    })
    .join('')
  return { teeth, gem }
}

const TOP_TEETH = topTeeth()

/** The black throat, larger than the opening so it still fills it when stretched. */
export const MOUTH_THROAT_IMAGE = svgDocument(
  MOUTH_VIEWBOX,
  416,
  340,
  `<path fill="${INK}" d="M22 156C36 84 120 60 200 62C280 60 364 84 382 156C378 240 300 300 200 302C102 302 30 240 22 156Z"/>`,
)

/** Top lip with the teeth tucked under it, and a tooth gem. */
export const MOUTH_UPPER_IMAGE = svgDocument(
  MOUTH_VIEWBOX,
  416,
  340,
  `<defs>${PAPER_FILTER}${LIFT_FILTER}</defs>
<g filter="url(#lift)"><g filter="url(#paper)">
<g fill="#FFFEF4">${TOP_TEETH.teeth}</g>
<path fill="#D2605D" d="M10 166C20 90 110 30 162 28C178 27 190 40 200 44C210 40 222 27 238 28C290 30 380 90 390 166L356 158C350 92 276 66 200 72C126 66 52 92 44 158Z"/>
</g></g>
<path fill="${GOLD}" transform="translate(${round(TOP_TEETH.gem[0])} ${round(TOP_TEETH.gem[1])}) scale(.17)" d="${starD(0)}"/>`,
)

/** Bottom lip and tongue. The tongue is cut to the opening, so it moves with the lip. */
export const MOUTH_LOWER_IMAGE = svgDocument(
  MOUTH_VIEWBOX,
  416,
  340,
  `<defs>${PAPER_FILTER}${LIFT_FILTER}<clipPath id="inner"><path d="${INNER_MOUTH}"/></clipPath></defs>
<g filter="url(#lift)"><g filter="url(#paper)">
<path clip-path="url(#inner)" fill="${PINK}" d="M36 300C40 212 112 170 200 172C290 170 362 214 364 300Z"/>
<path fill="#B9453B" d="M14 170C30 268 120 318 200 318C280 318 370 268 386 170L356 156C352 232 292 278 200 280C110 280 48 232 44 156Z"/>
</g></g>`,
)

// GOUACHE SWATCHES FOR THE EIGHT STEPS

const SWATCH_COLORS: ReadonlyArray<readonly [string, string, string]> = [
  [SAGE, OLIVE, CREAM],
  [ROSE, PINK, BRICK],
  [OLIVE, BRICK, SAGE],
  [BRICK, ROSE, PINK],
  [ROSE, SAGE, CREAM],
  [SAGE, PINK, OLIVE],
  [BRICK, OLIVE, PINK],
  [PINK, ROSE, SAGE],
]

/**
 * Three brush strokes and a few dry cream dabs. Each stroke is drawn left to
 * right and then tilted only a little, so the filter's horizontal bristle
 * streaks still run roughly along it.
 */
const strokesFor = (index: number): string => {
  const between = seeded(1000 + index * 7919)
  const r = (from: number, to: number): number => round(between(from, to))
  const [main, second, dry] = SWATCH_COLORS[index % SWATCH_COLORS.length] ?? [SAGE, OLIVE, CREAM]
  const stroke = (
    centreX: number,
    centreY: number,
    length: number,
    angle: number,
    color: string,
    width: number,
    opacity = 1,
  ): string => {
    const half = length / 2
    const bow = r(-12, 12)
    const d = `M${round(centreX - half)} ${round(centreY + r(-5, 5))}C${round(centreX - half / 3)} ${round(centreY + bow)} ${round(centreX + half / 3)} ${round(centreY - bow)} ${round(centreX + half)} ${round(centreY + r(-5, 5))}`
    return `<path transform="rotate(${angle} ${round(centreX)} ${round(centreY)})" d="${d}" stroke="${color}" stroke-opacity="${opacity}" stroke-width="${round(width)}" fill="none" stroke-linecap="round"/>`
  }
  const dabs = Array.from({ length: 3 }, () =>
    stroke(r(50, 150), r(60, 130), r(18, 34), r(-14, 14), dry, r(7, 11), 0.35),
  ).join('')
  return (
    stroke(r(96, 104), r(80, 98), r(128, 150), r(-10, 10), main, r(80, 94)) +
    stroke(r(92, 108), r(122, 138), r(100, 124), r(-14, 14), second, r(38, 50)) +
    stroke(r(90, 110), r(42, 58), r(90, 116), r(-14, 14), second, r(20, 28), 0.85) +
    dabs
  )
}

/** The star shape for each step, from the same lopsided set as every other star. */
const STEP_STARS: ReadonlyArray<number> = [0, 1, 2, 3, 9, 10, 11, 5]

/** A gouache patch with a spiky cut-paper star on top; step 4 (Scream) gets the big gold one. */
const swatchDocument = (index: number): string => {
  const isScream = index === 3
  const between = seeded(500 + index * 31)
  const rotation = round(between(-24, 24))
  const scale = isScream ? 2.35 : round(between(2.1, 2.25) * 100) / 100
  return svgDocument(
    '-24 -24 248 226',
    248,
    226,
    `<defs>${gouacheFilter(11 + index * 5)}${PAPER_FILTER}${LIFT_FILTER}</defs>
<g filter="url(#gouache)">${strokesFor(index)}</g>
<g filter="url(#lift)"><path filter="url(#paper)" fill="${isScream ? GOLD : YELLOW}" transform="translate(100 88) rotate(${rotation}) scale(${scale}) translate(-50 -50)" d="${starD(STEP_STARS[index] ?? index)}"/></g>`,
  )
}

/** One gouache swatch per step. Call it once, at module level. */
export const swatchImages = (count: number): ReadonlyArray<string> =>
  Array.from({ length: count }, (_, index) => swatchDocument(index))

// WOMEN HOLDING HANDS

const HAIR: ReadonlyArray<string> = [
  '<circle cx="0" cy="-125" r="6.5"/>',
  '<path d="M-12 -116C-16 -100 -15 -92 -17 -86L17 -86C15 -92 16 -100 12 -116Z"/>',
  '<circle cx="-10" cy="-119" r="6.5"/><circle cx="10" cy="-119" r="6.5"/>',
  '<path d="M-14 -104Q-16 -126 0 -126Q16 -126 14 -104Z"/>',
  '<circle cx="0" cy="-118" r="13.5"/>',
]
const HAIR_BEHIND = 1

const SKIRTS: ReadonlyArray<string> = [
  'M-24 -24Q-12 -20 0 -23Q12 -20 24 -24L8 -80L-8 -80Z',
  'M-20 -30L20 -30L8 -80L-8 -80Z',
  'M-26 -22Q-13 -27 0 -22Q13 -27 26 -22L8 -80L-8 -80Z',
]

/** An upright woman without arms, feet at the origin. */
const standingWoman = (index: number): string => {
  const hair = HAIR[index % HAIR.length] ?? ''
  const body = `<path d="M-8 0L-3 0L-2.5 -30L-7.5 -30Z M8 0L3 0L2.5 -30L7.5 -30Z"/><ellipse cx="-6" cy="-.5" rx="5" ry="3"/><ellipse cx="6" cy="-.5" rx="5" ry="3"/><path d="${SKIRTS[index % SKIRTS.length] ?? ''}"/><path d="M-8 -79L8 -79L11 -97L-11 -97Z"/><rect x="-3.5" y="-104" width="7" height="9"/><circle cx="0" cy="-111" r="11"/>`
  return index % HAIR.length === HAIR_BEHIND ? hair + body : body + hair
}

/**
 * A filled paper strip along the quadratic curve from `start` through
 * `control` to `end`, tapering from `fromWidth` to `toWidth`.
 */
const taperedStrip = (
  start: Point,
  control: Point,
  end: Point,
  fromWidth: number,
  toWidth: number,
): string => {
  const steps = 8
  const left: Array<Point> = []
  const right: Array<Point> = []
  for (let step = 0; step <= steps; step++) {
    const t = step / steps
    const u = 1 - t
    const x = u * u * start[0] + 2 * u * t * control[0] + t * t * end[0]
    const y = u * u * start[1] + 2 * u * t * control[1] + t * t * end[1]
    const dx = 2 * u * (control[0] - start[0]) + 2 * t * (end[0] - control[0])
    const dy = 2 * u * (control[1] - start[1]) + 2 * t * (end[1] - control[1])
    const length = Math.hypot(dx, dy) || 1
    const half = (fromWidth + (toWidth - fromWidth) * t) / 2
    left.push([x - (dy / length) * half, y + (dx / length) * half])
    right.unshift([x + (dy / length) * half, y - (dx / length) * half])
  }
  return pathFrom([...left, ...right])
}

/**
 * Five women dancing in a circle around a star "fire", seen from slightly
 * above, all standing on the hill. Each pair of neighbours joins hands: two
 * tapered paper arms that meet in one clasped hand.
 */
const ringOfWomen = (): string => {
  const count = 5
  const centreX = 210
  const centreY = 200
  const radiusX = 158
  const radiusY = 46
  const women = Array.from({ length: count }, (_, index) => {
    const angle = (2 * Math.PI * index) / count + Math.PI / count
    const depth = Math.cos(angle)
    return {
      index,
      x: centreX + radiusX * Math.sin(angle),
      y: centreY + radiusY * depth,
      scale: 0.8 + (0.2 * (1 + depth)) / 2,
      depth,
    }
  })
  const layers: Array<{ depth: number; svg: string }> = women.map(woman => ({
    depth: woman.depth,
    svg: `<g transform="translate(${round(woman.x)} ${round(woman.y)}) scale(${round(woman.scale * 100) / 100})">${standingWoman(woman.index)}</g>`,
  }))
  women.forEach((woman, index) => {
    const neighbour = women[(index + 1) % count]
    if (neighbour === undefined) return
    const shoulder = (
      from: typeof woman,
      toward: typeof woman,
    ): Point => [
      from.x + (Math.sign(toward.x - from.x) || 1) * 9 * from.scale,
      from.y - 94 * from.scale,
    ]
    const [ax, ay] = shoulder(woman, neighbour)
    const [bx, by] = shoulder(neighbour, woman)
    const scale = (woman.scale + neighbour.scale) / 2
    const hand: Point = [(ax + bx) / 2, (ay + by) / 2 + 26 * scale]
    const arm = (sx: number, sy: number, armScale: number): string =>
      `<path d="${taperedStrip(
        [sx, sy],
        [(sx + hand[0]) / 2, Math.max(sy, hand[1]) + 2],
        hand,
        7.5 * armScale,
        4.2 * armScale,
      )}"/>`
    layers.push({
      depth: Math.min(woman.depth, neighbour.depth) - 0.01,
      svg: `${arm(ax, ay, woman.scale)}${arm(bx, by, neighbour.scale)}<circle cx="${round(hand[0])}" cy="${round(hand[1])}" r="${round(4.8 * scale)}"/>`,
    })
  })
  return layers
    .sort((a, b) => a.depth - b.depth)
    .map(layer => layer.svg)
    .join('')
}

export const RING_IMAGE = svgDocument(
  '0 0 420 272',
  420,
  272,
  `<defs>${PAPER_FILTER}${CRUMPLE_FILTER}</defs>
<path filter="url(#paper)" fill="#3A4728" d="M0 274C4 190 96 136 210 134C324 136 416 190 420 274Z"/>
<path fill="#45542F" opacity=".6" d="M60 236C100 216 150 210 210 212C276 210 330 220 362 236C320 250 270 256 210 256C150 256 96 250 60 236Z"/>
<path filter="url(#paper)" fill="${GOLD}" transform="translate(174 160) scale(.72)" d="${starD(10)}"/>
<g filter="url(#crumple)" fill="${PINK}">${ringOfWomen()}</g>`,
)

// PAPER-DOLL CHAIN FOR THE FOOTER

/** A doll with arms out, hands at x = ±41.3, so dolls 82.6 apart join hands. */
const CHAIN_DOLL = `<path d="M-8 -42L-3 -42L-2.5 -60L-7.5 -60Z M8 -42L3 -42L2.5 -60L7.5 -60Z"/>
<ellipse cx="-6.5" cy="-42.5" rx="5" ry="3.2"/><ellipse cx="6.5" cy="-42.5" rx="5" ry="3.2"/>
<path d="M-23 -58Q-17.5 -52 -11.5 -57Q-6 -51 0 -56Q6 -51 11.5 -57Q17.5 -52 23 -58L7 -94L-7 -94Z"/>
<path d="M-7 -93L7 -93L11 -108L-11 -108Z"/>
<path d="M9 -110C20 -110 30 -105 41.6 -103L40.6 -96C30 -99 20 -103 9 -102.5Z M-9 -110C-20 -110 -30 -105 -41.6 -103L-40.6 -96C-30 -99 -20 -103 -9 -102.5Z"/>
<circle cx="41.3" cy="-99.8" r="4.4"/><circle cx="-41.3" cy="-99.8" r="4.4"/>
<rect x="-3.5" y="-115" width="7" height="9"/><circle cx="0" cy="-123" r="11"/>`

const CHAIN_HAIR: ReadonlyArray<string> = [
  '<circle cx="0" cy="-137" r="6.5"/>',
  '<circle cx="-10.5" cy="-131" r="6.5"/><circle cx="10.5" cy="-131" r="6.5"/>',
  '<path d="M-14.5 -116Q-16 -137 0 -137Q16 -137 14.5 -116Z"/>',
  '<circle cx="0" cy="-130" r="13.5"/>',
]

const CHAIN_LENGTH = 18
const CHAIN_SPACING = 82.6

export const CHAIN_IMAGE = svgDocument(
  `0 -146 ${round(CHAIN_LENGTH * CHAIN_SPACING)} 108`,
  round(CHAIN_LENGTH * CHAIN_SPACING),
  108,
  `<defs>${CRUMPLE_FILTER}<g id="doll">${CHAIN_DOLL}</g></defs><g filter="url(#crumple)" fill="${PINK}">${Array.from(
    { length: CHAIN_LENGTH },
    (_, index) =>
      `<g transform="translate(${round(CHAIN_SPACING / 2 + index * CHAIN_SPACING)} 0)"><use href="#doll"/>${CHAIN_HAIR[index % CHAIN_HAIR.length] ?? ''}</g>`,
  ).join('')}</g>`,
)

// PINE TREES

const pines = (
  seed: number,
  width: number,
  height: number,
  count: number,
  minHeight: number,
  maxHeight: number,
): string => {
  const between = seeded(seed)
  let d = ''
  for (let tree = 0; tree < count; tree++) {
    const x = ((tree + between(0.1, 0.9)) * width) / count
    const treeHeight = between(minHeight, maxHeight)
    const treeWidth = treeHeight * between(0.34, 0.46)
    const tiers = 4 + Math.floor(between(0, 3))
    const left: Array<Point> = []
    const right: Array<Point> = []
    for (let tier = 0; tier < tiers; tier++) {
      const base = height - ((treeHeight * tier) / tiers) * 0.92
      const halfWidth = (treeWidth * (1 - tier / tiers)) * 0.5 + 3
      const notch = base - (treeHeight / tiers) * 0.55
      left.push([x - halfWidth, base - 4], [x - halfWidth * 0.45, notch])
      right.unshift([x + halfWidth * 0.45, notch], [x + halfWidth, base - 4])
    }
    d += pathFrom([
      [x - 2.5, height],
      ...left,
      [x, height - treeHeight],
      ...right,
      [x + 2.5, height],
    ])
  }
  return d
}

export const TREELINE_IMAGE = svgDocument(
  '0 0 800 170',
  800,
  170,
  `<path fill="#2A3A25" d="${pines(4, 800, 170, 13, 90, 165)}"/><path fill="#0D100B" d="${pines(8, 800, 170, 10, 60, 120)}"/>`,
)
