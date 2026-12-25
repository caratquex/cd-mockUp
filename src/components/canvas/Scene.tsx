import { useEffect, useRef, useState, type DragEvent } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { ingestFiles } from '../../hooks/useClipboardPaste';
import { formatExportFilename, registerPngExporter } from '../../hooks/useExportPng';
import { useMockupStore, type CameraPresetId, type RoomLightingPreset } from '../../store/useMockupStore';
import { JewelCase } from './JewelCase';
import { disposeStudioEnvironmentCache, getStudioEnvironmentTexture } from './StudioHdri';

interface RoomRigConfig {
  backdropClass: string;
  envIntensity: number;
  ambientIntensity: number;
  ambientColor: string;
  keyIntensity: number;
  keyColor: string;
  rearIntensity: number;
  rearColor: string;
  shadowOpacityTight: number;
  shadowOpacityWide: number;
  shadowColor: string;
}

const ROOM_PRESETS: Record<RoomLightingPreset, RoomRigConfig> = {
  studio: {
    backdropClass: 'backdrop-studio',
    envIntensity: 0.92,
    ambientIntensity: 0.3,
    ambientColor: '#fbfcff',
    keyIntensity: 1.45,
    keyColor: '#fffdf9',
    rearIntensity: 1.25,
    rearColor: '#f6f8ff',
    shadowOpacityTight: 0.52,
    shadowOpacityWide: 0.28,
    shadowColor: '#07080b',
  },
  daylight: {
    backdropClass: 'backdrop-daylight',
    envIntensity: 1.0,
    ambientIntensity: 0.44,
    ambientColor: '#ffffff',
    keyIntensity: 1.55,
    keyColor: '#fffef9',
    rearIntensity: 1.38,
    rearColor: '#f5f8ff',
    shadowOpacityTight: 0.34,
    shadowOpacityWide: 0.18,
    shadowColor: '#1a1f28',
  },
  dark: {
    backdropClass: 'backdrop-dark',
    envIntensity: 0.72,
    ambientIntensity: 0.14,
    ambientColor: '#eef2fb',
    keyIntensity: 1.2,
    keyColor: '#fffcf7',
    rearIntensity: 0.85,
    rearColor: '#c9d8ff',
    shadowOpacityTight: 0.62,
    shadowOpacityWide: 0.36,
    shadowColor: '#040507',
  },
};

function LightingRig() {
  const { gl, scene } = useThree();
  const roomPreset = useMockupStore((s) => s.roomPreset);
  const lightBrightness = useMockupStore((s) => s.lightBrightness);
  const lightAngle = useMockupStore((s) => s.lightAngle);

  const cfg = ROOM_PRESETS[roomPreset];
  const angleRad = THREE.MathUtils.degToRad(lightAngle);

  // Bind cached genuine Float32 PMREM studio HDRI per room preset
  useEffect(() => {
    const envTex = getStudioEnvironmentTexture(gl, roomPreset);
    scene.environment = envTex;
    return () => {
      scene.environment = null;
    };
  }, [gl, scene, roomPreset]);

  useEffect(() => {
    return () => {
      disposeStudioEnvironmentCache();
    };
  }, []);

  // Dynamically modulate intensity, HDRI rotation & AgX exposure smoothly at 60 FPS
  useEffect(() => {
    scene.environmentIntensity = cfg.envIntensity * lightBrightness;
    scene.environmentRotation.set(0, angleRad, 0);
    gl.toneMappingExposure = 1.0 * lightBrightness;
  }, [gl, scene, cfg.envIntensity, lightBrightness, angleRad]);

  const keyX = Math.sin(angleRad + 0.65) * 4.5;
  const keyZ = Math.cos(angleRad + 0.65) * 4.5;
  const rearX = Math.sin(angleRad + Math.PI + 0.32) * 4.5;
  const rearZ = Math.cos(angleRad + Math.PI + 0.32) * 4.5;

  return (
    <>
      <ambientLight intensity={cfg.ambientIntensity * lightBrightness} color={cfg.ambientColor} />
      <directionalLight
        position={[keyX, 3.8, keyZ]}
        intensity={cfg.keyIntensity * lightBrightness}
        color={cfg.keyColor}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-near={0.5}
        shadow-camera-far={12}
        shadow-camera-left={-2.8}
        shadow-camera-right={2.8}
        shadow-camera-top={2.2}
        shadow-camera-bottom={-1.4}
        shadow-bias={-0.00018}
        shadow-normalBias={0.015}
        shadow-radius={4}
      />
      <directionalLight
        position={[rearX, 2.8, rearZ]}
        intensity={cfg.rearIntensity * lightBrightness}
        color={cfg.rearColor}
      />

      {/* Dual-layer studio grounding: tight contact line + soft ambient table shadow */}
      <ContactShadows
        position={[0, 0.001, 0]}
        opacity={cfg.shadowOpacityTight}
        scale={3.6}
        blur={1.0}
        far={0.35}
        resolution={512}
        color={cfg.shadowColor}
      />
      <ContactShadows
        position={[0, 0.0005, 0]}
        opacity={cfg.shadowOpacityWide}
        scale={5.2}
        blur={2.8}
        far={1.9}
        resolution={512}
        color={cfg.shadowColor}
      />
    </>
  );
}

