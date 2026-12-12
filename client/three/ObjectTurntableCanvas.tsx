import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { DeskObjectId, PlayerId } from '../../shared';
import { createDeskObjectGroup } from './deskObjects';
import {
  createContactShadowTexture,
  detectSoftwareGl,
  disposeObject3D,
  isWebGLAvailable,
} from './webglUtils';

interface ObjectTurntableCanvasProps {
  objectId: DeskObjectId;
  owner?: PlayerId;
  reducedMotion?: boolean;
  className?: string;
}

let cachedWoodDeskMiniTexture: THREE.CanvasTexture | null = null;

function createWoodDeskMiniTexture(): THREE.CanvasTexture {
  if (cachedWoodDeskMiniTexture) {
    return cachedWoodDeskMiniTexture;
  }
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#865831');
  grad.addColorStop(0.5, '#714724');
  grad.addColorStop(1, '#583519');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 80; i++) {
    const y = (i * 19) % 256;
    ctx.strokeStyle =
      i % 2 === 0 ? 'rgba(32, 15, 5, 0.14)' : 'rgba(210, 156, 98, 0.09)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(85, y + 3, 170, y - 3, 256, y + 1);
    ctx.stroke();
  }

  // Subtle carved desk scribbles matching main classroom desk
  ctx.strokeStyle = 'rgba(34, 17, 7, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(92, 92, 72, 72);
  ctx.font = '700 13px Georgia, serif';
  ctx.fillStyle = 'rgba(34, 17, 7, 0.42)';
  ctx.fillText('CHIN 100*', 22, 227);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.shared = true;
  cachedWoodDeskMiniTexture = tex;
  return tex;
}

export function ObjectTurntableCanvas({
  objectId,
  owner = 'P1',
  reducedMotion = false,
  className = '',
}: ObjectTurntableCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef({ objectId, owner, reducedMotion });
  propsRef.current = { objectId, owner, reducedMotion };

  const rebuildModelRef = useRef<(() => void) | null>(null);
  const wakeRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container || !isWebGLAvailable()) return;

    const isSoftwareGl = detectSoftwareGl();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.5),
    );
    // Contact shadow disc renders the desk shadow directly without a shadow-map render pass
    renderer.shadowMap.enabled = false;

    const width = Math.max(120, container.clientWidth);
    const height = Math.max(120, container.clientHeight);
    renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    if (!isSoftwareGl) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();
    }

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 20);
    camera.position.set(0, 1.15, 2.25);
    camera.lookAt(0, 0.2, 0);

    const keyLight = new THREE.DirectionalLight(0xffe6c2, 2.3);
    keyLight.position.set(2.4, 3.8, 2.5);
    keyLight.castShadow = false;
    scene.add(keyLight);

    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x2a1c12, 0.88);
    scene.add(hemi);

    const rimLight = new THREE.DirectionalLight(0xffb472, 0.85);
    rimLight.position.set(-2.5, 1.6, -2.0);
    scene.add(rimLight);

    const deskTex = createWoodDeskMiniTexture();
    deskTex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy() || 1);
    const deskGeo = new THREE.BoxGeometry(8.5, 0.2, 4.5);
    const deskMat = new THREE.MeshStandardMaterial({
      map: deskTex,
      roughness: 0.65,
      metalness: 0.04,
    });
    const deskSlab = new THREE.Mesh(deskGeo, deskMat);
    deskSlab.position.y = -0.1;
    scene.add(deskSlab);

    const shadowTex = createContactShadowTexture();
    const shadowPlane = new THREE.Mesh(
      new THREE.CircleGeometry(0.56, 20),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
      }),
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.005;
    scene.add(shadowPlane);

    const turntablePivot = new THREE.Group();
    scene.add(turntablePivot);

    let activeModel: THREE.Group | null = null;
    let popProgress = 1;
    let spinElapsed = 0;

    const setModel = () => {
      if (activeModel) {
        turntablePivot.remove(activeModel);
        disposeObject3D(activeModel);
      }
      const { objectId: oid, owner: ow, reducedMotion: rm } = propsRef.current;
      activeModel = createDeskObjectGroup(oid, ow, isSoftwareGl);
      popProgress = rm ? 1 : 0;
      activeModel.scale.setScalar(rm ? 1.25 : 0.45);
      turntablePivot.add(activeModel);
      wakeRef.current?.();
    };
    rebuildModelRef.current = setModel;

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      let polls = 0;
      const poll = () => {
        if (disposed) return;
        polls += 1;
        const st = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (st === gl.UNSIGNALED && polls < 18) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 90);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function scheduleNext() {
      if (disposed || document.hidden || propsRef.current.reducedMotion) return;
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    const tick = () => {
      frameId = 0;
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      spinElapsed += dt;

      if (!propsRef.current.reducedMotion) {
        turntablePivot.rotation.y += dt * 0.65;
        if (popProgress < 1) {
          popProgress = Math.min(1, popProgress + dt / 0.34);
          const c1 = 1.70158;
          const c3 = c1 + 1;
          const t1 = popProgress - 1;
          const spring = 1 + c3 * t1 * t1 * t1 + c1 * t1 * t1;
          const s = 0.45 + (1.25 - 0.45) * spring;
          activeModel?.scale.setScalar(Math.max(0.2, s));
        } else if (activeModel) {
          activeModel.scale.setScalar(1.25);
        }
        turntablePivot.position.y = Math.sin(spinElapsed * 2.4) * 0.025;
      } else {
        turntablePivot.rotation.y = 0.5;
        turntablePivot.position.y = 0;
        activeModel?.scale.setScalar(1.25);
      }

      renderer.render(scene, camera);
      scheduleNext();
    };

    wakeRef.current = () => {
      if (disposed || document.hidden) return;
      if (frameId === 0) {
        lastTime = performance.now();
        tick();
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        frameId = 0;
      } else {
        wakeRef.current?.();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    setModel();

    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(100, entry.contentRect.width);
      const h = Math.max(100, entry.contentRect.height);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderer.render(scene, camera);
    });
    ro.observe(container);

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      if (activeModel) disposeObject3D(activeModel);
      disposeObject3D(deskSlab);
      disposeObject3D(shadowPlane);
      scene.environment?.dispose();
      renderer.dispose();
    };
  }, []);

  useEffect(() => {
    rebuildModelRef.current?.();
  }, [objectId, owner, reducedMotion]);

  return (
    <div
      ref={mountRef}
      className={`w-full h-full ${className}`}
      aria-label={`3D turntable preview of ${objectId}`}
    />
  );
}
