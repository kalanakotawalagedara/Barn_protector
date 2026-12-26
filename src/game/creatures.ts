import * as THREE from 'three';
import { mulberry32, PartBuilder, TAU, Vec3 } from './geometryBuilder';

type RGB = [number, number, number];

const BLACK: RGB = [0.04, 0.03, 0.03];
const WHITE: RGB = [0.93, 0.89, 0.76];

export function createPaintedMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    name: 'Painted',
    vertexColors: true,
    roughness: 0.85,
    metalness: 0.0,
    side: THREE.FrontSide,
  });
}

export interface CreatureLibrary {
  material: THREE.MeshStandardMaterial;
  createRat: () => THREE.Group;
  createParakeet: () => THREE.Group;
  createMacaque: () => THREE.Group;
  createBoar: () => THREE.Group;
  createElephant: () => THREE.Group;
  createThief: () => THREE.Group;
  createScarecrow: () => THREE.Group;
  createDog: () => THREE.Group;
  createCat: () => THREE.Group;
  createGhost: () => THREE.Group;
  createFenceRing: () => THREE.Group;
  createHut: () => THREE.Group;
  palmGeometry: THREE.BufferGeometry;
  paddyGeometry: THREE.BufferGeometry;
  dispose: () => void;
}

export function createCreatureLibrary(): CreatureLibrary {
  const mat = createPaintedMaterial();
  const ghostMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.68, 0.95, 1.0),
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const ghostEyeMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.0, 0.9, 0.45),
    transparent: true,
    opacity: 0.95,
  });

  // Cache creature part geometries so spawning pests is zero-allocation for geometry
  const ratParts = buildRatParts();
  const birdParts = buildBirdParts();
  const monkeyParts = buildMonkeyParts();
  const boarParts = buildBoarParts();
  const eleParts = buildElephantParts();
  const thiefParts = buildThiefParts();
  const scarecrowParts = buildScarecrowParts();
  const dogParts = buildDogParts();
  const catParts = buildCatParts();
  const hutGeo = buildHutGeometry();
  const palmGeo = buildPalmGeometry();
  const paddyGeo = buildPaddyGeometry();
  const ghostBodyGeo = new THREE.ConeGeometry(0.32, 1.15, 10, 1, true);
  const ghostHeadGeo = new THREE.SphereGeometry(0.2, 10, 8);
  const ghostEyeGeo = new THREE.SphereGeometry(0.036, 6, 5);
  const fencePostGeo = new THREE.CylinderGeometry(0.065, 0.08, 1.05, 6);
  const fenceRailGeo = new THREE.CylinderGeometry(0.038, 0.04, 1.06, 6);
  fenceRailGeo.rotateZ(Math.PI / 2);
  const fenceMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0.5, 0.34, 0.18),
    roughness: 0.92,
    metalness: 0.0,
  });

  const instantiate = (specs: PartSpec[], name: string): THREE.Group => {
    const g = new THREE.Group();
    g.name = name;
    for (const s of specs) {
      const m = new THREE.Mesh(s.geometry, mat);
      m.name = s.name;
      m.position.set(s.pivot[0], s.pivot[1], s.pivot[2]);
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
    }
    return g;
  };

  return {
    material: mat,
    createRat: () => instantiate(ratParts, 'Rat'),
    createParakeet: () => instantiate(birdParts, 'Parakeet'),
    createMacaque: () => instantiate(monkeyParts, 'Macaque'),
    createBoar: () => instantiate(boarParts, 'Boar'),
    createElephant: () => instantiate(eleParts, 'Elephant'),
    createThief: () => instantiate(thiefParts, 'Thief'),
    createScarecrow: () => instantiate(scarecrowParts, 'Scarecrow'),
    createDog: () => instantiate(dogParts, 'Dog'),
    createCat: () => instantiate(catParts, 'Cat'),
    createGhost: () => {
      const g = new THREE.Group();
      g.name = 'Ghost';
      const robe = new THREE.Mesh(ghostBodyGeo, ghostMat);
      robe.position.y = 0.72;
      g.add(robe);
      const head = new THREE.Mesh(ghostHeadGeo, ghostMat);
      head.position.y = 1.42;
      g.add(head);
      for (const s of [-1, 1]) {
        const eye = new THREE.Mesh(ghostEyeGeo, ghostEyeMat);
        eye.position.set(s * 0.075, 1.45, 0.17);
        g.add(eye);
      }
      return g;
    },
    createFenceRing: () => {
      const g = new THREE.Group();
      g.name = 'TimberFence';
      const segs = 16;
      const radius = 2.55;
      for (let i = 0; i < segs; i++) {
        const a0 = (TAU * i) / segs;
        const a1 = (TAU * (i + 1)) / segs;
        const seg = new THREE.Group();
        seg.name = `Seg${i}`;
        const px = Math.sin(a0) * radius;
        const pz = Math.cos(a0) * radius;
        const post = new THREE.Mesh(fencePostGeo, fenceMat);
        post.position.set(px, 0.52, pz);
        post.castShadow = true;
        post.receiveShadow = true;
        seg.add(post);

        const midA = (a0 + a1) * 0.5;
        const mx = Math.sin(midA) * radius;
        const mz = Math.cos(midA) * radius;
        for (const h of [0.36, 0.74]) {
          const rail = new THREE.Mesh(fenceRailGeo, fenceMat);
          rail.position.set(mx, h, mz);
          rail.rotation.y = -midA;
          rail.castShadow = true;
          rail.receiveShadow = true;
          seg.add(rail);
        }
        g.add(seg);
      }
      return g;
    },
    createHut: () => {
      const g = new THREE.Group();
      g.name = 'Hut';
      const m = new THREE.Mesh(hutGeo, mat);
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
      return g;
    },
    palmGeometry: palmGeo,
    paddyGeometry: paddyGeo,
    dispose: () => {
      [
        ...ratParts,
        ...birdParts,
        ...monkeyParts,
        ...boarParts,
        ...eleParts,
        ...thiefParts,
        ...scarecrowParts,
        ...dogParts,
        ...catParts,
      ].forEach((p) => p.geometry.dispose());
      hutGeo.dispose();
      palmGeo.dispose();
      paddyGeo.dispose();
      ghostBodyGeo.dispose();
      ghostHeadGeo.dispose();
      ghostEyeGeo.dispose();
      fencePostGeo.dispose();
      fenceRailGeo.dispose();
      mat.dispose();
      ghostMat.dispose();
      ghostEyeMat.dispose();
      fenceMat.dispose();
    },
  };
}

