/**
 * TEST ROOM: "Underpass checkpoint" — a painted room for trying out the collision-first workflow.
 *
 *   1. solids  — the collision space (what gameplay actually uses)
 *   2. blocks  — rough 3D blockout that the painting is projected onto (gives the parallax)
 *   3. strip   — the painting strip that covers the whole room; it is generated in square chunks ("screens")
 *                that overlap, so each new screen continues the previous one seamlessly
 *
 * Units are metres. x runs along the room, y is up, z points at the camera (the play lane is z = 0).
 */

const B = (tag, x0, x1, y0, y1, z0, z1, extra = {}) => ({ type: 'box', tag, x0, x1, y0, y1, z0, z1, ...extra });
const C = (tag, x, z, y0, y1, r, extra = {}) => ({ type: 'cyl', tag, x, z, y0, y1, r, ...extra });         // vertical cylinder
const W = (tag, x, y, z0, z1, r, extra = {}) => ({ type: 'wheel', tag, x, y, z0, z1, r, ...extra });       // cylinder along z

export const testRoom = {
  id: 'test',
  title: 'Underpass checkpoint',
  min: 0.6, max: 47.4,
  paint: 'assets/rooms/test/paint.jpg',
  // post-process overrides while this room is loaded: the painting is already soft, so the near field only gets a
  // light depth-of-field blur (the street uses 1.0, which smeared the painted foreground)
  post: { nearBlur: 0.3 },

  // ---------------------------------------------------------------- collision space
  solids: [
    { x0: 8.6, x1: 10.4, y0: 0, y1: 0.95 },                     // jersey barrier: vault / cover
    { x0: 17.0, x1: 19.6, y0: 0, y1: 1.5 },                     // dumpster
    { x0: 26.0, x1: 33.0, y0: 0, y1: 1.8 },                     // loading dock: ledge climb
    { x0: 30.6, x1: 32.4, y0: 1.8, y1: 3.0 },                   // crate stack on the dock
    { x0: 34.5, x1: 44.0, y0: 3.88, y1: 4.0, oneWay: true },    // scaffold catwalk
  ],
  // combat sectors (see world/encounters.js): walking in seals the sector, the squad engages, waves drop in;
  // clearing the last one opens extraction at the gate
  sectors: [
    {
      name: 'CHECKPOINT ALPHA', x0: 11.2, x1: 25.4, y: 0, cp: { x: 24, y: 0 },
      squad: [{ x: 14, type: 'blade' }, { x: 23, type: 'rifle' }],
      waves: [[{ x: 24, type: 'blade', drop: true }, { x: 13, type: 'blade', drop: true }, { x: 20, y: 4, type: 'drone' }]],
    },
    {
      name: 'LOADING DOCK', x0: 25.4, x1: 47.2, y: 0, last: true,
      squad: [{ x: 29, y: 1.8, type: 'rifle' }, { x: 39, y: 4.0, type: 'rifle' }, { x: 45.5, type: 'blade' }],
      waves: [
        [{ x: 44, type: 'blade', drop: true }, { x: 37, y: 4.0, type: 'rifle', drop: true }, { x: 40, y: 7, type: 'drone' }],
        [{ x: 45, type: 'heavy', drop: true }, { x: 30, y: 5, type: 'drone' }],
      ],
    },
  ],
  extract: { x: 45.5, beacon: 46.6 },
  // lamps feed rain / mist / particle lighting and real point lights for the characters: [x, y, z, intensity, r, g, b]
  lamps: [
    [13.6, 6.85, -6.8, 1.5, 1.0, 0.62, 0.3], [32.6, 6.85, -6.8, 1.5, 1.0, 0.62, 0.3], [51.6, 6.85, -6.8, 1.5, 1.0, 0.62, 0.3],
    [4, 7.95, -5.6, 1.0, 0.55, 0.82, 1.0], [24, 7.95, -5.6, 1.0, 0.55, 0.82, 1.0], [44, 7.95, -5.6, 1.0, 0.55, 0.82, 1.0],
    [5, 6.5, -12.4, 0.8, 1.0, 0.25, 0.65], [29, 4.6, -12.0, 0.6, 0.3, 0.9, 1.0],
  ],
  ao: [[9.5, 0, 2.6, 1.3, 0.8], [18.3, 0, 3.4, 2.2, 0.85], [29.5, 0, 8.2, 3.6, 0.85], [4, -4, 7.6, 3.2, 0.8], [39, -4, 7.6, 3.2, 0.8], [22.7, -3.75, 5.2, 2.4, 0.8]],

  // ---------------------------------------------------------------- painting strip (5 overlapping square screens)
  strip: { x0: -16.1, W: 4040, H: 1000, dRef: 20, v0: -1.1, density: 2, chunk: 1000, stride: 760 },

  // ---------------------------------------------------------------- blockout
  blocks: [
    // far: sky card, building wall, elevated expressway with LED ticker, pillars
    B('sky', -30, 80, -2, 48, -19.4, -19),
    B('building', -30, -19, 0, 22, -17, -13), B('building', -19, -11, 0, 16, -16.5, -12.4), B('building', -11, 2, 0, 26, -17.5, -13.4),
    B('building', 2, 11, 0, 18, -16, -12.2), B('building', 11, 23, 0, 24, -17, -13), B('building', 23, 33, 0, 15, -16, -11.8),
    B('building', 33, 47, 0, 21, -17.5, -13.2), B('building', 47, 56, 0, 19, -16.5, -12.6), B('building', 56, 66, 0, 23, -17, -13),
    B('building', 66, 80, 0, 17, -16, -12.4),
    B('neon', 4.4, 5.6, 4.0, 9.0, -12.2, -12.0, { color: [1.0, 0.25, 0.65] }),
    B('neon', 27.0, 31.0, 4.0, 5.2, -11.8, -11.6, { color: [0.3, 0.9, 1.0] }),
    B('neon', 52.4, 53.4, 5.0, 10.0, -12.6, -12.4, { color: [1.0, 0.55, 0.2] }),
    B('overpass', -30, 80, 8.2, 10.8, -11, -5),
    B('ticker', -30, 80, 8.65, 10.15, -5, -4.75),
    ...[-6, 14, 34, 54].map((x) => B('pillar', x - 0.7, x + 0.7, 0, 8.2, -8.7, -7.3)),
    ...[4, 24, 44].map((x) => B('lampCool', x - 1.4, x + 1.4, 7.9, 8.15, -5.9, -5.3)),
    // mid: parked APCs, a car stopped on the crosswalk, curb barriers, street lamps
    ...[[0.5, 'apc'], [35.5, 'apc']].flatMap(([x, t]) => [
      B(t, x, x + 7, 0.55, 2.6, -5.3, -2.7), B(t, x + 1.5, x + 5.5, 2.6, 3.3, -4.8, -3.2),
      ...[1.2, 2.9, 4.6, 6.0].map((dx) => W('wheel', x + dx, 0.62, -2.75, -2.5, 0.62)),
    ]),
    B('car', 20.5, 25.0, 0.3, 1.2, -4.6, -2.9), B('carGlass', 21.4, 24.0, 1.2, 1.75, -4.4, -3.1),
    ...[21.2, 24.2].map((x) => W('wheel', x, 0.36, -2.95, -2.75, 0.36)),
    ...[[-12, -4], [10, 19.5], [44.5, 51], [58, 66]].map(([a, b]) => B('barrier', a, b, 0, 0.9, -6.6, -6.0)),
    ...[12, 31, 50].flatMap((x) => [
      C('pole', x, -6.8, 0, 7.05, 0.12), B('pole', x, x + 1.8, 6.95, 7.1, -6.9, -6.7), B('lampWarm', x + 1.1, x + 2.1, 6.78, 6.95, -7.05, -6.55),
    ]),
    // ground: road, sidewalk, curb, crosswalk, lane dashes
    B('road', -30, 80, -0.05, 0, -7, 10), B('sidewalk', -30, 80, -0.05, 0, -19, -7), B('curb', -30, 80, 0, 0.14, -7.2, -7.0),
    ...[0, 1, 2, 3, 4, 5].map((i) => B('paint', 19.6 + i * 1.0, 20.1 + i * 1.0, 0, 0.012, -6.8, 7.5)),
    ...Array.from({ length: 24 }, (_, i) => B('paint', -26 + i * 4.4, -24 + i * 4.4, 0, 0.012, 3.1, 3.3)).filter((b) => b.x1 < 19 || b.x0 > 26),
    // play lane: the collision objects dressed as things
    B('barrierPlay', 8.6, 10.4, 0, 0.95, -0.35, 0.35),
    B('dumpster', 17.0, 19.6, 0, 1.5, -0.8, 0.8),
    B('dock', 26.0, 33.0, 0, 1.8, -1.4, 1.4),
    B('crate', 30.6, 32.4, 1.8, 3.0, -0.6, 0.6),
    B('catwalk', 34.5, 44.0, 3.88, 4.0, -1.0, 1.0), B('rail', 34.5, 44.0, 4.9, 5.0, -1.0, -0.92), B('rail', 34.5, 44.0, 4.45, 4.5, -1.0, -0.94),
    ...[34.7, 39.25, 43.8].flatMap((x) => [C('post', x, -0.9, 0, 5.0, 0.08), C('post', x, 0.9, 0, 3.88, 0.08)]),
    // room ends
    B('wall', -6, 0, 0, 7.5, -3, 3), B('gate', 48, 54, 0, 7.5, -3, 3),
    // foreground (blurred by DOF): planters on the near kerb, one tall lamp post
    ...[[-8, -3], [6, 13], [27, 33], [52, 58]].map(([a, b]) => B('planter', a, b, 0, 0.45, 6.4, 7.6)),
    C('poleNear', 40, 5.2, 0, 9, 0.16),
  ],
};

/** Words for the painter: what each blockout tag is, so the prompt can name it. */
export const tagNotes = {
  sky: 'stormy night sky with a distant megacity skyline in haze',
  building: 'grimy concrete high-rise facades with lit and dark windows',
  neon: 'neon signs',
  overpass: 'massive concrete elevated expressway',
  ticker: 'long LED dot-matrix ticker on the expressway reading "LOCKDOWN · ALL TRAFFIC DIVERTED · CURFEW ACTIVE" in amber',
  pillar: 'expressway support pillars',
  lampCool: 'cold fluorescent light bars under the expressway',
  apc: 'parked armored police APCs',
  car: 'abandoned civilian sedan',
  barrier: 'concrete jersey barriers',
  pole: 'sodium street lamps',
  road: 'wet asphalt road with puddles reflecting the lights',
  dock: 'concrete loading dock with a yellow hazard edge',
  dumpster: 'green dumpster',
  crate: 'stacked cargo crates',
  catwalk: 'steel scaffold catwalk with yellow handrails',
  gate: 'closed industrial roller shutter gate',
  wall: 'concrete tunnel wall',
  planter: 'concrete planters in the dark foreground',
};
