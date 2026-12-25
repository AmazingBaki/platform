import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  Calculator,
  Compass,
  Heart,
  Layers,
  RotateCcw,
  Sun,
  Sunrise,
  Sunset,
  X,
} from "lucide-react";
import {
  formatMoney,
  getScene3DConfig,
  STATUS_META,
  type FacadeStyle3D,
  type PublicProjectState,
  type Scene3DConfig,
  type Unit,
} from "../types";

const FACADE_PALETTES: Record<FacadeStyle3D, { slab: number; podium: number; core: number }> = {
  travertine: { slab: 0xd8cfc0, podium: 0x1c202a, core: 0x232834 },
  graphite: { slab: 0x3b4252, podium: 0x11151d, core: 0x1b202b },
  minimal_white: { slab: 0xf1f3f5, podium: 0x272c38, core: 0x2e3442 },
  brick: { slab: 0x8f5542, podium: 0x1f1c1c, core: 0x292424 },
};

interface Props {
  data: PublicProjectState;
  filterRooms: number;
  filterMaxPrice: number;
  filterBuilding: string;
  shortlistIds: string[];
  onToggleShortlist: (unitId: string) => void;
  onOpenEstimate: (unit: Unit) => void;
  onBookUnit: (unit: Unit) => void;
  configOverride?: Scene3DConfig;
}

type TimeOfDay = "morning" | "day" | "sunset";

interface UnitMeshMeta {
  unit: Unit;
  building: string;
  floor: number;
  baseMat: THREE.MeshStandardMaterial;
  roofPlate?: THREE.Mesh;
}

interface FloorGroupMeta {
  building: string;
  floor: number;
  group: THREE.Group;
  baseY: number;
}

const SUN_PRESETS: Record<
  TimeOfDay,
  {
    label: string;
    pos: [number, number, number];
    sunColor: number;
    sunIntensity: number;
    hemiSky: number;
    hemiGround: number;
    hemiIntensity: number;
    bg: number;
    fog: number;
  }
> = {
  morning: {
    label: "Утро",
    pos: [26, 22, 16],
    sunColor: 0xfff1d6,
    sunIntensity: 2.05,
    hemiSky: 0xbfd8ff,
    hemiGround: 0x1a1e29,
    hemiIntensity: 0.9,
    bg: 0x0c1018,
    fog: 0x0c1018,
  },
  day: {
    label: "День",
    pos: [12, 36, 18],
    sunColor: 0xffffff,
    sunIntensity: 2.35,
    hemiSky: 0xdbeafe,
    hemiGround: 0x1f2430,
    hemiIntensity: 1.05,
    bg: 0x0b0e14,
    fog: 0x0b0e14,
  },
  sunset: {
    label: "Закат",
    pos: [-28, 13, 14],
    sunColor: 0xffa65c,
    sunIntensity: 2.2,
    hemiSky: 0xffc49c,
    hemiGround: 0x14131c,
    hemiIntensity: 0.78,
    bg: 0x0f0c12,
    fog: 0x0f0c12,
  },
};

function getUnitColorHex(unit: Unit, matches: boolean, isHovered: boolean, isSelected: boolean): number {
  if (isSelected) return 0xf5f5f7;
  if (unit.status === "sold") return isHovered ? 0x475569 : 0x2a3140;
  if (unit.status === "reserved") return isHovered ? 0xfbbf24 : 0xd97706;
  if (!matches) return isHovered ? 0x475569 : 0x1e2533;
  return isHovered ? 0x34d399 : 0x10b981;
}

