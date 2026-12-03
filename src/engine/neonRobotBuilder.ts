import * as THREE from 'three';

export type RobotPhase = 'idle' | 'spin90' | 'tap' | 'organize' | 'reorganizeAll';

export interface RobotPoseTarget {
  phase: RobotPhase;
  phaseProgress: number; // 0..1 within current phase
  emergence: number; // 0 = fully hidden below floor portal, 1 = fully standing on floor rings
  targetPosition: THREE.Vector3;
  targetYaw: number;
  lookAtWorld: THREE.Vector3;
  tapWorldTarget: THREE.Vector3 | null;
}

export interface NeonRobotRig {
  rootGroup: THREE.Group;
  rippleGroup: THREE.Group;
  floorPadHitTarget: THREE.Mesh;
  triggerTapRipple: (worldPos: THREE.Vector3, worldNormal: THREE.Vector3) => void;
  setFloorPadHovered: (hovered: boolean) => void;
  updatePose: (pose: RobotPoseTarget, delta: number, elapsed: number) => void;
  setVisible: (visible: boolean) => void;
  dispose: () => void;
}

// Pre-allocated scratch math helpers (zero GC inside animation loop)
const _localTarget = new THREE.Vector3();
const _shoulderWorld = new THREE.Vector3();
const _padWorldPos = new THREE.Vector3();
const _dirVec = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _zAxis = new THREE.Vector3(0, 0, 1);
const _lookQuat = new THREE.Quaternion();

interface ProfileSlice {
  y: number;
  rx: number;
  rzFront: number;
  rzBack: number;
  bustIndent?: number;
}

/**
 * Helper to create a horizontal neon ellipse contour loop at a given Y height.
 */
function createContourRing(
  rx: number,
  rz: number,
  y: number,
  segments: number,
  mat: THREE.LineBasicMaterial,
): THREE.LineLoop {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * rx, y, Math.sin(a) * rz));
  }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  return new THREE.LineLoop(geo, mat);
}

/**
 * Evaluates a point on an anatomically sculpted cross-section (supports asymmetric front/back
 * depth and gentle bust contour shaping on the +Z front side).
 */
function sampleAnatomicalPoint(slice: ProfileSlice, angle: number): THREE.Vector3 {
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const x = cosA * slice.rx;
  let z = sinA >= 0 ? sinA * slice.rzFront : sinA * slice.rzBack;

  // Sculpt gentle bilateral feminine bust contour along the +Z front arc
  if (slice.bustIndent && sinA > 0.15) {
    const twinCurve = Math.sin(Math.abs(cosA) * Math.PI);
    const centerValley = Math.exp(-Math.pow(cosA * 4.2, 2));
    z += slice.bustIndent * (twinCurve * 0.55 - centerValley * 0.42) * sinA;
  }

  return new THREE.Vector3(x, slice.y, z);
}

/**
 * Creates a smooth feminine anatomical neon-contour shell from cross-section slices,
 * rendered purely as crisp luminous contour rings and longitudinal splines.
 */
function createAnatomicalContourShell(
  profile: ProfileSlice[],
  ringSegments: number,
  meridianCount: number,
  primaryMat: THREE.LineBasicMaterial,
  secondaryMat: THREE.LineBasicMaterial,
  disposables: THREE.BufferGeometry[],
): THREE.Group {
  const group = new THREE.Group();

  // Horizontal contour rings
  for (let i = 0; i < profile.length; i++) {
    const slice = profile[i];
    if (slice.rx <= 0.002 && slice.rzFront <= 0.002) continue;
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s < ringSegments; s++) {
      const a = (s / ringSegments) * Math.PI * 2;
      pts.push(sampleAnatomicalPoint(slice, a));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    disposables.push(geo);
    const isKeyRing = i === 0 || i === profile.length - 1 || i % 2 === 0;
    group.add(new THREE.LineLoop(geo, isKeyRing ? primaryMat : secondaryMat));
  }

  // Longitudinal silhouette & meridian neon splines
  for (let m = 0; m < meridianCount; m++) {
    const angle = (m / meridianCount) * Math.PI * 2;
    const pts = profile.map((slice) => sampleAnatomicalPoint(slice, angle));
    const curve = new THREE.CatmullRomCurve3(pts);
    const smoothPts = curve.getPoints(Math.max(18, profile.length * 3));
    const geo = new THREE.BufferGeometry().setFromPoints(smoothPts);
    disposables.push(geo);
    const isSilhouette = m % Math.max(1, Math.floor(meridianCount / 4)) === 0;
    group.add(new THREE.Line(geo, isSilhouette ? primaryMat : secondaryMat));
  }

  return group;
}

/**
 * Builds a sleek, slender tapered neon contour limb segment extending downward along -Y.
 */
