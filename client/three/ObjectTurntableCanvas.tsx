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
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(120, container.clientWidth);
    const height = Math.max(120, container.clientHeight);
    renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 20);
    camera.position.set(0, 1.05, 2.1);
    camera.lookAt(0, 0.25, 0);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.2);
    keyLight.position.set(2.2, 3.6, 2.5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(512, 512);
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x2a241f, 0.9);
    scene.add(hemi);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.85);
    rimLight.position.set(-2.5, 1.5, -2.0);
    scene.add(rimLight);

    // Subtle pedestal disc & contact shadow
    const pedGeo = new THREE.CylinderGeometry(0.68, 0.74, 0.06, 36);
    const pedMat = new THREE.MeshStandardMaterial({
      color: 0x16243d,
      roughness: 0.45,
      metalness: 0.32,
    });
    const pedestal = new THREE.Mesh(pedGeo, pedMat);
    pedestal.position.y = -0.03;
    pedestal.receiveShadow = true;
    scene.add(pedestal);

    const shadowTex = createContactShadowTexture();
    const shadowPlane = new THREE.Mesh(
      new THREE.CircleGeometry(0.54, 24),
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
    };
    rebuildModelRef.current = setModel;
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

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      spinElapsed += dt;

      if (!propsRef.current.reducedMotion) {
        turntablePivot.rotation.y += dt * 0.72;
        if (popProgress < 1) {
          popProgress = Math.min(1, popProgress + dt / 0.34);
          // Overshoot spring curve
          const c1 = 1.70158;
          const c3 = c1 + 1;
          const t1 = popProgress - 1;
          const spring = 1 + c3 * t1 * t1 * t1 + c1 * t1 * t1;
          const s = 0.45 + (1.25 - 0.45) * spring;
          activeModel?.scale.setScalar(Math.max(0.2, s));
        } else if (activeModel) {
          activeModel.scale.setScalar(1.25);
        }
        turntablePivot.position.y = Math.sin(spinElapsed * 2.4) * 0.032;
      } else {
        turntablePivot.rotation.y = 0.5;
        turntablePivot.position.y = 0;
        activeModel?.scale.setScalar(1.25);
      }

      renderer.render(scene, camera);
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      if (activeModel) disposeObject3D(activeModel);
      disposeObject3D(pedestal);
      disposeObject3D(shadowPlane);
      scene.environment?.dispose();
      renderer.dispose();
    };
  }, []);

  useEffect(() => {
    rebuildModelRef.current?.();
  }, [objectId, owner]);

  return (
    <div
      ref={mountRef}
      className={`w-full h-full ${className}`}
      aria-label={`3D turntable preview of ${objectId}`}
    />
  );
}
