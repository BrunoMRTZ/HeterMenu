/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { BottomMenuDock } from './components/BottomMenuDock';
import { CubeViewport } from './components/CubeViewport';
import {
  FloatingMiniWindow,
  type FloatingMiniWindowHandle,
} from './components/FloatingMiniWindow';
import { SideConfigPanel } from './components/SideConfigPanel';
import {
  DEFAULT_CUBE_PARAMS,
  FACE_ORDER,
  INITIAL_MENU_FACES,
} from './config/menuFaces';
import type { CubeSceneManager } from './engine/CubeSceneManager';
import { playFaceClickSound } from './engine/soundEffects';
import type {
  CubeParams,
  FaceAnchorPoint,
  FaceId,
  MenuFaceConfig,
  OpenWindowInstance,
} from './types/cube';

export default function App() {
  const managerRef = useRef<CubeSceneManager | null>(null);
  const miniWindowRef = useRef<FloatingMiniWindowHandle | null>(null);
  const viewportHostRef = useRef<HTMLDivElement | null>(null);
  const zCounterRef = useRef(30);

  const [params, setParams] = useState<CubeParams>(() => ({ ...DEFAULT_CUBE_PARAMS }));
  const [faces, setFaces] = useState<MenuFaceConfig[]>(() =>
    INITIAL_MENU_FACES.map((f) => ({
      ...f,
      menuItems: f.menuItems.map((m) => ({ ...m })),
    })),
  );
  const [activeFace, setActiveFace] = useState<FaceId>('front');
  const [hoveredFace, setHoveredFace] = useState<FaceId | null>(null);
  const [openWindows, setOpenWindows] = useState<OpenWindowInstance[]>([]);
  const [primaryFaceId, setPrimaryFaceId] = useState<FaceId | null>(null);
  const [isOrganizing, setIsOrganizing] = useState(false);
  const [isCarouselMode, setIsCarouselMode] = useState(false);
  const [isDockCollapsed, setIsDockCollapsed] = useState(false);
  const organizeTimerRef = useRef<number | null>(null);
  const isCarouselModeRef = useRef(false);
  isCarouselModeRef.current = isCarouselMode;
  const soundEnabledRef = useRef(params.soundEnabled);
  soundEnabledRef.current = params.soundEnabled;

  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1120 : true,
  );
  const [sidebarTab, setSidebarTab] = useState<'gui' | 'textures'>('gui');
  const [selectedEditFace, setSelectedEditFace] = useState<FaceId>('front');

  const handleManagerReady = useCallback((manager: CubeSceneManager | null) => {
    managerRef.current = manager;
  }, []);

  const handleFaceAnchorsUpdate = useCallback((anchors: FaceAnchorPoint[]) => {
    miniWindowRef.current?.updateAnchors(anchors);
  }, []);

  const computeCascadePosition = useCallback((existingCount: number) => {
    const host = viewportHostRef.current;
    const vw = host ? host.clientWidth : window.innerWidth;
    const vh = host ? host.clientHeight : window.innerHeight;
    const isPortrait = vw / Math.max(1, vh) < 0.92;
    const winW = Math.min(328, vw * 0.88);
    const step = existingCount % 4;

    if (isPortrait) {
      const baseX = Math.max(12, Math.round((vw - winW) * 0.5));
      const baseY = Math.max(72, Math.round(vh * 0.44));
      return {
        x: Math.min(Math.max(10, baseX + step * 14 - 14), Math.max(10, vw - winW - 10)),
        y: Math.min(Math.max(64, baseY + step * 24), Math.max(64, vh - 260)),
      };
    }

    // Desktop/landscape: place to the right of the receded cube and cascade neatly
    const baseX = Math.round(Math.max(vw * 0.52, vw - winW - 68));
    const baseY = Math.round(Math.max(76, vh * 0.16));
    const offsetX = (step % 2) * -36 + Math.floor(step / 2) * 24;
    const offsetY = step * 34;

    return {
      x: Math.min(Math.max(16, baseX + offsetX), Math.max(16, vw - winW - 16)),
      y: Math.min(Math.max(64, baseY + offsetY), Math.max(64, vh - 320)),
    };
  }, []);

  // Clicking a cube face toggles its floating mini-window:
  // - If that face's window is already open, closes it cleanly.
  // - Otherwise opens it (keeping other open windows alive) and triggers the neon robot choreography.
  const handleOpenMiniWindow = useCallback(
    (faceId: FaceId) => {
      setActiveFace(faceId);
      setSelectedEditFace(faceId);
      setParams((prev) => (prev.autoRotate ? { ...prev, autoRotate: false } : prev));

      setOpenWindows((prev) => {
        const existing = prev.find((w) => w.faceId === faceId);

        if (existing) {
          if (soundEnabledRef.current) {
            playFaceClickSound();
          }
          const nextWindows = prev.filter((w) => w.faceId !== faceId);
          const topRemaining =
            nextWindows.length > 0
              ? [...nextWindows].sort((a, b) => b.zIndex - a.zIndex)[0].faceId
              : null;

          if (nextWindows.length === 0) {
            setIsCarouselMode(false);
          }

          setPrimaryFaceId(topRemaining);
          managerRef.current?.setExpandedFaces(
            nextWindows.map((w) => w.faceId),
            topRemaining,
            false,
            isCarouselModeRef.current && nextWindows.length > 0,
          );
          return nextWindows;
        }

        const nextZ = ++zCounterRef.current;
        const pos = computeCascadePosition(prev.length);
        const nextWindows = [...prev, { faceId, x: pos.x, y: pos.y, zIndex: nextZ }];

        setPrimaryFaceId(faceId);
        managerRef.current?.setExpandedFaces(
          nextWindows.map((w) => w.faceId),
          faceId,
          true,
          isCarouselModeRef.current,
        );
        return nextWindows;
      });
    },
    [computeCascadePosition],
  );

  // Triggered by the neon robot's two-handed sweep: sorts all open floating windows
  // cleanly in numerical order of their originating cube face (01 -> 06).
  const handleRobotOrganizeWindows = useCallback(() => {
    const host = viewportHostRef.current;
    const vw = host ? host.clientWidth : window.innerWidth;
    const vh = host ? host.clientHeight : window.innerHeight;
    const isPortrait = vw / Math.max(1, vh) < 0.92;
    const winW = Math.min(328, vw * 0.88);

    setIsOrganizing(true);
    if (organizeTimerRef.current !== null) {
      window.clearTimeout(organizeTimerRef.current);
    }
    organizeTimerRef.current = window.setTimeout(() => {
      setIsOrganizing(false);
      organizeTimerRef.current = null;
    }, 680);

    setOpenWindows((prev) => {
      if (prev.length === 0) return prev;

      const sorted = [...prev].sort(
        (a, b) => FACE_ORDER.indexOf(a.faceId) - FACE_ORDER.indexOf(b.faceId),
      );
      const count = sorted.length;
      const baseZ = ++zCounterRef.current;

      if (isPortrait) {
        const startX = Math.max(10, Math.round((vw - winW) * 0.5));
        const startY = Math.max(70, Math.round(vh * 0.42));
        const maxBottomY = Math.max(startY, vh - 260);
        const stepY = count > 1 ? Math.min(46, Math.floor((maxBottomY - startY) / (count - 1))) : 0;

        return sorted.map((w, idx) => ({
          ...w,
          x: Math.min(Math.max(10, startX + (idx - (count - 1) * 0.5) * 10), Math.max(10, vw - winW - 10)),
          y: Math.round(startY + idx * stepY),
          zIndex: baseZ + idx,
        }));
      }

      // Desktop/landscape: organize open windows in crisp numerical order on the right side of the 3D space
      const rightZoneStart = Math.round(vw * 0.47);
      const rightZoneWidth = Math.max(winW + 24, vw - rightZoneStart - 20);
      const useTwoCols = count >= 3 && rightZoneWidth >= winW * 2 + 24;

      if (useTwoCols) {
        const colGap = 16;
        const rows = Math.ceil(count / 2);
        const topY = 72;
        const availH = Math.max(220, vh - 250);
        const stepY = rows > 1 ? Math.min(220, Math.floor((availH - 120) / (rows - 1))) : 0;

        return sorted.map((w, idx) => {
          const col = idx % 2;
          const row = Math.floor(idx / 2);
          const x = Math.min(
            rightZoneStart + col * (winW + colGap),
            Math.max(16, vw - winW - 16),
          );
          const y = Math.min(topY + row * stepY, Math.max(64, vh - 280));
          return {
            ...w,
            x: Math.round(x),
            y: Math.round(y),
            zIndex: baseZ + idx,
            width: undefined,
            maxHeight: undefined,
          };
        });
      }

      // Single ordered spatial diagonal/column for 1..6 windows when width is compact
      const startX = Math.min(
        Math.round(Math.max(vw * 0.52, vw - winW - 64)),
        Math.max(16, vw - winW - 16),
      );
      const topY = 74;
      const maxSpanY = Math.max(0, vh - 360);
      const stepY = count > 1 ? Math.min(82, Math.floor(maxSpanY / (count - 1))) : 0;
      const stepX = count > 1 ? Math.min(20, Math.floor(Math.max(0, vw - winW - 20 - startX) / (count - 1))) : 0;

      return sorted.map((w, idx) => ({
        ...w,
        x: Math.min(Math.max(16, Math.round(startX + idx * stepX)), Math.max(16, vw - winW - 16)),
        y: Math.min(Math.max(64, Math.round(topY + idx * stepY)), Math.max(64, vh - 290)),
        zIndex: baseZ + idx,
        width: undefined,
        maxHeight: undefined,
      }));
    });
  }, []);

  // Triggered by double-clicking the robot's circular base:
  // Zooms out the cube and transitions all open windows into an interactive 3D rotatable carousel!
  const handleRobotReorganizeGrid = useCallback(() => {
    setIsOrganizing(true);
    if (organizeTimerRef.current !== null) {
      window.clearTimeout(organizeTimerRef.current);
    }
    organizeTimerRef.current = window.setTimeout(() => {
      setIsOrganizing(false);
      organizeTimerRef.current = null;
    }, 780);

    setOpenWindows((prev) => {
      if (prev.length === 0) return prev;
      setIsCarouselMode(true);
      return [...prev].sort(
        (a, b) => FACE_ORDER.indexOf(a.faceId) - FACE_ORDER.indexOf(b.faceId),
      );
    });
  }, []);

  const handleExitCarouselMode = useCallback(() => {
    setIsCarouselMode(false);
    managerRef.current?.exitOverviewZoom();
    handleRobotOrganizeWindows();
  }, [handleRobotOrganizeWindows]);

  useEffect(() => {
    return () => {
      if (organizeTimerRef.current !== null) {
        window.clearTimeout(organizeTimerRef.current);
      }
    };
  }, []);

  const handleMoveWindow = useCallback((faceId: FaceId, x: number, y: number) => {
    setOpenWindows((prev) =>
      prev.map((w) => (w.faceId === faceId ? { ...w, x, y } : w)),
    );
  }, []);

  const handleBringToFront = useCallback((faceId: FaceId) => {
    setPrimaryFaceId(faceId);
    setSelectedEditFace(faceId);
    setOpenWindows((prev) => {
      const target = prev.find((w) => w.faceId === faceId);
      if (!target) return prev;
      const maxZ = prev.reduce((acc, w) => Math.max(acc, w.zIndex), 0);
      if (target.zIndex === maxZ) return prev;
      const nextZ = ++zCounterRef.current;
      return prev.map((w) => (w.faceId === faceId ? { ...w, zIndex: nextZ } : w));
    });
  }, []);

  const handleCloseWindow = useCallback((faceId: FaceId) => {
    setOpenWindows((prev) => {
      const nextWindows = prev.filter((w) => w.faceId !== faceId);
      const topRemaining =
        nextWindows.length > 0
          ? [...nextWindows].sort((a, b) => b.zIndex - a.zIndex)[0].faceId
          : null;

      if (nextWindows.length === 0) {
        setIsCarouselMode(false);
      }

      setPrimaryFaceId(topRemaining);
      managerRef.current?.setExpandedFaces(
        nextWindows.map((w) => w.faceId),
        topRemaining,
        false,
        isCarouselModeRef.current && nextWindows.length > 0,
      );
      return nextWindows;
    });
  }, []);

  const handleCloseAllWindows = useCallback(() => {
    setOpenWindows([]);
    setPrimaryFaceId(null);
    setIsCarouselMode(false);
    managerRef.current?.setExpandedFaces([], null);
  }, []);

  const handleParamsChange = useCallback((partial: Partial<CubeParams>) => {
    setParams((prev) => {
      const next = { ...prev, ...partial };
      managerRef.current?.updateParams(partial);
      return next;
    });
  }, []);

  const handleFaceChange = useCallback(
    (faceId: FaceId, patch: Partial<MenuFaceConfig>) => {
      setFaces((prev) =>
        prev.map((face) => {
          if (face.id !== faceId) return face;
          const updated = { ...face, ...patch };
          const textureChanged =
            patch.title !== undefined ||
            patch.subtitle !== undefined ||
            patch.accentColor !== undefined ||
            patch.textureStyle !== undefined ||
            patch.customTextureUrl !== undefined;
          if (textureChanged) {
            managerRef.current?.updateFaceConfig(updated);
          }
          return updated;
        }),
      );
    },
    [],
  );

  const handleFocusFace = useCallback(
    (faceId: FaceId) => {
      setActiveFace(faceId);
      setSelectedEditFace(faceId);
      setParams((prev) => (prev.autoRotate ? { ...prev, autoRotate: false } : prev));

      if (openWindows.length > 0) {
        handleOpenMiniWindow(faceId);
      } else {
        managerRef.current?.focusFace(faceId, true);
      }
    },
    [handleOpenMiniWindow, openWindows.length],
  );

  const handleNextFace = useCallback(() => {
    const idx = FACE_ORDER.indexOf(activeFace);
    const nextFace = FACE_ORDER[(idx + 1) % FACE_ORDER.length];
    handleFocusFace(nextFace);
  }, [activeFace, handleFocusFace]);

  const handleResetCamera = useCallback(() => {
    managerRef.current?.resetCamera();
  }, []);

  const handleResetDefaults = useCallback(() => {
    const freshParams = { ...DEFAULT_CUBE_PARAMS };
    const freshFaces = INITIAL_MENU_FACES.map((f) => ({
      ...f,
      menuItems: f.menuItems.map((m) => ({ ...m })),
    }));
    setParams(freshParams);
    setFaces(freshFaces);
    setOpenWindows([]);
    setPrimaryFaceId(null);
    setIsCarouselMode(false);
    managerRef.current?.setExpandedFaces([], null);
    managerRef.current?.updateParams(freshParams);
    freshFaces.forEach((f) => managerRef.current?.updateFaceConfig(f));
    managerRef.current?.resetCamera();
  }, []);

  const handleToggleAutoRotate = useCallback(() => {
    setParams((prev) => {
      const nextAuto = !prev.autoRotate;
      managerRef.current?.updateParams({ autoRotate: nextAuto });
      return { ...prev, autoRotate: nextAuto };
    });
  }, []);

  const handleOpenFaceConfig = useCallback((faceId: FaceId) => {
    setSelectedEditFace(faceId);
    setSidebarTab('textures');
    setIsSidebarOpen(true);
  }, []);

  // Keep open windows inside viewport bounds when browser resizes or sidebar toggles
  useEffect(() => {
    const clampWindowsToViewport = () => {
      const host = viewportHostRef.current;
      if (!host) return;
      const vw = host.clientWidth;
      const vh = host.clientHeight;
      const winW = Math.min(328, vw * 0.88);
      setOpenWindows((prev) =>
        prev.map((w) => ({
          ...w,
          x: Math.max(10, Math.min(w.x, Math.max(10, vw - winW - 10))),
          y: Math.max(10, Math.min(w.y, Math.max(10, vh - 160))),
        })),
      );
    };
    window.addEventListener('resize', clampWindowsToViewport);
    const timer = window.setTimeout(clampWindowsToViewport, 220);
    return () => {
      window.removeEventListener('resize', clampWindowsToViewport);
      window.clearTimeout(timer);
    };
  }, [isSidebarOpen]);

  // Keyboard navigation across the 6 faces and controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Escape') {
        if (primaryFaceId) {
          handleCloseWindow(primaryFaceId);
        }
        return;
      }

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        const idx = FACE_ORDER.indexOf(activeFace);
        handleFocusFace(FACE_ORDER[(idx + 1) % FACE_ORDER.length]);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const idx = FACE_ORDER.indexOf(activeFace);
        handleFocusFace(FACE_ORDER[(idx - 1 + FACE_ORDER.length) % FACE_ORDER.length]);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        handleFocusFace('top');
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        handleFocusFace('bottom');
      } else if (e.key === 'Enter') {
        handleOpenMiniWindow(activeFace);
      } else if (e.key.toLowerCase() === 'h') {
        setIsDockCollapsed((v) => !v);
      } else if (e.key.toLowerCase() === 'g') {
        setIsSidebarOpen((v) => !v);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeFace, handleCloseWindow, handleFocusFace, handleOpenMiniWindow, primaryFaceId]);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0d1016]">
      {/* Viewport wrapper (shares exact pixel coordinate space between WebGL canvas, neon SVG lines, and draggable mini-windows) */}
      <main
        className={`relative w-full h-full transition-[padding] duration-200 ease-out ${
          isSidebarOpen ? 'md:pr-[328px]' : 'md:pr-0'
        }`}
      >
        <div ref={viewportHostRef} className="relative w-full h-full">
          <CubeViewport
            initialFaces={faces}
            initialParams={params}
            onManagerReady={handleManagerReady}
            onActiveFaceChange={setActiveFace}
            onFaceSelect={handleOpenMiniWindow}
            onHoverFaceChange={setHoveredFace}
            onFaceAnchorsUpdate={handleFaceAnchorsUpdate}
            onRobotOrganizeWindows={handleRobotOrganizeWindows}
            onRobotReorganizeGrid={handleRobotReorganizeGrid}
            onAutoRotateChange={(autoRotate) =>
              setParams((prev) =>
                prev.autoRotate === autoRotate ? prev : { ...prev, autoRotate },
              )
            }
          />

          {/* Multiple Draggable / 3D Carousel Floating Blue Neon Micro-Windows + Live Connecting Lines */}
          <FloatingMiniWindow
            ref={miniWindowRef}
            windows={openWindows}
            faces={faces}
            primaryFaceId={primaryFaceId}
            isOrganizing={isOrganizing}
            isCarouselMode={isCarouselMode}
            onExitCarouselMode={handleExitCarouselMode}
            onMoveWindow={handleMoveWindow}
            onBringToFront={handleBringToFront}
            onCloseWindow={handleCloseWindow}
            onApplyPreset={handleParamsChange}
            onOpenFaceConfig={handleOpenFaceConfig}
          />
        </div>
      </main>

      {/* Minimal Top-Left Brand & Quick Close-All When Multiple Windows Are Open */}
      <header className="fixed top-4 left-4 z-30 pointer-events-none flex items-center gap-3">
        <div className="pointer-events-auto">
          <h1 className="text-sm sm:text-base font-bold tracking-tight text-[#f3f5f8] whitespace-nowrap">
            Cubo Interativo 3D
          </h1>
          <p className="text-[11px] text-[#8f9bad] hidden sm:block">
            Clique em várias faces para abrir múltiplas minitelas · Arraste o topo para mover
          </p>
        </div>

        {openWindows.length > 0 && (
          <button
            type="button"
            onClick={handleCloseAllWindows}
            className="pointer-events-auto inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md bg-[#0a2146] border border-[#38bdf8]/70 text-[11px] font-medium text-[#e0f2fe] hover:bg-[#113468] transition-colors whitespace-nowrap"
          >
            <X className="w-3.5 h-3.5 text-[#7dd3fc]" />
            <span>
              Fechar {openWindows.length > 1 ? `janelas (${openWindows.length})` : 'janela'}
            </span>
          </button>
        )}
      </header>

      {/* Top-Right Toggle for Collapsible Side Config Panel */}
      {!isSidebarOpen && (
        <button
          type="button"
          onClick={() => setIsSidebarOpen(true)}
          aria-label="Abrir painel lateral de controle"
          className="fixed top-4 right-4 z-30 inline-flex items-center gap-2 h-11 md:h-9 px-3.5 rounded-lg bg-[#141923] border border-white/12 text-xs font-semibold text-[#f3f5f8] hover:bg-[#1c2331] hover:border-[#38bdf8]/60 transition-colors shadow-lg whitespace-nowrap"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#38bdf8]" />
          <span>Painel</span>
        </button>
      )}

      {/* Collapsible Bottom Menu Dock */}
      <BottomMenuDock
        faces={faces}
        activeFace={activeFace}
        hoveredFace={hoveredFace}
        autoRotate={params.autoRotate}
        isCollapsed={isDockCollapsed}
        isSidebarOpen={isSidebarOpen}
        onToggleCollapse={() => setIsDockCollapsed((v) => !v)}
        onSelectFace={handleFocusFace}
        onOpenFaceSection={handleOpenMiniWindow}
        onToggleAutoRotate={handleToggleAutoRotate}
      />

      {/* Collapsible Side Configuration Panel (dat.GUI + Synchronized Face & Menu Editor) */}
      <SideConfigPanel
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        params={params}
        faces={faces}
        activeFace={activeFace}
        activeTab={sidebarTab}
        onTabChange={setSidebarTab}
        selectedEditFace={selectedEditFace}
        onSelectedEditFaceChange={setSelectedEditFace}
        onParamsChange={handleParamsChange}
        onFaceChange={handleFaceChange}
        onFocusFace={handleFocusFace}
        onOpenMiniWindow={handleOpenMiniWindow}
        onNextFace={handleNextFace}
        onResetCamera={handleResetCamera}
        onResetDefaults={handleResetDefaults}
      />
    </div>
  );
}
