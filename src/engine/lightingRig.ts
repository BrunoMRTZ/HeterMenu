import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createContactShadowTexture } from './textureFactory';

export interface StudioLightingRig {
  keyLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  rimLight: THREE.DirectionalLight;
  floorGroup: THREE.Group;
  envTexture: THREE.Texture;
  updateEnvironmentIntensity: (intensity: number) => void;
  updateKeyIntensity: (intensity: number) => void;
  updateBackgroundAndFog: (hexColor: string) => void;
  setFloorVisible: (visible: boolean) => void;
  setShadowOffset: (x: number, z: number) => void;
  dispose: () => void;
}

/**
 * Sets up a balanced 3-point studio lighting rig with RoomEnvironment PMREM reflections,
 * warm/cool lighting contrast, horizon-matched fog, and a grounded architectural shadow floor.
 */
export function createStudioLightingRig(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean,
  initialBgColor: string,
): StudioLightingRig {
  // 1. Mandatory procedural RoomEnvironment for PBR reflections on every device
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
  const envTexture = envRT.texture;
  scene.environment = envTexture;
  roomEnv.dispose();
  pmremGenerator.dispose();

  // 2. Background and horizon-matched fog
  const bgCol = new THREE.Color(initialBgColor);
  scene.background = bgCol;
  scene.fog = new THREE.FogExp2(bgCol.getHex(), 0.042);

  // 3. Cool Hemisphere fill (sky/ground contrast — never flat white AmbientLight)
  const hemiLight = new THREE.HemisphereLight(0xd4e6ff, 0x161b26, 0.85);
  hemiLight.position.set(0, 12, 0);
  scene.add(hemiLight);

  // 4. Warm Key Directional Light with tight shadow frustum
  const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.35);
  keyLight.position.set(5.2, 7.6, 6.2);
  keyLight.castShadow = !isSoftwareGl;
  if (!isSoftwareGl) {
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 24;
    const d = 4.2;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
  }
  scene.add(keyLight);

  // 5. Crisp Cool Rim / Backlight to separate beveled titanium edges from backdrop
  const rimLight = new THREE.DirectionalLight(0x88b4ff, 1.35);
  rimLight.position.set(-5.8, 3.2, -5.5);
  scene.add(rimLight);

  // 6. Grounded Studio Floor & Radial Contact Shadow (y = -2.25)
  const floorGroup = new THREE.Group();
  floorGroup.position.set(0, -2.25, 0);

  const floorGeo = new THREE.CircleGeometry(14, 64);
  const floorMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(initialBgColor).multiplyScalar(1.18),
    roughness: 0.86,
    metalness: 0.12,
  });
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.receiveShadow = !isSoftwareGl;
  floorGroup.add(floorMesh);

  // Radial soft contact shadow directly beneath the cube (offset +0.02 on Y to prevent Z-fighting)
  const shadowTex = createContactShadowTexture();
  const shadowGeo = new THREE.PlaneGeometry(4.6, 4.6);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.02;
  floorGroup.add(contactShadow);

  // Subtle architectural studio dial ring around the base (offset +0.03 on Y)
  const ringGeo = new THREE.RingGeometry(2.38, 2.41, 72);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.09,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const studioRing = new THREE.Mesh(ringGeo, ringMat);
  studioRing.rotation.x = -Math.PI / 2;
  studioRing.position.y = 0.03;
  floorGroup.add(studioRing);

  const outerRingGeo = new THREE.RingGeometry(3.55, 3.57, 72);
  const outerRingMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.045,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
  outerRing.rotation.x = -Math.PI / 2;
  outerRing.position.y = 0.03;
  floorGroup.add(outerRing);

  scene.add(floorGroup);

  return {
    keyLight,
    hemiLight,
    rimLight,
    floorGroup,
    envTexture,
    updateEnvironmentIntensity(intensity: number) {
      scene.environmentIntensity = intensity;
    },
    updateKeyIntensity(intensity: number) {
      keyLight.intensity = intensity;
    },
    updateBackgroundAndFog(hexColor: string) {
      const next = new THREE.Color(hexColor);
      scene.background = next;
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.copy(next);
      }
      floorMat.color.copy(next).multiplyScalar(1.22);
    },
    setFloorVisible(visible: boolean) {
      floorGroup.visible = visible;
    },
    setShadowOffset(x: number, z: number) {
      contactShadow.position.x = x;
      contactShadow.position.z = z;
      studioRing.position.x = x;
      studioRing.position.z = z;
      outerRing.position.x = x;
      outerRing.position.z = z;
    },
    dispose() {
      scene.remove(hemiLight, keyLight, rimLight, floorGroup);
      floorGeo.dispose();
      floorMat.dispose();
      shadowTex.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      outerRingGeo.dispose();
      outerRingMat.dispose();
      envRT.dispose();
      scene.environment = null;
    },
  };
}
