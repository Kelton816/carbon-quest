import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { EmissionSourceDefinition, SceneId, ZoneDefinition } from '../../types';
import { useGame } from '../../contexts/GameContext';

interface Props {
  sceneId: SceneId;
  zones: ZoneDefinition[];
  sources: EmissionSourceDefinition[];
  selectedZoneId: string;
  onSelectZone: (zoneId: string) => void;
  onOpenCommute: () => void;
  focusZone?: boolean;
}

interface HoverInfo {
  source?: EmissionSourceDefinition;
  zone?: ZoneDefinition;
  x: number;
  y: number;
}

const box = (w: number, h: number, d: number, color: THREE.ColorRepresentation | THREE.Material, roughness = 0.72, metalness = 0.04) =>
  new THREE.Mesh(new THREE.BoxGeometry(w, h, d), color instanceof THREE.Material ? color : new THREE.MeshStandardMaterial({ color, roughness, metalness }));

const cylinder = (radiusTop: number, radiusBottom: number, height: number, color: THREE.ColorRepresentation | THREE.Material, segments = 18) =>
  new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments), color instanceof THREE.Material ? color : new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.28 }));

function addBuildingDetails(group: THREE.Group, src: EmissionSourceDefinition, sceneId: SceneId, sx: number, sy: number, sz: number, wall: THREE.Material) {
  const office = src.zoneId.includes('office') || src.zoneId.includes('admin');
  const school = sceneId === 'school';
  const id = src.zoneId;
  const glass = new THREE.MeshStandardMaterial({ color: school ? 0x8dc9d4 : 0x9fc8ce, roughness: 0.22, metalness: 0.22, emissive: 0x16343a, emissiveIntensity: 0.08 });
  const trim = new THREE.MeshStandardMaterial({ color: school ? 0xe9dfca : 0xd9ded8, roughness: 0.7 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x38494a, roughness: 0.58 });
  const add = (mesh: THREE.Mesh, x: number, y: number, z: number) => { mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh); return mesh; };

  // Main mass, raised foundation, roof and readable facade rhythm.
  add(box(sx + 0.48, 0.22, sz + 0.42, 0x8b9690), 0, 0.12, 0);
  add(box(sx, sy, sz, wall), 0, sy / 2 + 0.22, 0);
  const roofColor = school ? 0x607d78 : 0x53666a;
  add(box(sx + 0.28, school ? 0.3 : 0.2, sz + 0.3, roofColor), 0, sy + 0.38, 0);

  if (school) {
    const floors = Math.max(2, Math.min(4, Math.round(sy / 1.25)));
    const columns = Math.max(3, Math.floor(sx / 1.1));
    for (let floor = 0; floor < floors; floor++) {
      for (let col = 0; col < columns; col++) {
        const x = -sx / 2 + (col + 0.5) * sx / columns;
        const y = 0.58 + floor * (sy / floors) + sy / floors * 0.25;
        add(box(sx / columns * 0.48, 0.42, 0.06, glass), x, y, sz / 2 + 0.04);
      }
    }
    add(box(sx * 0.48, 0.22, 0.75, trim), 0, 0.38, sz / 2 + 0.36);
    add(box(sx * 0.3, 0.75, 0.12, dark), 0, 0.73, sz / 2 + 0.09);
    // Library has a broad glazed reading hall; dormitory has balcony bands.
    if (id.includes('library')) add(box(sx * 0.92, sy * 0.22, 0.08, 0x67a9b5), 0, sy * 0.76, sz / 2 + 0.07);
    if (id.includes('dormitory')) for (let f = 1; f < floors; f++) add(box(sx + 0.12, 0.09, 0.4, trim), 0, f * (sy / floors) + 0.34, sz / 2 + 0.2);
    if (id.includes('cafeteria')) add(box(sx * 0.7, 0.18, 0.34, 0xd9914e), 0, sy * 0.72, sz / 2 + 0.2);
  } else if (office) {
    for (let floor = 0; floor < 3; floor++) {
      add(box(sx + 0.06, 0.12, sz + 0.06, trim), 0, 0.58 + floor * (sy / 3), 0);
      for (let col = 0; col < Math.max(3, Math.floor(sx / 1.15)); col++) {
        const x = -sx / 2 + (col + 0.5) * sx / Math.max(3, Math.floor(sx / 1.15));
        add(box(0.54, 0.55, 0.055, glass), x, 0.82 + floor * (sy / 3), sz / 2 + 0.04);
      }
    }
    add(box(sx * 0.3, 0.85, 0.12, dark), 0, 0.64, sz / 2 + 0.08);
  } else {
    // Factory hall / warehouse: high clerestory windows, ribbed metal roof,
    // wide loading doors and a small dock on the service facade.
    const doorCount = id.includes('warehouse') ? 2 : 3;
    for (let door = 0; door < doorCount; door++) {
      const x = -sx / 2 + (door + 0.5) * sx / doorCount;
      add(box(sx / doorCount * 0.56, sy * 0.48, 0.09, 0x526369), x, sy * 0.3 + 0.22, sz / 2 + 0.08);
      for (let rib = 0; rib < 5; rib++) add(box(sx / doorCount * 0.5, 0.025, 0.035, 0x87969a), x, sy * 0.11 + rib * sy * 0.09 + 0.22, sz / 2 + 0.14);
    }
    for (let col = 0; col < Math.max(4, Math.floor(sx / 1.2)); col++) {
      const x = -sx / 2 + (col + 0.5) * sx / Math.max(4, Math.floor(sx / 1.2));
      add(box(0.65, 0.3, 0.06, glass), x, sy * 0.82 + 0.22, sz / 2 + 0.05);
      add(box(0.045, sy * 0.85, sz + 0.08, 0x6c7c7c), x - 0.46, sy * 0.5 + 0.22, 0);
    }
    for (let rib = -2; rib <= 2; rib++) add(box(0.055, 0.09, sz + 0.2, 0x819092), rib * sx / 5, sy + 0.52, 0);
    if (id.includes('warehouse')) add(box(sx * 0.92, 0.32, 1.05, 0xb5b8ad), 0, 0.3, sz / 2 + 0.72);
  }
}