interface PartSpec {
  name: string;
  geometry: THREE.BufferGeometry;
  pivot: Vec3;
}

function b2tVec(p: Vec3): Vec3 {
  return [p[0], p[2], -p[1]];
}

function specFrom(name: string, builder: PartBuilder, pivotBlender: Vec3 = [0, 0, 0]): PartSpec {
  return {
    name,
    geometry: builder.buildGeometry(pivotBlender),
    pivot: b2tVec(pivotBlender),
  };
}

function buildRatParts(): PartSpec[] {
  const fur: RGB = [0.36, 0.31, 0.29];
  const pink: RGB = [0.85, 0.55, 0.52];
  const belly: RGB = [0.66, 0.59, 0.52];

  const body = new PartBuilder();
  body.ball([0, 0.04, 0.17], [0.14, 0.23, 0.13], fur);
  body.ball([0, 0.02, 0.135], [0.12, 0.2, 0.09], belly);
  body.ball([0, -0.2, 0.2], [0.1, 0.13, 0.095], fur);
  body.tube([[0, -0.27, 0.19], [0, -0.36, 0.17]], [0.06, 0.012], fur);
  body.ball([0, -0.362, 0.17], 0.022, pink, 8, 6);
  for (const s of [-1, 1]) {
    body.ball([s * 0.085, -0.17, 0.3], [0.062, 0.02, 0.062], pink);
    body.ball([s * 0.064, -0.272, 0.23], 0.022, BLACK, 8, 6);
    for (const dz of [-0.01, 0.025]) {
      body.tube([[s * 0.03, -0.31, 0.175], [s * 0.17, -0.3, 0.175 + dz]], [0.004, 0.002], WHITE, 4);
    }
  }

  const tail = new PartBuilder();
  tail.tube(
    [
      [0, 0.24, 0.15],
      [0, 0.36, 0.09],
      [0.04, 0.48, 0.07],
      [0.02, 0.6, 0.1],
      [-0.05, 0.68, 0.17],
    ],
    [0.035, 0.028, 0.022, 0.016, 0.008],
    pink
  );

  const out: PartSpec[] = [specFrom('Body', body), specFrom('Tail', tail, [0, 0.24, 0.15])];
  const legs: [string, number, number][] = [
    ['LegFL', 1, -0.12],
    ['LegFR', -1, -0.12],
    ['LegBL', 1, 0.17],
    ['LegBR', -1, 0.17],
  ];
  for (const [nm, sx, y] of legs) {
    const leg = new PartBuilder();
    leg.tube([[sx * 0.09, y, 0.14], [sx * 0.11, y, 0.03]], [0.04, 0.024], fur);
    leg.ball([sx * 0.11, y - 0.025, 0.018], [0.03, 0.045, 0.018], pink, 8, 5);
    out.push(specFrom(nm, leg, [sx * 0.09, y, 0.14]));
  }
  return out;
}

