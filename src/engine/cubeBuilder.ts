import * as THREE from 'three';
import { FACE_ORDER } from '../config/menuFaces';
import type { CubeParams, FaceId, MenuFaceConfig } from '../types/cube';
import { createBrushedDetailTexture, createFaceTexture } from './textureFactory';

interface FaceAssembly {
  id: FaceId;
  group: THREE.Group;
  normal: THREE.Vector3;
  plateMesh: THREE.Mesh;
  plateMaterial: THREE.MeshPhysicalMaterial;
  bezelMesh: THREE.Mesh;
  accentTrimMesh: THREE.Mesh;
  accentTrimMaterial: THREE.MeshStandardMaterial;
  currentLift: number;
  currentGlow: number;
}

export interface InteractiveCubeRig {
  rootGroup: THREE.Group;
  hitTargets: THREE.Object3D[];
  faceAssemblies: Record<FaceId, FaceAssembly>;
  updateParams: (params: CubeParams) => void;
  rebuildFaceTexture: (
    face: MenuFaceConfig,
    baseColor: string,
    customImage?: HTMLImageElement | null,
  ) => void;
  updateVisualState: (
    activeFace: FaceId,
    hoveredFace: FaceId | null,
    plateOffset: number,
    delta: number,
  ) => void;
  dispose: () => void;
}

const FACE_TRANSFORMS: Record<
  FaceId,
  { normal: [number, number, number]; rot: [number, number, number] }
> = {
  front: { normal: [0, 0, 1], rot: [0, 0, 0] },
  right: { normal: [1, 0, 0], rot: [0, Math.PI / 2, 0] },
  back: { normal: [0, 0, -1], rot: [0, Math.PI, 0] },
  left: { normal: [-1, 0, 0], rot: [0, -Math.PI / 2, 0] },
  top: { normal: [0, 1, 0], rot: [-Math.PI / 2, 0, 0] },
  bottom: { normal: [0, -1, 0], rot: [Math.PI / 2, 0, 0] },
};

function createRoundedSquareShape(size: number, radius: number): THREE.Shape {
  const half = size / 2;
  const r = Math.min(radius, half * 0.45);
  const shape = new THREE.Shape();
  shape.moveTo(-half + r, -half);
  shape.lineTo(half - r, -half);
  shape.quadraticCurveTo(half, -half, half, -half + r);
  shape.lineTo(half, half - r);
  shape.quadraticCurveTo(half, half, half - r, half);
  shape.lineTo(-half + r, half);
  shape.quadraticCurveTo(-half, half, -half, half - r);
  shape.lineTo(-half, -half + r);
  shape.quadraticCurveTo(-half, -half, -half + r, -half);
  return shape;
}

function createBezelRingGeometry(
  outerSize: number,
  innerSize: number,
  depth: number,
): THREE.ExtrudeGeometry {
  const outer = createRoundedSquareShape(outerSize, 0.12);
  const hole = createRoundedSquareShape(innerSize, 0.08);
  outer.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.022,
    bevelSegments: 3,
    curveSegments: 8,
  });
  geo.center();
  return geo;
}

/**
 * Builds a composite, multi-part sculptural 3D Menu Cube (THREE.Group):
 * 1. Anodized matte inner core chassis
 * 2. 12 machined metallic edge rails
 * 3. 8 chamfered corner caps + 24 instanced precision micro-fasteners
 * 4. 6 independent interactive face plate assemblies (beveled frame + accent trim + textured plate)
 */
