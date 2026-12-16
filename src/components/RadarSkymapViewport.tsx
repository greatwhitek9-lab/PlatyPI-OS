import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';
import {
  advanceAirborneTrack,
  GlobalAircraftTrack,
  GlobalAntennaSite,
  latLonAltToCartesian,
  LocalSkyContact,
  RadarViewMode,
  resolveRfPlotPosition,
  RfContact,
  satelliteSkyDomePosition,
  SelectedSkymapEntity,
} from '../utils/radarSkymapLogic';
import type { LiveSatelliteTrack } from '../utils/satelliteTrackerEngine';
import {
  buildBleNodeModel,
  buildDroneModel,
  buildGlobalAircraftModel,
  buildHelicopterModel,
  buildSatelliteModel,
  buildWifiApModel,
  createEarthCanvasTexture,
  createRadarFloorTexture,
  createStarfieldInstancedMesh,
  detectSoftwareWebGL,
} from '../utils/radarSceneBuilders';

interface RadarSkymapViewportProps {
  mode: RadarViewMode;
  userLat: number | null;
  userLon: number | null;
  locationBadge: string;
  continuousMonitoringActive?: boolean;
  rfContacts: RfContact[];
  rfRangeM: number;
  skyContacts: LocalSkyContact[];
  aircraftTracks: GlobalAircraftTrack[];
  antennaSites: GlobalAntennaSite[];
  satellites?: LiveSatelliteTrack[];
  selectedEntity: SelectedSkymapEntity | null;
  onSelectEntity: (entity: SelectedSkymapEntity) => void;
  onChangeMode: (mode: RadarViewMode) => void;
  rfFilter: 'all' | 'wifi-ap' | 'ble-device';
  onChangeRfFilter: (f: 'all' | 'wifi-ap' | 'ble-device') => void;
  onChangeRfRangeM: (r: number) => void;
  skyFilter: 'all' | 'drone' | 'helicopter';
  onChangeSkyFilter: (f: 'all' | 'drone' | 'helicopter') => void;
  globalFilter: 'all' | 'aircraft' | 'antenna';
  onChangeGlobalFilter: (f: 'all' | 'aircraft' | 'antenna') => void;
}

type CameraPreset = 'overview' | 'top' | 'horizon' | 'my-location';

const GLOBE_RADIUS = 5.4;

// Pre-allocated scratch helpers (zero GC inside geometry alignment)
const _vA = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();

function getPresetCameraVectors(
  mode: RadarViewMode,
  preset: CameraPreset,
  userLat: number | null,
  userLon: number | null
): { pos: THREE.Vector3; target: THREE.Vector3 } {
  if (mode === 'global-skymap') {
    const focusLat = userLat ?? 25;
    const focusLon = userLon ?? -20;

    if (preset === 'my-location') {
      const me = latLonAltToCartesian(focusLat, focusLon, GLOBE_RADIUS * 2.75, 0);
      return { pos: new THREE.Vector3(me.x, me.y + 0.9, me.z), target: new THREE.Vector3(0, 0, 0) };
    }
    if (preset === 'top') {
      return { pos: new THREE.Vector3(0.4, 16.5, 2.5), target: new THREE.Vector3(0, 0, 0) };
    }
    if (preset === 'horizon') {
      const side = latLonAltToCartesian(focusLat * 0.4, focusLon + 18, GLOBE_RADIUS * 2.85, 0);
      return { pos: new THREE.Vector3(side.x, side.y, side.z), target: new THREE.Vector3(0, 0, 0) };
    }
    // Full globe framing centered over the user's real location (or neutral global view until GPS is set)
    const def = latLonAltToCartesian(focusLat, focusLon, GLOBE_RADIUS * 3.05, 0);
    return { pos: new THREE.Vector3(def.x, def.y + 1.0, def.z), target: new THREE.Vector3(0, 0, 0) };
  }

  if (mode === 'drone-heli') {
    if (preset === 'top') {
      return { pos: new THREE.Vector3(0, 23, 1.5), target: new THREE.Vector3(0, 2.5, 0) };
    }
    if (preset === 'horizon') {
      return { pos: new THREE.Vector3(16, 4.5, 16), target: new THREE.Vector3(0, 3.5, 0) };
    }
    return { pos: new THREE.Vector3(14.5, 11.5, 16.5), target: new THREE.Vector3(0, 2.6, 0) };
  }

  // rf-radar
  if (preset === 'top') {
    return { pos: new THREE.Vector3(0, 22, 0.8), target: new THREE.Vector3(0, 0.5, 0) };
  }
  if (preset === 'horizon') {
    return { pos: new THREE.Vector3(14, 4.2, 13.5), target: new THREE.Vector3(0, 1.2, 0) };
  }
  return { pos: new THREE.Vector3(12.2, 10.2, 13.8), target: new THREE.Vector3(0, 1.0, 0) };
}