function createContourLimb(
  length: number,
  radii: Array<{ t: number; rx: number; rzFront: number; rzBack: number }>,
  primaryMat: THREE.LineBasicMaterial,
  secondaryMat: THREE.LineBasicMaterial,
  disposables: THREE.BufferGeometry[],
): THREE.Group {
  const profile: ProfileSlice[] = radii.map((r) => ({
    y: -length * r.t,
    rx: r.rx,
    rzFront: r.rzFront,
    rzBack: r.rzBack,
  }));
  return createAnatomicalContourShell(
    profile,
    12,
    6,
    primaryMat,
    secondaryMat,
    disposables,
  );
}

/**
 * Builds a delicate feminine neon-line hand with an extended pointing index finger
 * and luminous fingertip beacon.
 */
function createContourHand(
  side: 1 | -1,
  brightMat: THREE.LineBasicMaterial,
  primaryMat: THREE.LineBasicMaterial,
  secondaryMat: THREE.LineBasicMaterial,
  floorClipPlane: THREE.Plane,
  disposables: THREE.BufferGeometry[],
  materials: THREE.Material[],
): { handGroup: THREE.Group; fingertipBeacon: THREE.Mesh; indexFingerGroup: THREE.Group } {
  const handGroup = new THREE.Group();

  // Slender palm contour
  const palmPts = [
    new THREE.Vector3(-0.028, 0, 0.011),
    new THREE.Vector3(0.028, 0, 0.011),
    new THREE.Vector3(0.036, -0.088, 0.008),
    new THREE.Vector3(-0.036, -0.088, 0.008),
    new THREE.Vector3(-0.028, 0, 0.011),
  ];
  const palmGeo = new THREE.BufferGeometry().setFromPoints(palmPts);
  disposables.push(palmGeo);
  handGroup.add(new THREE.Line(palmGeo, primaryMat));

  const palmBackPts = palmPts.map((p) => new THREE.Vector3(p.x, p.y, -p.z));
  const palmBackGeo = new THREE.BufferGeometry().setFromPoints(palmBackPts);
  disposables.push(palmBackGeo);
  handGroup.add(new THREE.Line(palmBackGeo, secondaryMat));

  // Slender extended pointing index finger
  const indexFingerGroup = new THREE.Group();
  indexFingerGroup.position.set(-side * 0.023, -0.088, 0);
  const indexLinePts = [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, -0.068, 0.006),
    new THREE.Vector3(0, -0.14, 0.01),
  ];
  const indexGeo = new THREE.BufferGeometry().setFromPoints(indexLinePts);
  disposables.push(indexGeo);
  indexFingerGroup.add(new THREE.Line(indexGeo, brightMat));

  // Glowing neon fingertip node
  const tipGeo = new THREE.SphereGeometry(0.017, 10, 10);
  disposables.push(tipGeo);
  const tipMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.96,
    clippingPlanes: [floorClipPlane],
  });
  materials.push(tipMat);
  const fingertipBeacon = new THREE.Mesh(tipGeo, tipMat);
  fingertipBeacon.position.set(0, -0.146, 0.01);
  indexFingerGroup.add(fingertipBeacon);

  const tipRing = createContourRing(0.03, 0.03, -0.146, 14, brightMat);
  tipRing.rotation.x = Math.PI / 2;
  disposables.push(tipRing.geometry);
  indexFingerGroup.add(tipRing);

  handGroup.add(indexFingerGroup);

  // Graceful tapered fingers
  const fingerOffsets = [
    { x: -side * 0.003, len: 0.118 },
    { x: side * 0.015, len: 0.106 },
    { x: side * 0.03, len: 0.086 },
  ];
  for (const f of fingerOffsets) {
    const fPts = [
      new THREE.Vector3(f.x, -0.088, 0),
      new THREE.Vector3(f.x, -0.088 - f.len * 0.55, 0.015),
      new THREE.Vector3(f.x, -0.088 - f.len, 0.02),
    ];
    const fGeo = new THREE.BufferGeometry().setFromPoints(fPts);
    disposables.push(fGeo);
    handGroup.add(new THREE.Line(fGeo, secondaryMat));
  }

  // Slender thumb contour
  const thumbPts = [
    new THREE.Vector3(-side * 0.031, -0.034, 0.009),
    new THREE.Vector3(-side * 0.062, -0.072, 0.025),
    new THREE.Vector3(-side * 0.074, -0.102, 0.036),
  ];
  const thumbGeo = new THREE.BufferGeometry().setFromPoints(thumbPts);
  disposables.push(thumbGeo);
  handGroup.add(new THREE.Line(thumbGeo, primaryMat));

  return { handGroup, fingertipBeacon, indexFingerGroup };
}

/**
 * Builds a sleek, hairless, grounded female humanoid robot crafted entirely from
 * glowing neon contour lines, emerging cleanly out of interactive circular floor rings
 * via a real-time local clipping plane (zero floating, clickable floor portal).
 */