function buildBirdParts(): PartSpec[] {
  const green: RGB = [0.3, 0.78, 0.2];
  const dgreen: RGB = [0.08, 0.46, 0.22];
  const yellow: RGB = [0.72, 0.86, 0.25];
  const red: RGB = [0.92, 0.18, 0.1];
  const blue: RGB = [0.1, 0.55, 0.66];
  const ring: RGB = [0.85, 0.28, 0.36];

  const body = new PartBuilder();
  body.ball([0, 0, 0.22], [0.11, 0.17, 0.12], green);
  body.ball([0, -0.06, 0.18], [0.095, 0.11, 0.09], yellow);
  body.ball([0, -0.14, 0.34], 0.092, green);
  body.ball([0, -0.135, 0.295], [0.085, 0.085, 0.022], ring);
  body.tube([[0, -0.2, 0.35], [0, -0.265, 0.345], [0, -0.285, 0.29]], [0.048, 0.036, 0.006], red);
  for (const s of [-1, 1]) {
    body.ball([s * 0.067, -0.19, 0.37], 0.022, WHITE, 8, 6);
    body.ball([s * 0.08, -0.2, 0.37], 0.013, BLACK, 8, 6);
    body.tube([[s * 0.05, 0, 0.12], [s * 0.05, -0.02, 0]], [0.022, 0.016], ring, 6);
  }
  body.tube([[0, 0.12, 0.21], [0, 0.34, 0.15], [0, 0.55, 0.11]], [0.06, 0.035, 0.006], blue);
  body.tube([[0, 0.12, 0.19], [0, 0.42, 0.12]], [0.045, 0.006], dgreen);

  const out: PartSpec[] = [specFrom('Body', body)];
  for (const [nm, s] of [
    ['WingL', 1],
    ['WingR', -1],
  ] as [string, number][]) {
    const w = new PartBuilder();
    w.ball([s * 0.23, 0.02, 0.27], [0.17, 0.11, 0.022], green);
    w.ball([s * 0.38, 0.07, 0.27], [0.17, 0.075, 0.014], dgreen);
    w.ball([s * 0.5, 0.12, 0.27], [0.1, 0.04, 0.01], blue);
    out.push(specFrom(nm, w, [s * 0.08, 0, 0.27]));
  }
  return out;
}

function buildMonkeyParts(): PartSpec[] {
  const coat: RGB = [0.62, 0.42, 0.22];
  const cap: RGB = [0.36, 0.2, 0.09];
  const face: RGB = [0.9, 0.66, 0.52];
  const cream: RGB = [0.86, 0.76, 0.56];

  const body = new PartBuilder();
  body.ball([0, 0.06, 0.45], [0.19, 0.27, 0.2], coat);
  body.ball([0, -0.08, 0.52], [0.18, 0.18, 0.2], coat);
  body.ball([0, -0.14, 0.47], [0.13, 0.13, 0.15], cream);
  body.ball([0, -0.2, 0.76], [0.17, 0.155, 0.16], coat);
  body.ball([0, -0.2, 0.88], [0.13, 0.13, 0.065], cap);
  body.tube([[0, -0.2, 0.91], [0, -0.19, 0.97]], [0.07, 0.015], cap);
  body.ball([0, -0.315, 0.75], [0.11, 0.065, 0.105], face);
  body.ball([0, -0.36, 0.71], [0.072, 0.052, 0.05], face);
  body.tube([[-0.035, -0.408, 0.695], [0.035, -0.408, 0.695]], [0.007, 0.007], BLACK, 5);
  for (const s of [-1, 1]) {
    body.ball([s * 0.045, -0.375, 0.79], 0.024, BLACK, 8, 6);
    body.ball([s * 0.052, -0.392, 0.8], 0.008, WHITE, 6, 4);
    body.ball([s * 0.175, -0.18, 0.78], [0.045, 0.03, 0.065], face);
  }

  const tail = new PartBuilder();
  tail.tube(
    [
      [0, 0.29, 0.5],
      [0, 0.48, 0.55],
      [0, 0.62, 0.74],
      [0, 0.63, 0.97],
      [0, 0.52, 1.08],
      [0, 0.44, 1.02],
    ],
    [0.055, 0.045, 0.04, 0.035, 0.03, 0.022],
    coat
  );

  const out: PartSpec[] = [specFrom('Body', body), specFrom('Tail', tail, [0, 0.29, 0.5])];
  const legs: [string, number, number, number][] = [
    ['LegFL', 1, -0.12, 0.54],
    ['LegFR', -1, -0.12, 0.54],
    ['LegBL', 1, 0.18, 0.45],
    ['LegBR', -1, 0.18, 0.45],
  ];
  for (const [nm, sx, y, z] of legs) {
    const leg = new PartBuilder();
    const knee: Vec3 = [sx * 0.2, y + (y < 0 ? -0.03 : -0.1), z * 0.55];
    leg.tube([[sx * 0.13, y, z], knee, [sx * 0.19, y - 0.02, 0.05]], [0.085, 0.052, 0.038], coat);
    leg.ball([sx * 0.19, y - 0.06, 0.035], [0.05, 0.085, 0.035], face, 8, 5);
    out.push(specFrom(nm, leg, [sx * 0.13, y, z]));
  }
  return out;
}