export const Building3DExplorer: React.FC<Props> = ({
  data,
  filterRooms,
  filterMaxPrice,
  filterBuilding,
  shortlistIds,
  onToggleShortlist,
  onOpenEstimate,
  onBookUnit,
  configOverride,
}) => {
  const cfg = configOverride || getScene3DConfig(data.project);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>("day");
  const [activeFloor, setActiveFloor] = useState<number | null>(null);
  const [hoveredUnitId, setHoveredUnitId] = useState<string | null>(null);
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);

  const buildings = useMemo(() => {
    const list = Array.from(new Set(data.units.map((u) => u.building || "Блок А")));
    return list.length ? list : ["Блок А"];
  }, [data.units]);

  const floors = useMemo(() => {
    const set = new Set<number>(data.units.map((u) => u.floor));
    const sorted = Array.from(set).sort((a, b) => b - a);
    return sorted.length ? sorted : [6, 5, 4, 3, 2];
  }, [data.units]);

  const matchesFilter = useMemo(() => {
    return (u: Unit) => {
      if (filterRooms > 0 && u.rooms !== filterRooms) return false;
      if (filterMaxPrice > 0 && u.price > filterMaxPrice) return false;
      if (filterBuilding !== "all" && u.building !== filterBuilding) return false;
      return true;
    };
  }, [filterRooms, filterMaxPrice, filterBuilding]);

  const unitMap = useMemo(() => new Map(data.units.map((u) => [u.id, u])), [data.units]);
  const hoveredUnit = hoveredUnitId ? unitMap.get(hoveredUnitId) || null : null;
  const selectedUnit = selectedUnitId ? unitMap.get(selectedUnitId) || null : null;

  // Refs shared with Three.js animation loop without rebuilding WebGL scene
  const stateRef = useRef({
    activeFloor: null as number | null,
    hoveredUnitId: null as string | null,
    selectedUnitId: null as string | null,
    timeOfDay: "day" as TimeOfDay,
    matchesFilter,
    resetCameraSeq: 0,
  });
  stateRef.current.activeFloor = activeFloor;
  stateRef.current.hoveredUnitId = hoveredUnitId;
  stateRef.current.selectedUnitId = selectedUnitId;
  stateRef.current.timeOfDay = timeOfDay;
  stateRef.current.matchesFilter = matchesFilter;

  const [resetTick, setResetTick] = useState(0);
  stateRef.current.resetCameraSeq = resetTick;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    } catch {
      setWebglError("3D-ускорение WebGL недоступно в этом браузере.");
      return;
    }

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 360);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(SUN_PRESETS.day.bg);
    scene.fog = new THREE.FogExp2(SUN_PRESETS.day.fog, 0.014);

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.2, 180);
    const multiBuilding = buildings.length > 1;
    const defaultCamPos = new THREE.Vector3(multiBuilding ? 24 : 18, multiBuilding ? 17 : 14, multiBuilding ? 24 : 19);
    const defaultTarget = new THREE.Vector3(0, 5.2, 0);
    camera.position.copy(defaultCamPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.065;
    controls.target.copy(defaultTarget);
    controls.minDistance = 9;
    controls.maxDistance = 48;
    controls.maxPolarAngle = Math.PI / 2 - 0.06;
    controls.minPolarAngle = 0.22;
    controls.update();

    // Lighting
    const hemiLight = new THREE.HemisphereLight(
      SUN_PRESETS.day.hemiSky,
      SUN_PRESETS.day.hemiGround,
      SUN_PRESETS.day.hemiIntensity
    );
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(SUN_PRESETS.day.sunColor, SUN_PRESETS.day.sunIntensity);
    sunLight.position.set(...SUN_PRESETS.day.pos);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 90;
    const d = 24;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x88b4ff, 0.45);
    rimLight.position.set(-18, 12, -20);
    scene.add(rimLight);

    // Architectural site plinth & surroundings
    const groundGeo = new THREE.CircleGeometry(46, 64);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x0e1118,
      roughness: 0.92,
      metalness: 0.08,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    const grid = new THREE.GridHelper(48, 32, 0x262c3a, 0x171b24);
    grid.position.y = 0.02;
    scene.add(grid);

    // Subtle compass ring around site
    const ringGeo = new THREE.RingGeometry(multiBuilding ? 15.8 : 11.4, multiBuilding ? 16.0 : 11.6, 72);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
    });
    const compassRing = new THREE.Mesh(ringGeo, ringMat);
    compassRing.rotation.x = -Math.PI / 2;
    compassRing.position.y = 0.04;
    scene.add(compassRing);

    // Shared architectural materials (driven by Scene3DConfig palette)
    const palette = FACADE_PALETTES[cfg.facade_style] || FACADE_PALETTES.travertine;
    const travertineMat = new THREE.MeshStandardMaterial({
      color: palette.slab,
      roughness: 0.72,
      metalness: 0.05,
    });
    const darkBronzeMat = new THREE.MeshStandardMaterial({
      color: palette.podium,
      roughness: 0.35,
      metalness: 0.65,
    });
    const slabMat = new THREE.MeshStandardMaterial({
      color: palette.core,
      roughness: 0.55,
      metalness: 0.25,
    });
    const lobbyGlassMat = new THREE.MeshStandardMaterial({
      color: 0xfde68a,
      emissive: 0xd97706,
      emissiveIntensity: 0.25,
      roughness: 0.2,
      metalness: 0.4,
    });
    const treeFoliageMat = new THREE.MeshStandardMaterial({
      color: 0x1f4d3a,
      roughness: 0.85,
      metalness: 0.05,
    });
    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0x3b2f26,
      roughness: 0.9,
    });

    const siteRoot = new THREE.Group();
    siteRoot.rotation.y = (cfg.rotation_deg * Math.PI) / 180;
    scene.add(siteRoot);

    // Optional uploaded .glb model from architect
    let glbCancelled = false;
    if (cfg.glb_url) {
      const loader = new GLTFLoader();
      loader.load(
        cfg.glb_url,
        (gltf) => {
          if (glbCancelled) return;
          const model = gltf.scene;
          const box = new THREE.Box3().setFromObject(model);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);
          const maxDim = Math.max(size.x, size.y, size.z, 0.01);
          const scale = 16 / maxDim;
          model.scale.setScalar(scale);
          model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
          model.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              obj.castShadow = true;
              obj.receiveShadow = true;
            }
          });
          siteRoot.add(model);
        },
        undefined,
        () => {}
      );
    }

    // Build stylized courtyard trees
    if (cfg.show_trees) {
      const treePositions: [number, number][] = multiBuilding
        ? [
            [-13, 6],
            [-12, -7],
            [0, 8.5],
            [0, -8.5],
            [13, 6.5],
            [12.5, -6.5],
          ]
        : [
            [-8.8, 5.2],
            [-8.2, -5.5],
            [8.6, 5.4],
            [8.4, -5.0],
            [0, 8.2],
          ];
      for (const [tx, tz] of treePositions) {
        const tree = new THREE.Group();
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 1.1, 8), trunkMat);
        trunk.position.y = 0.55;
        trunk.castShadow = true;
        const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(0.92, 1), treeFoliageMat);
        crown.position.y = 1.75;
        crown.scale.set(1, 1.15, 1);
        crown.castShadow = true;
        crown.receiveShadow = true;
        tree.add(trunk, crown);
        tree.position.set(tx, 0, tz);
        siteRoot.add(tree);
      }
    }

    // Build each building & interactive floor/unit meshes
    const floorGroups: FloorGroupMeta[] = [];
    const clickableMeshes: THREE.Mesh[] = [];
    const meshMetaMap = new Map<THREE.Mesh, UnitMeshMeta>();
    const disposableGeos: THREE.BufferGeometry[] = [groundGeo, ringGeo];
    const disposableMats: THREE.Material[] = [
      groundMat,
      ringMat,
      travertineMat,
      darkBronzeMat,
      slabMat,
      lobbyGlassMat,
      treeFoliageMat,
      trunkMat,
    ];

    const floorHeight = Math.max(1.1, Math.min(2.6, cfg.floor_height || 1.65));
    const podiumHeight = 1.85;
    const bldgWidth = Math.max(7, Math.min(18, cfg.building_width || 10.6));
    const bldgDepth = Math.max(4.5, Math.min(14, cfg.building_depth || 6.8));
    const spacingX = Math.max(bldgWidth + 1.8, Math.min(24, cfg.block_spacing || 14.2));

    if (!cfg.glb_url) buildings.forEach((bName, bIdx) => {
      const offsetX = buildings.length === 1 ? 0 : (bIdx - (buildings.length - 1) / 2) * spacingX;
      const bUnits = data.units.filter((u) => (u.building || "Блок А") === bName);
      const bFloors = Array.from(new Set(bUnits.map((u) => u.floor))).sort((a, b) => a - b);
      const minFl = bFloors[0] ?? 2;
      const maxFl = bFloors[bFloors.length - 1] ?? Math.max(data.project.floors_count || 6, 6);

      // Podium / Ground-floor lobby
      const podiumGeo = new THREE.BoxGeometry(bldgWidth + 0.8, podiumHeight, bldgDepth + 0.8);
      disposableGeos.push(podiumGeo);
      const podium = new THREE.Mesh(podiumGeo, darkBronzeMat);
      podium.position.set(offsetX, podiumHeight / 2, 0);
      podium.castShadow = true;
      podium.receiveShadow = true;
      siteRoot.add(podium);

      // Warm lit lobby windows
      const lobbyWinGeo = new THREE.BoxGeometry(bldgWidth - 0.8, podiumHeight * 0.62, bldgDepth + 0.86);
      disposableGeos.push(lobbyWinGeo);
      const lobbyWin = new THREE.Mesh(lobbyWinGeo, lobbyGlassMat);
      lobbyWin.position.set(offsetX, podiumHeight * 0.48, 0);
      siteRoot.add(lobbyWin);

      // Each residential floor
      const allFloorNumbers: number[] = [];
      for (let f = minFl; f <= maxFl; f++) allFloorNumbers.push(f);

      allFloorNumbers.forEach((floorNum, idx) => {
        const baseY = podiumHeight + idx * floorHeight;
        const fGroup = new THREE.Group();
        fGroup.position.set(offsetX, baseY, 0);

        // Floor architectural slab (cantilevered travertine balcony ledge)
        const slabGeo = new THREE.BoxGeometry(bldgWidth + 0.55, 0.2, bldgDepth + 0.55);
        disposableGeos.push(slabGeo);
        const slab = new THREE.Mesh(slabGeo, travertineMat);
        slab.position.y = 0.1;
        slab.castShadow = true;
        slab.receiveShadow = true;
        fGroup.add(slab);

        // Central elevator/stair core
        const coreGeo = new THREE.BoxGeometry(1.9, floorHeight - 0.22, 2.2);
        disposableGeos.push(coreGeo);
        const core = new THREE.Mesh(coreGeo, slabMat);
        core.position.set(0, floorHeight / 2 + 0.05, 0);
        fGroup.add(core);

        // Corner vertical architectural columns
        const colGeo = new THREE.BoxGeometry(0.32, floorHeight, 0.32);
        disposableGeos.push(colGeo);
        const cxOff = bldgWidth / 2 + 0.1;
        const czOff = bldgDepth / 2 + 0.1;
        for (const [cx, cz] of [
          [-cxOff, -czOff],
          [cxOff, -czOff],
          [-cxOff, czOff],
          [cxOff, czOff],
        ]) {
          const col = new THREE.Mesh(colGeo, travertineMat);
          col.position.set(cx, floorHeight / 2, cz);
          col.castShadow = true;
          fGroup.add(col);
        }

        // Apartments on this floor
        const fUnits = bUnits.filter((u) => u.floor === floorNum);
        const unitCount = fUnits.length;

        if (unitCount > 0) {
          const cols = Math.min(unitCount, 2);
          const rows = Math.ceil(unitCount / cols);
          const pad = 0.28;
          const cellW = (bldgWidth - pad * (cols + 1)) / cols;
          const cellD = (bldgDepth - pad * (rows + 1)) / rows;

          fUnits.forEach((unit, uIdx) => {
            const c = uIdx % cols;
            const r = Math.floor(uIdx / cols);
            const ux = -bldgWidth / 2 + pad + cellW / 2 + c * (cellW + pad);
            const uz = -bldgDepth / 2 + pad + cellD / 2 + r * (cellD + pad);

            const unitGeo = new THREE.BoxGeometry(cellW - 0.06, floorHeight - 0.28, cellD - 0.06);
            disposableGeos.push(unitGeo);

            const mat = new THREE.MeshStandardMaterial({
              color: getUnitColorHex(unit, true, false, false),
              roughness: 0.26,
              metalness: 0.18,
              transparent: true,
              opacity: 0.88,
            });
            disposableMats.push(mat);

            const mesh = new THREE.Mesh(unitGeo, mat);
            mesh.position.set(ux, floorHeight / 2 + 0.04, uz);
            mesh.castShadow = true;
            mesh.receiveShadow = true;

            // Crisp architectural edge outline so every apartment volume is sharply legible
            const edgesGeo = new THREE.EdgesGeometry(unitGeo);
            const edgesMat = new THREE.LineBasicMaterial({
              color: 0xffffff,
              transparent: true,
              opacity: 0.24,
            });
            disposableGeos.push(edgesGeo);
            disposableMats.push(edgesMat);
            const edges = new THREE.LineSegments(edgesGeo, edgesMat);
            mesh.add(edges);

            fGroup.add(mesh);
            clickableMeshes.push(mesh);
            meshMetaMap.set(mesh, {
              unit,
              building: bName,
              floor: floorNum,
              baseMat: mat,
            });
          });
        } else {
          // Architectural placeholder floor volume if a floor has no seeded units yet
          const phGeo = new THREE.BoxGeometry(bldgWidth - 0.3, floorHeight - 0.26, bldgDepth - 0.3);
          disposableGeos.push(phGeo);
          const ph = new THREE.Mesh(phGeo, slabMat);
          ph.position.y = floorHeight / 2 + 0.04;
          ph.castShadow = true;
          fGroup.add(ph);
        }

        siteRoot.add(fGroup);
        floorGroups.push({ building: bName, floor: floorNum, group: fGroup, baseY });
      });

      // Rooftop architectural crown
      const roofY = podiumHeight + allFloorNumbers.length * floorHeight;
      const roofGroup = new THREE.Group();
      roofGroup.position.set(offsetX, roofY, 0);

      const roofSlabGeo = new THREE.BoxGeometry(bldgWidth + 0.7, 0.34, bldgDepth + 0.7);
      const parapetGeo = new THREE.BoxGeometry(bldgWidth - 1.8, 0.75, bldgDepth - 1.8);
      disposableGeos.push(roofSlabGeo, parapetGeo);
      const roofSlab = new THREE.Mesh(roofSlabGeo, travertineMat);
      roofSlab.position.y = 0.17;
      roofSlab.castShadow = true;
      const parapet = new THREE.Mesh(parapetGeo, darkBronzeMat);
      parapet.position.y = 0.65;
      parapet.castShadow = true;
      roofGroup.add(roofSlab, parapet);
      siteRoot.add(roofGroup);
      floorGroups.push({ building: bName, floor: 999, group: roofGroup, baseY: roofY });
    });

    // Raycaster for hover + click
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2(-99, -99);
    let pointerDownPos = { x: 0, y: 0 };

    function updatePointer(ev: PointerEvent) {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    }

    function pickMesh(): THREE.Mesh | null {
      raycaster.setFromCamera(pointer, camera);
      const visibleClickables = clickableMeshes.filter((m) => m.parent?.visible !== false);
      const hits = raycaster.intersectObjects(visibleClickables, false);
      return hits.length ? (hits[0].object as THREE.Mesh) : null;
    }

    function onPointerMove(ev: PointerEvent) {
      updatePointer(ev);
      const hit = pickMesh();
      const meta = hit ? meshMetaMap.get(hit) : undefined;
      const nextId = meta ? meta.unit.id : null;
      renderer.domElement.style.cursor = nextId ? "pointer" : "grab";
      if (stateRef.current.hoveredUnitId !== nextId) {
        setHoveredUnitId(nextId);
      }
    }

    function onPointerDown(ev: PointerEvent) {
      pointerDownPos = { x: ev.clientX, y: ev.clientY };
      renderer.domElement.style.cursor = "grabbing";
    }

    function onPointerUp(ev: PointerEvent) {
      const dist = Math.hypot(ev.clientX - pointerDownPos.x, ev.clientY - pointerDownPos.y);
      renderer.domElement.style.cursor = "grab";
      if (dist > 6) return; // Ignore orbit drag
      updatePointer(ev);
      const hit = pickMesh();
      const meta = hit ? meshMetaMap.get(hit) : undefined;
      if (meta) {
        setSelectedUnitId(meta.unit.id);
        setActiveFloor(meta.floor);
      }
    }

    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointerup", onPointerUp);

    // Responsive ResizeObserver
    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(container.clientWidth, 320);
      const h = Math.max(container.clientHeight, 360);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // Smooth animation loop
    let animId = 0;
    let lastResetSeq = stateRef.current.resetCameraSeq;
    let cameraLerpTargetPos: THREE.Vector3 | null = null;
    let cameraLerpLookAt: THREE.Vector3 | null = null;
    let lastActiveFloor: number | null = null;

    const targetSunPos = new THREE.Vector3(...SUN_PRESETS.day.pos);
    const targetSunColor = new THREE.Color(SUN_PRESETS.day.sunColor);
    const targetBg = new THREE.Color(SUN_PRESETS.day.bg);

    function animate() {
      animId = requestAnimationFrame(animate);
      const st = stateRef.current;

      // Handle camera reset trigger
      if (st.resetCameraSeq !== lastResetSeq) {
        lastResetSeq = st.resetCameraSeq;
        cameraLerpTargetPos = defaultCamPos.clone();
        cameraLerpLookAt = defaultTarget.clone();
      }

      // Smooth camera glide when isolating a floor
      if (st.activeFloor !== lastActiveFloor) {
        lastActiveFloor = st.activeFloor;
        if (st.activeFloor !== null) {
          const flGroup = floorGroups.find((fg) => fg.floor === st.activeFloor);
          const focusY = flGroup ? flGroup.baseY + 0.8 : 5;
          cameraLerpTargetPos = new THREE.Vector3(
            multiBuilding ? 17 : 13,
            focusY + 11.5,
            multiBuilding ? 17 : 13
          );
          cameraLerpLookAt = new THREE.Vector3(0, focusY, 0);
        } else {
          cameraLerpTargetPos = defaultCamPos.clone();
          cameraLerpLookAt = defaultTarget.clone();
        }
      }

      if (cameraLerpTargetPos && cameraLerpLookAt) {
        camera.position.lerp(cameraLerpTargetPos, 0.08);
        controls.target.lerp(cameraLerpLookAt, 0.08);
        if (
          camera.position.distanceTo(cameraLerpTargetPos) < 0.15 &&
          controls.target.distanceTo(cameraLerpLookAt) < 0.15
        ) {
          cameraLerpTargetPos = null;
          cameraLerpLookAt = null;
        }
      }

      // Smooth Sun & Time-of-Day transitions
      const preset = SUN_PRESETS[st.timeOfDay];
      targetSunPos.set(...preset.pos);
      sunLight.position.lerp(targetSunPos, 0.06);
      targetSunColor.setHex(preset.sunColor);
      sunLight.color.lerp(targetSunColor, 0.06);
      sunLight.intensity += (preset.sunIntensity - sunLight.intensity) * 0.06;
      hemiLight.intensity += (preset.hemiIntensity - hemiLight.intensity) * 0.06;
      targetBg.setHex(preset.bg);
      (scene.background as THREE.Color).lerp(targetBg, 0.06);
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.lerp(targetBg, 0.06);
      }

      // Floor Cutaway animation (lift & hide floors above activeFloor)
      for (const fg of floorGroups) {
        const isAbove = st.activeFloor !== null && fg.floor > st.activeFloor;
        const targetY = isAbove ? fg.baseY + 7.5 : fg.baseY;
        fg.group.position.y += (targetY - fg.group.position.y) * 0.12;
        fg.group.visible = !isAbove || fg.group.position.y < fg.baseY + 5.2;
      }

      // Live unit colors, hover & filter dimming
      for (const [, meta] of meshMetaMap) {
        const matches = st.matchesFilter(meta.unit);
        const isHovered = st.hoveredUnitId === meta.unit.id;
        const isSelected = st.selectedUnitId === meta.unit.id;
        const hex = getUnitColorHex(meta.unit, matches, isHovered, isSelected);
        meta.baseMat.color.lerp(new THREE.Color(hex), 0.18);
        const targetOpacity =
          isSelected || isHovered
            ? 0.98
            : meta.unit.status === "available" && !matches
              ? 0.34
              : 0.86;
        meta.baseMat.opacity += (targetOpacity - meta.baseMat.opacity) * 0.18;
      }

      controls.update();
      renderer.render(scene, camera);
    }

    animate();

    return () => {
      glbCancelled = true;
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      controls.dispose();
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
      renderer.dispose();
    };
  }, [
    data.project.id,
    buildings,
    data.units,
    data.project.floors_count,
    cfg.facade_style,
    cfg.building_width,
    cfg.building_depth,
    cfg.floor_height,
    cfg.block_spacing,
    cfg.rotation_deg,
    cfg.show_trees,
    cfg.glb_url,
  ]);

  if (webglError) {
    return (
      <div className="b3d-fallback">
        <p>{webglError}</p>
      </div>
    );
  }

  return (
    <div className="b3d-shell stage-enter">
      <div ref={mountRef} className="b3d-canvas-host" aria-label={`Интерактивная 3D-карта ${data.project.name}`} />

      {/* TOP-LEFT: SUN & LIGHTING CONTROLS */}
      <div className="b3d-top-left">
        <div className="b3d-sun-pill" role="group" aria-label="Освещение и время суток">
          <button
            type="button"
            className={timeOfDay === "morning" ? "active" : ""}
            onClick={() => setTimeOfDay("morning")}
            title="Утреннее солнце"
          >
            <Sunrise size={14} /> Утро
          </button>
          <button
            type="button"
            className={timeOfDay === "day" ? "active" : ""}
            onClick={() => setTimeOfDay("day")}
            title="Дневной свет"
          >
            <Sun size={14} /> День
          </button>
          <button
            type="button"
            className={timeOfDay === "sunset" ? "active" : ""}
            onClick={() => setTimeOfDay("sunset")}
            title="Закатное солнце"
          >
            <Sunset size={14} /> Закат
          </button>
        </div>

        <button
          type="button"
          className="b3d-reset-btn"
          onClick={() => {
            setActiveFloor(null);
            setSelectedUnitId(null);
            setResetTick((t) => t + 1);
          }}
          title="Вернуть общий вид 3D-дома"
        >
          <RotateCcw size={13} /> Весь дом
        </button>
      </div>

      {/* RIGHT: FLOOR CUTAWAY RAIL */}
      <div className="b3d-floor-rail" role="group" aria-label="Разрез по этажам">
        <span className="b3d-rail-title">
          <Layers size={12} /> Этажи
        </span>
        <button
          type="button"
          className={activeFloor === null ? "active" : ""}
          onClick={() => setActiveFloor(null)}
        >
          Все
        </button>
        {floors.map((fl) => {
          const freeOnFloor = data.units.filter(
            (u) => u.floor === fl && u.status === "available" && matchesFilter(u)
          ).length;
          return (
            <button
              key={fl}
              type="button"
              className={activeFloor === fl ? "active" : ""}
              onClick={() => setActiveFloor(fl)}
              title={`Разрез ${fl} этажа · свободно ${freeOnFloor}`}
            >
              <span>{fl}</span>
              <small>{freeOnFloor}</small>
            </button>
          );
        })}
      </div>

      {/* BOTTOM-LEFT: LEGEND & HOVER PREVIEW */}
      <div className="b3d-bottom-left">
        {hoveredUnit && hoveredUnit.id !== selectedUnit?.id ? (
          <div className="b3d-hover-card">
            <div className="b3d-hc-top">
              <strong className="mono">Кв. {hoveredUnit.code}</strong>
              <span style={{ color: STATUS_META[hoveredUnit.status].color }}>
                {STATUS_META[hoveredUnit.status].label}
              </span>
            </div>
            <div className="b3d-hc-meta mono">
              {hoveredUnit.building} · {hoveredUnit.floor} эт. · {hoveredUnit.rooms}К · {hoveredUnit.area} м²
            </div>
            <div className="b3d-hc-price mono">{formatMoney(hoveredUnit.price)}</div>
          </div>
        ) : (
          <div className="b3d-legend">
            <span><i style={{ background: "#10b981" }} /> Свободно</span>
            <span><i style={{ background: "#d97706" }} /> Бронь</span>
            <span><i style={{ background: "#334155" }} /> Продано</span>
            <span className="b3d-hint">
              <Compass size={12} /> Вращайте мышкой · кликните квартиру
            </span>
          </div>
        )}
      </div>

      {/* SELECTED UNIT INSPECTOR CARD */}
      {selectedUnit && (
        <aside className="b3d-unit-card stage-enter" aria-label={`Квартира ${selectedUnit.code}`}>
          <div className="b3d-uc-head">
            <div>
              <span className="b3d-uc-status" style={{ color: STATUS_META[selectedUnit.status].color }}>
                {STATUS_META[selectedUnit.status].label}
              </span>
              <h3 className="mono">Кв. {selectedUnit.code}</h3>
            </div>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setSelectedUnitId(null)}
              aria-label="Закрыть карточку"
            >
              <X size={16} />
            </button>
          </div>

          <div className="b3d-uc-grid mono">
            <div>
              <span>Корпус</span>
              <strong>{selectedUnit.building}</strong>
            </div>
            <div>
              <span>Этаж</span>
              <strong>{selectedUnit.floor}</strong>
            </div>
            <div>
              <span>Комнат</span>
              <strong>{selectedUnit.rooms}К</strong>
            </div>
            <div>
              <span>Площадь</span>
              <strong>{selectedUnit.area} м²</strong>
            </div>
          </div>

          <div className="b3d-uc-price-box">
            <strong className="mono">{formatMoney(selectedUnit.price)}</strong>
            <span className="mono">{formatMoney(selectedUnit.price_per_m2)} / м²</span>
          </div>

          <div className="b3d-uc-actions">
            <button
              type="button"
              className="lux-btn-gold"
              style={{ width: "100%", justifyContent: "center" }}
              onClick={() => onOpenEstimate(selectedUnit)}
            >
              <Calculator size={15} /> Рассчитать смету
            </button>
            <div className="b3d-uc-subactions">
              <button
                type="button"
                className={`b3d-sec-btn ${shortlistIds.includes(selectedUnit.id) ? "active" : ""}`}
                onClick={() => onToggleShortlist(selectedUnit.id)}
              >
                <Heart
                  size={14}
                  fill={shortlistIds.includes(selectedUnit.id) ? "currentColor" : "none"}
                />
                {shortlistIds.includes(selectedUnit.id) ? "В сравнении" : "Сравнить"}
              </button>
              {selectedUnit.status !== "sold" && (
                <button
                  type="button"
                  className="b3d-sec-btn primary"
                  onClick={() => onBookUnit(selectedUnit)}
                >
                  {selectedUnit.status === "available" ? "Забронировать" : "Оставить заявку"}
                </button>
              )}
            </div>
          </div>
        </aside>
      )}
    </div>
  );
};
