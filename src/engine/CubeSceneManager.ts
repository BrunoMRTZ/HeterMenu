import * as THREE from 'three';
import { FACE_ORDER, FACE_ORIENTATIONS } from '../config/menuFaces';
import type { CubeParams, FaceId, MenuFaceConfig, SceneCallbacks } from '../types/cube';
import { createInteractiveMenuCube, type InteractiveCubeRig } from './cubeBuilder';
import { createStudioLightingRig, type StudioLightingRig } from './lightingRig';
import {
  createNeonHumanoidRobot,
  type NeonRobotRig,
  type RobotPhase,
  type RobotPoseTarget,
} from './neonRobotBuilder';
import {
  playFaceClickSound,
  playOrganizeSweepSound,
  playRobotTapSound,
} from './soundEffects';
import { probeWebGLCapabilities, scheduleAfterDraw } from './webglGuard';

// Pre-allocated scratch math objects (zero GC allocations inside render loop)
const _vecA = new THREE.Vector3();
const _camDir = new THREE.Vector3();
const _camUp = new THREE.Vector3();
const _faceWorldNormal = new THREE.Vector3();
const _faceWorldUp = new THREE.Vector3();
const _desiredUp = new THREE.Vector3();
const _crossVec = new THREE.Vector3();
const _axisX = new THREE.Vector3(1, 0, 0);
const _axisY = new THREE.Vector3(0, 1, 0);
const _anchorWorld = new THREE.Vector3();
const _tapPosWorld = new THREE.Vector3();
const _tapNormalWorld = new THREE.Vector3();
const _robotTargetPos = new THREE.Vector3();
const _robotLookAt = new THREE.Vector3();
const _plateWorldQuat = new THREE.Quaternion();
const _worldQuat = new THREE.Quaternion();
const _targetQuat = new THREE.Quaternion();
const _spinStartQuat = new THREE.Quaternion();
const _spin90Quat = new THREE.Quaternion();
const _finalFaceQuat = new THREE.Quaternion();
const _spinStep90Quat = new THREE.Quaternion();
const _uprightQuat = new THREE.Quaternion();
const _dragQuatX = new THREE.Quaternion();
const _dragQuatY = new THREE.Quaternion();
const _deltaQuat = new THREE.Quaternion();
const _angle45Quat = new THREE.Quaternion();
const _targetEuler = new THREE.Euler();
const _stepEuler = new THREE.Euler();
const _pointerNdc = new THREE.Vector2();

const SPIN90_END = 0.72;
const TAP_END = 1.36;
const ORGANIZE_END = 2.24;
const REORGANIZE_ALL_DURATION = 2.15;
const ROBOT_AUTO_HIDE_SECONDS = 5.0;
const PAD_DBLCLICK_MS = 270;

const MIN_CAMERA_DIST = 3.2;
const MAX_CAMERA_DIST = 12.5;

export class CubeSceneManager {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private lightingRig: StudioLightingRig | null = null;
  private cubeRig: InteractiveCubeRig | null = null;
  private robotRig: NeonRobotRig | null = null;
  private raycaster = new THREE.Raycaster();

  private params: CubeParams;
  private faces: Map<FaceId, MenuFaceConfig>;
  private customImages = new Map<FaceId, HTMLImageElement | null>();
  private callbacks: SceneCallbacks;

  private isSoftwareGl = false;
  private isDisposed = false;
  private isContextLost = false;
  private frameHandle = 0;
  private lastTimestamp = 0;
  private elapsedSeconds = 0;

  // Unconstrained 360-degree trackball drag, pinch-zoom & inertia state
  private activePointers = new Map<number, { x: number; y: number }>();
  private isDragging = false;
  private wasPinching = false;
  private lastPinchDistance = 0;
  private pointerDownPos = { x: 0, y: 0 };
  private lastDragMoveTime = 0;
  private angularVelX = 0;
  private angularVelY = 0;
  private currentCameraDist = 5.4;
  private targetCameraDist = 5.4;

  // Menu face & spatial transition state
  private activeFace: FaceId = 'front';
  private openFaceIds: FaceId[] = [];
  private expandedFaceId: FaceId | null = null;
  private hoveredFace: FaceId | null = null;
  private isFocusTransitioning = false;
  private lastRaycastTime = 0;
  private currentCubePos = new THREE.Vector3(0, 0, 0);
  private targetCubePos = new THREE.Vector3(0, 0, 0);
  private currentScale = new THREE.Vector3(1, 1, 1);
  private targetScale = new THREE.Vector3(1, 1, 1);
  private resizeObserver: ResizeObserver | null = null;

  // Neon humanoid robot 3D choreography & floor-portal visibility state
  private choreographyActive = false;
  private choreographyElapsed = 0;
  private choreographyFaceId: FaceId | null = null;
  private choreographyTapFired = false;
  private choreographyOrganizeFired = false;
  private reorganizeAllActive = false;
  private reorganizeAllElapsed = 0;
  private reorganizeAllGridFired = false;
  private isOverviewZoomed = false;
  private padClickTimer: number | null = null;
  private robotEmerged = false; // Starts hidden inside the circular floor portal
  private robotAutoHideCountdown = 0; // 5-second countdown before retracting back into floor
  private hoveredRobotPad = false;
  private robotPoseBuffer: RobotPoseTarget = {
    phase: 'idle',
    phaseProgress: 0,
    emergence: 0,
    targetPosition: _robotTargetPos,
    targetYaw: -0.68,
    lookAtWorld: _robotLookAt,
    tapWorldTarget: null,
  };