function buildBoarParts(): PartSpec[] {
  const hide: RGB = [0.22, 0.17, 0.15];
  const ridge: RGB = [0.1, 0.08, 0.07];
  const snout: RGB = [0.58, 0.36, 0.34];

  const body = new PartBuilder();
  body.ball([0, 0.05, 0.48], [0.3, 0.52, 0.28], hide, 12, 9);
  // Bristly back mane
  body.tube(
    [
      [0, -0.25, 0.72],
      [0, 0.05, 0.76],
      [0, 0.38, 0.66],
    ],
    [0.12, 0.09, 0.04],
    ridge,
    6
  );

  const head = new PartBuilder();
  head.ball([0, -0.42, 0.52], [0.23, 0.25, 0.21], hide, 10, 8);
  head.tube([[0, -0.58, 0.47], [0, -0.78, 0.42]], [0.13, 0.09], hide, 8);
  head.ball([0, -0.8, 0.42], [0.09, 0.04, 0.075], snout, 8, 6);
  for (const s of [-1, 1]) {
    // Ears
    head.ball([s * 0.19, -0.35, 0.72], [0.06, 0.04, 0.11], ridge, 7, 5);
    // Eyes
    head.ball([s * 0.16, -0.56, 0.58], 0.03, BLACK, 6, 5);
    // Curved tusks
    head.tube(
      [
        [s * 0.11, -0.68, 0.39],
        [s * 0.21, -0.77, 0.42],
        [s * 0.22, -0.76, 0.56],
      ],
      [0.038, 0.025, 0.008],
      WHITE,
      6
    );
  }

  const tail = new PartBuilder();
  tail.tube(
    [
      [0, 0.53, 0.5],
      [0.03, 0.66, 0.42],
      [-0.02, 0.72, 0.34],
    ],
    [0.03, 0.02, 0.012],
    ridge,
    5
  );

  const out: PartSpec[] = [
    specFrom('Body', body),
    specFrom('Head', head, [0, -0.32, 0.52]),
    specFrom('Tail', tail, [0, 0.53, 0.5]),
  ];
  const legs: [string, number, number][] = [
    ['LegFL', 1, -0.26],
    ['LegFR', -1, -0.26],
    ['LegBL', 1, 0.32],
    ['LegBR', -1, 0.32],
  ];
  for (const [nm, sx, y] of legs) {
    const leg = new PartBuilder();
    leg.tube([[sx * 0.2, y, 0.38], [sx * 0.21, y, 0.04]], [0.095, 0.055], hide, 7);
    leg.ball([sx * 0.21, y - 0.02, 0.03], [0.055, 0.065, 0.035], BLACK, 6, 5);
    out.push(specFrom(nm, leg, [sx * 0.2, y, 0.38]));
  }
  return out;
}

