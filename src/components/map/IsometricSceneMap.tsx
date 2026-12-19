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
}

interface HoverInfo {
  source?: EmissionSourceDefinition;
  zone?: ZoneDefinition;
  x: number;
  y: number;
}

export const IsometricSceneMap: React.FC<Props> = ({
  sceneId,
  zones,
  sources,
  selectedZoneId,
  onSelectZone,
  onOpenCommute,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { sceneStates, openSurvey, guideMode } = useGame();
  const [hoverInfo, setHoverInfo] = useState<HoverInfo | null>(null);

  const cameraStateRef = useRef({
    targetX: 2,
    targetZ: 2,
    zoom: 1,
  });

  const zoomBy = (delta: number) => {
    cameraStateRef.current.zoom = Math.max(0.65, Math.min(2.1, cameraStateRef.current.zoom + delta));
  };

  const resetView = () => {
    cameraStateRef.current = { targetX: 2, targetZ: 2, zoom: 1 };
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || 900;
    const height = container.clientHeight || 540;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(sceneId === 'factory' ? 0xeaf2ee : 0xeaf4f7);

    const aspect = width / height;
    const frustumSize = 31;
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
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Lighting
    const ambient = new THREE.AmbientLight(0xffffff, 0.72);
    scene.add(ambient);

    const dirLight = new THREE.DirectionalLight(0xffffff, 0.85);
    dirLight.position.set(22, 34, 18);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 1024;
    dirLight.shadow.mapSize.height = 1024;
    dirLight.shadow.camera.left = -30;
    dirLight.shadow.camera.right = 30;
    dirLight.shadow.camera.top = 30;
    dirLight.shadow.camera.bottom = -30;
    scene.add(dirLight);

    // Ground platform
    const groundGeo = new THREE.BoxGeometry(44, 0.8, 34);
    const groundMat = new THREE.MeshStandardMaterial({
      color: sceneId === 'factory' ? 0xd9e3dc : 0xd5eadb,
      roughness: 0.92,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.set(2, -0.42, 2);
    ground.receiveShadow = true;
    scene.add(ground);

    // Decorative grid lines
    const grid = new THREE.GridHelper(44, 22, 0xc0cfc6, 0xcfdcd4);
    grid.position.set(2, 0.01, 2);
    scene.add(grid);

    const interactiveMeshes: THREE.Object3D[] = [];

    // Zones pads
    zones.forEach((z) => {
      const isSelected = z.id === selectedZoneId;
      const padGeo = new THREE.BoxGeometry(z.size[0], 0.14, z.size[1]);
      const padMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(z.color),
        transparent: true,
        opacity: isSelected ? 0.34 : 0.17,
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

    // Build 3D equipment models
    const entries = sceneStates[sceneId].entries;
    sources.forEach((src) => {
      if (!src.pos || !src.size) return;
      const group = new THREE.Group();
      const [px, py, pz] = src.pos;
      const [sx, sy, sz] = src.size;
      group.position.set(px, py + 0.14, pz);

      const baseColor = new THREE.Color(src.color ?? '#0ea5e9');
      const mat = new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.45, metalness: 0.08 });
      const roofMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 });

      if (src.modelType === 'boiler') {
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(sx * 0.42, sx * 0.42, sy, 20), mat);
        tank.position.y = sy / 2;
        tank.castShadow = true;
        group.add(tank);

        const stack = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28, 0.35, sy * 0.85, 16),
          new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.4 })
        );
        stack.position.set(sx * 0.25, sy + sy * 0.3, -0.3);
        stack.castShadow = true;
        group.add(stack);
      } else if (src.modelType === 'chiller') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(sx, sy * 0.85, sz), mat);
        body.position.y = (sy * 0.85) / 2;
        body.castShadow = true;
        group.add(body);
        const fan = new THREE.Mesh(
          new THREE.CylinderGeometry(sx * 0.28, sx * 0.28, 0.2, 16),
          new THREE.MeshStandardMaterial({ color: 0x1e293b })
        );
        fan.position.y = sy * 0.85 + 0.08;
        group.add(fan);
      } else if (src.modelType === 'vehicle') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(sx * 0.85, sy * 0.5, sz * 0.5), mat);
        body.position.y = sy * 0.35;
        body.castShadow = true;
        group.add(body);
        const cabin = new THREE.Mesh(new THREE.BoxGeometry(sx * 0.45, sy * 0.42, sz * 0.46), roofMat);
        cabin.position.set(0.15, sy * 0.72, 0);
        cabin.castShadow = true;
        group.add(cabin);
      } else if (src.modelType === 'waste') {
        const bin1 = new THREE.Mesh(new THREE.BoxGeometry(sx * 0.42, sy, sz * 0.7), mat);
        bin1.position.set(-sx * 0.24, sy / 2, 0);
        bin1.castShadow = true;
        group.add(bin1);
        const bin2 = new THREE.Mesh(
          new THREE.BoxGeometry(sx * 0.42, sy * 0.85, sz * 0.7),
          new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.5 })
        );
        bin2.position.set(sx * 0.24, sy * 0.425, 0);
        bin2.castShadow = true;
        group.add(bin2);
      } else {
        // Building / Generator / Kitchen / Forklift
        const box = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
        box.position.y = sy / 2;
        box.castShadow = true;
        box.receiveShadow = true;
        group.add(box);

        const cap = new THREE.Mesh(new THREE.BoxGeometry(sx + 0.16, 0.22, sz + 0.16), roofMat);
        cap.position.y = sy + 0.08;
        cap.castShadow = true;
        group.add(cap);

        // Window accent band
        if (sx >= 4) {
          const band = new THREE.Mesh(
            new THREE.BoxGeometry(sx + 0.06, 0.42, sz + 0.06),
            new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.2 })
          );
          band.position.y = sy * 0.58;
          group.add(band);
        }
      }

      // Status indicator sphere floating above equipment
      const entry = entries[src.id];
      const dotColor =
        entry?.status === 'passed'
          ? 0x22c55e
          : entry?.status === 'error'
          ? 0xef4444
          : entry?.status === 'draft'
          ? 0xf59e0b
          : 0x94a3b8;
      const dot = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 16, 16),
        new THREE.MeshStandardMaterial({ color: dotColor, emissive: dotColor, emissiveIntensity: 0.35 })
      );
      dot.position.set(0, sy + 0.85, 0);
      group.add(dot);

      // Attach source userData to every child mesh for raycasting
      group.traverse((obj) => {
        obj.userData = { source: src };
      });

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
        cameraStateRef.current.targetX = Math.max(-14, Math.min(18, cameraStateRef.current.targetX));
        cameraStateRef.current.targetZ = Math.max(-12, Math.min(16, cameraStateRef.current.targetZ));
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
      if (!moved) {
        const hits = getIntersections(e.clientX, e.clientY);
        const srcHit = hits.find((h) => h.object.userData?.source);
        const zoneHit = hits.find((h) => h.object.userData?.zone);
        if (srcHit) {
          const src = srcHit.object.userData.source as EmissionSourceDefinition;
          onSelectZone(src.zoneId);
          openSurvey(src.id);
        } else if (zoneHit) {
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
    window.addEventListener('pointerup', onPointerUp);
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
      window.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', onResize);
      renderer.dispose();
    };
  }, [sceneId, zones, sources, selectedZoneId, sceneStates, openSurvey, onSelectZone, onOpenCommute]);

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