  constructor(
    container: HTMLElement,
    initialFaces: MenuFaceConfig[],
    initialParams: CubeParams,
    callbacks: SceneCallbacks,
  ) {
    this.container = container;
    this.params = { ...initialParams };
    this.faces = new Map(initialFaces.map((f) => [f.id, { ...f }]));
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    this.currentCameraDist = this.getIdealCameraDistance(width, height);
    this.targetCameraDist = this.currentCameraDist;
    this.camera.position.set(0, 0.22, this.currentCameraDist);
    this.camera.lookAt(0, 0, 0);

    this.init();
  }

  private getIdealCameraDistance(width: number, height: number): number {
    const aspect = width / Math.max(1, height);
    if (aspect < 0.72) return 7.4;
    if (aspect < 1.0) return 6.4;
    return 5.4;
  }

  private init() {
    const caps = probeWebGLCapabilities();
    if (!caps.supported) {
      this.callbacks.onWebGLStatusChange?.('unsupported');
      return;
    }
    this.isSoftwareGl = caps.isSoftwareGl;

    const renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = this.params.exposure;
    renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !this.isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.localClippingEnabled = true;

    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    renderer.setSize(width, height);

    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.style.cursor = 'grab';

    this.container.appendChild(renderer.domElement);
    this.renderer = renderer;

    // WebGL context loss/restore resilience
    renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored, false);

    // Studio lighting rig & RoomEnvironment
    this.lightingRig = createStudioLightingRig(
      this.scene,
      renderer,
      this.isSoftwareGl,
      this.params.backgroundColor,
    );
    this.lightingRig.updateKeyIntensity(this.params.keyLightIntensity);
    this.lightingRig.updateEnvironmentIntensity(this.params.envIntensity);
    this.lightingRig.setFloorVisible(this.params.showFloor);

    // Composite 3D Menu Cube
    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    this.cubeRig = createInteractiveMenuCube(
      Array.from(this.faces.values()),
      this.params,
      maxAnisotropy,
      this.isSoftwareGl,
    );
    this.cubeRig.rootGroup.rotation.set(0.22, -0.34, 0);
    this.scene.add(this.cubeRig.rootGroup);

    this.updateTargetScale();
    this.currentScale.copy(this.targetScale);
    this.cubeRig.rootGroup.scale.copy(this.currentScale);

    // Sculptural neon-contour humanoid robot floating in 3D space
    this.robotRig = createNeonHumanoidRobot();
    this.robotRig.setVisible(this.params.showRobot);
    this.scene.add(this.robotRig.rootGroup);
    this.scene.add(this.robotRig.rippleGroup);

    // Unconstrained 360-degree drag + zoom listeners directly on canvas
    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('pointercancel', this.handlePointerUp);
    dom.addEventListener('pointerleave', this.handlePointerLeave);
    dom.addEventListener('wheel', this.handleWheel, { passive: false });

    // ResizeObserver for crisp responsive framing
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    // Pre-warm shaders on GPU
    if (!this.isSoftwareGl) {
      renderer.compile(this.scene, this.camera);
    }