function buildElephantParts(): PartSpec[] {
  const hide: RGB = [0.4, 0.37, 0.36];
  const inner: RGB = [0.62, 0.45, 0.43];
  const nail: RGB = [0.72, 0.67, 0.58];

  const body = new PartBuilder();
  body.ball([0, 0.25, 1.55], [0.72, 1.05, 0.78], hide, 16, 12);
  body.ball([0, -0.35, 1.68], [0.66, 0.6, 0.74], hide, 16, 10);
  body.ball([0, 0.78, 1.55], [0.64, 0.6, 0.66], hide, 14, 10);
  body.tube([[0, 1.3, 1.7], [0, 1.45, 1.3], [0, 1.47, 0.85]], [0.08, 0.05, 0.03], hide);
  body.ball([0, 1.47, 0.78], [0.05, 0.05, 0.12], BLACK);

  const head = new PartBuilder();
  head.ball([0, -1.03, 2.05], [0.47, 0.45, 0.55], hide, 16, 10);
  for (const s of [-1, 1]) {
    head.ball([s * 0.17, -1.08, 2.45], [0.24, 0.26, 0.2], hide);
    head.ball([s * 0.66, -0.82, 1.98], [0.4, 0.07, 0.56], hide, 14, 8);
    head.ball([s * 0.66, -0.875, 1.95], [0.28, 0.035, 0.42], inner, 12, 8);
    head.ball([s * 0.37, -1.36, 2.12], 0.052, BLACK, 8, 6);
    head.tube(
      [
        [s * 0.22, -1.3, 1.72],
        [s * 0.3, -1.62, 1.35],
        [s * 0.3, -1.95, 1.28],
        [s * 0.24, -2.14, 1.44],
      ],
      [0.085, 0.066, 0.045, 0.008],
      WHITE,
      8
    );
  }
  head.tube(
    [
      [0, -1.34, 2.0],
      [0, -1.58, 1.62],
      [0, -1.66, 1.18],
      [0, -1.64, 0.78],
      [0, -1.7, 0.48],
      [0, -1.9, 0.42],
    ],
    [0.27, 0.19, 0.14, 0.11, 0.085, 0.065],
    hide,
    12
  );

  const out: PartSpec[] = [specFrom('Body', body), specFrom('Head', head, [0, -0.75, 1.95])];
  const legs: [string, number, number][] = [
    ['LegFL', 1, -0.45],
    ['LegFR', -1, -0.45],
    ['LegBL', 1, 0.8],
    ['LegBR', -1, 0.8],
  ];
  for (const [nm, sx, y] of legs) {
    const leg = new PartBuilder();
    leg.tube(
      [
        [sx * 0.42, y, 1.45],
        [sx * 0.43, y, 0.75],
        [sx * 0.43, y, 0.1],
        [sx * 0.43, y, 0],
      ],
      [0.33, 0.21, 0.22, 0.24],
      hide,
      12
    );
    for (const a of [-0.6, 0, 0.6]) {
      leg.ball([sx * 0.43 + Math.sin(a) * 0.22, y - Math.cos(a) * 0.22, 0.07], [0.055, 0.035, 0.07], nail, 8, 5);
    }
    out.push(specFrom(nm, leg, [sx * 0.42, y, 1.25]));
  }
  return out;
}

function buildThiefParts(): PartSpec[] {
  const cloak: RGB = [0.14, 0.16, 0.22];
  const trim: RGB = [0.36, 0.16, 0.14];
  const skin: RGB = [0.58, 0.42, 0.3];
  const sack: RGB = [0.64, 0.5, 0.3];

  const body = new PartBuilder();
  // Torso & crouched cloak
  body.ball([0, 0, 1.02], [0.26, 0.18, 0.36], cloak, 10, 8);
  body.ball([0, -0.02, 0.72], [0.27, 0.2, 0.12], trim, 8, 6);
  // Burlap sack slung on back
  body.ball([0.14, 0.24, 1.15], [0.22, 0.2, 0.28], sack, 9, 7);

  const head = new PartBuilder();
  head.ball([0, -0.05, 1.54], [0.17, 0.16, 0.19], skin, 10, 8);
  // Hood & mask
  head.ball([0, 0.0, 1.58], [0.2, 0.2, 0.21], cloak, 10, 8);
  head.ball([0, -0.14, 1.46], [0.14, 0.09, 0.08], cloak, 8, 6);
  // Glinting eyes
  for (const s of [-1, 1]) {
    head.ball([s * 0.065, -0.2, 1.56], 0.022, WHITE, 6, 5);
    head.ball([s * 0.065, -0.215, 1.56], 0.011, BLACK, 6, 5);
  }

  const out: PartSpec[] = [specFrom('Body', body), specFrom('Head', head, [0, -0.05, 1.4])];
  for (const [nm, sx] of [
    ['LegFL', 1],
    ['LegFR', -1],
  ] as [string, number][]) {
    const leg = new PartBuilder();
    leg.tube([[sx * 0.13, 0, 0.7], [sx * 0.13, 0, 0.06]], [0.09, 0.065], cloak, 7);
    leg.ball([sx * 0.13, -0.06, 0.04], [0.06, 0.1, 0.04], BLACK, 6, 5);
    out.push(specFrom(nm, leg, [sx * 0.13, 0, 0.7]));
  }
  for (const [nm, sx] of [
    ['ArmL', 1],
    ['ArmR', -1],
  ] as [string, number][]) {
    const arm = new PartBuilder();
    arm.tube([[sx * 0.27, 0, 1.28], [sx * 0.31, -0.14, 0.92]], [0.07, 0.048], cloak, 6);
    arm.ball([sx * 0.31, -0.16, 0.89], 0.045, skin, 6, 5);
    out.push(specFrom(nm, arm, [sx * 0.27, 0, 1.28]));
  }
  return out;
}