export function createInteractiveMenuCube(
  faces: MenuFaceConfig[],
  initialParams: CubeParams,
  maxAnisotropy: number,
  isSoftwareGl: boolean,
): InteractiveCubeRig {
  const rootGroup = new THREE.Group();
  const hitTargets: THREE.Object3D[] = [];
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];

  const brushedDetailTex = createBrushedDetailTexture(maxAnisotropy);

  // --- Shared Structural Materials (calibrated >= 0.25 roughness delta between adjacent parts) ---
  // Core chassis: deep matte anodized finish
  const coreMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(initialParams.baseColor).multiplyScalar(0.65),
    roughness: 0.78,
    metalness: 0.22,
    bumpMap: brushedDetailTex,
    bumpScale: 0.008,
  });
  disposableMats.push(coreMaterial);

  // Structural rails & bezels: brushed metallic finish
  const frameMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(initialParams.frameColor),
    roughness: Math.max(0.14, initialParams.roughness * 0.68),
    metalness: Math.min(0.96, Math.max(0.5, initialParams.metalness + 0.24)),
    clearcoat: 0.25,
    clearcoatRoughness: 0.28,
    bumpMap: brushedDetailTex,
    bumpScale: 0.006,
  });
  disposableMats.push(frameMaterial);

  // Corner brackets: high-polish contrasting titanium/steel
  const cornerMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(initialParams.frameColor).multiplyScalar(1.12),
    roughness: 0.18,
    metalness: 0.94,
    clearcoat: 0.45,
    clearcoatRoughness: 0.16,
  });
  disposableMats.push(cornerMaterial);

  // Micro-fastener studs: dark gunmetal
  const studMaterial = new THREE.MeshStandardMaterial({
    color: 0x1a1f28,
    roughness: 0.55,
    metalness: 0.75,
  });
  disposableMats.push(studMaterial);

  // --- PART 1: Chamfered Inner Core Chassis ---
  const coreShape = createRoundedSquareShape(1.88, 0.14);
  const coreGeo = new THREE.ExtrudeGeometry(coreShape, {
    depth: 1.72,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.08,
    bevelSegments: 3,
    curveSegments: 6,
  });
  coreGeo.center();
  disposableGeos.push(coreGeo);

  const coreMesh = new THREE.Mesh(coreGeo, coreMaterial);
  coreMesh.castShadow = !isSoftwareGl;
  coreMesh.receiveShadow = !isSoftwareGl;
  rootGroup.add(coreMesh);

  // --- PART 2: 12 Machined Edge Rails ---
  const edgeOffset = 1.03;
  const cornerSize = 0.112;
  const railThickness = 0.106;
  const railLength = (edgeOffset - cornerSize / 2) * 2 + 0.004;

  const railGeo = new THREE.BoxGeometry(railLength, railThickness, railThickness);
  disposableGeos.push(railGeo);

  const railConfigs: Array<{ pos: [number, number, number]; rot: [number, number, number] }> = [
    // 4 rails along X
    { pos: [0, edgeOffset, edgeOffset], rot: [0, 0, 0] },
    { pos: [0, -edgeOffset, edgeOffset], rot: [0, 0, 0] },
    { pos: [0, edgeOffset, -edgeOffset], rot: [0, 0, 0] },
    { pos: [0, -edgeOffset, -edgeOffset], rot: [0, 0, 0] },
    // 4 rails along Y
    { pos: [edgeOffset, 0, edgeOffset], rot: [0, 0, Math.PI / 2] },
    { pos: [-edgeOffset, 0, edgeOffset], rot: [0, 0, Math.PI / 2] },
    { pos: [edgeOffset, 0, -edgeOffset], rot: [0, 0, Math.PI / 2] },
    { pos: [-edgeOffset, 0, -edgeOffset], rot: [0, 0, Math.PI / 2] },
    // 4 rails along Z
    { pos: [edgeOffset, edgeOffset, 0], rot: [0, Math.PI / 2, 0] },
    { pos: [-edgeOffset, edgeOffset, 0], rot: [0, Math.PI / 2, 0] },
    { pos: [edgeOffset, -edgeOffset, 0], rot: [0, Math.PI / 2, 0] },
    { pos: [-edgeOffset, -edgeOffset, 0], rot: [0, Math.PI / 2, 0] },
  ];

  for (const cfg of railConfigs) {
    const rail = new THREE.Mesh(railGeo, frameMaterial);
    rail.position.set(...cfg.pos);
    rail.rotation.set(...cfg.rot);
    rail.castShadow = !isSoftwareGl;
    rail.receiveShadow = !isSoftwareGl;
    rootGroup.add(rail);
  }

  // --- PART 3: 8 Flush Corner Caps + 24 Instanced Precision Fasteners ---
  const cornerGeo = new THREE.BoxGeometry(cornerSize, cornerSize, cornerSize);
  disposableGeos.push(cornerGeo);

  const studGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.014, 6);
  disposableGeos.push(studGeo);
  const studInstanced = new THREE.InstancedMesh(studGeo, studMaterial, 24);
  const dummy = new THREE.Object3D();
  let studIndex = 0;
  const studOffset = edgeOffset + cornerSize / 2 + 0.004;

  const signs = [-1, 1];
  for (const sx of signs) {
    for (const sy of signs) {
      for (const sz of signs) {
        const cap = new THREE.Mesh(cornerGeo, cornerMaterial);
        cap.position.set(sx * edgeOffset, sy * edgeOffset, sz * edgeOffset);
        cap.castShadow = !isSoftwareGl;
        cap.receiveShadow = !isSoftwareGl;
        rootGroup.add(cap);

        // 3 micro-studs per corner cap (24 total via InstancedMesh)
        const studOffsets: Array<{ pos: [number, number, number]; rot: [number, number, number] }> = [
          { pos: [sx * studOffset, sy * edgeOffset, sz * edgeOffset], rot: [0, 0, Math.PI / 2] },
          { pos: [sx * edgeOffset, sy * studOffset, sz * edgeOffset], rot: [0, 0, 0] },
          { pos: [sx * edgeOffset, sy * edgeOffset, sz * studOffset], rot: [Math.PI / 2, 0, 0] },
        ];
        for (const s of studOffsets) {
          dummy.position.set(...s.pos);
          dummy.rotation.set(...s.rot);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          studInstanced.setMatrixAt(studIndex++, dummy.matrix);
        }
      }
    }
  }
  studInstanced.instanceMatrix.needsUpdate = true;
  studInstanced.computeBoundingSphere();
  rootGroup.add(studInstanced);

  // --- PART 4: 6 Independent Interactive Face Assemblies ---
  const sharedBezelGeo = createBezelRingGeometry(1.86, 1.66, 0.055);
  const sharedTrimGeo = createBezelRingGeometry(1.70, 1.63, 0.03);
  const sharedPlateGeo = new THREE.PlaneGeometry(1.66, 1.66);
  disposableGeos.push(sharedBezelGeo, sharedTrimGeo, sharedPlateGeo);

  const faceMap = new Map<FaceId, MenuFaceConfig>(faces.map((f) => [f.id, f]));
  const faceAssemblies = {} as Record<FaceId, FaceAssembly>;

  for (const faceId of FACE_ORDER) {
    const faceCfg = faceMap.get(faceId)!;
    const tr = FACE_TRANSFORMS[faceId];
    const normalVec = new THREE.Vector3(...tr.normal);

    const faceGroup = new THREE.Group();
    faceGroup.position.copy(normalVec).multiplyScalar(1.045);
    faceGroup.rotation.set(...tr.rot);

    // Beveled metallic face bezel
    const bezelMesh = new THREE.Mesh(sharedBezelGeo, frameMaterial);
    bezelMesh.castShadow = !isSoftwareGl;
    bezelMesh.receiveShadow = !isSoftwareGl;
    bezelMesh.userData.faceId = faceId;
    faceGroup.add(bezelMesh);

    // Recessed accent indicator ring
    const accentTrimMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color(faceCfg.accentColor),
      emissive: new THREE.Color(faceCfg.accentColor),
      emissiveIntensity: 0.25,
      roughness: 0.35,
      metalness: 0.5,
    });
    disposableMats.push(accentTrimMaterial);

    const accentTrimMesh = new THREE.Mesh(sharedTrimGeo, accentTrimMaterial);
    accentTrimMesh.position.z = 0.022;
    accentTrimMesh.userData.faceId = faceId;
    faceGroup.add(accentTrimMesh);

    // Main textured interactive menu plate
    const initialTex = createFaceTexture(faceCfg, initialParams.baseColor, maxAnisotropy);
    const plateMaterial = new THREE.MeshPhysicalMaterial({
      map: initialTex,
      roughness: initialParams.roughness,
      metalness: initialParams.metalness * 0.45,
      clearcoat: 0.38,
      clearcoatRoughness: 0.24,
      bumpMap: brushedDetailTex,
      bumpScale: 0.004,
      emissive: new THREE.Color(faceCfg.accentColor),
      emissiveIntensity: 0.0,
    });
    disposableMats.push(plateMaterial);

    const plateMesh = new THREE.Mesh(sharedPlateGeo, plateMaterial);
    plateMesh.position.z = 0.036;
    plateMesh.receiveShadow = !isSoftwareGl;
    plateMesh.userData.faceId = faceId;
    faceGroup.add(plateMesh);

    // Dedicated clickable layer / targets
    hitTargets.push(plateMesh, bezelMesh);
    rootGroup.add(faceGroup);

    faceAssemblies[faceId] = {
      id: faceId,
      group: faceGroup,
      normal: normalVec,
      plateMesh,
      plateMaterial,
      bezelMesh,
      accentTrimMesh,
      accentTrimMaterial,
      currentLift: 0,
      currentGlow: 0.2,
    };
  }

  return {
    rootGroup,
    hitTargets,
    faceAssemblies,

    updateParams(params: CubeParams) {
      coreMaterial.color.set(params.baseColor).multiplyScalar(0.65);
      frameMaterial.color.set(params.frameColor);
      frameMaterial.roughness = Math.max(0.12, params.roughness * 0.68);
      frameMaterial.metalness = Math.min(0.96, Math.max(0.35, params.metalness + 0.24));
      cornerMaterial.color.set(params.frameColor).multiplyScalar(1.12);

      for (const faceId of FACE_ORDER) {
        const assembly = faceAssemblies[faceId];
        assembly.plateMaterial.roughness = params.roughness;
        assembly.plateMaterial.metalness = params.metalness * 0.42;
      }
    },

    rebuildFaceTexture(
      face: MenuFaceConfig,
      baseColor: string,
      customImage?: HTMLImageElement | null,
    ) {
      const assembly = faceAssemblies[face.id];
      if (!assembly) return;

      const prevMap = assembly.plateMaterial.map;
      const nextTex = createFaceTexture(face, baseColor, maxAnisotropy, customImage);
      assembly.plateMaterial.map = nextTex;
      assembly.plateMaterial.needsUpdate = true;
      assembly.accentTrimMaterial.color.set(face.accentColor);
      assembly.accentTrimMaterial.emissive.set(face.accentColor);
      assembly.plateMaterial.emissive.set(face.accentColor);

      if (prevMap) {
        prevMap.dispose();
      }
    },

    updateVisualState(
      activeFace: FaceId,
      hoveredFace: FaceId | null,
      plateOffset: number,
      delta: number,
    ) {
      const dt = Math.min(delta, 0.05);
      for (const faceId of FACE_ORDER) {
        const asm = faceAssemblies[faceId];
        const isHovered = hoveredFace === faceId;
        const isActive = activeFace === faceId;

        const targetLift = plateOffset + (isHovered ? 0.075 : isActive ? 0.032 : 0);
        const targetGlow = isHovered ? 1.15 : isActive ? 0.7 : 0.16;

        asm.currentLift = THREE.MathUtils.damp(asm.currentLift, targetLift, 9, dt);
        asm.currentGlow = THREE.MathUtils.damp(asm.currentGlow, targetGlow, 9, dt);

        asm.group.position.copy(asm.normal).multiplyScalar(1.045 + asm.currentLift);
        asm.accentTrimMaterial.emissiveIntensity = asm.currentGlow;
        asm.plateMaterial.emissiveIntensity = isHovered ? 0.08 : 0.0;
      }
    },

    dispose() {
      for (const faceId of FACE_ORDER) {
        const map = faceAssemblies[faceId].plateMaterial.map;
        if (map) map.dispose();
      }
      brushedDetailTex.dispose();
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
    },
  };
}