function buildEquipment(src: EmissionSourceDefinition, sceneId: SceneId, sx: number, sy: number, sz: number): THREE.Group {
  const group = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: src.color ?? '#73817d', roughness: 0.43, metalness: 0.32 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x35454a, roughness: 0.55, metalness: 0.2 });
  const stainless = new THREE.MeshStandardMaterial({ color: 0xb8c4c1, roughness: 0.32, metalness: 0.62 });
  const accent = new THREE.MeshStandardMaterial({ color: sceneId === 'factory' ? 0xe28a38 : 0x3a8fa0, roughness: 0.45, metalness: 0.18 });
  const add = (mesh: THREE.Mesh, x: number, y: number, z: number) => { mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh); return mesh; };

  if (src.modelType === 'building') {
    addBuildingDetails(group, src, sceneId, sx, sy, sz, paint);
  } else if (src.modelType === 'boiler') {
    add(box(sx * 0.9, 0.22, sz * 0.9, 0x536369), 0, 0.11, 0);
    const vessel = cylinder(sx * 0.38, sx * 0.38, sy * 0.72, paint, 24); vessel.scale.z = 0.88; add(vessel, 0, sy * 0.47, 0);
    add(cylinder(sx * 0.29, sx * 0.29, 0.14, stainless, 24), 0, sy * 0.84, 0);
    add(box(sx * 0.3, sy * 0.24, 0.18, accent), 0, sy * 0.25, sz * 0.43);
    add(cylinder(0.2, 0.24, sy * 0.9, dark, 16), sx * 0.29, sy * 0.94, -sz * 0.27);
    add(cylinder(0.07, 0.07, sx * 0.7, stainless, 12), -sx * 0.37, sy * 0.51, 0).rotation.z = Math.PI / 2;
    add(cylinder(0.05, 0.05, sz * 0.64, stainless, 12), 0, sy * 0.2, sz * 0.15).rotation.x = Math.PI / 2;
    add(cylinder(0.11, 0.11, 0.08, 0xd8d5c5, 16), sx * 0.37, sy * 0.7, sz * 0.22);
  } else if (src.modelType === 'generator') {
    add(box(sx * 0.98, 0.18, sz * 0.96, dark), 0, 0.09, 0);
    add(box(sx * 0.88, sy * 0.72, sz * 0.82, paint), 0, sy * 0.48, 0);
    for (let i = 0; i < 7; i++) add(box(0.075, sy * 0.42, 0.06, 0x26383d), -sx * 0.34 + i * sx * 0.11, sy * 0.49, sz * 0.43);
    add(box(sx * 0.24, sy * 0.23, 0.12, accent), sx * 0.18, sy * 0.53, sz * 0.45);
    add(cylinder(0.15, 0.18, sy * 0.42, stainless, 14), -sx * 0.32, sy * 1.03, -sz * 0.28);
  } else if (src.modelType === 'chiller') {
    add(box(sx * 0.95, 0.18, sz * 0.92, dark), 0, 0.09, 0);
    add(box(sx * 0.92, sy * 0.62, sz * 0.9, paint), 0, sy * 0.48, 0);
    const fans = sx < 2.2 ? 1 : 2;
    for (let i = 0; i < fans; i++) {
      const x = fans === 1 ? 0 : -sx * 0.23 + i * sx * 0.46;
      add(cylinder(sx * 0.19, sx * 0.19, 0.11, dark, 24), x, sy * 0.81, 0);
      const rotor = new THREE.Group(); rotor.position.set(x, sy * 0.88, 0); group.add(rotor);
      for (let blade = 0; blade < 4; blade++) {
        const fin = box(sx * 0.19, 0.035, 0.065, stainless); fin.position.y = sy * 0.06; fin.rotation.y = blade * Math.PI / 2; rotor.add(fin);
      }
      add(cylinder(0.055, 0.055, 0.12, accent, 12), x, sy * 0.9, 0);
    }
    for (let i = 0; i < 6; i++) add(box(sx * 0.7, 0.035, 0.035, stainless), 0, sy * 0.26 + i * 0.11, sz * 0.47);
    add(cylinder(0.07, 0.07, sz * 0.6, 0x4c9aa0, 12), sx * 0.35, sy * 0.35, sz * 0.45).rotation.x = Math.PI / 2;
    add(cylinder(0.07, 0.07, sx * 0.7, 0x4c9aa0, 12), 0, sy * 0.2, sz * 0.1).rotation.z = Math.PI / 2;
  } else if (src.modelType === 'forklift') {
    const wheel = (x: number, z: number) => { const w = cylinder(0.32, 0.32, 0.2, 0x202a2b, 16); w.rotation.z = Math.PI / 2; add(w, x, 0.37, z); };
    add(box(sx * 0.7, sy * 0.34, sz * 0.52, accent), -sx * 0.1, sy * 0.42, 0);
    add(box(sx * 0.36, sy * 0.54, sz * 0.48, paint), sx * 0.12, sy * 0.76, -sz * 0.05);
    add(box(sx * 0.31, 0.08, sz * 0.56, dark), sx * 0.13, sy * 1.08, 0);
    for (const x of [-sx * 0.25, sx * 0.25]) wheel(x, -sz * 0.34);
    for (const x of [-sx * 0.25, sx * 0.25]) wheel(x, sz * 0.34);
    add(box(0.09, sy * 0.92, 0.09, dark), sx * 0.48, sy * 0.53, 0);
    add(box(0.08, sy * 0.12, sz * 0.62, dark), sx * 0.48, sy * 0.98, 0);
    for (const z of [-sz * 0.24, sz * 0.24]) add(box(sx * 0.52, 0.09, 0.12, stainless), sx * 0.62, 0.13, z);
  } else if (src.modelType === 'vehicle') {
    add(box(sx * 0.82, sy * 0.36, sz * 0.68, paint), 0, sy * 0.43, 0);
    add(box(sx * 0.43, sy * 0.3, sz * 0.61, new THREE.MeshStandardMaterial({ color: 0xa5c6ca, roughness: 0.2, metalness: 0.15 })), -sx * 0.05, sy * 0.75, 0);
    add(box(sx * 0.22, sy * 0.26, sz * 0.66, paint), sx * 0.3, sy * 0.69, 0);
    for (const x of [-sx * 0.28, sx * 0.28]) for (const z of [-sz * 0.34, sz * 0.34]) {
      const w = cylinder(0.24, 0.24, 0.14, 0x252c2d, 16); w.rotation.z = Math.PI / 2; add(w, x, 0.3, z);
      const hub = cylinder(0.11, 0.11, 0.15, 0xb2b9b4, 14); hub.rotation.z = Math.PI / 2; add(hub, x, 0.3, z);
    }
    for (const z of [-sz * 0.24, sz * 0.24]) add(box(0.18, 0.1, 0.08, 0xf4d58d), sx * 0.44, sy * 0.47, z);
  } else if (src.modelType === 'waste') {
    for (let i = 0; i < 3; i++) {
      const bin = box(sx * 0.27, sy * (i === 1 ? 0.82 : 0.72), sz * 0.68, [0x6c9c72, 0x538fa1, 0x8a8d86][i]);
      add(bin, (i - 1) * sx * 0.32, sy * (i === 1 ? 0.43 : 0.38), 0);
      add(box(sx * 0.29, 0.11, sz * 0.72, dark), (i - 1) * sx * 0.32, sy * (i === 1 ? 0.87 : 0.77), 0);
      for (let rib = -1; rib <= 1; rib++) add(box(0.045, sy * 0.53, 0.04, 0xb9c6bd), (i - 1) * sx * 0.32 + rib * 0.16, sy * 0.39, sz * 0.35);
    }
  } else if (src.modelType === 'kitchen') {
    add(box(sx * 0.96, 0.18, sz * 0.86, dark), 0, 0.09, 0);
    add(box(sx * 0.88, sy * 0.36, sz * 0.82, stainless), 0, sy * 0.34, 0);
    for (let x = -1; x <= 1; x++) {
      add(cylinder(0.23, 0.23, 0.08, dark, 18), x * sx * 0.27, sy * 0.56, 0);
      add(cylinder(0.11, 0.11, 0.06, accent, 16), x * sx * 0.27, sy * 0.61, 0);
    }
    add(box(sx * 0.94, 0.15, 0.54, stainless), 0, sy * 0.95, sz * 0.2);
    add(box(sx * 0.78, sy * 0.2, 0.15, dark), 0, sy * 1.12, -sz * 0.2);
    add(cylinder(0.1, 0.14, sy * 0.5, dark, 14), sx * 0.28, sy * 1.34, -sz * 0.22);
  } else {
    add(box(sx, sy, sz, paint), 0, sy / 2, 0);
  }
  return group;
}