function buildScarecrowParts(): PartSpec[] {
  const bamboo: RGB = [0.62, 0.47, 0.25];
  const shirt: RGB = [0.76, 0.28, 0.2];
  const straw: RGB = [0.88, 0.74, 0.32];
  const pot: RGB = [0.72, 0.43, 0.26];
  const hat: RGB = [0.66, 0.56, 0.28];

  const p = new PartBuilder();
  // Vertical pole & crossbar
  p.tube([[0, 0, 0], [0, 0, 2.05]], [0.055, 0.042], bamboo, 6);
  p.tube([[-0.92, 0, 1.52], [0.92, 0, 1.52]], [0.04, 0.04], bamboo, 6);
  // Straw torso / red cloth tunic
  p.ball([0, 0, 1.32], [0.24, 0.16, 0.32], shirt, 9, 7);
  // Sleeves & straw tufts
  p.tube([[-0.76, 0, 1.52], [0.76, 0, 1.52]], [0.11, 0.11], shirt, 7);
  for (const s of [-1, 1]) {
    p.ball([s * 0.86, 0, 1.5], [0.13, 0.09, 0.09], straw, 7, 5);
  }
  // Waist straw skirt
  p.tube([[0, 0, 1.05], [0, 0, 0.74]], [0.24, 0.3], straw, 8);
  // Painted clay pot head
  p.ball([0, 0, 1.9], [0.19, 0.19, 0.2], pot, 10, 8);
  for (const s of [-1, 1]) {
    p.ball([s * 0.075, -0.17, 1.94], 0.032, WHITE, 6, 5);
    p.ball([s * 0.075, -0.195, 1.94], 0.015, BLACK, 6, 5);
  }
  // Wide woven sun hat
  p.tube([[0, 0, 2.06], [0, 0, 2.13], [0, 0, 2.34]], [0.46, 0.24, 0.03], hat, 10);

  return [specFrom('Body', p)];
}

function buildDogParts(): PartSpec[] {
  const fur: RGB = [0.74, 0.48, 0.22];
  const cream: RGB = [0.9, 0.8, 0.62];
  const collar: RGB = [0.85, 0.2, 0.16];

  const body = new PartBuilder();
  body.ball([0, 0.04, 0.4], [0.16, 0.32, 0.15], fur, 10, 8);
  body.ball([0, -0.12, 0.44], [0.15, 0.16, 0.14], cream, 8, 6);
  // Collar
  body.tube([[0, -0.22, 0.48], [0, -0.28, 0.54]], [0.12, 0.11], collar, 8);
  // Head & snout
  body.ball([0, -0.32, 0.6], [0.12, 0.14, 0.11], fur, 9, 7);
  body.tube([[0, -0.4, 0.56], [0, -0.54, 0.52]], [0.068, 0.04], cream, 7);
  body.ball([0, -0.55, 0.53], 0.028, BLACK, 6, 5);
  for (const s of [-1, 1]) {
    body.ball([s * 0.085, -0.27, 0.72], [0.04, 0.028, 0.085], fur, 6, 5);
    body.ball([s * 0.06, -0.42, 0.63], 0.02, BLACK, 6, 5);
  }

  const tail = new PartBuilder();
  tail.tube(
    [
      [0, 0.32, 0.44],
      [0, 0.46, 0.58],
      [0, 0.44, 0.74],
    ],
    [0.036, 0.026, 0.015],
    fur,
    6
  );

  const out: PartSpec[] = [specFrom('Body', body), specFrom('Tail', tail, [0, 0.32, 0.44])];
  const legs: [string, number, number][] = [
    ['LegFL', 1, -0.18],
    ['LegFR', -1, -0.18],
    ['LegBL', 1, 0.24],
    ['LegBR', -1, 0.24],
  ];
  for (const [nm, sx, y] of legs) {
    const leg = new PartBuilder();
    leg.tube([[sx * 0.1, y, 0.34], [sx * 0.1, y, 0.03]], [0.048, 0.032], fur, 6);
    leg.ball([sx * 0.1, y - 0.03, 0.022], [0.035, 0.048, 0.022], cream, 6, 5);
    out.push(specFrom(nm, leg, [sx * 0.1, y, 0.34]));
  }
  return out;
}