export function createNeonHumanoidRobot(): NeonRobotRig {
  const disposables: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  // Dynamic world-space horizontal clipping plane aligned to the circular floor portal
  const floorClipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 10);

  // Body materials (clipped cleanly below the floor portal rings)
  const brightNeonMat = new THREE.LineBasicMaterial({
    color: 0xe0f5ff,
    transparent: true,
    opacity: 0.98,
    clippingPlanes: [floorClipPlane],
  });
  const primaryNeonMat = new THREE.LineBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.94,
    clippingPlanes: [floorClipPlane],
  });
  const secondaryNeonMat = new THREE.LineBasicMaterial({
    color: 0x0ea5e9,
    transparent: true,
    opacity: 0.46,
    clippingPlanes: [floorClipPlane],
  });
  const accentNeonMat = new THREE.LineBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.88,
    clippingPlanes: [floorClipPlane],
  });

  // Floor portal ring materials (always unclipped so the clickable floor pad stays visible)
  const padOuterMat = new THREE.LineBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.92,
  });
  const padMidMat = new THREE.LineBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.7,
  });
  const padInnerMat = new THREE.LineBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.55,
  });
  const padFillMat = new THREE.MeshBasicMaterial({
    color: 0x0ea5e9,
    transparent: true,
    opacity: 0.1,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  materials.push(
    brightNeonMat,
    primaryNeonMat,
    secondaryNeonMat,
    accentNeonMat,
    padOuterMat,
    padMidMat,
    padInnerMat,
    padFillMat,
  );

  const rootGroup = new THREE.Group();
  rootGroup.scale.setScalar(0.84);

  // --- INTERACTIVE CIRCULAR FLOOR PORTAL (Always visible & clickable to toggle robot) ---
  const floorPadGroup = new THREE.Group();
  floorPadGroup.position.set(0, -1.39, 0);
  rootGroup.add(floorPadGroup);

  const stanceOuterRing = createContourRing(0.42, 0.42, 0, 44, padOuterMat);
  const stanceMidRing = createContourRing(0.31, 0.31, 0, 36, padMidMat);
  const stanceInnerRing = createContourRing(0.18, 0.18, 0, 28, padInnerMat);
  disposables.push(
    stanceOuterRing.geometry,
    stanceMidRing.geometry,
    stanceInnerRing.geometry,
  );
  floorPadGroup.add(stanceOuterRing, stanceMidRing, stanceInnerRing);

  // Clickable circular disc matching the neon floor rings
  const hitDiscGeo = new THREE.CircleGeometry(0.46, 36);
  disposables.push(hitDiscGeo);
  const floorPadHitTarget = new THREE.Mesh(hitDiscGeo, padFillMat);
  floorPadHitTarget.rotation.x = -Math.PI / 2;
  floorPadHitTarget.position.y = 0.005;
  floorPadHitTarget.userData.isRobotPad = true;
  floorPadGroup.add(floorPadHitTarget);

  // --- ROBOT BODY PIVOT (Slides vertically out of / down into the floor portal) ---
  const bodyPivot = new THREE.Group();
  rootGroup.add(bodyPivot);

  // --- TORSO & PELVIS (Sculpted feminine hourglass neon contour silhouette) ---
  const pelvisGroup = new THREE.Group();
  pelvisGroup.position.set(0, 0, 0);
  bodyPivot.add(pelvisGroup);

  const torsoShell = createAnatomicalContourShell(
    [
      { y: -0.20, rx: 0.165, rzFront: 0.115, rzBack: 0.138 }, // lower hip curve
      { y: -0.09, rx: 0.228, rzFront: 0.132, rzBack: 0.168 }, // full feminine hip / glute curve
      { y: 0.02, rx: 0.162, rzFront: 0.102, rzBack: 0.112 }, // upper hip taper
      { y: 0.12, rx: 0.112, rzFront: 0.084, rzBack: 0.088 }, // slender cinched waist
      { y: 0.25, rx: 0.145, rzFront: 0.112, rzBack: 0.104 }, // ribcage / underbust
      { y: 0.38, rx: 0.188, rzFront: 0.162, rzBack: 0.112, bustIndent: 0.068 }, // sculpted feminine bust
      { y: 0.49, rx: 0.195, rzFront: 0.115, rzBack: 0.105 }, // upper chest / collarbone
      { y: 0.56, rx: 0.175, rzFront: 0.088, rzBack: 0.088 }, // delicate sloped shoulders
      { y: 0.62, rx: 0.062, rzFront: 0.058, rzBack: 0.058 }, // slender neck base
    ],
    22,
    10,
    primaryNeonMat,
    secondaryNeonMat,
    disposables,
  );
  pelvisGroup.add(torsoShell);

  // Delicate collarbone V-contour
  const collarbonePts = [
    new THREE.Vector3(-0.175, 0.54, 0.065),
    new THREE.Vector3(-0.075, 0.525, 0.102),
    new THREE.Vector3(0, 0.50, 0.108),
    new THREE.Vector3(0.075, 0.525, 0.102),
    new THREE.Vector3(0.175, 0.54, 0.065),
  ];
  const collarboneGeo = new THREE.BufferGeometry().setFromPoints(collarbonePts);
  disposables.push(collarboneGeo);
  pelvisGroup.add(new THREE.Line(collarboneGeo, brightNeonMat));

  // Graceful bilateral bust contour highlight curves
  for (const side of [-1, 1] as const) {
    const bustArc = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.018, 0.41, 0.142),
      new THREE.Vector3(side * 0.085, 0.375, 0.184),
      new THREE.Vector3(side * 0.155, 0.365, 0.142),
      new THREE.Vector3(side * 0.135, 0.295, 0.136),
      new THREE.Vector3(side * 0.065, 0.292, 0.146),
      new THREE.Vector3(side * 0.015, 0.33, 0.135),
    ]);
    const bustGeo = new THREE.BufferGeometry().setFromPoints(bustArc.getPoints(20));
    disposables.push(bustGeo);
    pelvisGroup.add(new THREE.Line(bustGeo, accentNeonMat));
  }

  // Slender feminine waist belt contour
  const waistRing = createContourRing(0.118, 0.09, 0.12, 24, brightNeonMat);
  disposables.push(waistRing.geometry);
  pelvisGroup.add(waistRing);

  // --- NECK & SLEEK HAIRLESS FEMININE HEAD ---
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.69, 0.01);
  pelvisGroup.add(headGroup);

  const headShell = createAnatomicalContourShell(
    [
      { y: -0.08, rx: 0.044, rzFront: 0.046, rzBack: 0.046 }, // slender graceful neck
      { y: -0.01, rx: 0.048, rzFront: 0.052, rzBack: 0.048 }, // upper neck
      { y: 0.03, rx: 0.064, rzFront: 0.092, rzBack: 0.072 }, // delicate tapered chin
      { y: 0.10, rx: 0.106, rzFront: 0.128, rzBack: 0.115 }, // cheekbones & jawline
      { y: 0.19, rx: 0.116, rzFront: 0.138, rzBack: 0.135 }, // eyes / brow
      { y: 0.28, rx: 0.102, rzFront: 0.116, rzBack: 0.124 }, // smooth sculpted cranium
      { y: 0.34, rx: 0.034, rzFront: 0.036, rzBack: 0.038 }, // crown
    ],
    18,
    8,
    primaryNeonMat,
    secondaryNeonMat,
    disposables,
  );
  headGroup.add(headShell);

  // Feminine arched almond/cat-eye neon eye contours (left & right)
  for (const side of [-1, 1] as const) {
    const upperEyeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.022, 0.168, 0.134),
      new THREE.Vector3(side * 0.056, 0.184, 0.131),
      new THREE.Vector3(side * 0.094, 0.188, 0.108),
    ]);
    const lowerEyeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.024, 0.164, 0.133),
      new THREE.Vector3(side * 0.058, 0.162, 0.129),
      new THREE.Vector3(side * 0.088, 0.178, 0.11),
    ]);
    const browCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.02, 0.202, 0.136),
      new THREE.Vector3(side * 0.06, 0.214, 0.129),
      new THREE.Vector3(side * 0.098, 0.205, 0.102),
    ]);
    for (const c of [upperEyeCurve, lowerEyeCurve, browCurve]) {
      const geo = new THREE.BufferGeometry().setFromPoints(c.getPoints(12));
      disposables.push(geo);
      headGroup.add(new THREE.Line(geo, c === upperEyeCurve ? brightNeonMat : accentNeonMat));
    }
  }

  // Subtle sculpted feminine nose bridge & curved lip contour
  const nosePts = [
    new THREE.Vector3(0, 0.185, 0.138),
    new THREE.Vector3(0, 0.136, 0.148),
    new THREE.Vector3(0, 0.122, 0.136),
  ];
  const noseGeo = new THREE.BufferGeometry().setFromPoints(nosePts);
  disposables.push(noseGeo);
  headGroup.add(new THREE.Line(noseGeo, accentNeonMat));

  const lipCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.032, 0.088, 0.124),
    new THREE.Vector3(-0.012, 0.095, 0.132),
    new THREE.Vector3(0, 0.091, 0.133),
    new THREE.Vector3(0.012, 0.095, 0.132),
    new THREE.Vector3(0.032, 0.088, 0.124),
  ]);
  const lipGeo = new THREE.BufferGeometry().setFromPoints(lipCurve.getPoints(14));
  disposables.push(lipGeo);
  headGroup.add(new THREE.Line(lipGeo, brightNeonMat));

  // Delicate luminous tiara/brow arc (sleek android accent, zero hair)
  const tiaraPts: THREE.Vector3[] = [];
  for (let i = -6; i <= 6; i++) {
    const a = (i / 6) * 1.15;
    tiaraPts.push(
      new THREE.Vector3(
        Math.sin(a) * 0.126,
        0.258 + Math.cos(a) * 0.028,
        Math.cos(a) * 0.122,
      ),
    );
  }
  const tiaraGeo = new THREE.BufferGeometry().setFromPoints(tiaraPts);
  disposables.push(tiaraGeo);
  headGroup.add(new THREE.Line(tiaraGeo, brightNeonMat));

  // --- SLENDER ARTICULATED FEMININE ARMS (Upper arm L1=0.45, Forearm L2=0.43) ---
  const L1 = 0.45;
  const L2 = 0.43;

  const buildArm = (side: 1 | -1) => {
    const shoulderGroup = new THREE.Group();
    shoulderGroup.position.set(side * 0.215, 0.53, 0);
    pelvisGroup.add(shoulderGroup);

    const shoulderRing = createContourRing(0.052, 0.052, 0, 14, accentNeonMat);
    shoulderRing.rotation.z = Math.PI / 2;
    disposables.push(shoulderRing.geometry);
    shoulderGroup.add(shoulderRing);

    const upperArm = createContourLimb(
      L1,
      [
        { t: 0, rx: 0.048, rzFront: 0.048, rzBack: 0.048 },
        { t: 0.4, rx: 0.041, rzFront: 0.04, rzBack: 0.04 },
        { t: 1.0, rx: 0.034, rzFront: 0.033, rzBack: 0.033 },
      ],
      primaryNeonMat,
      secondaryNeonMat,
      disposables,
    );
    shoulderGroup.add(upperArm);

    const elbowGroup = new THREE.Group();
    elbowGroup.position.set(0, -L1, 0);
    shoulderGroup.add(elbowGroup);

    const elbowRing = createContourRing(0.038, 0.038, 0, 12, accentNeonMat);
    disposables.push(elbowRing.geometry);
    elbowGroup.add(elbowRing);

    const forearm = createContourLimb(
      L2,
      [
        { t: 0, rx: 0.036, rzFront: 0.035, rzBack: 0.035 },
        { t: 0.45, rx: 0.031, rzFront: 0.03, rzBack: 0.03 },
        { t: 1.0, rx: 0.024, rzFront: 0.023, rzBack: 0.023 },
      ],
      primaryNeonMat,
      secondaryNeonMat,
      disposables,
    );
    elbowGroup.add(forearm);

    const wristGroup = new THREE.Group();
    wristGroup.position.set(0, -L2, 0);
    elbowGroup.add(wristGroup);

    const { handGroup, fingertipBeacon, indexFingerGroup } = createContourHand(
      side,
      brightNeonMat,
      primaryNeonMat,
      secondaryNeonMat,
      floorClipPlane,
      disposables,
      materials,
    );
    wristGroup.add(handGroup);

    return { shoulderGroup, elbowGroup, wristGroup, fingertipBeacon, indexFingerGroup };
  };

  // In robot's local frame (+Z is forward), +X is robot's LEFT, -X is robot's RIGHT
  const leftArm = buildArm(1);
  const rightArm = buildArm(-1);

  // --- GROUNDED SCULPTED FEMININE LEGS (Poised Contrapposto Standing Stance, Zero Float) ---
  const buildLeg = (side: 1 | -1) => {
    const hipGroup = new THREE.Group();
    hipGroup.position.set(side * 0.104, -0.14, 0);
    pelvisGroup.add(hipGroup);

    const thigh = createContourLimb(
      0.58,
      [
        { t: 0, rx: 0.092, rzFront: 0.088, rzBack: 0.105 },
        { t: 0.32, rx: 0.084, rzFront: 0.08, rzBack: 0.092 },
        { t: 0.72, rx: 0.062, rzFront: 0.06, rzBack: 0.064 },
        { t: 1.0, rx: 0.048, rzFront: 0.048, rzBack: 0.048 },
      ],
      primaryNeonMat,
      secondaryNeonMat,
      disposables,
    );
    hipGroup.add(thigh);

    const kneeGroup = new THREE.Group();
    kneeGroup.position.set(0, -0.58, 0);
    hipGroup.add(kneeGroup);

    const kneeRing = createContourRing(0.048, 0.048, 0, 12, accentNeonMat);
    disposables.push(kneeRing.geometry);
    kneeGroup.add(kneeRing);

    const shin = createContourLimb(
      0.58,
      [
        { t: 0, rx: 0.046, rzFront: 0.046, rzBack: 0.048 },
        { t: 0.30, rx: 0.052, rzFront: 0.044, rzBack: 0.064 },
        { t: 0.70, rx: 0.036, rzFront: 0.034, rzBack: 0.042 },
        { t: 1.0, rx: 0.027, rzFront: 0.028, rzBack: 0.028 },
      ],
      primaryNeonMat,
      secondaryNeonMat,
      disposables,
    );
    kneeGroup.add(shin);

    // Sleek feminine heeled foot contour planted flat on the floor rings (y = -0.66)
    const footProfilePts = [
      new THREE.Vector3(-0.022, -0.58, -0.026),
      new THREE.Vector3(-0.022, -0.66, -0.032),
      new THREE.Vector3(-0.024, -0.625, 0.022),
      new THREE.Vector3(-0.025, -0.66, 0.095),
      new THREE.Vector3(0.025, -0.66, 0.095),
      new THREE.Vector3(0.024, -0.625, 0.022),
      new THREE.Vector3(0.022, -0.66, -0.032),
      new THREE.Vector3(0.022, -0.58, -0.026),
      new THREE.Vector3(-0.022, -0.58, -0.026),
    ];
    const footGeo = new THREE.BufferGeometry().setFromPoints(footProfilePts);
    disposables.push(footGeo);
    kneeGroup.add(new THREE.Line(footGeo, primaryNeonMat));

    return { hipGroup, kneeGroup };
  };

  const leftLeg = buildLeg(1);
  const rightLeg = buildLeg(-1);

  // Grounded feminine contrapposto standing stance (completely fixed — zero floating)
  rightLeg.hipGroup.rotation.set(0.015, -0.04, -0.02);
  rightLeg.kneeGroup.rotation.set(0.02, 0, 0);
  leftLeg.hipGroup.rotation.set(-0.06, 0.09, 0.035);
  leftLeg.kneeGroup.rotation.set(0.09, 0, 0);

  // --- 3D NEON TAP RIPPLE RING (Spawns on cube face when fingertip taps) ---
  const rippleGroup = new THREE.Group();
  rippleGroup.visible = false;
  const rippleMat1 = new THREE.LineBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0,
  });
  const rippleMat2 = new THREE.LineBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0,
  });
  materials.push(rippleMat1, rippleMat2);

  const rippleRing1 = createContourRing(0.18, 0.18, 0, 32, rippleMat1);
  rippleRing1.rotation.x = Math.PI / 2;
  const rippleRing2 = createContourRing(0.28, 0.28, 0, 32, rippleMat2);
  rippleRing2.rotation.x = Math.PI / 2;
  disposables.push(rippleRing1.geometry, rippleRing2.geometry);
  rippleGroup.add(rippleRing1, rippleRing2);

  let rippleAge = 99;
  const rippleDuration = 0.65;
  let isPadHovered = false;

  // Current damped joint angles (starts hidden inside the floor portal!)
  const state = {
    pos: new THREE.Vector3(1.44, -0.18, 0.88),
    yaw: -0.68,
    emergence: 0,
    torsoPitch: 0,
    torsoYaw: 0,
    headYaw: 0,
    headPitch: 0,
    rShX: -0.14,
    rShZ: -0.15,
    rElX: -0.32,
    lShX: -0.22,
    lShZ: 0.28,
    lElX: -0.78,
  };

  rootGroup.position.copy(state.pos);
  rootGroup.rotation.y = state.yaw;
  bodyPivot.position.y = -2.55;
  bodyPivot.visible = false;

  return {
    rootGroup,
    rippleGroup,
    floorPadHitTarget,

    triggerTapRipple(worldPos: THREE.Vector3, worldNormal: THREE.Vector3) {
      rippleGroup.position.copy(worldPos).addScaledVector(worldNormal, 0.02);
      _lookQuat.setFromUnitVectors(_zAxis, worldNormal);
      rippleGroup.quaternion.copy(_lookQuat);
      rippleGroup.visible = true;
      rippleAge = 0;
    },

    setFloorPadHovered(hovered: boolean) {
      isPadHovered = hovered;
    },

    updatePose(pose: RobotPoseTarget, delta: number, elapsed: number) {
      const dt = Math.min(delta, 0.05);
      const damp = 1 - Math.exp(-8.5 * dt);

      // 1. Update expanding 3D tap ripple ring
      if (rippleAge < rippleDuration) {
        rippleAge += dt;
        const p = Math.min(1, rippleAge / rippleDuration);
        const easeOut = 1 - Math.pow(1 - p, 3);
        const s1 = 0.4 + easeOut * 2.8;
        const s2 = 0.25 + easeOut * 3.6;
        rippleRing1.scale.set(s1, s1, 1);
        rippleRing2.scale.set(s2, s2, 1);
        rippleMat1.opacity = (1 - p) * 0.95;
        rippleMat2.opacity = (1 - p) * 0.65;
        if (p >= 1) rippleGroup.visible = false;
      }

      // 2. Fixed grounded root position (ZERO vertical floating oscillation!)
      state.pos.lerp(pose.targetPosition, damp);
      rootGroup.position.copy(state.pos);

      // Shortest-angle yaw damping
      let yawDiff = pose.targetYaw - state.yaw;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      state.yaw += yawDiff * damp;
      rootGroup.rotation.y = state.yaw;

      // 3. Smooth emergence out of / retraction down into the circular floor portal
      const emergeRate = pose.emergence > state.emergence ? 6.8 : 5.4;
      state.emergence += (pose.emergence - state.emergence) * (1 - Math.exp(-emergeRate * dt));
      if (Math.abs(pose.emergence - state.emergence) < 0.002) {
        state.emergence = pose.emergence;
      }

      const isHidden = state.emergence <= 0.004;
      bodyPivot.visible = !isHidden;
      const easedEmerge = 1 - Math.pow(1 - state.emergence, 2.4);
      bodyPivot.position.y = THREE.MathUtils.lerp(-2.55, 0, easedEmerge);

      // Update world-space horizontal clipping plane right at the circular floor rings
      rootGroup.updateMatrixWorld(true);
      floorPadGroup.getWorldPosition(_padWorldPos);
      floorClipPlane.set(_upAxis, -_padWorldPos.y);

      // Interactive floor circle visual feedback (hover highlight & emergence pulse)
      const isTransitioning = state.emergence > 0.02 && state.emergence < 0.98;
      const idlePulse = 0.5 + 0.5 * Math.sin(elapsed * 2.4);
      const hoverBoost = isPadHovered ? 1 : 0;
      const ringScale = 1 + hoverBoost * 0.07 + (isTransitioning ? 0.05 : 0);
      stanceOuterRing.scale.set(ringScale, 1, ringScale);
      stanceInnerRing.scale.set(
        1 + (isTransitioning ? Math.sin(elapsed * 12) * 0.08 : idlePulse * 0.04),
        1,
        1 + (isTransitioning ? Math.sin(elapsed * 12) * 0.08 : idlePulse * 0.04),
      );
      padOuterMat.opacity = isPadHovered ? 1.0 : isTransitioning ? 0.98 : 0.78 + idlePulse * 0.16;
      padMidMat.opacity = isPadHovered ? 0.92 : isTransitioning ? 0.88 : 0.55 + idlePulse * 0.15;
      padInnerMat.opacity = isPadHovered ? 0.9 : isTransitioning ? 0.92 : 0.42 + idlePulse * 0.18;
      padFillMat.opacity = isPadHovered ? 0.24 : isTransitioning ? 0.2 : 0.09 + idlePulse * 0.04;

      if (isHidden) return;

      // 4. Phase-specific poised feminine upper-body & arm choreography
      let targetTorsoPitch = 0.02;
      let targetTorsoYaw = 0;
      let tRShX = -0.14;
      let tRShZ = -0.15;
      let tRElX = -0.34;
      let tLShX = -0.22;
      let tLShZ = 0.28;
      let tLElX = -0.78;
      let useRightArmIK = false;

      const p = pose.phaseProgress;

      if (pose.phase === 'idle') {
        const breath = Math.sin(elapsed * 1.7) * 0.014;
        targetTorsoPitch = 0.02 + breath;
        tRShX = -0.14 + breath;
        tRShZ = -0.15;
        tRElX = -0.32;
        tLShX = -0.22 - breath;
        tLShZ = 0.28;
        tLElX = -0.78;
      } else if (pose.phase === 'spin90') {
        const sweep = Math.sin(p * Math.PI);
        targetTorsoPitch = 0.09;
        targetTorsoYaw = -0.18 + (p - 0.5) * 0.42;
        tRShX = -1.25;
        tRShZ = -0.58 + p * 0.95;
        tRElX = -0.38 - sweep * 0.3;
        tLShX = -0.25;
        tLShZ = 0.30;
        tLElX = -0.78;
      } else if (pose.phase === 'tap') {
        const tapArc = Math.sin(p * Math.PI);
        targetTorsoPitch = 0.14 * tapArc;
        targetTorsoYaw = -0.16;
        tLShX = -0.24;
        tLShZ = 0.32;
        tLElX = -0.82;
        useRightArmIK = pose.tapWorldTarget !== null;
        if (!useRightArmIK) {
          tRShX = -1.42;
          tRShZ = -0.1;
          tRElX = -0.16;
        }
      } else if (pose.phase === 'organize') {
        const wave = Math.sin(p * Math.PI * 2);
        const lift = Math.sin(p * Math.PI);
        targetTorsoPitch = 0.06;
        targetTorsoYaw = Math.sin(p * Math.PI) * 0.24;
        tRShX = -1.12 - lift * 0.28;
        tRShZ = -0.14 - p * 0.58 + wave * 0.16;
        tRElX = -0.52 + lift * 0.22;
        tLShX = -1.04 - lift * 0.26;
        tLShZ = 0.58 - p * 0.50 - wave * 0.16;
        tLElX = -0.60 + lift * 0.20;
      } else if (pose.phase === 'reorganizeAll') {
        // Multi-beat holographic conductor sequence: gather -> wide sweep across space -> place side-by-side
        if (p < 0.28) {
          const u = p / 0.28;
          targetTorsoPitch = 0.1 * u;
          targetTorsoYaw = -0.22 * u;
          tRShX = -1.32;
          tRShZ = -0.1 + u * 0.32;
          tRElX = -0.78 + u * 0.25;
          tLShX = -1.28;
          tLShZ = 0.15 - u * 0.28;
          tLElX = -0.82 + u * 0.25;
        } else if (p < 0.76) {
          const u = (p - 0.28) / 0.48;
          const arc = Math.sin(u * Math.PI * 2);
          const sweep = Math.sin(u * Math.PI);
          targetTorsoPitch = 0.12;
          targetTorsoYaw = -0.22 + u * 0.64;
          tRShX = -1.26 - sweep * 0.34 + arc * 0.16;
          tRShZ = 0.18 - u * 0.96;
          tRElX = -0.44 + sweep * 0.22;
          tLShX = -1.18 - sweep * 0.28 - arc * 0.16;
          tLShZ = -0.08 + u * 0.88;
          tLElX = -0.5 + sweep * 0.24;
        } else {
          const u = (p - 0.76) / 0.24;
          const settle = Math.sin(u * Math.PI);
          targetTorsoPitch = 0.08 * (1 - u);
          targetTorsoYaw = 0.42 * (1 - u);
          tRShX = -1.1 + u * 0.45;
          tRShZ = -0.68 + u * 0.48;
          tRElX = -0.35 - settle * 0.28;
          tLShX = -1.05 + u * 0.45;
          tLShZ = 0.72 - u * 0.44;
          tLElX = -0.4 - settle * 0.28;
        }
      }

      const jointDamp = 1 - Math.exp(-10.5 * dt);
      state.torsoPitch += (targetTorsoPitch - state.torsoPitch) * jointDamp;
      state.torsoYaw += (targetTorsoYaw - state.torsoYaw) * jointDamp;
      pelvisGroup.rotation.x = state.torsoPitch;
      pelvisGroup.rotation.y = state.torsoYaw;

      // Left arm smooth joint update
      state.lShX += (tLShX - state.lShX) * jointDamp;
      state.lShZ += (tLShZ - state.lShZ) * jointDamp;
      state.lElX += (tLElX - state.lElX) * jointDamp;
      leftArm.shoulderGroup.rotation.set(state.lShX, 0, state.lShZ);
      leftArm.elbowGroup.rotation.set(state.lElX, 0, 0);

      // Right arm: analytical 2-bone IK directly onto tapped cube face, or damped pose
      if (useRightArmIK && pose.tapWorldTarget) {
        rootGroup.updateMatrixWorld(true);
        rightArm.shoulderGroup.getWorldPosition(_shoulderWorld);

        _localTarget.copy(pose.tapWorldTarget);
        pelvisGroup.worldToLocal(_localTarget);
        _dirVec.copy(_localTarget).sub(rightArm.shoulderGroup.position);

        const dist = _dirVec.length();
        const reachL2 = L2 + 0.22;
        const clampedDist = THREE.MathUtils.clamp(dist, 0.24, L1 + reachL2 - 0.01);

        const cosElbow = THREE.MathUtils.clamp(
          (L1 * L1 + reachL2 * reachL2 - clampedDist * clampedDist) / (2 * L1 * reachL2),
          -1,
          1,
        );
        const elbowBend = Math.PI - Math.acos(cosElbow);

        const yawAngle = Math.atan2(_dirVec.x, _dirVec.z);
        const horiz = Math.hypot(_dirVec.x, _dirVec.z);
        const pitchFromDown = Math.atan2(horiz, -_dirVec.y);
        const tapExtend = Math.sin(Math.min(1, p * 1.15) * Math.PI);

        const aimX = -pitchFromDown + elbowBend * 0.42;
        const aimY = yawAngle * 0.85;
        const aimZ = -0.06;

        const ikDamp = 1 - Math.exp(-14 * dt);
        state.rShX += (aimX - state.rShX) * ikDamp;
        state.rShZ += (aimZ - state.rShZ) * ikDamp;
        state.rElX += (-elbowBend * (1 - tapExtend * 0.25) - state.rElX) * ikDamp;

        rightArm.shoulderGroup.rotation.set(state.rShX, aimY * tapExtend, state.rShZ);
        rightArm.elbowGroup.rotation.set(state.rElX, 0, 0);

        const beaconScale = 1.0 + tapExtend * 1.35;
        rightArm.fingertipBeacon.scale.setScalar(beaconScale);
      } else {
        state.rShX += (tRShX - state.rShX) * jointDamp;
        state.rShZ += (tRShZ - state.rShZ) * jointDamp;
        state.rElX += (tRElX - state.rElX) * jointDamp;
        rightArm.shoulderGroup.rotation.set(state.rShX, 0, state.rShZ);
        rightArm.elbowGroup.rotation.set(state.rElX, 0, 0);
        const organizeGlow =
          pose.phase === 'reorganizeAll' ? 1.45 + Math.sin(p * Math.PI * 4) * 0.35 : 1.0;
        rightArm.fingertipBeacon.scale.setScalar(organizeGlow);
        leftArm.fingertipBeacon.scale.setScalar(organizeGlow);
      }

      // 5. Head gracefully tracks lookAtWorld
      rootGroup.updateMatrixWorld(true);
      _localTarget.copy(pose.lookAtWorld);
      pelvisGroup.worldToLocal(_localTarget);
      _dirVec.copy(_localTarget).sub(headGroup.position).normalize();

      const desiredHeadYaw = THREE.MathUtils.clamp(Math.atan2(_dirVec.x, _dirVec.z), -0.82, 0.82);
      const desiredHeadPitch = THREE.MathUtils.clamp(
        -Math.asin(THREE.MathUtils.clamp(_dirVec.y, -1, 1)),
        -0.4,
        0.4,
      );
      state.headYaw += (desiredHeadYaw - state.headYaw) * jointDamp;
      state.headPitch += (desiredHeadPitch - state.headPitch) * jointDamp;
      headGroup.rotation.set(state.headPitch, state.headYaw, 0);
    },

    setVisible(visible: boolean) {
      rootGroup.visible = visible;
      if (!visible) rippleGroup.visible = false;
    },

    dispose() {
      disposables.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
