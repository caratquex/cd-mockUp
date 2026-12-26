import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { OBI_VARIANTS, type ActiveObiVariant, type SlotId } from '../../config/slots';
import { useMockupStore } from '../../store/useMockupStore';
import {
  PAPER_STOCK_PRESETS,
  buildDiscTextureBundle,
  buildPaperTextureBundle,
  createDiscStaticMaterials,
  createPolystyreneFrameMaterial,
  createPolystyrenePaneMaterial,
  createTrayMaterial,
  getProceduralBaseAssets,
  type DisposableTextureBundle,
} from './Materials';

const GLB_URL = '/models/jewel-case.glb';
const PULSE_DURATION_MS = 320;
const PAPER_SLOTS: SlotId[] = [
  'front_cover',
  'front_inside',
  'booklet_inner',
  'back_inlay',
  'tray_insert',
  'obi_strip',
];

const MESH_TO_SLOT: Record<string, SlotId> = {
  front_cover: 'front_cover',
  front_inside: 'front_inside',
  booklet_inner_left: 'booklet_inner',
  booklet_inner_right: 'booklet_inner',
  back_inlay: 'back_inlay',
  tray_insert: 'tray_insert',
  cd_disc_label: 'cd_disc',
  obi_15_105_15: 'obi_strip',
  obi_15_105_30: 'obi_strip',
  obi_30_105_30: 'obi_strip',
};

const TRANSPARENT_PASS_THROUGH = new Set([
  'front_lid_pane',
  'front_lid_frame',
  'base_case_pane',
  'base_case_frame',
  'cd_tray',
  'cd_disc_hub_clear',
  'cd_disc_clamp_ring',
  'cd_disc_stack_ring',
  'cd_disc_underside',
  'booklet_edges',
  'obi_15_105_15_inner',
  'obi_15_105_30_inner',
  'obi_30_105_30_inner',
]);