function buildCatParts(): PartSpec[] {
  const ginger: RGB = [0.88, 0.52, 0.18];
  const stripe: RGB = [0.58, 0.29, 0.08];
  const belly: RGB = [0.95, 0.88, 0.76];
  const pink: RGB = [0.9, 0.54, 0.54];

  const body = new PartBuilder();
  body.ball([0, 0.02, 0.26], [0.1, 0.22, 0.1], ginger, 9, 7);
  body.ball([0, -0.02, 0.22], [0.08, 0.18, 0.07], belly, 7, 5);
  body.ball([0, 0.08, 0.35], [0.09, 0.05, 0.03], stripe, 6, 4);
  body.ball([0, -0.2, 0.36], [0.09, 0.09, 0.085], ginger, 8, 7);
  body.ball([0, -0.28, 0.34], 0.018, pink, 6, 5);
  for (const s of [-1, 1]) {
    body.tube([[s * 0.06, -0.18, 0.42], [s * 0.075, -0.19, 0.5]], [0.032, 0.008], ginger, 5);
    body.ball([s * 0.046, -0.275, 0.38], 0.018, BLACK, 6, 5);
  }

  const tail = new PartBuilder();
  tail.tube(
    [
      [0, 0.22, 0.28],
      [0, 0.34, 0.42],
      [0, 0.32, 0.6],
      [0, 0.24, 0.68],
    ],
    [0.026, 0.022, 0.018, 0.014],
    stripe,
    5
  );

  const out: PartSpec[] = [specFrom('Body', body), specFrom('Tail', tail, [0, 0.22, 0.28])];
  const legs: [string, number, number][] = [
    ['LegFL', 1, -0.12],
    ['LegFR', -1, -0.12],
    ['LegBL', 1, 0.16],
    ['LegBR', -1, 0.16],
  ];
  for (const [nm, sx, y] of legs) {
    const leg = new PartBuilder();
    leg.tube([[sx * 0.065, y, 0.21], [sx * 0.065, y, 0.02]], [0.032, 0.022], ginger, 5);
    out.push(specFrom(nm, leg, [sx * 0.065, y, 0.21]));
  }
  return out;
}

function buildPalmGeometry(): THREE.BufferGeometry {
  const rng = mulberry32(7);
  const trunk: RGB = [0.47, 0.37, 0.26];
  const ringc: RGB = [0.34, 0.26, 0.18];
  const leaf: RGB = [0.24, 0.48, 0.13];
  const leaf2: RGB = [0.47, 0.55, 0.16];
  const nut: RGB = [0.92, 0.56, 0.1];

  const p = new PartBuilder();
  const spine: Vec3[] = Array.from({ length: 13 }, (_, i) => {
    const t = i / 12;
    return [0.9 * t * t, 0, 7.0 * t];
  });
  p.tube(spine, spine.map((_, i) => 0.25 - (0.11 * i) / 12), trunk, 8);
  for (let i = 1; i < 12; i++) {
    const r = 0.25 - (0.11 * i) / 12;
    const s = spine[i];
    p.tube([[s[0], s[1], s[2] - 0.04], [s[0], s[1], s[2] + 0.04]], [r + 0.025, r + 0.012], ringc, 8);
  }
  const top = spine[spine.length - 1];
  for (let i = 0; i < 11; i++) {
    const a = (TAU * i) / 11 + rng() * 0.3;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    const sx = -dy;
    const sy = dx;
    const lift = 0.5 + rng() * 1.0;
    const L = 2.6 + rng() * 0.8;
    const mid: Vec3[] = Array.from({ length: 8 }, (_, j) => {
      const t = j / 7;
      return [top[0] + dx * L * t, top[1] + dy * L * t, top[2] + lift * Math.sin(t * 2.4) - 1.5 * t * t];
    });
    const m = i % 4 === 0 ? leaf2 : leaf;
    p.tube(mid, mid.map((_, j) => 0.05 * (1 - j / 8) + 0.008), m, 4);
    for (let j = 1; j < 7; j++) {
      const wid = 0.72 * Math.sin((Math.PI * (j + 0.6)) / 8.2);
      for (const s of [-1, 1]) {
        const a0 = mid[j];
        const tip: Vec3 = [a0[0] + sx * s * wid + dx * 0.35, a0[1] + sy * s * wid + dy * 0.35, a0[2] - wid * 0.5];
        const mx = (a0[0] + tip[0]) * 0.5;
        const my = (a0[1] + tip[1]) * 0.5;
        const mz = (a0[2] + tip[2]) * 0.5 + 0.05;
        p.tube([a0, [mx, my, mz], tip], [0.032, 0.042, 0.005], m, 3);
      }
    }
  }
  for (let i = 0; i < 6; i++) {
    const a = (TAU * i) / 6;
    p.ball([top[0] + Math.cos(a) * 0.23, top[1] + Math.sin(a) * 0.23, top[2] - 0.28], [0.15, 0.15, 0.19], nut, 8, 6);
  }
  return p.buildGeometry();
}