function disposeObjectTree(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose());
      } else {
        mesh.material.dispose();
      }
    }
  });
}

export const RadarSkymapViewport: React.FC<RadarSkymapViewportProps> = ({
  mode,
  userLat,
  userLon,
  locationBadge,
  continuousMonitoringActive = false,
  rfContacts,
  rfRangeM,
  skyContacts,
  aircraftTracks,
  antennaSites,
  satellites = [],
  selectedEntity,
  onSelectEntity,
  onChangeMode,
  rfFilter,
  onChangeRfFilter,
  onChangeRfRangeM,
  skyFilter,
  onChangeSkyFilter,
  globalFilter,
  onChangeGlobalFilter,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [dockOpen, setDockOpen] = useState(true);

  const onSelectRef = useRef(onSelectEntity);
  onSelectRef.current = onSelectEntity;

  const sceneRef = useRef<THREE.Scene | null>(null);
  const dynamicGroupRef = useRef<THREE.Group | null>(null);
  const interactablesRef = useRef<THREE.Object3D[]>([]);
  const globeGroupRef = useRef<THREE.Group | null>(null);

  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraGoalPosRef = useRef<THREE.Vector3 | null>(null);
  const cameraGoalTargetRef = useRef<THREE.Vector3 | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const modeRef = useRef<RadarViewMode>(mode);
  modeRef.current = mode;
  const userLatRef = useRef<number | null>(userLat);
  userLatRef.current = userLat;
  const userLonRef = useRef<number | null>(userLon);
  userLonRef.current = userLon;
  const continuousRef = useRef<boolean>(continuousMonitoringActive);
  continuousRef.current = continuousMonitoringActive;

  const triggerCameraPreset = (preset: CameraPreset, immediate = false) => {
    const { pos, target } = getPresetCameraVectors(
      modeRef.current,
      preset,
      userLatRef.current,
      userLonRef.current
    );
    if (immediate && cameraRef.current && controlsRef.current) {
      cameraGoalPosRef.current = null;
      cameraGoalTargetRef.current = null;
      cameraRef.current.position.copy(pos);
      controlsRef.current.target.copy(target);
      controlsRef.current.update();
      return;
    }
    cameraGoalPosRef.current = pos;
    cameraGoalTargetRef.current = target;
  };

  // Keyboard shortcut 'H' to toggle Zen/Cinema dock
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key.toLowerCase() === 'h' &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement) &&
        !(e.target instanceof HTMLSelectElement)
      ) {
        setDockOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Initialize persistent WebGLRenderer + Scene + Lighting + Controls ONCE
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = container.clientWidth || 960;
    const height = container.clientHeight || 540;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060a0f);
    scene.fog = new THREE.FogExp2(0x060a0f, 0.011);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 220);
    const initialCam = getPresetCameraVectors(
      modeRef.current,
      'overview',
      userLatRef.current,
      userLonRef.current
    );
    camera.position.copy(initialCam.pos);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    rendererRef.current = renderer;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Mandatory studio environment map on every device
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    // Warm/cool 3-point tactical cockpit lighting
    const hemiLight = new THREE.HemisphereLight(0x88d4e8, 0x1b1410, 0.95);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffdcb8, 1.9);
    keyLight.position.set(16, 22, 14);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 60;
      keyLight.shadow.camera.left = -16;
      keyLight.shadow.camera.right = 16;
      keyLight.shadow.camera.top = 16;
      keyLight.shadow.camera.bottom = -16;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x14b8a6, 0.85);
    rimLight.position.set(-16, 10, -14);
    scene.add(rimLight);

    // Subtle deep-space starfield backdrop via InstancedMesh
    const starfield = createStarfieldInstancedMesh(220, 46);
    scene.add(starfield);

    const dynamicGroup = new THREE.Group();
    scene.add(dynamicGroup);
    dynamicGroupRef.current = dynamicGroup;

    const controls = new OrbitControls(camera, renderer.domElement);
    controlsRef.current = controls;
    controls.target.copy(initialCam.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 6.5;
    controls.maxDistance = 40;
    controls.maxPolarAngle = Math.PI * 0.92;
    controls.update();

    // Cancel smooth camera preset transition as soon as user grabs controls
    controls.addEventListener('start', () => {
      cameraGoalPosRef.current = null;
      cameraGoalTargetRef.current = null;
    });

    // Raycasting on dedicated click proxy spheres
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const handlePointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const handlePointerUp = (e: PointerEvent) => {
      const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (moved > 6) return; // Was an orbit drag, not a click

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(interactablesRef.current, false);
      if (hits.length > 0) {
        const entity = hits[0].object.userData.entity as SelectedSkymapEntity | undefined;
        if (entity) {
          onSelectRef.current(entity);
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    const handleResize = () => {
      const w = container.clientWidth || 960;
      const h = container.clientHeight || 540;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    // Software WebGL GPU fence pacing + continuous animation loop
    const startTimeMs = performance.now();
    let lastTimeMs = startTimeMs;
    let disposed = false;
    let frameId = 0;

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 6);
    }

    function tick() {
      if (disposed) return;
      const nowMs = performance.now();
      const delta = Math.min(0.1, Math.max(0.001, (nowMs - lastTimeMs) / 1000));
      lastTimeMs = nowMs;

      // Smooth camera preset damping (maintaining safe orbital radius around Earth globe)
      if (cameraGoalPosRef.current && cameraGoalTargetRef.current) {
        const alpha = 1 - Math.exp(-5.5 * delta);
        camera.position.lerp(cameraGoalPosRef.current, alpha);
        if (modeRef.current === 'global-skymap') {
          const minOrbit = GLOBE_RADIUS * 2.55;
          if (camera.position.length() < minOrbit) {
            camera.position.setLength(minOrbit);
          }
        }
        controls.target.lerp(cameraGoalTargetRef.current, alpha);
        if (
          camera.position.distanceTo(cameraGoalPosRef.current) < 0.08 &&
          controls.target.distanceTo(cameraGoalTargetRef.current) < 0.08
        ) {
          cameraGoalPosRef.current = null;
          cameraGoalTargetRef.current = null;
        }
      }

      controls.update();

      // ZERO-SIMULATION GUARANTEE: Do NOT animate fake radar sweeps, circular aircraft orbits,
      // dead-reckoned arc projections, or drifting globe offsets. Render exact received coordinates only.

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    // Start on next animation frame so React finishes populating dynamicGroupRef before frame 0
    frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      controls.dispose();
      envTarget.dispose();
      disposeObjectTree(scene);
      renderer.dispose();
    };
  }, []);

  // Rebuild dynamic scene contents whenever mode, area, filters, or selection change
  useEffect(() => {
    const group = dynamicGroupRef.current;
    const renderer = rendererRef.current;
    if (!group || !renderer) return;

    disposeObjectTree(group);
    group.clear();
    interactablesRef.current = [];
    globeGroupRef.current = null;

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const selectedId =
      selectedEntity?.mode === mode ? selectedEntity.contact.id : null;

    if (mode === 'rf-radar') {
      // Base tactical radar platform
      const floorTex = createRadarFloorTexture(maxAniso);
      const floorMat = new THREE.MeshStandardMaterial({
        map: floorTex,
        color: 0xffffff,
        metalness: 0.25,
        roughness: 0.65,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const floorDisc = new THREE.Mesh(new THREE.CircleGeometry(11.6, 64), floorMat);
      floorDisc.rotation.x = -Math.PI / 2;
      floorDisc.position.y = 0;
      group.add(floorDisc);

      // Outer beveled steel rim
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(11.65, 0.16, 12, 64),
        new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.85, roughness: 0.25 })
      );
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.08;
      group.add(rim);

      // Center PlatyPi sensor tripod beacon
      const centerPod = new THREE.Group();
      const centerBase = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.6, 0.25, 8),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.35 })
      );
      centerBase.position.y = 0.125;
      const centerCore = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 16, 12),
        new THREE.MeshStandardMaterial({
          color: 0xe65c2e,
          emissive: 0xe65c2e,
          emissiveIntensity: 1.1,
          roughness: 0.2,
        })
      );
      centerCore.position.y = 0.42;
      centerPod.add(centerBase, centerCore);
      group.add(centerPod);

      // Translucent hemispherical RF dome wireframe (no synthetic sweeping wedge)
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(11.5, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshBasicMaterial({
          color: 0x1e3a4c,
          wireframe: true,
          transparent: true,
          opacity: 0.14,
          depthWrite: false,
        })
      );
      group.add(dome);

      // Plot triangulated GPS/AoA contacts at exact azimuth, plus built-in host omni Wi-Fi/BLE
      // detections on their measured RSSI distance ring so host internal radios visually plot onto PlatyPiOS.
      for (const contact of rfContacts) {
        const isSelected = contact.id === selectedId;
        const resolved = resolveRfPlotPosition(contact, rfRangeM, 10.8);
        const pos = resolved.position;

        const model =
          contact.kind === 'wifi-ap'
            ? buildWifiApModel(contact.encryptionSafe, isSelected)
            : buildBleNodeModel(contact.encryptionSafe, isSelected);
        model.position.set(pos.x, pos.y, pos.z);
        if (isSelected) model.scale.setScalar(1.22);
        group.add(model);

        // Vertical drop line + contact grounding disc
        const stemGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(pos.x, 0.03, pos.z),
          new THREE.Vector3(pos.x, pos.y, pos.z),
        ]);
        const stemColor = isSelected
          ? 0xf59e0b
          : contact.kind === 'wifi-ap'
          ? 0x14b8a6
          : 0x38bdf8;
        group.add(
          new THREE.Line(
            stemGeo,
            new THREE.LineBasicMaterial({
              color: stemColor,
              transparent: true,
              opacity: resolved.isOmniEstimatedBearing ? 0.45 : 0.72,
            })
          )
        );

        const contactDisc = new THREE.Mesh(
          new THREE.RingGeometry(0.22, 0.36, 18),
          new THREE.MeshBasicMaterial({
            color: resolved.isOmniEstimatedBearing && !isSelected ? 0xf59e0b : stemColor,
            transparent: true,
            opacity: resolved.isOmniEstimatedBearing ? 0.52 : 0.78,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        contactDisc.rotation.x = -Math.PI / 2;
        contactDisc.position.set(pos.x, 0.03, pos.z);
        group.add(contactDisc);

        // Clickable raycast proxy sphere
        const proxy = new THREE.Mesh(
          new THREE.SphereGeometry(0.9, 8, 8),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        proxy.position.set(pos.x, pos.y + 0.3, pos.z);
        proxy.userData.entity = { mode: 'rf-radar', contact } as SelectedSkymapEntity;
        group.add(proxy);
        interactablesRef.current.push(proxy);
      }
    } else if (mode === 'drone-heli') {
      // Low-altitude airspace floor + concentric distance rings + 400ft UAS ceiling ring
      const floorTex = createRadarFloorTexture(maxAniso);
      const floorDisc = new THREE.Mesh(
        new THREE.CircleGeometry(12.6, 64),
        new THREE.MeshStandardMaterial({
          map: floorTex,
          color: 0xffffff,
          metalness: 0.2,
          roughness: 0.72,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        })
      );
      floorDisc.rotation.x = -Math.PI / 2;
      group.add(floorDisc);

      // Selected-area center sensor beacon (zero fake skyline buildings)
      const originBeacon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.48, 0.35, 12),
        new THREE.MeshStandardMaterial({
          color: 0xe65c2e,
          emissive: 0xe65c2e,
          emissiveIntensity: 0.8,
          metalness: 0.5,
          roughness: 0.35,
        })
      );
      originBeacon.position.y = 0.175;
      group.add(originBeacon);

      // 400 ft UAS altitude reference ring (y = 3.7)
      const uasRing = new THREE.Mesh(
        new THREE.TorusGeometry(12.2, 0.045, 8, 64),
        new THREE.MeshBasicMaterial({ color: 0xe65c2e, transparent: true, opacity: 0.6 })
      );
      uasRing.rotation.x = Math.PI / 2;
      uasRing.position.y = 3.7;
      group.add(uasRing);

      // 1500 ft Helicopter Corridor reference ring (y = 6.8)
      const heliRing = new THREE.Mesh(
        new THREE.TorusGeometry(12.2, 0.045, 8, 64),
        new THREE.MeshBasicMaterial({ color: 0x14b8a6, transparent: true, opacity: 0.5 })
      );
      heliRing.rotation.x = Math.PI / 2;
      heliRing.position.y = 6.8;
      group.add(heliRing);

      // Translucent airspace dome
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(12.5, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshBasicMaterial({
          color: 0x14b8a6,
          wireframe: true,
          transparent: true,
          opacity: 0.1,
          depthWrite: false,
        })
      );
      group.add(dome);

      // Plot each live received selected-area aircraft/UAS at its EXACT received bearing, range, altitude & heading (zero fake orbits)
      for (const contact of skyContacts) {
        const isSelected = contact.id === selectedId;
        const model =
          contact.kind === 'drone'
            ? buildDroneModel(isSelected)
            : buildHelicopterModel(isSelected);
        if (isSelected) model.scale.setScalar(1.22);

        const truePos = advanceAirborneTrack(contact, 0);
        model.position.set(truePos.position.x, truePos.position.y, truePos.position.z);
        model.rotation.y = truePos.headingRad;

        // Vertical altitude stem to true ground projection
        const stem = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(truePos.position.x, 0.04, truePos.position.z),
            new THREE.Vector3(truePos.position.x, truePos.position.y, truePos.position.z),
          ]),
          new THREE.LineBasicMaterial({
            color: isSelected ? 0xf59e0b : contact.kind === 'drone' ? 0xe65c2e : 0x14b8a6,
            transparent: true,
            opacity: 0.65,
          })
        );
        group.add(stem);

        // Ground-projection marker ring
        const groundRing = new THREE.Mesh(
          new THREE.RingGeometry(0.18, 0.3, 18),
          new THREE.MeshBasicMaterial({
            color: isSelected ? 0xf59e0b : contact.kind === 'drone' ? 0xe65c2e : 0x14b8a6,
            transparent: true,
            opacity: 0.75,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        groundRing.rotation.x = -Math.PI / 2;
        groundRing.position.set(truePos.position.x, 0.04, truePos.position.z);
        group.add(groundRing);

        // Clickable raycast proxy attached directly to aircraft
        const proxy = new THREE.Mesh(
          new THREE.SphereGeometry(contact.kind === 'helicopter' ? 1.5 : 1.0, 8, 8),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        proxy.userData.entity = { mode: 'drone-heli', contact } as SelectedSkymapEntity;
        model.add(proxy);
        interactablesRef.current.push(proxy);

        group.add(model);
      }

      // Plot live above-horizon GNSS & LEO satellites in the upper sky dome
      const domeSats = satellites.filter((s) => s.elevationDeg >= 0).slice(0, 20);
      for (const sat of domeSats) {
        const isSatSelected =
          selectedEntity &&
          'kind' in selectedEntity &&
          selectedEntity.kind === 'satellite' &&
          selectedEntity.contact.id === sat.id;
        const satPos = satelliteSkyDomePosition(sat.azimuthDeg, sat.elevationDeg, 12.2, sat.altitudeKm);
        const satModel = buildSatelliteModel(sat.category, Boolean(isSatSelected));
        satModel.scale.setScalar(isSatSelected ? 1.65 : 1.3);
        satModel.position.set(satPos.x, satPos.y, satPos.z);
        satModel.lookAt(0, 0.2, 0);

        const linkLine = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(0, 0.35, 0),
            new THREE.Vector3(satPos.x, satPos.y, satPos.z),
          ]),
          new THREE.LineBasicMaterial({
            color: isSatSelected ? 0xf59e0b : sat.category === 'Station' ? 0xf97316 : 0x38bdf8,
            transparent: true,
            opacity: isSatSelected ? 0.75 : 0.24,
          })
        );
        group.add(linkLine);

        const proxy = new THREE.Mesh(
          new THREE.SphereGeometry(0.85, 8, 8),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        proxy.userData.entity = {
          mode: 'drone-heli',
          kind: 'satellite',
          contact: sat,
        } as SelectedSkymapEntity;
        satModel.add(proxy);
        interactablesRef.current.push(proxy);

        group.add(satModel);
      }
    } else {
      // Global 3D Earth Skymap (Aircraft + Antenna Towers)
      const globeGroup = new THREE.Group();
      globeGroupRef.current = globeGroup;
      group.add(globeGroup);

      const { colorMap, bumpMap } = createEarthCanvasTexture(maxAniso);
      const earthMesh = new THREE.Mesh(
        new THREE.SphereGeometry(GLOBE_RADIUS, 48, 32),
        new THREE.MeshStandardMaterial({
          map: colorMap,
          bumpMap,
          bumpScale: 0.08,
          color: 0xffffff,
          metalness: 0.18,
          roughness: 0.68,
        })
      );
      globeGroup.add(earthMesh);

      // Subtle translucent atmosphere halo shell
      const atmo = new THREE.Mesh(
        new THREE.SphereGeometry(GLOBE_RADIUS * 1.045, 36, 24),
        new THREE.MeshBasicMaterial({
          color: 0x14b8a6,
          transparent: true,
          opacity: 0.09,
          side: THREE.BackSide,
          depthWrite: false,
        })
      );
      globeGroup.add(atmo);

      // Equatorial orbital telemetry ring
      const eqRing = new THREE.Mesh(
        new THREE.TorusGeometry(GLOBE_RADIUS * 1.24, 0.018, 8, 96),
        new THREE.MeshBasicMaterial({ color: 0x22384c, transparent: true, opacity: 0.55 })
      );
      eqRing.rotation.x = Math.PI / 2;
      globeGroup.add(eqRing);

      // Render glowing User Sensor Beacon Pin at the user's real coordinates on the 3D Earth globe
      if (userLat !== null && userLon !== null) {
        const userPos = latLonAltToCartesian(userLat, userLon, GLOBE_RADIUS, 0);
        const userBeacon = new THREE.Group();
        userBeacon.position.set(userPos.x, userPos.y, userPos.z);
        _vA.set(userPos.x, userPos.y, userPos.z).normalize();
        _quat.setFromUnitVectors(_up.set(0, 1, 0), _vA);
        userBeacon.quaternion.copy(_quat);

        const pinRing = new THREE.Mesh(
          new THREE.RingGeometry(0.16, 0.28, 24),
          new THREE.MeshBasicMaterial({
            color: 0xe65c2e,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.9,
          })
        );
        pinRing.rotation.x = -Math.PI / 2;
        pinRing.position.y = 0.03;

        const pinMast = new THREE.Mesh(
          new THREE.CylinderGeometry(0.03, 0.05, 0.55, 10),
          new THREE.MeshStandardMaterial({
            color: 0xe65c2e,
            emissive: 0xe65c2e,
            emissiveIntensity: 0.9,
          })
        );
        pinMast.position.y = 0.275;

        const pinOrb = new THREE.Mesh(
          new THREE.SphereGeometry(0.12, 16, 12),
          new THREE.MeshStandardMaterial({
            color: 0x14b8a6,
            emissive: 0x14b8a6,
            emissiveIntensity: 1.2,
          })
        );
        pinOrb.position.y = 0.6;

        userBeacon.add(pinRing, pinMast, pinOrb);
        globeGroup.add(userBeacon);
      }

      // Plot ONLY live received selected-area ADS-B aircraft at their EXACT received lat/lon/altitude (zero fake arcs, zero hardcoded global towers)
      for (const track of aircraftTracks) {
        const isSelected =
          selectedEntity?.mode === 'global-skymap' &&
          selectedEntity.kind === 'aircraft' &&
          selectedEntity.contact.id === track.id;

        const altOffset = 0.08 + (Math.min(45000, Math.max(0, track.cruiseAltitudeFt)) / 45000) * 0.34;
        const surfacePt = latLonAltToCartesian(track.originLat, track.originLon, GLOBE_RADIUS, 0.01);
        const airPt = latLonAltToCartesian(track.originLat, track.originLon, GLOBE_RADIUS, altOffset);

        const stemLine = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(surfacePt.x, surfacePt.y, surfacePt.z),
            new THREE.Vector3(airPt.x, airPt.y, airPt.z),
          ]),
          new THREE.LineBasicMaterial({
            color: isSelected ? 0xf59e0b : 0x14b8a6,
            transparent: true,
            opacity: isSelected ? 0.92 : 0.55,
          })
        );
        globeGroup.add(stemLine);

        const plane = buildGlobalAircraftModel(isSelected);
        if (isSelected) plane.scale.setScalar(1.35);
        plane.position.set(airPt.x, airPt.y, airPt.z);

        // Orient aircraft radially upright over its exact geodetic coordinate
        _vA.set(airPt.x, airPt.y, airPt.z).normalize();
        _quat.setFromUnitVectors(_up.set(0, 1, 0), _vA);
        plane.quaternion.copy(_quat);

        const proxy = new THREE.Mesh(
          new THREE.SphereGeometry(0.48, 8, 8),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        proxy.userData.entity = {
          mode: 'global-skymap',
          kind: 'aircraft',
          contact: track,
        } as SelectedSkymapEntity;
        plane.add(proxy);
        interactablesRef.current.push(proxy);

        globeGroup.add(plane);
      }

      // Plot live orbital satellites around the 3D Earth globe (scaled LEO/MEO shells)
      for (const sat of satellites.slice(0, 32)) {
        const isSatSelected =
          selectedEntity &&
          'kind' in selectedEntity &&
          selectedEntity.kind === 'satellite' &&
          selectedEntity.contact.id === sat.id;

        const altOffset =
          sat.altitudeKm < 2500
            ? 0.58 + (sat.altitudeKm / 2500) * 0.45
            : 1.15 + Math.min(1.2, (sat.altitudeKm - 2500) / 22000);
        const nadirPt = latLonAltToCartesian(sat.lat, sat.lon, GLOBE_RADIUS, 0.02);
        const satPt = latLonAltToCartesian(sat.lat, sat.lon, GLOBE_RADIUS, altOffset);

        const nadirLine = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(nadirPt.x, nadirPt.y, nadirPt.z),
            new THREE.Vector3(satPt.x, satPt.y, satPt.z),
          ]),
          new THREE.LineBasicMaterial({
            color: isSatSelected
              ? 0xf59e0b
              : sat.elevationDeg >= 0
                ? 0x38bdf8
                : 0x334155,
            transparent: true,
            opacity: isSatSelected ? 0.85 : sat.elevationDeg >= 0 ? 0.42 : 0.16,
          })
        );
        globeGroup.add(nadirLine);

        const satMesh = buildSatelliteModel(sat.category, Boolean(isSatSelected));
        satMesh.scale.setScalar(isSatSelected ? 0.92 : 0.65);
        satMesh.position.set(satPt.x, satPt.y, satPt.z);

        _vA.set(satPt.x, satPt.y, satPt.z).normalize();
        _quat.setFromUnitVectors(_up.set(0, 1, 0), _vA);
        satMesh.quaternion.copy(_quat);

        const proxy = new THREE.Mesh(
          new THREE.SphereGeometry(0.45, 8, 8),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        proxy.userData.entity = {
          mode: 'global-skymap',
          kind: 'satellite',
          contact: sat,
        } as SelectedSkymapEntity;
        satMesh.add(proxy);
        interactablesRef.current.push(proxy);

        globeGroup.add(satMesh);
      }
    }
  }, [mode, userLat, userLon, rfContacts, rfRangeM, skyContacts, aircraftTracks, antennaSites, satellites, selectedEntity]);

  // Cleanly reframe camera immediately on 3D mode switch or when user coordinates update in global-skymap
  useEffect(() => {
    triggerCameraPreset('overview', true);
  }, [mode, userLat, userLon]);

  const geoPlottedCount = rfContacts.filter((c) => c.hasRealCoordinates === true).length;
  const aboveHorizonSatCount = satellites.filter((s) => s.elevationDeg >= 0).length;

  const modeTitle =
    mode === 'rf-radar'
      ? '3D Selected-Area RF Radar (Host & Peripheral)'
      : mode === 'drone-heli'
      ? '3D Area Airspace & Orbital Sky Dome'
      : '3D Earth Skymap · Flights & Satellites';

  const activeCountLabel =
    mode === 'rf-radar'
      ? `${rfContacts.length} Plotted (${geoPlottedCount} Geo · ${rfContacts.length - geoPlottedCount} Omni) · ${locationBadge}`
      : mode === 'drone-heli'
      ? `${skyContacts.length} Aircraft · ${aboveHorizonSatCount} Overhead Satellites · ${locationBadge}`
      : `${aircraftTracks.length} Area Flights · ${satellites.length} Satellites · ${locationBadge}`;

  return (
    <div
      data-testid="radar-3d-stage"
      data-mode={mode}
      className="relative w-full h-[540px] sm:h-[580px] rounded-xl overflow-hidden border border-[#24303D] bg-[#060A0F] select-none"
    >
      {/* Dedicated isolated WebGL canvas container */}
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Minimal Top-Left Tactical Spec Badge (Solid rgba fill — zero backdrop-filter over WebGL) */}
      <div className="pointer-events-none absolute top-3.5 left-3.5 px-3.5 py-2.5 rounded-lg bg-[#0B0F14]/92 border border-[#24303D] space-y-0.5 max-w-xs">
        <p className="text-[11px] font-mono text-[#E65C2E]">{modeTitle}</p>
        <p className="text-xs font-semibold text-[#F8FAFC]">{activeCountLabel}</p>
        <p className="text-[11px] text-[#8A9DB2]">
          Drag to orbit · Scroll to zoom · Click any 3D contact to inspect
        </p>
      </div>

      {/* Unified Collapsible Bottom Control Dock (Zero Viewport Occlusion) */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 w-[96%] max-w-[1060px] flex flex-col items-center">
        <button
          type="button"
          onClick={() => setDockOpen((v) => !v)}
          className="mb-1.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#0B0F14]/95 border border-[#2D3B4B] text-[11px] font-medium text-[#CBD5E1] hover:text-white hover:border-[#E65C2E]"
        >
          {dockOpen ? (
            <>
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              Hide Controls (H)
            </>
          ) : (
            <>
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              Show Controls (H)
            </>
          )}
        </button>

        {dockOpen && (
          <div className="w-full rounded-xl bg-[#0B0F14]/95 border border-[#24303D] px-3 py-2 flex flex-wrap xl:flex-nowrap items-center justify-between gap-2 text-xs">
            {/* 3D View Mode Switcher */}
            <div className="flex items-center gap-1 bg-[#11161D] border border-[#222D3A] p-1 rounded-lg">
              {(
                [
                  ['rf-radar', 'Wi-Fi / BLE Radar'],
                  ['drone-heli', 'Area Airspace'],
                  ['global-skymap', 'Area Earth Sky'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onChangeMode(id)}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors whitespace-nowrap ${
                    mode === id
                      ? 'bg-[#E65C2E] text-white'
                      : 'text-[#9FB0C3] hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Layer Filters */}
            <div className="flex flex-wrap items-center gap-2">

              {mode === 'rf-radar' && (
                <>
                  <div className="flex items-center gap-1 bg-[#11161D] border border-[#222D3A] p-0.5 rounded-lg">
                    {(
                      [
                        ['all', 'All RF'],
                        ['wifi-ap', 'Wi-Fi APs'],
                        ['ble-device', 'BLE Only'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onChangeRfFilter(id)}
                        className={`px-2 py-1 rounded text-[11px] font-medium ${
                          rfFilter === id
                            ? 'bg-[#14B8A6] text-[#061217] font-semibold'
                            : 'text-[#9FB0C3] hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <select
                    aria-label="Radar range radius"
                    value={rfRangeM}
                    onChange={(e) => onChangeRfRangeM(Number(e.target.value))}
                    className="px-2 py-1.5 rounded-lg bg-[#11161D] border border-[#2D3B4B] text-[11px] font-mono text-[#CBD5E1]"
                  >
                    <option value={60}>Range 60m</option>
                    <option value={150}>Range 150m</option>
                    <option value={300}>Range 300m</option>
                  </select>
                </>
              )}

              {mode === 'drone-heli' && (
                <div className="flex items-center gap-1 bg-[#11161D] border border-[#222D3A] p-0.5 rounded-lg">
                  {(
                    [
                      ['all', 'All Air'],
                      ['drone', 'Drones'],
                      ['helicopter', 'Helis'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onChangeSkyFilter(id)}
                      className={`px-2 py-1 rounded text-[11px] font-medium ${
                        skyFilter === id
                          ? 'bg-[#14B8A6] text-[#061217] font-semibold'
                          : 'text-[#9FB0C3] hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}

              {mode === 'global-skymap' && (
                <div className="px-2.5 py-1 rounded-lg bg-[#11161D] border border-[#222D3A] text-[11px] font-mono text-[#5EEAD4]">
                  Selected-Area Live ADS-B Only
                </div>
              )}
            </div>

            {/* Camera View Presets */}
            <div className="flex items-center gap-1">
              {mode === 'global-skymap' ? (
                <button
                  type="button"
                  onClick={() => triggerCameraPreset('my-location')}
                  className="px-2.5 py-1 rounded bg-[#161E28] hover:bg-[#1F2B39] border border-[#2D3B4B] text-[11px] text-[#EDF2F7] whitespace-nowrap"
                >
                  Center on Me
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => triggerCameraPreset('horizon')}
                  className="px-2 py-1 rounded bg-[#161E28] hover:bg-[#1F2B39] border border-[#2D3B4B] text-[11px] text-[#EDF2F7]"
                >
                  Low Horizon
                </button>
              )}
              <button
                type="button"
                onClick={() => triggerCameraPreset('top')}
                className="px-2 py-1 rounded bg-[#161E28] hover:bg-[#1F2B39] border border-[#2D3B4B] text-[11px] text-[#EDF2F7]"
              >
                Top-Down
              </button>
              <button
                type="button"
                onClick={() => triggerCameraPreset('overview')}
                aria-label="Reset 3D camera"
                className="p-1.5 rounded bg-[#161E28] hover:bg-[#1F2B39] border border-[#2D3B4B] text-[#CBD5E1] hover:text-white"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