function addLandscape(scene: THREE.Scene, zones: ZoneDefinition[], sceneId: SceneId) {
  const asphalt = new THREE.MeshStandardMaterial({ color: sceneId === 'factory' ? 0x667275 : 0x778486, roughness: 0.96 });
  const lane = new THREE.MeshStandardMaterial({ color: 0xe8dfb5, roughness: 0.9 });
  const sidewalk = new THREE.MeshStandardMaterial({ color: 0xbec7bc, roughness: 0.92 });
  const treeMat = new THREE.MeshStandardMaterial({ color: sceneId === 'factory' ? 0x4c785b : 0x3f8665, roughness: 0.9 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x765c45, roughness: 0.9 });
  const road = (w: number, d: number, x: number, z: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.055, d), asphalt); m.position.set(x, 0.025, z); m.receiveShadow = true; scene.add(m); };
  const stripe = (w: number, d: number, x: number, z: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.018, d), lane); m.position.set(x, 0.06, z); scene.add(m); };
  if (sceneId === 'factory') {
    // Broad truck-capable lanes, marked service aisle and a direct loading-yard connection.
    road(42, 2.25, 2, -0.55); road(42, 1.9, 2, 8.05);
    for (let x = -17; x <= 21; x += 3) { stripe(1.35, 0.075, x, -0.55); stripe(1.35, 0.075, x, 8.05); }
    road(1.9, 11.4, 8.1, 3.7); road(1.65, 11.2, -14.2, 3.7);
    for (let z = -1; z < 9; z += 2.5) { stripe(0.075, 1.05, 8.1, z); stripe(0.075, 1.05, -14.2, z); }
  } else {
    // A quieter campus path network: narrow pedestrian spines and a landscaped quad.
    road(40, 0.9, 2, -0.55); road(40, 0.85, 2, 8.05);
    road(0.95, 11.0, 8.1, 3.7); road(0.8, 10.5, -14.2, 3.7);
    const quad = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.035, 1.55), new THREE.MeshStandardMaterial({ color: 0x9ab68d, roughness: 0.98 }));
    quad.position.set(1.5, 0.045, -2.3); scene.add(quad);
    for (let i = 0; i < 5; i++) {
      const tree = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 1), treeMat);
      tree.position.set(-1.8 + i * 1.65, 0.5, -2.3); tree.scale.y = 0.7; scene.add(tree);
    }
    const plaza = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.045, 1.35), new THREE.MeshStandardMaterial({ color: 0xd5cbb0, roughness: 0.94 }));
    plaza.position.set(11.5, 0.055, -2.2); scene.add(plaza);
  }
  zones.forEach((zone) => {
    const [x, z] = zone.position;
    const curb = new THREE.Mesh(new THREE.BoxGeometry(zone.size[0] + 0.38, 0.1, zone.size[1] + 0.38), sidewalk);
    curb.position.set(x, 0.045, z); scene.add(curb);
    if (zone.id.toLowerCase().includes('parking')) {
      for (let i = -2; i <= 2; i++) {
        const mark = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.025, Math.min(2.3, zone.size[1] * 0.48)), lane);
        mark.position.set(x + i * 1.25, 0.1, z); scene.add(mark);
      }
    }
    if (zone.isCommuteZone) {
      const walk = new THREE.Mesh(new THREE.BoxGeometry(zone.size[0] * 0.75, 0.05, 0.5), new THREE.MeshStandardMaterial({ color: 0xd3c9ab, roughness: 1 }));
      walk.position.set(x, 0.11, z); scene.add(walk);
    }
  });
  // A restrained planted edge frames the site without crowding survey targets.
  const treePoints: Array<[number, number]> = sceneId === 'factory'
    ? [[-17,-13],[-12,-13],[-2,-13],[8,-13],[17,-12],[-18,1],[-18,8],[19,1],[19,10],[-15,16],[-8,16],[12,16],[18,16]]
    : [[-17,-13],[-11,-13],[-3,-13],[5,-13],[16,-13],[-18,0],[-18,8],[19,0],[19,8],[-16,16],[-8,16],[2,16],[13,16]];
  treePoints.forEach(([x,z], index) => {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.17, 0.95, 7), trunkMat); trunk.position.set(x, 0.48, z); trunk.castShadow = true; scene.add(trunk);
    const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(sceneId === 'school' ? 0.92 : 0.78, 1), treeMat); crown.position.set(x, 1.32 + (index % 3) * 0.13, z); crown.castShadow = true; crown.scale.y = 0.83; scene.add(crown);
  });
}

