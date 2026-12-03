export type FaceId = 'front' | 'right' | 'back' | 'left' | 'top' | 'bottom';

export type TextureStylePreset = 'editorial' | 'grid' | 'metallic' | 'geometric';

export interface FaceMenuItem {
  id: string;
  label: string;
  subtitle: string;
  detail: string;
  presetKey?: 'titanium' | 'copper' | 'exploded' | 'studioLight';
  isContactForm?: boolean;
}

export interface MenuFaceConfig {
  id: FaceId;
  indexLabel: string;
  faceNamePt: string;
  title: string;
  subtitle: string;
  description: string;
  accentColor: string;
  textureStyle: TextureStylePreset;
  customTextureUrl: string | null;
  customTextureName: string | null;
  menuItems: FaceMenuItem[];
}

export interface CubeParams {
  // Appearance
  baseColor: string;
  frameColor: string;
  accentColor: string;
  backgroundColor: string;
  roughness: number;
  metalness: number;
  // Transform
  scale: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  plateOffset: number;
  floatAmplitude: number;
  // Rotation animation
  autoRotate: boolean;
  autoUpright: boolean;
  rotationSpeed: number;
  speedX: number;
  speedY: number;
  speedZ: number;
  damping: number;
  // Lighting & Extras
  keyLightIntensity: number;
  exposure: number;
  envIntensity: number;
  showFloor: boolean;
  showRobot: boolean;
  soundEnabled: boolean;
}

export interface FaceAnchorPoint {
  x: number;
  y: number;
  visible: boolean;
  faceId: FaceId;
}

export interface OpenWindowInstance {
  faceId: FaceId;
  x: number;
  y: number;
  zIndex: number;
  width?: number;
  maxHeight?: number;
}

export interface SceneCallbacks {
  onActiveFaceChange: (faceId: FaceId) => void;
  onFaceSelect: (faceId: FaceId) => void;
  onHoverFaceChange: (faceId: FaceId | null) => void;
  onAutoRotateChange?: (autoRotate: boolean) => void;
  onFaceAnchorsUpdate?: (anchors: FaceAnchorPoint[]) => void;
  onRobotOrganizeWindows?: () => void;
  onRobotReorganizeGrid?: () => void;
  onWebGLStatusChange?: (status: 'ready' | 'lost' | 'unsupported') => void;
}
