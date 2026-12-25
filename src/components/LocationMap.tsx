import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { Coffee, Compass, Dumbbell, GraduationCap, MapPin, RotateCcw, Trees } from "lucide-react";

type PoiCategory = "all" | "park" | "school" | "cafe" | "sport";

interface PoiItem {
  id: string;
  name: string;
  category: Exclude<PoiCategory, "all">;
  walkMin: number;
  desc: string;
  pos: [number, number, number];
}

const POIS: PoiItem[] = [
  { id: "p1", name: "Парк Победы им. Д. Асанова", category: "park", walkMin: 4, desc: "Прогулочные аллеи, беговые дорожки и вид на горы", pos: [-14, 1.8, -9] },
  { id: "p2", name: "Ботанический сад", category: "park", walkMin: 8, desc: "Тихая зелёная зона для утренних пробежек", pos: [16, 1.8, -11] },
  { id: "p3", name: "AUCA / Международная школа", category: "school", walkMin: 5, desc: "Образовательный кампус и детский сад", pos: [13, 3.2, 8] },
  { id: "p4", name: "Авторская кофейня & пекарня", category: "cafe", walkMin: 2, desc: "Свежая выпечка и specialty-кофе в соседнем квартале", pos: [-6, 2.4, 6.5] },
  { id: "p5", name: "World Class Fitness & SPA", category: "sport", walkMin: 6, desc: "Бассейн 25 м, тренажёрный зал и SPA-зона", pos: [10, 3.4, -3] },
  { id: "p6", name: "Гастромаркет и супермаркет", category: "cafe", walkMin: 3, desc: "Фермерские продукты и кулинария 24/7", pos: [-12, 2.5, 11] },
];

const CATS: { key: PoiCategory; label: string }[] = [
  { key: "all", label: "Всё рядом" },
  { key: "park", label: "Парки" },
  { key: "school", label: "Школы" },
  { key: "cafe", label: "Кофейни и еда" },
  { key: "sport", label: "Спорт и SPA" },
];

// Deterministic surrounding 3D urban blocks (x, z, w, h, d)
const CITY_BLOCKS: [number, number, number, number, number][] = [
  [-20, -1, 4.5, 4.2, 3.8],
  [-19, 6, 3.8, 6.5, 4.2],
  [-12, 11, 4.6, 2.4, 3.6], // Gastromarket
  [-6, 6.5, 3.4, 2.2, 3.2], // Cafe
  [-6, 15, 5.2, 5.8, 3.8],
  [4, 14, 4.8, 7.2, 4.0],
  [13, 8, 5.6, 3.0, 4.4], // School campus
  [21, 5, 4.2, 5.4, 4.2],
  [19, 13, 4.6, 4.8, 3.8],
  [10, -3, 4.8, 3.2, 3.8], // Fitness & SPA
  [19, -2, 3.8, 6.8, 4.0],
  [-7, -14, 4.2, 5.0, 3.6],
  [3, -15, 5.0, 6.2, 3.8],
  [8, -10, 3.6, 4.5, 3.4],
  [-11, 2, 3.4, 3.6, 3.2],
  [-18, -16, 4.4, 4.6, 4.0],
  [22, -14, 4.0, 5.2, 4.2],
  [0, 19, 6.0, 4.2, 3.5],
  [-16, 17, 4.5, 5.5, 3.8],
  [11, 18, 4.8, 4.0, 3.6],
];