    this.callbacks.onWebGLStatusChange?.('ready');
    this.lastTimestamp = performance.now();
    this.startLoop();
  }

  private handleContextLost = (event: Event) => {
    event.preventDefault();
    this.isContextLost = true;
    this.stopLoop();
    this.callbacks.onWebGLStatusChange?.('lost');
  };

  private handleContextRestored = () => {
    this.isContextLost = false;
    this.callbacks.onWebGLStatusChange?.('ready');
    this.lastTimestamp = performance.now();
    this.startLoop();
  };

  private handleResize = () => {
    if (!this.renderer || this.isDisposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    if (this.openFaceIds.length > 0) {
      this.updateExpandedTargetPosition();
    }
  };

  private updatePointerNdc(event: PointerEvent) {
    if (!this.renderer) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    _pointerNdc.x = ((event.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    _pointerNdc.y = -((event.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
  }

  private pickInteractiveTarget(
    event: PointerEvent,
  ): { kind: 'face'; faceId: FaceId } | { kind: 'robotPad' } | null {
    if (!this.cubeRig) return null;
    this.updatePointerNdc(event);
    this.raycaster.setFromCamera(_pointerNdc, this.camera);

    const targets: THREE.Object3D[] = [...this.cubeRig.hitTargets];
    if (this.robotRig && this.params.showRobot) {
      targets.push(this.robotRig.floorPadHitTarget);
    }

    const hits = this.raycaster.intersectObjects(targets, false);
    if (hits.length === 0) return null;

    const first = hits[0].object;
    if (first.userData.isRobotPad) {
      return { kind: 'robotPad' };
    }
    const faceId = first.userData.faceId as FaceId | undefined;
    return faceId ? { kind: 'face', faceId } : null;
  }

  private getPinchDistance(): number {
    const pts = Array.from(this.activePointers.values());
    if (pts.length < 2) return 0;
    return Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
  }

  private applyWorldAxisRotation(rotX: number, rotY: number) {
    if (!this.cubeRig) return;
    const cube = this.cubeRig.rootGroup;
    // Apply world-space Y and X quaternion rotations with zero polar clamping or gimbal lock
    if (Math.abs(rotY) > 1e-6) {
      _dragQuatY.setFromAxisAngle(_axisY, rotY);
      cube.quaternion.premultiply(_dragQuatY);
    }
    if (Math.abs(rotX) > 1e-6) {
      _dragQuatX.setFromAxisAngle(_axisX, rotX);
      cube.quaternion.premultiply(_dragQuatX);
    }
    cube.quaternion.normalize();
  }

  private handlePointerDown = (event: PointerEvent) => {
    if (!this.renderer) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    this.activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    try {
      this.renderer.domElement.setPointerCapture(event.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable
    }

    if (this.activePointers.size === 1) {
      this.isDragging = true;
      this.wasPinching = false;
      this.isFocusTransitioning = false;
      this.choreographyActive = false;
      this.angularVelX = 0;
      this.angularVelY = 0;
      this.pointerDownPos.x = event.clientX;
      this.pointerDownPos.y = event.clientY;
      this.lastDragMoveTime = performance.now();
      this.renderer.domElement.style.cursor = 'grabbing';
    } else if (this.activePointers.size === 2) {
      this.wasPinching = true;
      this.isDragging = false;
      this.angularVelX = 0;
      this.angularVelY = 0;
      this.lastPinchDistance = this.getPinchDistance();
    }
  };

  private handlePointerMove = (event: PointerEvent) => {
    if (!this.renderer) return;
    const now = performance.now();

    // Two-finger pinch-to-zoom on touch screens
    if (this.activePointers.size === 2 && this.activePointers.has(event.pointerId)) {
      this.activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      const newDist = this.getPinchDistance();
      if (this.lastPinchDistance > 0 && newDist > 0) {
        const deltaDist = this.lastPinchDistance - newDist;
        this.targetCameraDist = THREE.MathUtils.clamp(
          this.targetCameraDist + deltaDist * 0.015,
          MIN_CAMERA_DIST,
          MAX_CAMERA_DIST,
        );
      }
      this.lastPinchDistance = newDist;
      return;
    }

    // Unconstrained 360-degree cube rotation on single-pointer drag
    if (this.isDragging && this.activePointers.has(event.pointerId)) {
      const prev = this.activePointers.get(event.pointerId)!;
      const dx = event.clientX - prev.x;
      const dy = event.clientY - prev.y;
      this.activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

      const minDim = Math.max(320, Math.min(this.container.clientWidth, this.container.clientHeight));
      const sensitivity = (Math.PI * 1.45) / minDim;

      const rotY = dx * sensitivity;
      const rotX = dy * sensitivity;

      this.applyWorldAxisRotation(rotX, rotY);

      const dtSec = Math.max(0.004, (now - this.lastDragMoveTime) / 1000);
      this.lastDragMoveTime = now;
      const instVelX = THREE.MathUtils.clamp(rotX / dtSec, -12, 12);
      const instVelY = THREE.MathUtils.clamp(rotY / dtSec, -12, 12);
      this.angularVelX = this.angularVelX * 0.5 + instVelX * 0.5;
      this.angularVelY = this.angularVelY * 0.5 + instVelY * 0.5;
      return;
    }

    // Hover raycast when not dragging (throttled)
    if (now - this.lastRaycastTime < 45) return;
    this.lastRaycastTime = now;

    const target = this.pickInteractiveTarget(event);
    const pickedFace = target?.kind === 'face' ? target.faceId : null;
    const pickedPad = target?.kind === 'robotPad';

    if (pickedFace !== this.hoveredFace) {
      this.hoveredFace = pickedFace;
      this.callbacks.onHoverFaceChange(pickedFace);
    }

    if (pickedPad !== this.hoveredRobotPad) {
      this.hoveredRobotPad = pickedPad;
      this.robotRig?.setFloorPadHovered(pickedPad);
    }

    this.renderer.domElement.style.cursor = pickedFace || pickedPad ? 'pointer' : 'grab';
  };

  private handlePointerLeave = () => {
    if (!this.isDragging) {
      if (this.hoveredFace !== null) {
        this.hoveredFace = null;
        this.callbacks.onHoverFaceChange(null);
      }
      if (this.hoveredRobotPad) {
        this.hoveredRobotPad = false;
        this.robotRig?.setFloorPadHovered(false);
      }
    }
  };

  private handlePointerUp = (event: PointerEvent) => {
    if (!this.renderer) return;
    this.activePointers.delete(event.pointerId);
    try {
      this.renderer.domElement.releasePointerCapture(event.pointerId);
    } catch {
      // Ignore if already released
    }

    if (this.activePointers.size === 0) {
      const wasDragging = this.isDragging;
      this.isDragging = false;
      this.renderer.domElement.style.cursor =
        this.hoveredFace || this.hoveredRobotPad ? 'pointer' : 'grab';

      // Clear flick momentum if user held still before releasing
      if (performance.now() - this.lastDragMoveTime > 70) {
        this.angularVelX = 0;
        this.angularVelY = 0;
      }

      if (!wasDragging || this.wasPinching) {
        this.wasPinching = false;
        return;
      }

      const dx = event.clientX - this.pointerDownPos.x;
      const dy = event.clientY - this.pointerDownPos.y;
      const movedDist = Math.hypot(dx, dy);

      // Treat short tap/click without drag as face selection or floor-pad robot toggle
      if (movedDist <= 7) {
        this.angularVelX = 0;
        this.angularVelY = 0;
        const target = this.pickInteractiveTarget(event);
        if (!target) return;

        if (target.kind === 'robotPad') {
          this.handleRobotPadClick();
          return;
        }

        // Clicking any face opens (or focuses) its linked floating blue neon mini-window
        this.callbacks.onFaceSelect(target.faceId);
      }
    } else if (this.activePointers.size === 1) {
      // One finger remains after pinch
      this.lastPinchDistance = 0;
    }
  };

  /**
   * Disambiguates single-click (toggle robot show/hide) vs double-click (zoom out cube +
   * robot simulates reorganizing and redistributing all open windows side-by-side).
   */
  private handleRobotPadClick() {
    if (!this.params.showRobot) return;

    if (this.padClickTimer !== null) {
      window.clearTimeout(this.padClickTimer);
      this.padClickTimer = null;
      this.triggerRobotReorganizeAll();
      return;
    }

    this.padClickTimer = window.setTimeout(() => {
      this.padClickTimer = null;
      this.toggleRobotFromFloorPad();
    }, PAD_DBLCLICK_MS);
  }

  /**
   * Single click on the circular neon floor portal toggles emerging or hiding the robot.
   */
  private toggleRobotFromFloorPad() {
    if (!this.params.showRobot) return;
    if (this.params.soundEnabled) {
      playFaceClickSound();
    }
    if (this.robotEmerged) {
      // Hide robot back down into the floor
      this.robotEmerged = false;
      this.robotAutoHideCountdown = 0;
      this.choreographyActive = false;
      this.reorganizeAllActive = false;
    } else {
      // Activate / emerge robot from the floor (stays up until clicked again or hidden)
      this.robotEmerged = true;
      this.robotAutoHideCountdown = 0;
    }
  }

  /**
   * Double-click on the circular neon floor base:
   * Zooms out the cube to free maximum screen space, emerges the robot, and plays her
   * two-handed reorganization choreography while redistributing all open windows side-by-side.
   */
  private triggerRobotReorganizeAll() {
    if (!this.params.showRobot) return;
    if (this.params.soundEnabled) {
      playFaceClickSound();
    }

    this.isOverviewZoomed = true;
    this.choreographyActive = false;
    this.robotEmerged = true;
    this.robotAutoHideCountdown = ROBOT_AUTO_HIDE_SECONDS;
    this.reorganizeAllActive = true;
    this.reorganizeAllElapsed = 0;
    this.reorganizeAllGridFired = false;

    this.updateExpandedTargetPosition();
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const isPortrait = width / height < 0.92;
    this.targetCameraDist = Math.min(
      MAX_CAMERA_DIST,
      this.getIdealCameraDistance(width, height) + (isPortrait ? 2.4 : 2.85),
    );
  }

  private handleWheel = (event: WheelEvent) => {
    event.preventDefault();
    const zoomDelta = event.deltaY * 0.0035;
    this.targetCameraDist = THREE.MathUtils.clamp(
      this.targetCameraDist + zoomDelta,
      MIN_CAMERA_DIST,
      MAX_CAMERA_DIST,
    );
  };

  /**
   * Automatically rotates the cube around the currently displayed face's outward normal
   * so the face's text-up vector stays aligned with the camera's screen-up (never upside down).
   */
  private alignActiveFaceUpright(delta: number) {
    if (!this.cubeRig || !this.params.autoUpright) return;

    const cube = this.cubeRig.rootGroup;
    const orientation = FACE_ORIENTATIONS[this.activeFace];
    if (!orientation) return;

    cube.getWorldQuaternion(_worldQuat);
    _faceWorldNormal.set(...orientation.normal).applyQuaternion(_worldQuat).normalize();
    _camDir.copy(this.camera.position).sub(cube.position).normalize();

    const facingDot = _faceWorldNormal.dot(_camDir);
    if (facingDot < 0.58) return;

    _faceWorldUp.set(...orientation.up).applyQuaternion(_worldQuat).normalize();
    _camUp.set(0, 1, 0).applyQuaternion(this.camera.quaternion).normalize();

    _desiredUp.copy(_camUp).addScaledVector(_faceWorldNormal, -_camUp.dot(_faceWorldNormal));
    if (_desiredUp.lengthSq() < 1e-5) return;
    _desiredUp.normalize();

    _crossVec.crossVectors(_faceWorldUp, _desiredUp);
    const sinTheta = _crossVec.dot(_faceWorldNormal);
    const cosTheta = THREE.MathUtils.clamp(_faceWorldUp.dot(_desiredUp), -1, 1);
    let theta = Math.atan2(sinTheta, cosTheta);

    // Break exact 180-degree upside-down symmetry consistently without jitter
    if (Math.abs(sinTheta) < 1e-4 && cosTheta < -0.999) {
      theta = Math.PI;
    }

    if (Math.abs(theta) > 0.002) {
      const uprightDamp = Math.max(5.5, this.params.damping * 1.15);
      const step = theta * (1 - Math.exp(-uprightDamp * delta));
      _uprightQuat.setFromAxisAngle(_faceWorldNormal, step);
      cube.quaternion.premultiply(_uprightQuat);
      cube.quaternion.normalize();
    }
  }

  private detectFacingFace(): FaceId {
    if (!this.cubeRig) return this.activeFace;

    this.cubeRig.rootGroup.getWorldQuaternion(_worldQuat);
    _camDir.copy(this.camera.position).sub(this.cubeRig.rootGroup.position).normalize();

    let bestFace: FaceId = this.activeFace;
    let bestDot = -Infinity;

    for (const faceId of FACE_ORDER) {
      const [nx, ny, nz] = FACE_ORIENTATIONS[faceId].normal;
      _vecA.set(nx, ny, nz).applyQuaternion(_worldQuat);
      const dot = _vecA.dot(_camDir);
      if (dot > bestDot) {
        bestDot = dot;
        bestFace = faceId;
      }
    }
    return bestFace;
  }

  private updateTargetScale() {
    this.targetScale.set(
      this.params.scale * this.params.scaleX,
      this.params.scale * this.params.scaleY,
      this.params.scale * this.params.scaleZ,
    );
  }

  private updateExpandedTargetPosition() {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const aspect = width / height;

    if (this.isOverviewZoomed) {
      if (aspect < 0.92) {
        // Portrait zoomed-out overview: tuck cube & robot into upper zone to free lower space
        this.targetCubePos.set(-0.42, 1.55, -1.25);
      } else if (aspect < 1.3) {
        this.targetCubePos.set(-2.05, 0.04, -1.0);
      } else {
        // Desktop zoomed-out overview: push cube & robot to far left so remaining space holds side-by-side windows
        this.targetCubePos.set(-2.55, 0.04, -0.95);
      }
      return;
    }

    if (aspect < 0.92) {
      // Portrait mobile: gently recede and lift cube to upper-left so floating mini-window fits cleanly below
      this.targetCubePos.set(-0.28, 1.05, -1.15);
    } else if (aspect < 1.3) {
      this.targetCubePos.set(-1.3, 0, -0.85);
    } else {
      // Desktop/landscape: recede cube back and shift cleanly to the left
      this.targetCubePos.set(-1.62, 0, -0.78);
    }
  }

  /**
   * Synchronizes all currently open floating mini-windows:
   * - While at least one window is open, keeps the cube receded to the left and angles `focusFaceId` at 45° upright.
   * - When `triggerChoreography` is true, plays the click sound and triggers the neon robot sequence:
   *   1) spins cube 90° into the chosen face's 45° pose,
   *   2) taps the face center with her index fingertip (+ 3D ripple),
   *   3) sweeps both hands to organize all open floating windows by face number.
   * - When all windows are closed, smoothly glides the cube back to center.
   */
  public setExpandedFaces(
    openFaces: FaceId[],
    focusFaceId: FaceId | null,
    triggerChoreography = false,
    keepOverviewZoom = false,
  ) {
    this.openFaceIds = [...openFaces];
    this.expandedFaceId = focusFaceId;

    if (openFaces.length === 0) {
      this.isOverviewZoomed = false;
      this.choreographyActive = false;
      this.reorganizeAllActive = false;
      this.choreographyFaceId = null;
      this.targetCubePos.set(0, 0, 0);
      const width = Math.max(1, this.container.clientWidth);
      const height = Math.max(1, this.container.clientHeight);
      this.targetCameraDist = this.getIdealCameraDistance(width, height);
      this.callbacks.onFaceAnchorsUpdate?.([]);
      return;
    }

    this.isOverviewZoomed = keepOverviewZoom;
    this.reorganizeAllActive = false;
    this.updateExpandedTargetPosition();

    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const isPortrait = width / height < 0.92;
    this.targetCameraDist = keepOverviewZoom
      ? Math.min(
          MAX_CAMERA_DIST,
          this.getIdealCameraDistance(width, height) + (isPortrait ? 2.4 : 2.85),
        )
      : this.getIdealCameraDistance(width, height) + 0.45;

    if (focusFaceId) {
      const orientation = FACE_ORIENTATIONS[focusFaceId];
      if (orientation) {
        const [ex, ey, ez] = orientation.targetCubeEuler;
        _targetEuler.set(ex, ey, ez, 'XYZ');
        _finalFaceQuat.setFromEuler(_targetEuler);
        _angle45Quat.setFromAxisAngle(_axisY, Math.PI / 4);
        _finalFaceQuat.premultiply(_angle45Quat);
        _finalFaceQuat.normalize();
        _targetQuat.copy(_finalFaceQuat);

        this.angularVelX = 0;
        this.angularVelY = 0;

        if (this.params.autoRotate) {
          this.params.autoRotate = false;
          this.callbacks.onAutoRotateChange?.(false);
        }

        if (focusFaceId !== this.activeFace) {
          this.activeFace = focusFaceId;
          this.callbacks.onActiveFaceChange(focusFaceId);
        }

        if (triggerChoreography) {
          if (this.params.soundEnabled) {
            playFaceClickSound();
          }

          if (this.cubeRig) {
            _spinStartQuat.copy(this.cubeRig.rootGroup.quaternion);
            _spinStep90Quat.setFromAxisAngle(_axisY, Math.PI / 2);
            _spin90Quat.copy(_spinStartQuat).premultiply(_spinStep90Quat).normalize();
          } else {
            _spinStartQuat.copy(_finalFaceQuat);
            _spin90Quat.copy(_finalFaceQuat);
          }

          this.robotEmerged = true;
          this.robotAutoHideCountdown = ROBOT_AUTO_HIDE_SECONDS;
          this.choreographyActive = true;
          this.choreographyElapsed = 0;
          this.choreographyFaceId = focusFaceId;
          this.choreographyTapFired = false;
          this.choreographyOrganizeFired = false;
          this.isFocusTransitioning = false;
        } else {
          this.isFocusTransitioning = true;
        }
      }
    }
  }

  /**
   * Smoothly rotates the cube upright to showcase a specific menu face.
   */
  public focusFace(faceId: FaceId, pauseAutoRotate = true) {
    if (this.openFaceIds.length > 0) {
      const nextOpen = this.openFaceIds.includes(faceId)
        ? this.openFaceIds
        : [...this.openFaceIds, faceId];
      this.setExpandedFaces(nextOpen, faceId);
      return;
    }

    const orientation = FACE_ORIENTATIONS[faceId];
    if (!orientation) return;

    const [ex, ey, ez] = orientation.targetCubeEuler;
    _targetEuler.set(ex, ey, ez, 'XYZ');
    _targetQuat.setFromEuler(_targetEuler);

    this.angularVelX = 0;
    this.angularVelY = 0;
    this.isFocusTransitioning = true;

    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.targetCameraDist = this.getIdealCameraDistance(width, height);

    if (pauseAutoRotate && this.params.autoRotate) {
      this.params.autoRotate = false;
      this.callbacks.onAutoRotateChange?.(false);
    }

    if (faceId !== this.activeFace) {
      this.activeFace = faceId;
      this.callbacks.onActiveFaceChange(faceId);
    }
  }

  public focusNextFace() {
    const idx = FACE_ORDER.indexOf(this.activeFace);
    const nextFace = FACE_ORDER[(idx + 1) % FACE_ORDER.length];
    this.focusFace(nextFace, true);
    return nextFace;
  }

  public exitOverviewZoom() {
    this.isOverviewZoomed = false;
    this.reorganizeAllActive = false;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    if (this.openFaceIds.length > 0) {
      this.updateExpandedTargetPosition();
      this.targetCameraDist = this.getIdealCameraDistance(width, height) + 0.45;
    } else {
      this.targetCubePos.set(0, 0, 0);
      this.targetCameraDist = this.getIdealCameraDistance(width, height);
    }
  }

  public resetCamera() {
    this.isOverviewZoomed = false;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.targetCameraDist = this.getIdealCameraDistance(width, height);
    if (this.openFaceIds.length > 0) {
      this.setExpandedFaces(this.openFaceIds, this.expandedFaceId ?? this.openFaceIds[0]);
    } else {
      this.focusFace(this.activeFace, false);
    }
  }

  public updateParams(next: Partial<CubeParams>) {
    const prevBaseColor = this.params.baseColor;
    const prevAccentColor = this.params.accentColor;

    this.params = { ...this.params, ...next };
    this.updateTargetScale();

    if (this.renderer) {
      this.renderer.toneMappingExposure = this.params.exposure;
    }

    if (this.lightingRig) {
      this.lightingRig.updateKeyIntensity(this.params.keyLightIntensity);
      this.lightingRig.updateEnvironmentIntensity(this.params.envIntensity);
      this.lightingRig.updateBackgroundAndFog(this.params.backgroundColor);
      this.lightingRig.setFloorVisible(this.params.showFloor);
    }

    if (this.robotRig) {
      this.robotRig.setVisible(this.params.showRobot);
    }

    if (this.cubeRig) {
      this.cubeRig.updateParams(this.params);

      if (next.baseColor && next.baseColor !== prevBaseColor) {
        for (const face of this.faces.values()) {
          const customImg = this.customImages.get(face.id) ?? null;
          if (!customImg) {
            this.cubeRig.rebuildFaceTexture(face, this.params.baseColor, null);
          }
        }
      }

      if (next.accentColor && next.accentColor !== prevAccentColor) {
        for (const face of this.faces.values()) {
          if (face.id === this.activeFace) {
            face.accentColor = this.params.accentColor;
            this.cubeRig.rebuildFaceTexture(
              face,
              this.params.baseColor,
              this.customImages.get(face.id) ?? null,
            );
          }
        }
      }
    }
  }

  public updateFaceConfig(face: MenuFaceConfig) {
    this.faces.set(face.id, { ...face });
    if (!this.cubeRig) return;

    if (face.customTextureUrl) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (this.isDisposed) return;
        this.customImages.set(face.id, img);
        this.cubeRig?.rebuildFaceTexture(face, this.params.baseColor, img);
      };
      img.onerror = () => {
        if (this.isDisposed) return;
        this.customImages.set(face.id, null);
        this.cubeRig?.rebuildFaceTexture(face, this.params.baseColor, null);
      };
      img.src = face.customTextureUrl;
    } else {
      this.customImages.set(face.id, null);
      this.cubeRig.rebuildFaceTexture(face, this.params.baseColor, null);
    }
  }

  private startLoop() {
    this.stopLoop();
    if (this.isDisposed || this.isContextLost) return;
    this.tick();
  }

  private stopLoop() {
    cancelAnimationFrame(this.frameHandle);
    clearTimeout(this.frameHandle);
  }

  private tick = () => {
    if (this.isDisposed || this.isContextLost || !this.renderer || !this.cubeRig) return;

    const now = performance.now();
    const rawDelta = (now - this.lastTimestamp) / 1000;
    this.lastTimestamp = now;
    const delta = Math.min(Math.max(rawDelta, 0.001), 0.08);
    this.elapsedSeconds += delta;

    const cube = this.cubeRig.rootGroup;
    const dampRate = Math.max(2, this.params.damping);
    const alpha = 1 - Math.exp(-dampRate * delta);

    // 1. Smoothly damp cube scale
    this.currentScale.lerp(this.targetScale, alpha);
    cube.scale.copy(this.currentScale);

    // 2. Smoothly damp zoom distance
    this.currentCameraDist = THREE.MathUtils.damp(
      this.currentCameraDist,
      this.targetCameraDist,
      dampRate,
      delta,
    );
    this.camera.position.set(0, 0.22, this.currentCameraDist);
    this.camera.lookAt(0, 0, 0);

    // 3. Smoothly damp cube spatial offset (recede-to-left when mini-window is open) + floating bob
    this.currentCubePos.lerp(this.targetCubePos, alpha);
    const floatY = Math.sin(this.elapsedSeconds * 1.45) * this.params.floatAmplitude;
    cube.position.set(
      this.currentCubePos.x,
      this.currentCubePos.y + floatY,
      this.currentCubePos.z,
    );
    this.lightingRig?.setShadowOffset(this.currentCubePos.x, this.currentCubePos.z);

    // 4. Unconstrained 360-degree rotational kinematics (or robot-driven 90° spin choreography)
    if (this.choreographyActive) {
      this.choreographyElapsed += delta;
      const t = this.choreographyElapsed;

      if (t <= SPIN90_END) {
        const half = SPIN90_END * 0.5;
        if (t <= half) {
          const u = THREE.MathUtils.smoothstep(t / half, 0, 1);
          cube.quaternion.copy(_spinStartQuat).slerp(_spin90Quat, u);
        } else {
          const u = THREE.MathUtils.smoothstep((t - half) / half, 0, 1);
          cube.quaternion.copy(_spin90Quat).slerp(_finalFaceQuat, u);
        }
      } else {
        cube.quaternion.slerp(_finalFaceQuat, Math.min(1, alpha * 1.4));
      }
    } else if (this.isFocusTransitioning) {
      cube.quaternion.slerp(_targetQuat, alpha);
      if (cube.quaternion.angleTo(_targetQuat) < 0.006) {
        cube.quaternion.copy(_targetQuat);
        this.isFocusTransitioning = false;
      }
    } else if (!this.isDragging) {
      // Smooth inertial glide after user flicks the cube in any direction
      const inertiaSpeed = Math.hypot(this.angularVelX, this.angularVelY);
      if (inertiaSpeed > 0.005) {
        this.applyWorldAxisRotation(this.angularVelX * delta, this.angularVelY * delta);
        const decay = Math.exp(-5.8 * delta);
        this.angularVelX *= decay;
        this.angularVelY *= decay;
      } else {
        this.angularVelX = 0;
        this.angularVelY = 0;
      }

      // Continuous auto-rotation when enabled
      if (this.params.autoRotate) {
        const mult = this.params.rotationSpeed;
        _stepEuler.set(
          this.params.speedX * mult * delta,
          this.params.speedY * mult * delta,
          this.params.speedZ * mult * delta,
          'XYZ',
        );
        _deltaQuat.setFromEuler(_stepEuler);
        cube.quaternion.premultiply(_deltaQuat);
        cube.quaternion.normalize();
      }
    }

    // 5. Detect currently presented face & automatically right its text when settled
    if (!this.isFocusTransitioning && !this.choreographyActive) {
      const detected = this.detectFacingFace();
      if (detected !== this.activeFace) {
        this.activeFace = detected;
        this.callbacks.onActiveFaceChange(detected);
      }

      const speed = Math.hypot(this.angularVelX, this.angularVelY);
      if (!this.isDragging && speed < 1.8) {
        this.alignActiveFaceUpright(delta);
      }
    }

    // 6. Smooth plate hover/selection lift & accent ring illumination
    this.cubeRig.updateVisualState(
      this.expandedFaceId ?? this.activeFace,
      this.hoveredFace,
      this.params.plateOffset,
      delta,
    );

    // 6a. Update neon-contour humanoid robot 3D choreography
    this.updateRobotChoreography(delta);

    // 6b. Project live 2D screen anchors for EVERY open floating mini-window
    if (this.openFaceIds.length > 0 && this.callbacks.onFaceAnchorsUpdate) {
      cube.updateMatrixWorld(true);
      const width = Math.max(1, this.container.clientWidth);
      const height = Math.max(1, this.container.clientHeight);
      const isPortrait = width / height < 0.92;

      const anchors = this.openFaceIds.map((faceId) => {
        const plateMesh = this.cubeRig!.faceAssemblies[faceId].plateMesh;
        const isPrimary = faceId === this.expandedFaceId;

        // Primary 45°-angled face anchors on its outer rim; secondary faces anchor cleanly at their plate center
        if (isPrimary) {
          _anchorWorld.set(isPortrait ? 0.3 : 0.84, isPortrait ? -0.84 : 0.0, 0.04);
        } else {
          _anchorWorld.set(0.0, 0.0, 0.04);
        }

        plateMesh.localToWorld(_anchorWorld);
        _anchorWorld.project(this.camera);

        return {
          x: ((_anchorWorld.x + 1) * 0.5) * width,
          y: ((-_anchorWorld.y + 1) * 0.5) * height,
          visible: _anchorWorld.z >= -1 && _anchorWorld.z <= 1,
          faceId,
        };
      });

      this.callbacks.onFaceAnchorsUpdate(anchors);
    }

    // 7. Render frame
    this.renderer.render(this.scene, this.camera);

    // 8. Pace software WebGL via fenceSync + 80ms, or 60fps rAF on hardware GPU
    if (this.isSoftwareGl) {
      scheduleAfterDraw(this.renderer, this.tick, (id) => {
        this.frameHandle = id;
      });
    } else {
      this.frameHandle = requestAnimationFrame(this.tick);
    }
  };

  private updateRobotChoreography(delta: number) {
    if (!this.robotRig || !this.cubeRig) return;

    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const isPortrait = width / height < 0.92;
    const cube = this.cubeRig.rootGroup;

    // Fixed grounded anchor: ALWAYS to the right (+X) and ALWAYS in front (+Z) of the cube, with zero vertical float
    const anchorX = this.targetCubePos.x + (isPortrait ? 1.08 : 1.44);
    const anchorY = this.targetCubePos.y + (isPortrait ? -0.16 : -0.18);
    const anchorZ = this.targetCubePos.z + (isPortrait ? 0.78 : 0.88);
    _robotTargetPos.set(anchorX, anchorY, anchorZ);

    let phase: RobotPhase = 'idle';
    let phaseProgress = 0;
    // Default poised 3/4 feminine stance facing front-left toward viewer & cube
    let targetYaw = -0.68;
    let tapWorldTarget: THREE.Vector3 | null = null;
    _robotLookAt.set(this.targetCubePos.x, this.targetCubePos.y, this.targetCubePos.z);

    if (this.reorganizeAllActive) {
      // Extended double-click reorganization: robot conducts all floating screens side-by-side
      this.reorganizeAllElapsed += delta;
      const p = THREE.MathUtils.clamp(
        this.reorganizeAllElapsed / REORGANIZE_ALL_DURATION,
        0,
        1,
      );
      phase = 'reorganizeAll';
      phaseProgress = p;

      if (isPortrait) {
        _robotLookAt.set(Math.sin(p * Math.PI * 2) * 1.4, -1.25, 1.5);
        targetYaw = Math.sin(p * Math.PI * 2) * 0.45;
      } else {
        const sweepX = anchorX + 1.8 + Math.sin(p * Math.PI) * 1.6;
        const sweepY = anchorY + Math.sin(p * Math.PI * 2) * 0.45;
        _robotLookAt.set(sweepX, sweepY, anchorZ + 0.7);
        targetYaw = -0.25 + Math.sin(p * Math.PI) * 0.95;
      }

      if (p >= 0.22 && !this.reorganizeAllGridFired) {
        this.reorganizeAllGridFired = true;
        if (this.params.soundEnabled) {
          playOrganizeSweepSound();
        }
        this.callbacks.onRobotReorganizeGrid?.();
      }

      if (this.reorganizeAllElapsed >= REORGANIZE_ALL_DURATION) {
        this.reorganizeAllActive = false;
        this.robotAutoHideCountdown = ROBOT_AUTO_HIDE_SECONDS;
      }
    } else if (this.choreographyActive && this.choreographyFaceId) {
      const t = this.choreographyElapsed;

      if (t < SPIN90_END) {
        // Act 1: Staying planted right-front of the cube, turn gracefully left and sweep hand to spin cube 90°
        phase = 'spin90';
        phaseProgress = THREE.MathUtils.clamp(t / SPIN90_END, 0, 1);
        _robotLookAt.copy(cube.position);
        targetYaw = -1.28;
      } else if (t < TAP_END) {
        // Act 2: Staying planted right-front of the cube, reach out neon index fingertip onto the exact clicked face center
        phase = 'tap';
        phaseProgress = THREE.MathUtils.clamp((t - SPIN90_END) / (TAP_END - SPIN90_END), 0, 1);

        cube.updateMatrixWorld(true);
        const plateMesh = this.cubeRig.faceAssemblies[this.choreographyFaceId].plateMesh;
        _tapPosWorld.set(0, 0, 0.05);
        plateMesh.localToWorld(_tapPosWorld);

        plateMesh.getWorldQuaternion(_plateWorldQuat);
        _tapNormalWorld.set(0, 0, 1).applyQuaternion(_plateWorldQuat).normalize();

        _robotLookAt.copy(_tapPosWorld);
        // Graceful 3/4 profile facing left toward the clicked face so feminine silhouette & reaching arm are clearly visible
        targetYaw = -1.36;
        tapWorldTarget = _tapPosWorld;

        if (phaseProgress >= 0.45 && !this.choreographyTapFired) {
          this.choreographyTapFired = true;
          if (this.params.soundEnabled) {
            playRobotTapSound();
          }
          if (this.params.showRobot) {
            this.robotRig.triggerTapRipple(_tapPosWorld, _tapNormalWorld);
          }
        }
      } else if (t < ORGANIZE_END) {
        // Act 3: Staying planted right-front of the cube, turn toward the floating windows and sweep both hands to organize 01 -> 06
        phase = 'organize';
        phaseProgress = THREE.MathUtils.clamp(
          (t - TAP_END) / (ORGANIZE_END - TAP_END),
          0,
          1,
        );

        if (isPortrait) {
          _robotLookAt.set(0.05, -1.2, 1.4);
          targetYaw = -0.15;
        } else {
          _robotLookAt.set(anchorX + 2.2, anchorY + 0.15, anchorZ + 0.8);
          targetYaw = 0.45;
        }

        if (phaseProgress >= 0.14 && !this.choreographyOrganizeFired) {
          this.choreographyOrganizeFired = true;
          if (this.params.soundEnabled) {
            playOrganizeSweepSound();
          }
          this.callbacks.onRobotOrganizeWindows?.();
        }
      } else {
        this.choreographyActive = false;
        // Start the 5-second countdown before retracting back into the floor portal
        this.robotAutoHideCountdown = ROBOT_AUTO_HIDE_SECONDS;
      }
    }

    if (!this.choreographyActive && !this.reorganizeAllActive) {
      phase = 'idle';
      phaseProgress = 0;
      _robotLookAt.copy(cube.position);
      // Poised 3/4 front-left pose so her feminine face & silhouette face the viewer beside the cube
      targetYaw = -0.68;

      if (this.robotEmerged && this.robotAutoHideCountdown > 0) {
        this.robotAutoHideCountdown -= delta;
        if (this.robotAutoHideCountdown <= 0) {
          this.robotAutoHideCountdown = 0;
          this.robotEmerged = false;
        }
      }
    }

    this.robotPoseBuffer.phase = phase;
    this.robotPoseBuffer.phaseProgress = phaseProgress;
    this.robotPoseBuffer.emergence = this.robotEmerged ? 1 : 0;
    this.robotPoseBuffer.targetPosition = _robotTargetPos;
    this.robotPoseBuffer.targetYaw = targetYaw;
    this.robotPoseBuffer.lookAtWorld = _robotLookAt;
    this.robotPoseBuffer.tapWorldTarget = tapWorldTarget;

    this.robotRig.updatePose(this.robotPoseBuffer, delta, this.elapsedSeconds);
  }

  public dispose() {
    this.isDisposed = true;
    this.stopLoop();
    if (this.padClickTimer !== null) {
      window.clearTimeout(this.padClickTimer);
      this.padClickTimer = null;
    }
    this.resizeObserver?.disconnect();

    if (this.renderer) {
      const dom = this.renderer.domElement;
      dom.removeEventListener('webglcontextlost', this.handleContextLost);
      dom.removeEventListener('webglcontextrestored', this.handleContextRestored);
      dom.removeEventListener('pointerdown', this.handlePointerDown);
      dom.removeEventListener('pointermove', this.handlePointerMove);
      dom.removeEventListener('pointerup', this.handlePointerUp);
      dom.removeEventListener('pointercancel', this.handlePointerUp);
      dom.removeEventListener('pointerleave', this.handlePointerLeave);
      dom.removeEventListener('wheel', this.handleWheel);
      if (dom.parentNode === this.container) {
        this.container.removeChild(dom);
      }
    }

    this.robotRig?.dispose();
    this.cubeRig?.dispose();
    this.lightingRig?.dispose();
    this.renderer?.dispose();
    this.customImages.clear();
    this.activePointers.clear();
  }
}