function buildHutGeometry(): THREE.BufferGeometry {
  const daub: RGB = [0.72, 0.52, 0.34];
  const base: RGB = [0.56, 0.33, 0.21];
  const thatch: RGB = [0.66, 0.5, 0.24];
  const thatch2: RGB = [0.52, 0.38, 0.17];
  const wood: RGB = [0.27, 0.16, 0.09];

  const p = new PartBuilder();
  p.box([-2.4, -1.7, 0], [2.4, 1.7, 0.35], base);
  p.box([-2.0, -1.2, 0.35], [2.0, 1.3, 2.1], daub);
  p.box([-0.45, -1.24, 0.35], [0.45, -1.2, 1.75], wood);
  for (const x of [-1.45, 1.45]) {
    p.box([x - 0.3, -1.24, 1.0], [x + 0.3, -1.2, 1.5], wood);
  }
  for (const x of [-2.15, -0.75, 0.75, 2.15]) {
    p.tube([[x, -1.6, 0.35], [x, -1.6, 1.95]], [0.07, 0.06], wood, 6);
  }
  const thatchLayers: RGB[] = [thatch, thatch2, thatch];
  for (const side of [-1, 1]) {
    thatchLayers.forEach((m, i) => {
      const t0 = i / 3;
      const t1 = (i + 1) / 3 + 0.04;
      const y0 = side * (2.0 * (1 - t0));
      const z0 = 1.85 + 1.75 * t0 + 0.04 * i;
      const y1 = side * Math.max(2.0 * (1 - t1), -0.02);
      const z1 = 1.85 + 1.75 * t1 + 0.04 * i;
      const quad: Vec3[] = [
        [-2.7 + 0.45 * t0, y0, z0],
        [2.7 - 0.45 * t0, y0, z0],
        [2.7 - 0.45 * t1, y1, z1],
        [-2.7 + 0.45 * t1, y1, z1],
      ];
      p.slab([...quad, ...quad.map(([x, y, z]): Vec3 => [x, y, z + 0.14])], m);
    });
  }
  for (const x of [-1.98, 1.98]) {
    p.slab(
      [
        [x - 0.03, -1.2, 2.1],
        [x - 0.03, 1.2, 2.1],
        [x - 0.03, 0, 3.3],
        [x + 0.03, -1.2, 2.1],
        [x + 0.03, 1.2, 2.1],
        [x + 0.03, 0, 3.3],
      ],
      daub
    );
  }
  p.tube([[-2.35, 0, 3.74], [2.35, 0, 3.74]], [0.14, 0.14], thatch2, 8);
  return p.buildGeometry();
}

function buildPaddyGeometry(): THREE.BufferGeometry {
  const rng = mulberry32(42);
  const stem: RGB = [0.62, 0.66, 0.2];
  const ear: RGB = [0.9, 0.7, 0.24];
  const p = new PartBuilder();
  for (let i = 0; i < 9; i++) {
    const a = (TAU * i) / 9;
    const r0 = 0.02 + rng() * 0.07;
    const h = 0.35 + rng() * 0.2;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    const p0: Vec3 = [dx * r0, dy * r0, 0];
    const p1: Vec3 = [dx * (r0 + 0.05), dy * (r0 + 0.05), h * 0.7];
    const p2: Vec3 = [dx * (r0 + 0.14), dy * (r0 + 0.14), h];
    p.tube([p0, p1, p2], [0.012, 0.008, 0.004], stem, 3);
    p.tube(
      [p2, [p2[0] + dx * 0.07, p2[1] + dy * 0.07, p2[2] - 0.03], [p2[0] + dx * 0.1, p2[1] + dy * 0.1, p2[2] - 0.13]],
      [0.008, 0.024, 0.004],
      ear,
      4
    );
  }
  return p.buildGeometry();
}
