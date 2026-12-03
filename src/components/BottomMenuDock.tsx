import {
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Pause,
  Play,
} from 'lucide-react';
import type { FaceId, MenuFaceConfig } from '../types/cube';

interface BottomMenuDockProps {
  faces: MenuFaceConfig[];
  activeFace: FaceId;
  hoveredFace: FaceId | null;
  autoRotate: boolean;
  isCollapsed: boolean;
  isSidebarOpen: boolean;
  onToggleCollapse: () => void;
  onSelectFace: (faceId: FaceId) => void;
  onOpenFaceSection: (faceId: FaceId) => void;
  onToggleAutoRotate: () => void;
}

export function BottomMenuDock({
  faces,
  activeFace,
  hoveredFace,
  autoRotate,
  isCollapsed,
  isSidebarOpen,
  onToggleCollapse,
  onSelectFace,
  onOpenFaceSection,
  onToggleAutoRotate,
}: BottomMenuDockProps) {
  const currentFace =
    faces.find((f) => f.id === (hoveredFace ?? activeFace)) ?? faces[0];
  const focusedFace = faces.find((f) => f.id === activeFace) ?? faces[0];

  return (
    <div
      className={`fixed bottom-4 left-1/2 z-20 w-[min(780px,94vw)] transition-transform duration-200 ease-out pointer-events-none ${
        isSidebarOpen ? 'md:-translate-x-[calc(50%+162px)] -translate-x-1/2' : '-translate-x-1/2'
      }`}
    >
      {/* Collapse / Expand toggle */}
      <div className="flex justify-center mb-1.5">
        <button
          type="button"
          onClick={onToggleCollapse}
          className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1 rounded-t-md bg-[#121620] border border-white/10 text-[11px] font-medium text-[#b4bfd0] hover:text-[#f3f5f8] transition-colors"
        >
          {isCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Mostrar menu do cubo</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>Ocultar barra</span>
            </>
          )}
        </button>
      </div>

      {/* Main Dock Card (solid rgba, no backdrop-filter over WebGL) */}
      <div
        className={`pointer-events-auto rounded-xl bg-[#121620]/96 border border-white/10 px-3 py-2.5 shadow-2xl transition-all duration-200 ${
          isCollapsed ? 'translate-y-[140%] opacity-0 pointer-events-none' : 'translate-y-0 opacity-100'
        }`}
      >
        <div className="flex flex-col gap-2">
          {/* Top row: Face Navigation Buttons */}
          <div className="flex items-center gap-1 overflow-x-auto studio-scroll pb-0.5">
            {faces.map((face) => {
              const isActive = face.id === activeFace;
              return (
                <button
                  key={face.id}
                  type="button"
                  onClick={() => onSelectFace(face.id)}
                  className={`flex items-center gap-1.5 px-3 py-2 md:py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e59838] ${
                    isActive
                      ? 'bg-[#222a3a] text-[#f3f5f8]'
                      : 'text-[#8e9ab0] hover:text-[#e2e8f0] hover:bg-white/5'
                  }`}
                >
                  <span
                    className="font-mono-tabular text-[10px]"
                    style={{ color: isActive ? face.accentColor : '#697589' }}
                  >
                    {face.indexLabel}
                  </span>
                  <span>{face.title}</span>
                </button>
              );
            })}
          </div>

          {/* Bottom row: Active Face Info + Play/Pause + Open Option CTA */}
          <div className="flex items-center justify-between gap-3 pt-1.5 border-t border-white/8">
            <div className="min-w-0 flex items-center gap-2.5">
              <span
                className="font-mono-tabular text-xs font-medium shrink-0"
                style={{ color: currentFace.accentColor }}
              >
                {currentFace.indexLabel}
              </span>
              <span className="text-xs font-semibold text-[#f3f5f8] truncate">
                {currentFace.title}
              </span>
              <span className="hidden sm:inline text-xs text-[#647084]" aria-hidden="true">
                ·
              </span>
              <span className="hidden sm:inline text-xs text-[#94a0b4] truncate">
                {currentFace.subtitle}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onToggleAutoRotate}
                aria-label={autoRotate ? 'Pausar rotação automática' : 'Retomar rotação automática'}
                className="inline-flex items-center justify-center gap-1.5 h-9 md:h-8 px-3 rounded-lg bg-[#1a202d] text-xs font-medium text-[#c8d2e0] hover:bg-[#232b3b] hover:text-white transition-colors whitespace-nowrap"
              >
                {autoRotate ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Pausar</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Girar</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => onOpenFaceSection(focusedFace.id)}
                className="inline-flex items-center justify-center gap-1.5 h-9 md:h-8 px-3.5 rounded-lg bg-[#0d2a56] border border-[#38bdf8] text-xs font-semibold text-[#e0f2fe] hover:bg-[#143d78] transition-colors whitespace-nowrap"
              >
                <span>Abrir minitela</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-[#7dd3fc]" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