interface PresetPose {
  pos: [number, number, number];
  target: [number, number, number];
}

// 28° telephoto studio macro lens distances for crisp compression & zero wide-angle distortion
const CAMERA_PRESETS: Record<CameraPresetId, PresetPose> = {
  // 1: Front Hero (centered)
  1: { pos: [0.0, 0.65, 3.38], target: [0.0, 0.625, 0.0] },
  // 2: 3/4 Iso (default centered)
  2: { pos: [-1.62, 1.12, 3.02], target: [0.0, 0.62, 0.0] },
  // 3: Spine + Obi closeup
  3: { pos: [-2.48, 0.72, 1.32], target: [-0.52, 0.625, 0.0] },
  // 4: Open Flatlay (lid + unfolded booklet + lifted disc)
  4: { pos: [-1.22, 1.36, 6.45], target: [-1.22, 0.625, 0.1] },
  // 5: Back + Spines (centered)
  5: { pos: [0.34, 0.72, -3.38], target: [0.0, 0.625, 0.0] },
  // R: Reset orbit
  reset: { pos: [-1.62, 1.12, 3.02], target: [0.0, 0.62, 0.0] },
};

function CameraController({
  controlsRef,
}: {
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
}) {
  const { camera } = useThree();
  const preset = useMockupStore((s) => s.cameraPreset);
  const autoRotate = useMockupStore((s) => s.autoRotate);
  const animatingRef = useRef(false);
  const targetPosRef = useRef(new THREE.Vector3(...CAMERA_PRESETS[2].pos));
  const targetLookRef = useRef(new THREE.Vector3(...CAMERA_PRESETS[2].target));

  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate && !animatingRef.current;
    }
  }, [autoRotate, controlsRef]);

  useEffect(() => {
    if (preset.nonce === 0) return;
    const pose = CAMERA_PRESETS[preset.id];
    targetPosRef.current.set(...pose.pos);
    targetLookRef.current.set(...pose.target);
    animatingRef.current = true;
    if (controlsRef.current) {
      controlsRef.current.autoRotate = false;
    }

    if (preset.id === 4) {
      const s = useMockupStore.getState();
      if (s.lidOpen < 0.85) s.setLidOpen(1);
    }
  }, [preset, controlsRef]);

  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    const onStart = () => {
      animatingRef.current = false;
      controls.autoRotate = useMockupStore.getState().autoRotate;
    };
    controls.addEventListener('start', onStart);
    return () => controls.removeEventListener('start', onStart);
  }, [controlsRef]);

  useFrame((_state, rawDelta) => {
    if (!animatingRef.current || !controlsRef.current) return;
    const delta = Math.min(rawDelta, 0.05);
    camera.position.lerp(targetPosRef.current, 1 - Math.exp(-7 * delta));
    controlsRef.current.target.lerp(targetLookRef.current, 1 - Math.exp(-7 * delta));
    controlsRef.current.update();

    if (
      camera.position.distanceTo(targetPosRef.current) < 0.004 &&
      controlsRef.current.target.distanceTo(targetLookRef.current) < 0.004
    ) {
      camera.position.copy(targetPosRef.current);
      controlsRef.current.target.copy(targetLookRef.current);
      controlsRef.current.autoRotate = useMockupStore.getState().autoRotate;
      controlsRef.current.update();
      animatingRef.current = false;
    }
  });

  return null;
}

