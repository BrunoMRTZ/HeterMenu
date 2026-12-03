import { useEffect, useRef, useState } from 'react';
import { CubeSceneManager } from '../engine/CubeSceneManager';
import type { CubeParams, FaceAnchorPoint, FaceId, MenuFaceConfig } from '../types/cube';

interface CubeViewportProps {
  initialFaces: MenuFaceConfig[];
  initialParams: CubeParams;
  onManagerReady: (manager: CubeSceneManager | null) => void;
  onActiveFaceChange: (faceId: FaceId) => void;
  onFaceSelect: (faceId: FaceId) => void;
  onHoverFaceChange: (faceId: FaceId | null) => void;
  onAutoRotateChange: (autoRotate: boolean) => void;
  onFaceAnchorsUpdate: (anchors: FaceAnchorPoint[]) => void;
  onRobotOrganizeWindows: () => void;
  onRobotReorganizeGrid: () => void;
}

export function CubeViewport({
  initialFaces,
  initialParams,
  onManagerReady,
  onActiveFaceChange,
  onFaceSelect,
  onHoverFaceChange,
  onAutoRotateChange,
  onFaceAnchorsUpdate,
  onRobotOrganizeWindows,
  onRobotReorganizeGrid,
}: CubeViewportProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglStatus, setWebglStatus] = useState<'loading' | 'ready' | 'lost' | 'unsupported'>(
    'loading',
  );

  // Store latest callbacks in refs so React UI re-renders never tear down WebGL
  const callbacksRef = useRef({
    onManagerReady,
    onActiveFaceChange,
    onFaceSelect,
    onHoverFaceChange,
    onAutoRotateChange,
    onFaceAnchorsUpdate,
    onRobotOrganizeWindows,
    onRobotReorganizeGrid,
  });
  callbacksRef.current = {
    onManagerReady,
    onActiveFaceChange,
    onFaceSelect,
    onHoverFaceChange,
    onAutoRotateChange,
    onFaceAnchorsUpdate,
    onRobotOrganizeWindows,
    onRobotReorganizeGrid,
  };

  const initialDataRef = useRef({ initialFaces, initialParams });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const manager = new CubeSceneManager(
      container,
      initialDataRef.current.initialFaces,
      initialDataRef.current.initialParams,
      {
        onActiveFaceChange: (faceId) => callbacksRef.current.onActiveFaceChange(faceId),
        onFaceSelect: (faceId) => callbacksRef.current.onFaceSelect(faceId),
        onHoverFaceChange: (faceId) => callbacksRef.current.onHoverFaceChange(faceId),
        onAutoRotateChange: (autoRotate) => callbacksRef.current.onAutoRotateChange(autoRotate),
        onFaceAnchorsUpdate: (anchors) => callbacksRef.current.onFaceAnchorsUpdate(anchors),
        onRobotOrganizeWindows: () => callbacksRef.current.onRobotOrganizeWindows(),
        onRobotReorganizeGrid: () => callbacksRef.current.onRobotReorganizeGrid(),
        onWebGLStatusChange: (status) => setWebglStatus(status),
      },
    );

    callbacksRef.current.onManagerReady(manager);

    return () => {
      callbacksRef.current.onManagerReady(null);
      manager.dispose();
    };
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0d1016]">
      {/* Dedicated isolated mount container for the WebGL canvas */}
      <div
        ref={containerRef}
        className="w-full h-full"
        aria-label="Menu 3D interativo em formato de cubo"
      />

      {webglStatus === 'unsupported' && (
        <div className="absolute inset-0 flex items-center justify-center p-6 bg-[#0d1016]">
          <div className="max-w-md w-full rounded-xl border border-white/10 bg-[#141923] p-6 text-center">
            <h2 className="text-lg font-semibold text-[#f3f5f8]">
              WebGL indisponível neste dispositivo
            </h2>
            <p className="mt-2 text-sm text-[#9aa5b5] leading-relaxed">
              Não foi possível inicializar o contexto gráfico 3D. Você ainda pode navegar
              pelas seis seções do menu usando a barra inferior.
            </p>
          </div>
        </div>
      )}

      {webglStatus === 'lost' && (
        <div className="absolute inset-0 flex items-center justify-center p-6 bg-[#0d1016]/90">
          <div className="max-w-sm w-full rounded-xl border border-white/10 bg-[#141923] p-5 text-center">
            <p className="text-sm font-medium text-[#f3f5f8]">
              Contexto WebGL temporariamente suspenso
            </p>
            <p className="mt-1 text-xs text-[#9aa5b5]">
              Aguardando restauração automática do acelerador gráfico.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
