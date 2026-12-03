import * as THREE from 'three';

/**
 * Probes WebGL2 availability and detects software renderers (SwiftShader, llvmpipe, WARP)
 * strictly from the GPU renderer string so rendering cost adapts without altering scene content.
 */
export function probeWebGLCapabilities(): {
  supported: boolean;
  isSoftwareGl: boolean;
  rendererName: string;
} {
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null);

    if (!gl) {
      return { supported: false, isSoftwareGl: true, rendererName: 'unavailable' };
    }

    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const rendererName = String(gl.getParameter(param) || '');
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererName);

    // Free probe context immediately
    gl.getExtension('WEBGL_lose_context')?.loseContext();

    return { supported: true, isSoftwareGl, rendererName };
  } catch {
    return { supported: false, isSoftwareGl: true, rendererName: 'error' };
  }
}

/**
 * Software-WebGL frame pacer: waits for the GPU/CPU command queue to flush via fenceSync,
 * then pauses 80ms so the main thread and browser UI stay responsive.
 */
export function scheduleAfterDraw(
  renderer: THREE.WebGLRenderer,
  callback: () => void,
  onHandle: (id: number) => void,
): void {
  const gl = renderer.getContext();
  if ('fenceSync' in gl && typeof gl.fenceSync === 'function') {
    const gl2 = gl as WebGL2RenderingContext;
    const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl2.flush();

    const poll = () => {
      if (!sync) {
        onHandle(window.setTimeout(callback, 80));
        return;
      }
      const status = gl2.getSyncParameter(sync, gl2.SYNC_STATUS);
      if (status === gl2.UNSIGNALED) {
        onHandle(window.setTimeout(poll, 5));
      } else {
        gl2.deleteSync(sync);
        onHandle(window.setTimeout(callback, 80));
      }
    };
    onHandle(window.setTimeout(poll, 5));
  } else {
    onHandle(window.setTimeout(callback, 80));
  }
}
