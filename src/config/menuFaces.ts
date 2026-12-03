import type { CubeParams, FaceId, MenuFaceConfig } from '../types/cube';

export const FACE_ORDER: FaceId[] = ['front', 'right', 'back', 'left', 'top', 'bottom'];

/**
 * Local outward normal, local text-up vector, and upright target Euler rotation
 * for each of the 6 faces of the interactive cube.
 */
export const FACE_ORIENTATIONS: Record<
  FaceId,
  {
    normal: [number, number, number];
    up: [number, number, number];
    targetCubeEuler: [number, number, number];
  }
> = {
  front: { normal: [0, 0, 1], up: [0, 1, 0], targetCubeEuler: [0, 0, 0] },
  right: { normal: [1, 0, 0], up: [0, 1, 0], targetCubeEuler: [0, -Math.PI / 2, 0] },
  back: { normal: [0, 0, -1], up: [0, 1, 0], targetCubeEuler: [0, Math.PI, 0] },
  left: { normal: [-1, 0, 0], up: [0, 1, 0], targetCubeEuler: [0, Math.PI / 2, 0] },
  top: { normal: [0, 1, 0], up: [0, 0, -1], targetCubeEuler: [Math.PI / 2, 0, 0] },
  bottom: { normal: [0, -1, 0], up: [0, 0, 1], targetCubeEuler: [-Math.PI / 2, 0, 0] },
};

export const LAB_PRESETS: Record<
  'titanium' | 'copper' | 'exploded' | 'studioLight',
  Partial<CubeParams>
> = {
  titanium: {
    baseColor: '#1b2230',
    frameColor: '#a8b3c4',
    accentColor: '#56a8f5',
    backgroundColor: '#0d1016',
    roughness: 0.26,
    metalness: 0.82,
    plateOffset: 0.0,
    scale: 1.0,
    scaleX: 1,
    scaleY: 1,
    scaleZ: 1,
  },
  copper: {
    baseColor: '#191716',
    frameColor: '#c9884f',
    accentColor: '#e59838',
    backgroundColor: '#120f0d',
    roughness: 0.3,
    metalness: 0.78,
    plateOffset: 0.02,
    scale: 1.05,
  },
  exploded: {
    plateOffset: 0.32,
    floatAmplitude: 0.12,
    rotationSpeed: 0.75,
  },
  studioLight: {
    baseColor: '#252d3a',
    frameColor: '#cbd3df',
    backgroundColor: '#1d2430',
    roughness: 0.42,
    metalness: 0.45,
    exposure: 1.25,
    plateOffset: 0.0,
  },
};

export const DEFAULT_CUBE_PARAMS: CubeParams = {
  baseColor: '#1b2230',
  frameColor: '#9aa4b4',
  accentColor: '#e59838',
  backgroundColor: '#0d1016',
  roughness: 0.34,
  metalness: 0.65,
  scale: 1.0,
  scaleX: 1.0,
  scaleY: 1.0,
  scaleZ: 1.0,
  plateOffset: 0.0,
  floatAmplitude: 0.08,
  autoRotate: true,
  autoUpright: true,
  rotationSpeed: 1.0,
  speedX: 0.0,
  speedY: 0.42,
  speedZ: 0.0,
  damping: 6.5,
  keyLightIntensity: 2.35,
  exposure: 1.12,
  envIntensity: 1.0,
  showFloor: true,
  showRobot: true,
  soundEnabled: true,
};