export const LocationMap: React.FC<{ projectName: string; address: string }> = ({ projectName, address }) => {
  const [cat, setCat] = useState<PoiCategory>("all");
  const [activeId, setActiveId] = useState<string>(POIS[0].id);
  const [resetTick, setResetTick] = useState(0);

  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const centerPinRef = useRef<HTMLDivElement | null>(null);
  const poiPinRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const visible = POIS.filter((p) => (cat === "all" ? true : p.category === cat));
  const activePoi = visible.find((p) => p.id === activeId) || visible[0];

  const focusRef = useRef<{ activeId: string; resetTick: number }>({ activeId: POIS[0].id, resetTick: 0 });
  focusRef.current.activeId = activePoi?.id || POIS[0].id;
  focusRef.current.resetTick = resetTick;

  useEffect(() => {
    const container = canvasHostRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    } catch {
      return;
    }

    const w = Math.max(container.clientWidth, 320);
    const h = Math.max(container.clientHeight, 360);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b0e14);
    scene.fog = new THREE.FogExp2(0x0b0e14, 0.014);

    const camera = new THREE.PerspectiveCamera(42, w / h, 0.5, 160);
    const defaultCam = new THREE.Vector3(0, 24, 30);
    const defaultTarget = new THREE.Vector3(0, 0, 0);
    camera.position.copy(defaultCam);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.target.copy(defaultTarget);
    controls.minDistance = 14;
    controls.maxDistance = 54;
    controls.maxPolarAngle = Math.PI / 2 - 0.14;
    controls.minPolarAngle = 0.25;
    controls.update();

    // Lighting
    const hemi = new THREE.HemisphereLight(0xc7d8ff, 0x151924, 0.95);
    scene.add(hemi);
    const dir = new THREE.DirectionalLight(0xfff4e0, 1.85);
    dir.position.set(22, 32, 18);
    dir.castShadow = true;
    dir.shadow.mapSize.width = 1024;
    dir.shadow.mapSize.height = 1024;
    dir.shadow.camera.left = -32;
    dir.shadow.camera.right = 32;
    dir.shadow.camera.top = 32;
    dir.shadow.camera.bottom = -32;
    scene.add(dir);

    const geos: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];

    // Ground plane
    const groundGeo = new THREE.PlaneGeometry(110, 110);
    const groundMat = new THREE.MeshStandardMaterial({ color: 0x0d1017, roughness: 0.95 });
    geos.push(groundGeo);
    mats.push(groundMat);
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    // Subtle city street avenues
    const roadMat = new THREE.MeshStandardMaterial({ color: 0x171c26, roughness: 0.85 });
    const mainRoadMat = new THREE.MeshStandardMaterial({ color: 0x1f2533, roughness: 0.8 });
    mats.push(roadMat, mainRoadMat);

    const roads: [number, number, number, number, boolean][] = [
      [0, 3.2, 85, 2.6, true],   // Южная магистраль (Токомбаева)
      [0, -12, 85, 1.8, false],
      [0, 11.5, 85, 1.8, false],
      [4.5, 0, 2.2, 85, true],   // пр. Ч. Айтматова
      [-9.5, 0, 1.7, 85, false],
      [16.5, 0, 1.6, 85, false],
    ];
    for (const [rx, rz, rw, rd, isMain] of roads) {
      const rGeo = new THREE.PlaneGeometry(rw, rd);
      geos.push(rGeo);
      const rMesh = new THREE.Mesh(rGeo, isMain ? mainRoadMat : roadMat);
      rMesh.rotation.x = -Math.PI / 2;
      rMesh.position.set(rx, 0.03, rz);
      rMesh.receiveShadow = true;
      scene.add(rMesh);
    }

    // Walking radius rings (5 min & 10 min)
    for (const [rIn, rOut, op] of [
      [9.4, 9.6, 0.24],
      [18.2, 18.4, 0.12],
    ]) {
      const ringGeo = new THREE.RingGeometry(rIn, rOut, 80);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: op,
        side: THREE.DoubleSide,
      });
      geos.push(ringGeo);
      mats.push(ringMat);
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.06;
      scene.add(ring);
    }

    // 3D Green Parks with stylized trees
    const parkMat = new THREE.MeshStandardMaterial({ color: 0x132b21, roughness: 0.92 });
    const treeMat = new THREE.MeshStandardMaterial({ color: 0x1f5c42, roughness: 0.85 });
    mats.push(parkMat, treeMat);

    const parks: [number, number, number, number][] = [
      [-14, -9, 10, 7.5],
      [16, -11, 10.5, 8],
    ];
    for (const [px, pz, pw, pd] of parks) {
      const pGeo = new THREE.BoxGeometry(pw, 0.16, pd);
      geos.push(pGeo);
      const pMesh = new THREE.Mesh(pGeo, parkMat);
      pMesh.position.set(px, 0.08, pz);
      pMesh.receiveShadow = true;
      scene.add(pMesh);

      for (let i = 0; i < 9; i++) {
        const tx = px - pw / 2 + 1.4 + ((i * 2.7) % (pw - 2.4));
        const tz = pz - pd / 2 + 1.3 + ((i * 2.1) % (pd - 2.2));
        const crownGeo = new THREE.DodecahedronGeometry(0.75 + (i % 3) * 0.16, 1);
        geos.push(crownGeo);
        const crown = new THREE.Mesh(crownGeo, treeMat);
        crown.position.set(tx, 1.05, tz);
        crown.castShadow = true;
        scene.add(crown);
      }
    }

    // Surrounding 3D City Buildings
    const cityMat = new THREE.MeshStandardMaterial({
      color: 0x1a202c,
      roughness: 0.65,
      metalness: 0.22,
    });
    const edgeMat = new THREE.LineBasicMaterial({ color: 0x3b4559, transparent: true, opacity: 0.45 });
    mats.push(cityMat, edgeMat);

    for (const [bx, bz, bw, bh, bd] of CITY_BLOCKS) {
      const bGeo = new THREE.BoxGeometry(bw, bh, bd);
      const eGeo = new THREE.EdgesGeometry(bGeo);
      geos.push(bGeo, eGeo);
      const bMesh = new THREE.Mesh(bGeo, cityMat);
      bMesh.position.set(bx, bh / 2, bz);
      bMesh.castShadow = true;
      bMesh.receiveShadow = true;
      bMesh.add(new THREE.LineSegments(eGeo, edgeMat));
      scene.add(bMesh);
    }

    // Hero Residential Complex in Center (glowing travertine + emerald accent)
    const heroBaseMat = new THREE.MeshStandardMaterial({ color: 0xd8cfc0, roughness: 0.55, metalness: 0.12 });
    const heroGlassMat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x10b981,
      emissiveIntensity: 0.32,
      roughness: 0.25,
      metalness: 0.35,
    });
    mats.push(heroBaseMat, heroGlassMat);

    const heroGroup = new THREE.Group();
    const hGeo1 = new THREE.BoxGeometry(4.4, 5.2, 3.0);
    const hGeo2 = new THREE.BoxGeometry(4.6, 0.24, 3.2);
    const hGeoCore = new THREE.BoxGeometry(4.1, 4.4, 2.7);
    geos.push(hGeo1, hGeo2, hGeoCore);

    const heroBody = new THREE.Mesh(hGeoCore, heroGlassMat);
    heroBody.position.y = 2.5;
    heroBody.castShadow = true;
    heroGroup.add(heroBody);

    for (let f = 0; f < 5; f++) {
      const ledge = new THREE.Mesh(hGeo2, heroBaseMat);
      ledge.position.y = 0.7 + f * 1.05;
      ledge.castShadow = true;
      heroGroup.add(ledge);
    }
    scene.add(heroGroup);

    // Active POI highlight beacon ring on ground
    const beaconGeo = new THREE.RingGeometry(1.4, 1.85, 36);
    const beaconMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
    });
    geos.push(beaconGeo);
    mats.push(beaconMat);
    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.rotation.x = -Math.PI / 2;
    beacon.position.y = 0.14;
    scene.add(beacon);

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const nw = Math.max(container.clientWidth, 320);
      const nh = Math.max(container.clientHeight, 360);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });
    ro.observe(container);

    const projVec = new THREE.Vector3();
    let animId = 0;
    let lastActiveId = focusRef.current.activeId;
    let lastReset = focusRef.current.resetTick;
    let lerpTarget: THREE.Vector3 | null = null;
    let lerpCam: THREE.Vector3 | null = null;

    function projectToOverlay(worldPos: THREE.Vector3, el: HTMLElement | null) {
      if (!el) return;
      projVec.copy(worldPos).project(camera);
      if (projVec.z > 1) {
        el.style.opacity = "0";
        return;
      }
      const x = (projVec.x * 0.5 + 0.5) * renderer.domElement.clientWidth;
      const y = (-projVec.y * 0.5 + 0.5) * renderer.domElement.clientHeight;
      el.style.opacity = "1";
      el.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -100%)`;
    }

    const heroLabelWorld = new THREE.Vector3(0, 6.2, 0);
    const poiWorldMap = new Map(POIS.map((p) => [p.id, new THREE.Vector3(p.pos[0], p.pos[1] + 1.2, p.pos[2])]));

    function animate() {
      animId = requestAnimationFrame(animate);
      const cur = focusRef.current;

      if (cur.resetTick !== lastReset) {
        lastReset = cur.resetTick;
        lerpCam = defaultCam.clone();
        lerpTarget = defaultTarget.clone();
      } else if (cur.activeId !== lastActiveId) {
        lastActiveId = cur.activeId;
        const p = POIS.find((i) => i.id === cur.activeId);
        if (p) {
          lerpTarget = new THREE.Vector3(p.pos[0] * 0.45, 0, p.pos[2] * 0.45);
          lerpCam = new THREE.Vector3(p.pos[0] * 0.45 + 14, 19, p.pos[2] * 0.45 + 22);
        }
      }

      if (lerpCam && lerpTarget) {
        camera.position.lerp(lerpCam, 0.06);
        controls.target.lerp(lerpTarget, 0.06);
        if (camera.position.distanceTo(lerpCam) < 0.2 && controls.target.distanceTo(lerpTarget) < 0.2) {
          lerpCam = null;
          lerpTarget = null;
        }
      }

      // Move beacon under active POI
      const act = POIS.find((i) => i.id === cur.activeId);
      if (act) {
        beacon.position.x += (act.pos[0] - beacon.position.x) * 0.14;
        beacon.position.z += (act.pos[2] - beacon.position.z) * 0.14;
      }

      controls.update();
      renderer.render(scene, camera);

      // Update floating 2D pins synced to 3D world positions at 60 FPS
      projectToOverlay(heroLabelWorld, centerPinRef.current);
      for (const poi of POIS) {
        const el = poiPinRefs.current[poi.id];
        const wp = poiWorldMap.get(poi.id);
        if (el && wp) projectToOverlay(wp, el);
      }
    }

    animate();

    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
      controls.dispose();
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      renderer.dispose();
    };
  }, []);

  const renderIcon = (c: PoiItem["category"]) => {
    if (c === "park") return <Trees size={13} />;
    if (c === "school") return <GraduationCap size={13} />;
    if (c === "sport") return <Dumbbell size={13} />;
    return <Coffee size={13} />;
  };

  return (
    <section id="location" className="lux-sec">
      <div className="site-wrap">
        <div className="lux-sec-head split">
          <div>
            <h2>Локация и окружение</h2>
            <p className="lux-sec-desc">
              {address} — южная часть города, чистый горный воздух и ключевая инфраструктура в пешей доступности.
            </p>
          </div>
          <div className="lux-filter-bar">
            {CATS.map((c) => (
              <button
                key={c.key}
                type="button"
                className={`lux-fbtn ${cat === c.key ? "active" : ""}`}
                onClick={() => setCat(c.key)}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <div className="loc-grid">
          <div className="loc-map-canvas loc-map-3d" role="region" aria-label={`3D-карта окружения ${projectName}`}>
            <div ref={canvasHostRef} className="loc-3d-host" />

            {/* Top-left 3D badge & reset */}
            <div className="loc-3d-hud">
              <span className="loc-3d-pill">
                <Compass size={12} /> 3D-карта района · вращайте мышкой
              </span>
              <button
                type="button"
                className="loc-3d-reset"
                onClick={() => setResetTick((t) => t + 1)}
                title="Сбросить ракурс карты"
              >
                <RotateCcw size={12} /> Общий вид
              </button>
            </div>

            {/* Projected Center Project Pin */}
            <div ref={centerPinRef} className="loc-center-pin loc-pin-3d">
              <MapPin size={15} />
              <span>{projectName}</span>
            </div>

            {/* Projected Interactive POI Pins */}
            {visible.map((poi) => (
              <button
                key={poi.id}
                ref={(el) => {
                  poiPinRefs.current[poi.id] = el;
                }}
                type="button"
                className={`loc-poi-pin loc-pin-3d ${activePoi?.id === poi.id ? "active" : ""}`}
                onClick={() => setActiveId(poi.id)}
              >
                {renderIcon(poi.category)}
                <span className="mono">{poi.walkMin} мин</span>
              </button>
            ))}
          </div>

          <div className="loc-list">
            {visible.map((poi) => (
              <button
                key={poi.id}
                type="button"
                className={`loc-item ${activePoi?.id === poi.id ? "active" : ""}`}
                onClick={() => setActiveId(poi.id)}
              >
                <div className="loc-item-icon">{renderIcon(poi.category)}</div>
                <div className="loc-item-body">
                  <strong>{poi.name}</strong>
                  <p>{poi.desc}</p>
                </div>
                <span className="loc-time mono">{poi.walkMin} мин</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
