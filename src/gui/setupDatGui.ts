import * as dat from 'dat.gui';
import type { CubeParams } from '../types/cube';

export interface DatGuiBridge {
  gui: dat.GUI;
  syncFromParams: (next: CubeParams) => void;
  destroy: () => void;
}

export interface DatGuiHandlers {
  onParamsChange: (partial: Partial<CubeParams>) => void;
  onNextFace: () => void;
  onResetCamera: () => void;
  onResetDefaults: () => void;
}

/**
 * Initializes a real-time dat.GUI instance mounted inside a custom DOM host
 * inside the collapsible side panel, keeping all visual parameters synchronized.
 */
export function mountDatGui(
  hostElement: HTMLElement,
  initialParams: CubeParams,
  handlers: DatGuiHandlers,
): DatGuiBridge {
  const gui = new dat.GUI({ autoPlace: false, width: 280 });
  hostElement.innerHTML = '';
  hostElement.appendChild(gui.domElement);

  const state: CubeParams & {
    nextFace: () => void;
    resetCamera: () => void;
    resetDefaults: () => void;
  } = {
    ...initialParams,
    nextFace: () => handlers.onNextFace(),
    resetCamera: () => handlers.onResetCamera(),
    resetDefaults: () => handlers.onResetDefaults(),
  };

  const controllers: dat.GUIController[] = [];

  const register = <K extends keyof CubeParams>(
    ctrl: dat.GUIController,
    key: K,
  ) => {
    ctrl.onChange((val: CubeParams[K]) => {
      handlers.onParamsChange({ [key]: val } as Partial<CubeParams>);
    });
    controllers.push(ctrl);
    return ctrl;
  };

  // --- Folder 1: Aparência & Cores ---
  const appearanceFolder = gui.addFolder('Aparência e Cores');
  register(appearanceFolder.addColor(state, 'baseColor').name('Cor do Cubo'), 'baseColor');
  register(appearanceFolder.addColor(state, 'frameColor').name('Cor da Estrutura'), 'frameColor');
  register(appearanceFolder.addColor(state, 'accentColor').name('Cor de Destaque'), 'accentColor');
  register(appearanceFolder.addColor(state, 'backgroundColor').name('Cor do Fundo'), 'backgroundColor');
  register(appearanceFolder.add(state, 'roughness', 0.05, 1.0, 0.01).name('Rugosidade'), 'roughness');
  register(appearanceFolder.add(state, 'metalness', 0.0, 1.0, 0.01).name('Metalicidade'), 'metalness');
  appearanceFolder.open();

  // --- Folder 2: Escala & Geometria ---
  const scaleFolder = gui.addFolder('Escala e Forma');
  register(scaleFolder.add(state, 'scale', 0.45, 1.75, 0.01).name('Escala Geral'), 'scale');
  register(scaleFolder.add(state, 'scaleX', 0.5, 1.6, 0.01).name('Escala Eixo X'), 'scaleX');
  register(scaleFolder.add(state, 'scaleY', 0.5, 1.6, 0.01).name('Escala Eixo Y'), 'scaleY');
  register(scaleFolder.add(state, 'scaleZ', 0.5, 1.6, 0.01).name('Escala Eixo Z'), 'scaleZ');
  register(scaleFolder.add(state, 'plateOffset', 0.0, 0.45, 0.01).name('Afastar Placas'), 'plateOffset');
  register(scaleFolder.add(state, 'floatAmplitude', 0.0, 0.35, 0.01).name('Flutuação'), 'floatAmplitude');
  scaleFolder.open();

  // --- Folder 3: Animação Rotacional ---
  const rotationFolder = gui.addFolder('Animação Rotacional');
  register(rotationFolder.add(state, 'autoRotate').name('Rotação Automática'), 'autoRotate');
  register(rotationFolder.add(state, 'autoUpright').name('Alinhar Texto'), 'autoUpright');
  register(rotationFolder.add(state, 'rotationSpeed', 0.0, 4.0, 0.05).name('Velocidade Geral'), 'rotationSpeed');
  register(rotationFolder.add(state, 'speedX', -2.0, 2.0, 0.02).name('Velocidade X'), 'speedX');
  register(rotationFolder.add(state, 'speedY', -2.0, 2.0, 0.02).name('Velocidade Y'), 'speedY');
  register(rotationFolder.add(state, 'speedZ', -2.0, 2.0, 0.02).name('Velocidade Z'), 'speedZ');
  register(rotationFolder.add(state, 'damping', 2.0, 14.0, 0.1).name('Suavização'), 'damping');
  rotationFolder.open();

  // --- Folder 4: Iluminação & Estúdio ---
  const lightFolder = gui.addFolder('Iluminação e Cena');
  register(lightFolder.add(state, 'keyLightIntensity', 0.2, 5.0, 0.05).name('Luz Principal'), 'keyLightIntensity');
  register(lightFolder.add(state, 'exposure', 0.5, 2.0, 0.02).name('Exposição'), 'exposure');
  register(lightFolder.add(state, 'envIntensity', 0.1, 2.5, 0.05).name('Reflexo Ambiente'), 'envIntensity');
  register(lightFolder.add(state, 'showFloor').name('Base do Estúdio'), 'showFloor');
  register(lightFolder.add(state, 'showRobot').name('Robô Neon'), 'showRobot');
  register(lightFolder.add(state, 'soundEnabled').name('Som de Clique'), 'soundEnabled');

  // --- Folder 5: Ações ---
  const actionsFolder = gui.addFolder('Ações Rápidas');
  actionsFolder.add(state, 'nextFace').name('Girar Próxima Face');
  actionsFolder.add(state, 'resetCamera').name('Centralizar Câmera');
  actionsFolder.add(state, 'resetDefaults').name('Restaurar Padrões');

  return {
    gui,
    syncFromParams(next: CubeParams) {
      Object.assign(state, next);
      for (const ctrl of controllers) {
        ctrl.updateDisplay();
      }
    },
    destroy() {
      gui.destroy();
      hostElement.innerHTML = '';
    },
  };
}