export function JewelCase() {
  const { gl } = useThree();
  const gltf = useGLTF(GLB_URL);
  const maxAnisotropy = useMemo(() => gl.capabilities.getMaxAnisotropy(), [gl]);

  const lidOpen = useMockupStore((s) => s.lidOpen);
  const discLift = useMockupStore((s) => s.discLift);
  const bookletSlide = useMockupStore((s) => s.bookletSlide);
  const paperStock = useMockupStore((s) => s.paperStock);
  const discInk = useMockupStore((s) => s.discInk);
  const trayColor = useMockupStore((s) => s.trayColor);
  const obiVariant = useMockupStore((s) => s.obiVariant);
  const slots = useMockupStore((s) => s.slots);

  const baseAssets = useMemo(() => getProceduralBaseAssets(maxAnisotropy), [maxAnisotropy]);

  const mats = useMemo(() => {
    const polyPane = createPolystyrenePaneMaterial(baseAssets);
    const polyFrame = createPolystyreneFrameMaterial(baseAssets);
    const discStatic = createDiscStaticMaterials(baseAssets);
    const obiInner = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#eae8e2'),
      roughness: 0.88,
      metalness: 0.0,
      bumpMap: baseAssets.paperBumpMap,
      bumpScale: 0.0018,
    });
    const paperEdge = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#eceae4'),
      roughness: 0.9,
      metalness: 0.0,
    });
    const paperMats = {} as Record<SlotId, THREE.MeshPhysicalMaterial>;
    for (const id of PAPER_SLOTS) {
      paperMats[id] = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#f2f1ec'),
        roughness: PAPER_STOCK_PRESETS.silk.roughness,
        metalness: 0.0,
        bumpMap: baseAssets.paperBumpMap,
        bumpScale: PAPER_STOCK_PRESETS.silk.bumpScale,
        clearcoat: PAPER_STOCK_PRESETS.silk.clearcoat,
        clearcoatRoughness: PAPER_STOCK_PRESETS.silk.clearcoatRoughness,
        specularIntensity: PAPER_STOCK_PRESETS.silk.specularIntensity,
        envMapIntensity: PAPER_STOCK_PRESETS.silk.envMapIntensity,
        emissive: new THREE.Color('#dbe8ff'),
        emissiveIntensity: 0,
      });
    }
    const discLabel = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#f0f0ec'),
      metalness: 0.04,
      roughness: 0.3,
      clearcoat: 0.14,
      clearcoatRoughness: 0.22,
      anisotropyMap: baseAssets.discAnisotropyMap,
      anisotropy: 0,
      iridescence: 0,
      iridescenceIOR: 1.35,
      iridescenceThicknessRange: [180, 520],
      emissive: new THREE.Color('#dbe8ff'),
      emissiveIntensity: 0,
    });

    return {
      polyPane,
      polyFrame,
      discHub: discStatic.hubClear,
      discClamp: discStatic.clampRing,
      discUnderside: discStatic.underside,
      discLabel,
      obiInner,
      paperEdge,
      paperMats,
    };
  }, [baseAssets]);

  const trayMat = useMemo(() => createTrayMaterial(trayColor, baseAssets), [trayColor, baseAssets]);

  useEffect(() => {
    return () => {
      trayMat.dispose();
    };
  }, [trayMat]);

  const nodesRef = useRef<{
    lidPivot: THREE.Object3D | null;
    discGroup: THREE.Object3D | null;
    bookletSlideGroup: THREE.Object3D | null;
    bookletFoldPivot: THREE.Object3D | null;
    obiGroup: THREE.Object3D | null;
    obiMeshes: Record<ActiveObiVariant, [THREE.Object3D | null, THREE.Object3D | null]>;
  }>({
    lidPivot: null,
    discGroup: null,
    bookletSlideGroup: null,
    bookletFoldPivot: null,
    obiGroup: null,
    obiMeshes: {
      '15_105_15': [null, null],
      '15_105_30': [null, null],
      '30_105_30': [null, null],
    },
  });

  useEffect(() => {
    const root = gltf.scene;
    const refs = nodesRef.current;

    refs.lidPivot = root.getObjectByName('lid_pivot') ?? null;
    refs.discGroup = root.getObjectByName('disc_group') ?? null;
    refs.bookletSlideGroup = root.getObjectByName('booklet_slide_group') ?? null;
    refs.bookletFoldPivot = root.getObjectByName('booklet_fold_pivot') ?? null;
    refs.obiGroup = root.getObjectByName('obi_group') ?? null;

    for (const key of Object.keys(OBI_VARIANTS) as ActiveObiVariant[]) {
      const spec = OBI_VARIANTS[key];
      refs.obiMeshes[key] = [
        root.getObjectByName(spec.meshName) ?? null,
        root.getObjectByName(spec.innerMeshName) ?? null,
      ];
    }

    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const name = obj.name;

      if (obj.userData.__origRaycast === undefined) {
        obj.userData.__origRaycast = obj.raycast;
      }

      if (TRANSPARENT_PASS_THROUGH.has(name)) {
        obj.raycast = () => {};
      } else if (MESH_TO_SLOT[name]) {
        obj.userData.slotId = MESH_TO_SLOT[name];
        obj.raycast = obj.userData.__origRaycast;
      }

      if (name === 'base_case_pane' || name === 'front_lid_pane') {
        obj.material = mats.polyPane;
        obj.renderOrder = 5;
      } else if (name === 'base_case_frame' || name === 'front_lid_frame') {
        obj.material = mats.polyFrame;
        obj.renderOrder = 4;
      } else if (name === 'cd_tray') {
        obj.material = trayMat;
        obj.renderOrder = trayColor === 'clear' ? 2 : 0;
      } else if (name === 'cd_disc_hub_clear') {
        obj.material = mats.discHub;
        obj.renderOrder = 3;
      } else if (name === 'cd_disc_clamp_ring' || name === 'cd_disc_stack_ring') {
        obj.material = mats.discClamp;
      } else if (name === 'cd_disc_underside') {
        obj.material = mats.discUnderside;
      } else if (name === 'cd_disc_label') {
        obj.material = mats.discLabel;
      } else if (name === 'booklet_edges') {
        obj.material = mats.paperEdge;
      } else if (name.endsWith('_inner') && name.startsWith('obi_')) {
        obj.material = mats.obiInner;
      } else if (MESH_TO_SLOT[name] && PAPER_SLOTS.includes(MESH_TO_SLOT[name])) {
        obj.material = mats.paperMats[MESH_TO_SLOT[name]];
      }

      obj.castShadow =
        name === 'front_lid_frame' ||
        name === 'base_case_frame' ||
        name === 'cd_tray' ||
        name === 'cd_disc_label' ||
        name === 'cd_disc_underside' ||
        name.startsWith('obi_');
      obj.receiveShadow = !name.endsWith('_pane');
    });
  }, [gltf.scene, mats, trayMat, trayColor]);

  useEffect(() => {
    const refs = nodesRef.current;
    for (const key of Object.keys(OBI_VARIANTS) as ActiveObiVariant[]) {
      const visible = obiVariant === key;
      const [outer, inner] = refs.obiMeshes[key];
      if (outer) outer.visible = visible;
      if (inner) inner.visible = visible;
    }
  }, [obiVariant, gltf.scene]);

  useEffect(() => {
    const preset = PAPER_STOCK_PRESETS[paperStock];
    for (const id of PAPER_SLOTS) {
      const m = mats.paperMats[id];
      m.roughness = preset.roughness;
      m.clearcoat = preset.clearcoat;
      m.clearcoatRoughness = preset.clearcoatRoughness;
      m.bumpScale = preset.bumpScale;
      m.specularIntensity = preset.specularIntensity;
      m.envMapIntensity = preset.envMapIntensity;
      m.needsUpdate = true;
    }
  }, [paperStock, mats]);

  const bundleRef = useRef<Partial<Record<SlotId, DisposableTextureBundle>>>({});
  const reqIdRef = useRef<Partial<Record<SlotId, number>>>({});
  const bookletProgressRef = useRef(bookletSlide);

  const frontRev = slots.front_cover.revision;
  const insideRev = slots.front_inside.revision;
  const bookletRev = slots.booklet_inner.revision;
  const backRev = slots.back_inlay.revision;
  const trayRev = slots.tray_insert.revision;
  const obiRev = slots.obi_strip.revision;
  const discRev = slots.cd_disc.revision;

  useEffect(() => {
    let alive = true;
    void [frontRev, insideRev, bookletRev, backRev, trayRev, obiRev, discRev];

    for (const slotId of PAPER_SLOTS) {
      const data = slots[slotId];
      const nextReq = (reqIdRef.current[slotId] ?? 0) + 1;
      reqIdRef.current[slotId] = nextReq;

      const mat = mats.paperMats[slotId];
      if (!data.blob || !data.visible) {
        const old = bundleRef.current[slotId];
        if (old) {
          old.dispose();
          delete bundleRef.current[slotId];
        }
        mat.map = null;
        mat.roughnessMap = null;
        mat.color.set('#eeede8');
        mat.needsUpdate = true;
        continue;
      }

      void buildPaperTextureBundle(slotId, data, obiVariant, baseAssets, maxAnisotropy).then(
        (bundle) => {
          if (!alive || reqIdRef.current[slotId] !== nextReq) {
            bundle.dispose();
            return;
          }
          const prev = bundleRef.current[slotId];
          bundleRef.current[slotId] = bundle;
          mat.map = bundle.colorMap;
          mat.roughnessMap = bundle.roughnessMap;
          mat.color.set('#ffffff');
          mat.needsUpdate = true;
          if (prev) prev.dispose();
        }
      );
    }

    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frontRev, insideRev, bookletRev, backRev, trayRev, obiRev, obiVariant, baseAssets, maxAnisotropy, mats]);

  useEffect(() => {
    let alive = true;
    const data = slots.cd_disc;
    const nextReq = (reqIdRef.current.cd_disc ?? 0) + 1;
    reqIdRef.current.cd_disc = nextReq;
    const mat = mats.discLabel;

    if (!data.blob || !data.visible) {
      const old = bundleRef.current.cd_disc;
      if (old) {
        old.dispose();
        delete bundleRef.current.cd_disc;
      }
      mat.map = null;
      mat.metalnessMap = null;
      mat.roughnessMap = null;
      if (discInk === 'metallic') {
        mat.color.set('#dde3ea');
        mat.metalness = 0.94;
        mat.roughness = 0.16;
        mat.anisotropy = 0.88;
        mat.iridescence = 0.38;
      } else {
        mat.color.set('#f0f0ec');
        mat.metalness = 0.04;
        mat.roughness = 0.3;
        mat.anisotropy = 0;
        mat.iridescence = 0;
      }
      mat.needsUpdate = true;
      return;
    }

    void buildDiscTextureBundle(data, discInk, maxAnisotropy).then((bundle) => {
      if (!alive || reqIdRef.current.cd_disc !== nextReq) {
        bundle.dispose();
        return;
      }
      const prev = bundleRef.current.cd_disc;
      bundleRef.current.cd_disc = bundle;
      mat.map = bundle.colorMap;
      if (discInk === 'metallic') {
        mat.metalnessMap = bundle.metalnessMap;
        mat.roughnessMap = bundle.roughnessMap;
        mat.metalness = 1.0;
        mat.roughness = 1.0;
        mat.anisotropy = 0.85;
        mat.iridescence = 0.35;
        mat.color.set('#f8fafc');
      } else {
        mat.metalnessMap = null;
        mat.roughnessMap = null;
        mat.metalness = 0.04;
        mat.roughness = 0.3;
        mat.anisotropy = 0;
        mat.iridescence = 0;
        mat.color.set('#ffffff');
      }
      mat.needsUpdate = true;
      if (prev) prev.dispose();
    });

    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [discRev, discInk, maxAnisotropy, mats]);

  useEffect(() => {
    const bundles = bundleRef.current;
    return () => {
      for (const key of Object.keys(bundles) as SlotId[]) {
        bundles[key]?.dispose();
        delete bundles[key];
      }
      mats.polyPane.dispose();
      mats.polyFrame.dispose();
      mats.discHub.dispose();
      mats.discClamp.dispose();
      mats.discUnderside.dispose();
      mats.discLabel.dispose();
      mats.obiInner.dispose();
      mats.paperEdge.dispose();
      for (const id of PAPER_SLOTS) {
        mats.paperMats[id].dispose();
      }
    };
  }, [mats]);

  useFrame((_state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const refs = nodesRef.current;

    bookletProgressRef.current = THREE.MathUtils.damp(
      bookletProgressRef.current,
      bookletSlide,
      7,
      delta
    );
    const bT = bookletProgressRef.current;

    const lidReq = THREE.MathUtils.smoothstep(Math.max(bookletSlide, bT), 0.0, 0.25);
    const effectiveLid = Math.max(lidOpen, lidReq);

    if (refs.lidPivot) {
      const targetRot = -THREE.MathUtils.degToRad(effectiveLid * 160);
      refs.lidPivot.rotation.y = THREE.MathUtils.damp(refs.lidPivot.rotation.y, targetRot, 12, delta);
    }

    if (refs.obiGroup) {
      const clearT = THREE.MathUtils.smoothstep(effectiveLid, 0.01, 0.14);
      const targetX = -clearT * 0.35;
      refs.obiGroup.position.x = THREE.MathUtils.damp(refs.obiGroup.position.x, targetX, 11, delta);
      refs.obiGroup.position.z = 0;
      refs.obiGroup.visible = obiVariant !== 'off' && effectiveLid < 0.08;
    }

    if (refs.discGroup) {
      const targetZ = -0.008 + discLift * 0.44;
      const targetRotY = -discLift * THREE.MathUtils.degToRad(14);
      const targetRotX = -discLift * THREE.MathUtils.degToRad(7);
      refs.discGroup.position.z = THREE.MathUtils.damp(refs.discGroup.position.z, targetZ, 8, delta);
      refs.discGroup.rotation.y = THREE.MathUtils.damp(refs.discGroup.rotation.y, targetRotY, 8, delta);
      refs.discGroup.rotation.x = THREE.MathUtils.damp(refs.discGroup.rotation.x, targetRotX, 8, delta);
    }

    // Strictly collision-free 3-stage parametric booklet trajectory
    if (refs.bookletSlideGroup && refs.bookletFoldPivot) {
      const liftT = THREE.MathUtils.smoothstep(bT, 0.0, 0.35);
      const rotT = THREE.MathUtils.smoothstep(bT, 0.35, 0.7);
      const foldT = THREE.MathUtils.smoothstep(bT, 0.7, 1.0);

      refs.bookletSlideGroup.position.x = 0.727 + liftT * 0.333;
      refs.bookletSlideGroup.position.z = 0.0095 - liftT * 0.7495 + foldT * 0.36;
      refs.bookletSlideGroup.rotation.y = rotT * THREE.MathUtils.degToRad(160);
      refs.bookletFoldPivot.rotation.y = -foldT * THREE.MathUtils.degToRad(168);
    }

    const pulse = useMockupStore.getState().selectionPulse;
    const elapsed = pulse ? performance.now() - pulse.at : PULSE_DURATION_MS + 1;
    const intensity =
      pulse && elapsed < PULSE_DURATION_MS
        ? 0.22 * Math.pow(1 - elapsed / PULSE_DURATION_MS, 2)
        : 0;

    for (const id of PAPER_SLOTS) {
      mats.paperMats[id].emissiveIntensity = pulse?.slot === id ? intensity : 0;
    }
    mats.discLabel.emissiveIntensity = pulse?.slot === 'cd_disc' ? intensity : 0;
  });

  const handlePointerOver = (e: ThreeEvent<PointerEvent>) => {
    const slotId = e.object.userData.slotId as SlotId | undefined;
    if (!slotId) return;
    e.stopPropagation();
    useMockupStore.getState().setHoveredSlot(slotId);
    document.body.style.cursor = 'pointer';
  };

  const handlePointerOut = (e: ThreeEvent<PointerEvent>) => {
    const slotId = e.object.userData.slotId as SlotId | undefined;
    if (!slotId) return;
    if (useMockupStore.getState().hoveredSlot === slotId) {
      useMockupStore.getState().setHoveredSlot(null);
      document.body.style.cursor = 'default';
    }
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    const slotId = e.object.userData.slotId as SlotId | undefined;
    if (!slotId) return;
    e.stopPropagation();
    useMockupStore.getState().selectSlot(slotId, true);
  };

  return (
    <primitive
      object={gltf.scene}
      onPointerOver={handlePointerOver}
      onPointerOut={handlePointerOut}
      onClick={handleClick}
    />
  );
}

useGLTF.preload(GLB_URL);