export const INITIAL_MENU_FACES: MenuFaceConfig[] = [
  {
    id: 'front',
    indexLabel: '01',
    faceNamePt: 'Frente (+Z)',
    title: 'Início',
    subtitle: 'Navegação Espacial',
    description:
      'Menu espacial vinculado à face frontal. Clique em qualquer botão abaixo ou edite os itens no painel lateral.',
    accentColor: '#e59838',
    textureStyle: 'editorial',
    customTextureUrl: null,
    customTextureName: null,
    menuItems: [
      {
        id: 'front-1',
        label: 'Visão Geral do Sistema',
        subtitle: 'Rotação livre 360°',
        detail:
          'Arraste o cubo livremente em qualquer direção sem limite polar e clique nas faces para abrir seus menus flutuantes.',
      },
      {
        id: 'front-2',
        label: 'Guia de Controles',
        subtitle: 'Mouse, toque e teclado',
        detail:
          'Use arraste para girar, scroll ou pinça para zoom, setas do teclado para alternar faces e a tecla G para o painel.',
      },
      {
        id: 'front-3',
        label: 'Configuração em Tempo Real',
        subtitle: 'dat.GUI integrado',
        detail:
          'Altere cor, escala, velocidade rotacional e texturas de cada face instantaneamente no painel lateral.',
      },
    ],
  },
  {
    id: 'right',
    indexLabel: '02',
    faceNamePt: 'Direita (+X)',
    title: 'Portfólio',
    subtitle: 'Estudos & Projetos',
    description:
      'Coleção interativa de projetos WebGL, visualização arquitetônica e interfaces tridimensionais.',
    accentColor: '#56a8f5',
    textureStyle: 'grid',
    customTextureUrl: null,
    customTextureName: null,
    menuItems: [
      {
        id: 'right-1',
        label: 'Pavilhão WebGL',
        subtitle: 'Visualização Arquitetônica · 2026',
        detail:
          'Iluminação PBR baseada em ambiente, reflexos calibrados e navegação espacial fluida a 60 quadros por segundo.',
      },
      {
        id: 'right-2',
        label: 'Configurador Modular',
        subtitle: 'Produto 3D · 2026',
        detail:
          'Troca instantânea de acabamentos metálicos, texturas em alta definição e vista explodida interativa.',
      },
      {
        id: 'right-3',
        label: 'Atlas Espacial',
        subtitle: 'Computação Gráfica · 2025',
        detail:
          'Renderização otimizada com raycasting de precisão para navegação em desktop, tablets e smartphones.',
      },
    ],
  },
  {
    id: 'back',
    indexLabel: '03',
    faceNamePt: 'Trás (-Z)',
    title: 'Serviços',
    subtitle: 'Engenharia Criativa',
    description:
      'Soluções sob medida em aplicações 3D interativas, sistemas espaciais e arquitetura modular.',
    accentColor: '#4cc99b',
    textureStyle: 'geometric',
    customTextureUrl: null,
    customTextureName: null,
    menuItems: [
      {
        id: 'back-1',
        label: 'Interfaces WebGL & Three.js',
        subtitle: 'Alto desempenho gráfico',
        detail:
          'Menus tridimensionais, vitrines de produto e experiências imersivas executadas diretamente no navegador.',
      },
      {
        id: 'back-2',
        label: 'Materiais PBR & Texturas',
        subtitle: 'Fidelidade em tempo real',
        detail:
          'Geração procedural em Canvas, mapas de rugosidade calibrados e suporte completo a texturas personalizadas.',
      },
      {
        id: 'back-3',
        label: 'Arquitetura Modular',
        subtitle: 'TypeScript & React',
        detail:
          'Separação limpa entre motor WebGL, controlador de cena, dat.GUI e microjanelas espaciais sincronizadas.',
      },
    ],
  },
  {
    id: 'left',
    indexLabel: '04',
    faceNamePt: 'Esquerda (-X)',
    title: 'Laboratório',
    subtitle: 'Presets de Material',
    description:
      'Selecione um preset abaixo para transformar instantaneamente o material e a geometria do cubo.',
    accentColor: '#c084fc',
    textureStyle: 'metallic',
    customTextureUrl: null,
    customTextureName: null,
    menuItems: [
      {
        id: 'left-1',
        label: 'Titânio Escovado',
        subtitle: 'Acabamento industrial frio',
        detail: 'Aplica estrutura metálica prateada com núcleo escuro fosco e alto brilho especular.',
        presetKey: 'titanium',
      },
      {
        id: 'left-2',
        label: 'Cobre & Obsidiana',
        subtitle: 'Estúdio quente',
        detail: 'Combina moldura acobreada com contraste quente e realce âmbar nas bordas.',
        presetKey: 'copper',
      },
      {
        id: 'left-3',
        label: 'Vista Explodida',
        subtitle: 'Afastar placas do núcleo',
        detail: 'Separa suavemente as seis placas interativas revelando o núcleo chanfrado interno.',
        presetKey: 'exploded',
      },
      {
        id: 'left-4',
        label: 'Estúdio Claro',
        subtitle: 'Fundo neutro acetinado',
        detail: 'Ilumina o ambiente com exposição elevada e acabamento acetinado suave.',
        presetKey: 'studioLight',
      },
    ],
  },
  {
    id: 'top',
    indexLabel: '05',
    faceNamePt: 'Topo (+Y)',
    title: 'Sobre',
    subtitle: 'Arquitetura Modular',
    description:
      'Projeto construído em módulos desacoplados para fácil expansão de novas faces, texturas e ações.',
    accentColor: '#f2785c',
    textureStyle: 'editorial',
    customTextureUrl: null,
    customTextureName: null,
    menuItems: [
      {
        id: 'top-1',
        label: 'Motor Gráfico Isolado',
        subtitle: 'Ciclo WebGL estável',
        detail:
          'O canvas WebGL permanece montado sem interrupções enquanto as microjanelas e o painel lateral atualizam.',
      },
      {
        id: 'top-2',
        label: 'Geometria Multiparte',
        subtitle: 'Acabamento de precisão',
        detail:
          'Núcleo chanfrado, 12 barras alinhadas, 8 cantos rentes com micro-fixadores e 6 placas independentes.',
      },
      {
        id: 'top-3',
        label: 'Responsividade Total',
        subtitle: 'Desktop e mobile',
        detail:
          'Posicionamento adaptativo do cubo, das microjanelas e da linha de conexão em qualquer tamanho de tela.',
      },
    ],
  },
  {
    id: 'bottom',
    indexLabel: '06',
    faceNamePt: 'Base (-Y)',
    title: 'Contato',
    subtitle: 'Fale Conosco',
    description:
      'Escolha um canal abaixo ou abra o formulário interativo diretamente nesta microjanela.',
    accentColor: '#38bdf8',
    textureStyle: 'grid',
    customTextureUrl: null,
    customTextureName: null,
    menuItems: [
      {
        id: 'bottom-1',
        label: 'Enviar Mensagem',
        subtitle: 'Formulário interativo',
        detail: 'Abra o formulário rápido para enviar uma mensagem diretamente pela interface 3D.',
        isContactForm: true,
      },
      {
        id: 'bottom-2',
        label: 'Projetos Sob Medida',
        subtitle: 'Resposta em até 24h úteis',
        detail: 'Consultoria em Three.js, otimização de performance WebGL e design de interfaces espaciais.',
      },
      {
        id: 'bottom-3',
        label: 'Expansão Modular',
        subtitle: 'Personalize este menu',
        detail: 'Adicione, renomeie ou reordene qualquer botão desta face usando o painel lateral.',
      },
    ],
  },
];