export const IsometricSceneMap: React.FC<Props> = ({
  sceneId,
  zones,
  sources,
  selectedZoneId,
  onSelectZone,
  onOpenCommute,
  focusZone = false,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { sceneStates, openSurvey, guideMode } = useGame();
  const [hoverInfo, setHoverInfo] = useState<HoverInfo | null>(null);

  const cameraStateRef = useRef({
    targetX: 2,
    targetZ: 2,
    zoom: 1,
  });
  const focusTargetRef = useRef<[number, number]>([2, 2]);

  const zoomBy = (delta: number) => {
    cameraStateRef.current.zoom = Math.max(0.65, Math.min(2.1, cameraStateRef.current.zoom + delta));
  };

  const resetView = () => {
    cameraStateRef.current = { targetX: focusTargetRef.current[0], targetZ: focusTargetRef.current[1], zoom: 1 };
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || 900;
    const height = container.clientHeight || 540;
    const focusedZone = focusZone && zones.length === 1 ? zones[0] : null;
    const focusX = focusedZone?.position[0] ?? 2;
    const focusZ = focusedZone?.position[1] ?? 2;
    focusTargetRef.current = [focusX, focusZ];
    cameraStateRef.current.targetX = focusX;
    cameraStateRef.current.targetZ = focusZ;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(sceneId === 'factory' ? 0xeaf2ee : 0xeaf4f7);

    const aspect = width / height;
    const frustumSize = focusedZone ? Math.max(focusedZone.size[0], focusedZone.size[1]) * 1.8 + 4 : 35;
    const camera = new THREE.OrthographicCamera(
      (-frustumSize * aspect) / 2,
      (frustumSize * aspect) / 2,
      frustumSize / 2,
      -frustumSize / 2,
      0.1,
      200
    );

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Lighting
    const ambient = new THREE.HemisphereLight(0xeaf4f5, 0x78816d, 1.05);
    scene.add(ambient);

    const dirLight = new THREE.DirectionalLight(0xffffff, 0.85);
    dirLight.position.set(-18, 30, -12);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 1536;
    dirLight.shadow.mapSize.height = 1536;
    dirLight.shadow.camera.left = -30;
    dirLight.shadow.camera.right = 30;
    dirLight.shadow.camera.top = 30;
    dirLight.shadow.camera.bottom = -30;
    scene.add(dirLight);

    const fillLight = new THREE.DirectionalLight(sceneId === 'school' ? 0xd5f0ff : 0xffe6c3, 0.45);
    fillLight.position.set(18, 14, 22);
    scene.add(fillLight);

    // A continuous site plinth, with the road network and planted perimeter drawn above it.
    const groundGeo = new THREE.BoxGeometry(focusedZone ? focusedZone.size[0] + 6 : 44, 0.8, focusedZone ? focusedZone.size[1] + 6 : 34);
    const groundMat = new THREE.MeshStandardMaterial({
      color: sceneId === 'factory' ? 0xcbd3cb : 0xc8d8cb,
      roughness: 0.96,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.set(focusX, -0.42, focusZ);
    ground.receiveShadow = true;
    scene.add(ground);
    if (!focusedZone) addLandscape(scene, zones, sceneId);
    const interactiveMeshes: THREE.Object3D[] = [];

    // Zones pads
    zones.forEach((z) => {
      const isSelected = z.id === selectedZoneId;
      const padGeo = new THREE.BoxGeometry(z.size[0], 0.14, z.size[1]);
      const padMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(z.color),
        transparent: true,
        opacity: isSelected ? 0.12 : 0.045,
        roughness: 0.85,
      });
      const pad = new THREE.Mesh(padGeo, padMat);
      pad.position.set(z.position[0], 0.07, z.position[1]);
      pad.receiveShadow = true;
      pad.userData = { zone: z };
      scene.add(pad);
      interactiveMeshes.push(pad);

      // Border frame
      const edges = new THREE.EdgesGeometry(padGeo);
      const line = new THREE.LineSegments(
        edges,
        new THREE.LineBasicMaterial({ color: z.color, opacity: isSelected ? 0.95 : 0.5, transparent: true })
      );
      line.position.copy(pad.position);
      scene.add(line);

      // Zone label sprite
      const labelCanvas = document.createElement('canvas');
      labelCanvas.width = 256;
      labelCanvas.height = 64;
      const ctx = labelCanvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = isSelected ? 'rgba(15, 118, 110, 0.92)' : 'rgba(255, 255, 255, 0.9)';
        ctx.beginPath();
        ctx.roundRect(12, 10, 232, 44, 10);
        ctx.fill();
        ctx.strokeStyle = z.color;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.font = 'bold 22px "Microsoft JhengHei", sans-serif';
        ctx.fillStyle = isSelected ? '#ffffff' : '#16241d';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(z.shortName, 128, 33);
      }
      const tex = new THREE.CanvasTexture(labelCanvas);
      const spriteMat = new THREE.SpriteMaterial({ map: tex, transparent: true });
      const sprite = new THREE.Sprite(spriteMat);
      sprite.position.set(z.position[0], 0.95, z.position[1] + z.size[1] / 2 - 0.5);
      sprite.scale.set(4.5, 1.1, 1);
      scene.add(sprite);
    });

    // Build scene-specific, individually clickable low-poly assets.
    const entries = sceneStates[sceneId].entries;
    sources.forEach((src) => {
      if (!src.pos || !src.size) return;
      const [px, py, pz] = src.pos;
      const [sx, sy, sz] = src.size;
      const group = buildEquipment(src, sceneId, sx, sy, sz);
      group.position.set(px, py + 0.14, pz);

      const entry = entries[src.id];
      const dotColor = entry?.status === 'passed' ? 0x22c55e : entry?.status === 'error' ? 0xef4444 : entry?.status === 'draft' ? 0xf59e0b : 0x94a3b8;
      const marker = new THREE.Group();
      marker.position.set(0, sy + (src.modelType === 'building' ? 1.2 : 0.9), 0);
      const markerStem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.42, 8), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }));
      markerStem.position.y = -0.16;
      marker.add(markerStem);
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), new THREE.MeshStandardMaterial({ color: dotColor, emissive: dotColor, emissiveIntensity: 0.28, roughness: 0.3 }));
      dot.position.y = 0.1;
      marker.add(dot);
      group.add(marker);

      // Child meshes inherit the source hit target, preserving hover and click behavior.
      group.traverse((obj) => { obj.userData = { source: src }; });
      scene.add(group);
      interactiveMeshes.push(group);
    });
    // Raycaster
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let isDragging = false;
    let moved = false;
    let lastX = 0;
    let lastY = 0;

    const getIntersections = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      return raycaster.intersectObjects(interactiveMeshes, true);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      renderer.domElement.setPointerCapture(e.pointerId);
      isDragging = true;
      moved = false;
      lastX = e.clientX;
      lastY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (isDragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) moved = true;
        const panSpeed = 0.045 / cameraStateRef.current.zoom;
        cameraStateRef.current.targetX -= (dx + dy) * panSpeed * 0.7;
        cameraStateRef.current.targetZ -= (dy - dx) * panSpeed * 0.7;
        const range = focusedZone ? 4 : 16;
        cameraStateRef.current.targetX = Math.max(focusX - range, Math.min(focusX + range, cameraStateRef.current.targetX));
        cameraStateRef.current.targetZ = Math.max(focusZ - range, Math.min(focusZ + range, cameraStateRef.current.targetZ));
        lastX = e.clientX;
        lastY = e.clientY;
        setHoverInfo(null);
        return;
      }

      const hits = getIntersections(e.clientX, e.clientY);
      const srcHit = hits.find((h) => h.object.userData?.source);
      const zoneHit = hits.find((h) => h.object.userData?.zone);

      if (srcHit) {
        renderer.domElement.style.cursor = 'pointer';
        setHoverInfo({ source: srcHit.object.userData.source, x: e.clientX, y: e.clientY });
      } else if (zoneHit) {
        renderer.domElement.style.cursor = 'pointer';
        setHoverInfo({ zone: zoneHit.object.userData.zone, x: e.clientX, y: e.clientY });
      } else {
        renderer.domElement.style.cursor = 'grab';
        setHoverInfo(null);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!isDragging) return;
      if (!moved) {
        const hits = getIntersections(e.clientX, e.clientY);
        const srcHit = hits.find((h) => h.object.userData?.source);
        const zoneHit = hits.find((h) => h.object.userData?.zone);
        if (srcHit) {
          const src = srcHit.object.userData.source as EmissionSourceDefinition;
          onSelectZone(src.zoneId);
          openSurvey(src.id);
        } else if (zoneHit && !focusedZone) {
          const z = zoneHit.object.userData.zone as ZoneDefinition;
          onSelectZone(z.id);
          if (z.isCommuteZone) onOpenCommute();
        }
      }
      isDragging = false;
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomBy(e.deltaY > 0 ? -0.1 : 0.1);
    };

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 900;
      const h = container.clientHeight || 540;
      const asp = w / h;
      camera.left = (-frustumSize * asp) / 2;
      camera.right = (frustumSize * asp) / 2;
      camera.top = frustumSize / 2;
      camera.bottom = -frustumSize / 2;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('resize', onResize);

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const { targetX, targetZ, zoom } = cameraStateRef.current;
      camera.zoom = zoom;
      camera.position.set(targetX + 24, 24, targetZ + 24);
      camera.lookAt(targetX, 0, targetZ);
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', onResize);
      scene.traverse((object) => {
        const mesh = object as THREE.Mesh;
        mesh.geometry?.dispose();
        const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
        materials.forEach((material) => {
          Object.values(material).forEach((value) => {
            if (value instanceof THREE.Texture) value.dispose();
          });
          material.dispose();
        });
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [sceneId, zones, sources, selectedZoneId, sceneStates, openSurvey, onSelectZone, onOpenCommute, focusZone]);

  return (
    <div className="map-container">
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />

      <div className="map-overlay-controls">
        <button type="button" className="btn btn-sm" onClick={() => zoomBy(0.18)} title="放大">
          <ZoomIn size={14} /> 放大
        </button>
        <button type="button" className="btn btn-sm" onClick={() => zoomBy(-0.18)} title="縮小">
          <ZoomOut size={14} /> 縮小
        </button>
        <button type="button" className="btn btn-sm" onClick={resetView} title="重置視角">
          <RotateCcw size={14} /> 重置視角
        </button>
      </div>

      {guideMode && (
        <div className="map-overlay-tip">
          等距 3D 操作：拖曳平移・滾輪縮放・滑鼠懸停查看設備・點擊開啟右側調查表
        </div>
      )}

      {/* Status legend */}
      <div
        style={{
          position: 'absolute',
          top: 12,
          right: 12,
          zIndex: 10,
          background: 'rgba(255,255,255,0.9)',
          border: '1px solid var(--border)',
          borderRadius: 8,
          padding: '5px 10px',
          fontSize: 11.5,
          display: 'flex',
          gap: 10,
        }}
      >
        <span>● <span style={{ color: '#64748b' }}>未調查</span></span>
        <span>● <span style={{ color: '#d97706' }}>草稿</span></span>
        <span>● <span style={{ color: '#dc2626' }}>待修正</span></span>
        <span>● <span style={{ color: '#16a34a' }}>已通過</span></span>
      </div>

      {/* Semi-transparent hover tooltip */}
      {hoverInfo && (hoverInfo.source || hoverInfo.zone) && (
        <div
          className="map-tooltip"
          style={{
            left: Math.min(window.innerWidth - 310, hoverInfo.x + 14),
            top: Math.max(12, hoverInfo.y + 14),
          }}
        >
          {hoverInfo.source ? (
            <>
              <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 4 }}>
                {hoverInfo.source.equipmentName}
              </div>
              <div style={{ opacity: 0.9 }}>用途：{hoverInfo.source.purpose}</div>
              <div style={{ opacity: 0.9 }}>能源／燃料：{hoverInfo.source.energyOrFuelType}</div>
              <div style={{ opacity: 0.9, marginTop: 3, color: '#7dd3fc' }}>
                {hoverInfo.source.knownDataSummary}
              </div>
              <div style={{ marginTop: 4, fontSize: 11, color: '#a7f3d0' }}>
                點擊開啟調查表
              </div>
            </>
          ) : hoverInfo.zone ? (
            <>
              <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 3 }}>
                {hoverInfo.zone.name}
              </div>
              <div style={{ opacity: 0.9 }}>{hoverInfo.zone.description}</div>
              {hoverInfo.zone.isCommuteZone && (
                <div style={{ marginTop: 4, fontSize: 11, color: '#a7f3d0' }}>
                  點擊前往六種交通方式通勤統計頁
                </div>
              )}
            </>
          ) : null}
        </div>
      )}
    </div>
  );
};
