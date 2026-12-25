import fs from 'node:fs';
import path from 'node:path';

const glbPath = path.resolve('public/models/jewel-case.glb');
const buf = fs.readFileSync(glbPath);

const magic = buf.toString('ascii', 0, 4);
if (magic !== 'glTF') throw new Error(`Invalid GLB magic: ${magic}`);
const version = buf.readUInt32LE(4);
const jsonLen = buf.readUInt32LE(12);
const jsonType = buf.readUInt32LE(16);
if (jsonType !== 0x4e4f534a) throw new Error('Expected JSON chunk first');
const gltf = JSON.parse(buf.toString('utf8', 20, 20 + jsonLen));

const requiredNodes = [
  'case_root',
  'base_case_pane',
  'base_case_frame',
  'back_inlay',
  'tray_insert',
  'cd_tray',
  'disc_group',
  'cd_disc_hub_clear',
  'cd_disc_clamp_ring',
  'cd_disc_stack_ring',
  'cd_disc_label',
  'cd_disc_underside',
  'lid_pivot',
  'front_lid_pane',
  'front_lid_frame',
  'booklet_slide_group',
  'booklet_fold_pivot',
  'booklet_edges',
  'front_cover',
  'front_inside',
  'booklet_inner_left',
  'booklet_inner_right',
  'obi_group',
  'obi_15_105_15',
  'obi_15_105_15_inner',
  'obi_15_105_30',
  'obi_15_105_30_inner',
  'obi_30_105_30',
  'obi_30_105_30_inner',
];

const nodeNames = new Set((gltf.nodes || []).map((n) => n.name));
const missing = requiredNodes.filter((n) => !nodeNames.has(n));
if (missing.length) {
  throw new Error(`Missing required nodes: ${missing.join(', ')}`);
}

const printMeshes = [
  'front_cover',
  'front_inside',
  'booklet_inner_left',
  'booklet_inner_right',
  'back_inlay',
  'tray_insert',
  'cd_disc_label',
  'obi_15_105_15',
  'obi_15_105_30',
  'obi_30_105_30',
];

let totalTris = 0;
let minX = Infinity, minY = Infinity, minZ = Infinity;
let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

for (const node of gltf.nodes || []) {
  if (node.mesh === undefined) continue;
  const mesh = gltf.meshes[node.mesh];
  let meshTris = 0;
  for (const prim of mesh.primitives) {
    const posAcc = gltf.accessors[prim.attributes.POSITION];
    if (posAcc.min && posAcc.max && node.name === 'base_case_frame') {
      minX = Math.min(minX, posAcc.min[0]);
      minY = Math.min(minY, posAcc.min[1]);
      minZ = Math.min(minZ, posAcc.min[2]);
      maxX = Math.max(maxX, posAcc.max[0]);
      maxY = Math.max(maxY, posAcc.max[1]);
      maxZ = Math.max(maxZ, posAcc.max[2]);
    }
    const idxAcc = gltf.accessors[prim.indices];
    const tris = idxAcc ? idxAcc.count / 3 : posAcc.count / 3;
    meshTris += tris;
    totalTris += tris;

    if (printMeshes.includes(node.name)) {
      if (prim.attributes.TEXCOORD_0 === undefined) {
        throw new Error(`Print mesh ${node.name} missing TEXCOORD_0`);
      }
      if (prim.attributes.NORMAL === undefined) {
        throw new Error(`Print mesh ${node.name} missing NORMAL`);
      }
    }
  }
  if (meshTris <= 0) throw new Error(`Mesh ${node.name} has 0 tris`);
  console.log(`  ok  ${node.name.padEnd(22)} tris=${Math.round(meshTris)}`);
}

const w = maxX - minX;
const h = maxY - minY;
const d = maxZ - minZ;
console.log(`\nGLB v${version} | ${(buf.length / 1024).toFixed(1)} KB | Total tris: ${Math.round(totalTris)}`);
console.log(`base_case_frame bounds: ${w.toFixed(4)} x ${h.toFixed(4)} x ${d.toFixed(4)} (minY=${minY.toFixed(4)})`);
if (Math.abs(w - 1.42) > 0.02 || Math.abs(h - 1.25) > 0.02 || Math.abs(minY) > 0.01) {
  throw new Error(`base_case_frame bounds out of tolerance: ${w} x ${h}, minY=${minY}`);
}
console.log('GLB verification PASSED.');