function ExportBridge() {
  const { gl, scene, camera, size } = useThree();

  useEffect(() => {
    const doExport = async (scale: 2 | 4) => {
      const prevPixelRatio = gl.getPixelRatio();
      const prevSize = new THREE.Vector2();
      gl.getSize(prevSize);
      const prevBg = scene.background;
      const prevClearColor = new THREE.Color();
      gl.getClearColor(prevClearColor);
      const prevClearAlpha = gl.getClearAlpha();

      const viewW = Math.max(1, size.width);
      const viewH = Math.max(1, size.height);
      const aspect = viewW / viewH;
      const minW = scale === 4 ? 3840 : 2560;
      const maxDim = Math.min(gl.capabilities.maxTextureSize || 4096, 4096);

      let outW = Math.max(Math.round(viewW * scale), minW);
      let outH = Math.round(outW / aspect);
      if (outW > maxDim) {
        outW = maxDim;
        outH = Math.round(outW / aspect);
      }
      if (outH > maxDim) {
        outH = maxDim;
        outW = Math.round(outH * aspect);
      }

      const prevAspect = camera instanceof THREE.PerspectiveCamera ? camera.aspect : aspect;

      try {
        scene.background = null;
        gl.setClearColor(0x000000, 0);

        gl.setPixelRatio(1);
        gl.setSize(outW, outH, false);
        if (camera instanceof THREE.PerspectiveCamera) {
          camera.aspect = outW / outH;
          camera.updateProjectionMatrix();
        }
        gl.clear(true, true, true);
        gl.render(scene, camera);

        const blob = await new Promise<Blob | null>((resolve) =>
          gl.domElement.toBlob((b) => resolve(b), 'image/png')
        );
        if (!blob) throw new Error('PNG encoding failed');

        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = formatExportFilename();
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      } finally {
        scene.background = prevBg;
        gl.setClearColor(prevClearColor, prevClearAlpha);
        gl.setPixelRatio(prevPixelRatio);
        gl.setSize(prevSize.x, prevSize.y, false);
        if (camera instanceof THREE.PerspectiveCamera) {
          camera.aspect = prevAspect;
          camera.updateProjectionMatrix();
        }
        gl.render(scene, camera);
      }
    };

    registerPngExporter(doExport);
    return () => registerPngExporter(null);
  }, [gl, scene, camera, size]);

  return null;
}

export function Scene() {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const roomPreset = useMockupStore((s) => s.roomPreset);
  const autoRotate = useMockupStore((s) => s.autoRotate);
  const backdropClass = ROOM_PRESETS[roomPreset].backdropClass;

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!dragActive) setDragActive(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    if (e.currentTarget === e.target) {
      setDragActive(false);
    }
  };

  const handleDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const { hoveredSlot, activeSlot } = useMockupStore.getState();
    await ingestFiles(e.dataTransfer?.files, hoveredSlot ?? activeSlot, 'Dropped');
  };

  return (
    <div
      className={`${backdropClass} relative h-full w-full overflow-hidden transition-colors duration-300`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {dragActive && (
        <div className="pointer-events-none fixed inset-3 z-30 rounded-xl border border-white/40 bg-white/[0.02]" />
      )}

      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: CAMERA_PRESETS[2].pos, fov: 28, near: 0.02, far: 40 }}
        gl={{
          antialias: true,
          alpha: true,
          preserveDrawingBuffer: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.AgXToneMapping,
          toneMappingExposure: 1.0,
        }}
        onCreated={({ gl }) => {
          gl.setClearColor(0x000000, 0);
        }}
      >
        <LightingRig />

        <JewelCase />

        <OrbitControls
          ref={controlsRef}
          makeDefault
          target={CAMERA_PRESETS[2].target}
          autoRotate={autoRotate}
          autoRotateSpeed={0.6}
          enableDamping
          dampingFactor={0.08}
          minDistance={0.85}
          maxDistance={8.5}
          maxPolarAngle={Math.PI * 0.92}
        />

        <CameraController controlsRef={controlsRef} />
        <ExportBridge />
      </Canvas>
    </div>
  );
}
