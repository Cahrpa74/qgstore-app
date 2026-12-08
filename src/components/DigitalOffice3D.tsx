import { useEffect, useRef } from 'react';
import * as THREE from 'three';

type AgentStatus = 'idle' | 'working' | 'done' | 'error';
type AgentName = 'App Builder' | 'Scraper & API' | 'Security & Deploy' | 'UI & 3D Designer';
type CameraPreset = 'overview' | 'desks' | 'lounge';

interface AgentState {
  agent_name: AgentName;
  status: AgentStatus;
  current_task: string;
}

interface DigitalOffice3DProps {
  agents: AgentState[];
  selectedAgent: AgentName;
  cameraPreset: CameraPreset;
  resetViewToken: number;
  onSelectAgent: (agentName: AgentName) => void;
  onFallback: () => void;
}

const AGENT_COLORS = ['#e5a84b', '#58b8a5', '#9a82dd', '#5489c9'];
const AGENT_NAMES = ['App Builder', 'Scraper & API', 'Security & Deploy', 'UI & 3D Designer'];
const DESK_XS = [-6.6, -2.2, 2.2, 6.6];
const LOUNGE_XS = [-3.6, -1.2, 1.2, 3.6];
const CAMERA_PRESETS: Record<CameraPreset, {
  azimuth: number;
  polar: number;
  distance: number;
  target: [number, number, number];
}> = {
  overview: { azimuth: 0, polar: 0.92, distance: 18, target: [0, 0.4, 0] },
  desks: { azimuth: 0, polar: 0.78, distance: 15.5, target: [0, 0.4, -1.1] },
  lounge: { azimuth: 0, polar: 1.04, distance: 13.5, target: [0, 0.4, 1.8] },
};

function makeMaterial(color: THREE.ColorRepresentation, options: THREE.MeshStandardMaterialParameters = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.78, ...options });
}

function disposeScene(scene: THREE.Scene) {
  const disposedMaterials = new Set<THREE.Material>();
  const disposedTextures = new Set<THREE.Texture>();
  const disposedGeometries = new Set<THREE.BufferGeometry>();
  scene.traverse((object) => {
    const renderable = object as THREE.Object3D & {
      geometry?: THREE.BufferGeometry;
      material?: THREE.Material | THREE.Material[];
    };
    if (renderable.geometry && !disposedGeometries.has(renderable.geometry)) {
      disposedGeometries.add(renderable.geometry);
      renderable.geometry.dispose();
    }
    if (!renderable.material) return;
    const materials = Array.isArray(renderable.material) ? renderable.material : [renderable.material];
    materials.forEach((material) => {
      if (disposedMaterials.has(material)) return;
      disposedMaterials.add(material);
      if ('map' in material && material.map instanceof THREE.Texture && !disposedTextures.has(material.map)) {
        disposedTextures.add(material.map);
        material.map.dispose();
      }
      material.dispose();
    });
  });
}

function addBox(
  parent: THREE.Object3D,
  position: [number, number, number],
  size: [number, number, number],
  material: THREE.Material,
) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addLabel(
  text: string,
  color: string,
  background: string,
  width = 512,
  height = 96,
) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Unable to create 3D floor label.');

  context.fillStyle = background;
  context.beginPath();
  context.roundRect(2, 2, width - 4, height - 4, 12);
  context.fill();
  context.strokeStyle = `${color}80`;
  context.lineWidth = 3;
  context.stroke();
  context.fillStyle = color;
  context.font = `600 ${height < 100 ? 30 : 34}px monospace`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(text, width / 2, height / 2, width - 32);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(width / 190, height / 190, 1);
  return sprite;
}

function makeStatusLabel(agent: AgentState) {
  if (agent.status === 'idle') return null;
  const text = agent.status === 'done'
    ? '✓ DONE'
    : agent.status === 'error'
      ? '! ERROR'
      : (agent.current_task.trim() || 'Working…').slice(0, 34);
  const color = agent.status === 'done' ? '#b6e895' : agent.status === 'error' ? '#ff7772' : '#74efd0';
  const background = agent.status === 'error' ? '#381d25ed' : '#102a29ed';
  return addLabel(text, color, background, 512, 96);
}

export default function DigitalOffice3D({
  agents,
  selectedAgent,
  cameraPreset,
  resetViewToken,
  onSelectAgent,
  onFallback,
}: DigitalOffice3DProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const agentsRef = useRef(agents);
  const selectedAgentRef = useRef(selectedAgent);
  const cameraPresetRef = useRef(cameraPreset);
  const resetViewTokenRef = useRef(resetViewToken);
  const onSelectAgentRef = useRef(onSelectAgent);
  const fallbackRef = useRef(onFallback);

  useEffect(() => {
    agentsRef.current = agents;
  }, [agents]);

  useEffect(() => {
    selectedAgentRef.current = selectedAgent;
  }, [selectedAgent]);

  useEffect(() => {
    cameraPresetRef.current = cameraPreset;
  }, [cameraPreset]);

  useEffect(() => {
    resetViewTokenRef.current = resetViewToken;
  }, [resetViewToken]);

  useEffect(() => {
    onSelectAgentRef.current = onSelectAgent;
  }, [onSelectAgent]);

  useEffect(() => {
    fallbackRef.current = onFallback;
  }, [onFallback]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return undefined;

    let renderer: THREE.WebGLRenderer | undefined;
    let webglContext: WebGL2RenderingContext | null = null;
    let frame = 0;
    let failed = false;
    let pointerDown = false;
    let hasDragged = false;
    let previousPointer = { x: 0, y: 0 };
    let pointerStart = { x: 0, y: 0 };
    let azimuth = 0;
    let polar = 0.92;
    const cameraTarget = new THREE.Vector3(0, 0.4, 0);
    let cameraDistance = 18;
    const agentGroups = new Map<string, THREE.Group>();
    const deskGroups = new Map<string, THREE.Group>();
    const monitorMaterials = new Map<string, THREE.MeshStandardMaterial>();
    const statusLights = new Map<string, THREE.PointLight>();
    const deskLampLights = new Map<string, THREE.PointLight>();
    const lampShadeMaterials = new Map<string, THREE.MeshStandardMaterial>();
    const statusSprites = new Map<string, THREE.Sprite | null>();
    const selectionRings = new Map<string, THREE.Mesh>();
    const deskPositions = new Map<string, number>();
    let focusedAgentName: AgentName | null = null;
    let lastSelectedAgent = selectedAgentRef.current;
    let lastResetViewToken = resetViewTokenRef.current;
    const focusTarget = new THREE.Vector3();
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0b1218');
    scene.fog = new THREE.Fog('#0b1218', 22, 38);
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 80);

    const reportFallback = () => {
      if (failed) return;
      failed = true;
      if (frame) window.cancelAnimationFrame(frame);
      fallbackRef.current();
    };

    try {
      const renderCanvas = document.createElement('canvas');
      try {
        webglContext = renderCanvas.getContext('webgl2', {
          antialias: true,
          alpha: false,
          powerPreference: 'high-performance',
        });
      } catch {
        webglContext = null;
      }
      if (!webglContext) {
        reportFallback();
        return undefined;
      }
      renderer = new THREE.WebGLRenderer({
        canvas: renderCanvas,
        context: webglContext,
        antialias: true,
        alpha: false,
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.domElement.className = 'office-3d-canvas';
      renderer.domElement.setAttribute('aria-label', 'Interactive 3D operations floor. Click an agent to select; drag to orbit and tilt, and use the wheel to zoom.');
      renderer.domElement.setAttribute('role', 'img');
      renderer.domElement.tabIndex = 0;

      scene.add(new THREE.HemisphereLight('#a5d5d3', '#182128', 2.2));
      const keyLight = new THREE.DirectionalLight('#e5f0e2', 2.35);
      keyLight.position.set(-5, 12, 8);
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -12;
      keyLight.shadow.camera.right = 12;
      keyLight.shadow.camera.top = 12;
      keyLight.shadow.camera.bottom = -12;
      scene.add(keyLight);

      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(20, 12),
        makeMaterial('#202d30', { roughness: 0.98 }),
      );
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -0.055;
      floor.receiveShadow = true;
      scene.add(floor);

      addBox(scene, [0, -0.32, 0], [20.35, 0.5, 12.35], makeMaterial('#172328'));
      addBox(scene, [0, -0.28, -5.85], [20, 0.45, 0.28], makeMaterial('#26383c'));
      addBox(scene, [-9.85, -0.28, 0], [0.28, 0.45, 12], makeMaterial('#26383c'));
      addBox(scene, [9.85, -0.28, 0], [0.28, 0.45, 12], makeMaterial('#26383c'));
      const floorBorder = makeMaterial('#334347', { roughness: 0.92 });
      addBox(scene, [0, -0.02, -5.84], [20, 0.07, 0.25], floorBorder);
      addBox(scene, [0, -0.02, 5.84], [20, 0.07, 0.25], floorBorder);
      addBox(scene, [-9.84, -0.02, 0], [0.25, 0.07, 12], floorBorder);
      addBox(scene, [9.84, -0.02, 0], [0.25, 0.07, 12], floorBorder);

      const wallMat = makeMaterial('#344348', { roughness: 0.96 });
      const wallTrim = makeMaterial('#526366', { roughness: 0.78 });
      const woodSlatMaterials = [
        makeMaterial('#725d49', { roughness: 0.88 }),
        makeMaterial('#80684f', { roughness: 0.88 }),
        makeMaterial('#665644', { roughness: 0.88 }),
      ];
      const backWallZ = -5.85;
      addBox(scene, [-6.65, 2.18, backWallZ], [6.7, 4.36, 0.32], wallMat);
      addBox(scene, [6.65, 2.18, backWallZ], [6.7, 4.36, 0.32], wallMat);
      addBox(scene, [0, 0.5, backWallZ], [6.6, 1, 0.32], wallMat);
      addBox(scene, [0, 3.68, backWallZ], [6.6, 1.32, 0.32], wallMat);

      const sideWallMat = makeMaterial('#2b393e', { roughness: 0.96 });
      addBox(scene, [-9.84, 1.86, -2.68], [0.32, 3.72, 6.34], sideWallMat);
      addBox(scene, [9.84, 1.86, -2.68], [0.32, 3.72, 6.34], sideWallMat);

      const windowPane = new THREE.Mesh(
        new THREE.PlaneGeometry(6.12, 1.92),
        makeMaterial('#5f9294', {
          emissive: '#45777b',
          emissiveIntensity: 0.42,
          metalness: 0.08,
          roughness: 0.32,
        }),
      );
      windowPane.position.set(0, 2.04, -5.99);
      scene.add(windowPane);
      const windowFrame = makeMaterial('#809194', { roughness: 0.6 });
      addBox(scene, [0, 1.03, -5.68], [6.58, 0.14, 0.42], windowFrame);
      addBox(scene, [0, 3.05, -5.68], [6.58, 0.14, 0.42], windowFrame);
      [-3.22, 3.22].forEach((x) => addBox(scene, [x, 2.04, -5.68], [0.14, 2.12, 0.42], windowFrame));
      [-1.08, 1.08].forEach((x) => addBox(scene, [x, 2.04, -5.69], [0.065, 1.9, 0.24], windowFrame));
      const windowLight = new THREE.PointLight('#9edfe0', 2.1, 10, 2);
      windowLight.position.set(0, 2.35, -5.1);
      scene.add(windowLight);

      [-1, 1].forEach((side) => {
        for (let slat = 0; slat < 7; slat += 1) {
          const x = side * (4.02 + slat * 0.17);
          addBox(
            scene,
            [x, 2.04, -5.62],
            [0.075, 2.55, 0.15],
            woodSlatMaterials[slat % woodSlatMaterials.length],
          );
        }
        for (let slat = 0; slat < 6; slat += 1) {
          const z = -5.15 + slat * 0.58;
          addBox(
            scene,
            [side * 9.63, 2.0, z],
            [0.11, 2.35, 0.09],
            woodSlatMaterials[(slat + 1) % woodSlatMaterials.length],
          );
        }
      });

      const boardFrame = makeMaterial('#263438', { roughness: 0.72 });
      const boardSurface = makeMaterial('#d2d7ca', {
        emissive: '#303a36',
        emissiveIntensity: 0.28,
        roughness: 0.52,
      });
      addBox(scene, [6.72, 2.18, -5.59], [2.65, 1.62, 0.16], boardFrame);
      addBox(scene, [6.72, 2.18, -5.49], [2.42, 1.38, 0.035], boardSurface);
      const markerInk = makeMaterial('#598477', { roughness: 0.8 });
      addBox(scene, [6.34, 2.53, -5.465], [0.78, 0.035, 0.012], markerInk);
      addBox(scene, [6.16, 2.38, -5.465], [0.42, 0.025, 0.012], markerInk);
      addBox(scene, [7.12, 2.37, -5.465], [0.72, 0.025, 0.012], markerInk);
      const shelfMaterial = makeMaterial('#695641', { roughness: 0.88 });
      addBox(scene, [6.72, 1.3, -5.4], [2.95, 0.12, 0.48], shelfMaterial);
      [-0.95, 0.95].forEach((offset) => {
        addBox(scene, [6.72 + offset, 1.12, -5.52], [0.1, 0.28, 0.1], wallTrim);
      });

      const sharedMaterials = {
        desk: makeMaterial('#425057'),
        deskEdge: makeMaterial('#75847f'),
        leg: makeMaterial('#28363b'),
        monitorBody: makeMaterial('#26343a'),
        keyboard: makeMaterial('#8b9b96'),
        chair: makeMaterial('#33474b'),
        lampBase: makeMaterial('#344045'),
      };

      AGENT_NAMES.forEach((name, index) => {
        const x = DESK_XS[index];
        deskPositions.set(name, x);
        const desk = new THREE.Group();
        desk.userData.agentName = name;
        desk.position.set(x, 0, -1.65);
        scene.add(desk);
        deskGroups.set(name, desk);
        addBox(desk, [0, 1.02, 0], [2.85, 0.18, 1.42], sharedMaterials.desk);
        addBox(desk, [0, 0.91, 0], [2.87, 0.08, 1.44], sharedMaterials.deskEdge);
        [-1.22, 1.22].forEach((legX) => {
          [-0.52, 0.52].forEach((legZ) => {
            addBox(desk, [legX, 0.43, legZ], [0.12, 0.9, 0.12], sharedMaterials.leg);
          });
        });

        const monitor = new THREE.Group();
        monitor.position.set(0, 1.38, -0.43);
        desk.add(monitor);
        addBox(monitor, [0, 0.42, 0], [1.32, 0.82, 0.13], sharedMaterials.monitorBody);
        const screenMaterial = makeMaterial('#122b2c', {
          emissive: '#293f3c',
          emissiveIntensity: 0.5,
          roughness: 0.4,
        });
        const screen = addBox(monitor, [0, 0.44, 0.073], [1.14, 0.62, 0.025], screenMaterial);
        monitorMaterials.set(name, screen.material as THREE.MeshStandardMaterial);
        addBox(monitor, [0, -0.08, 0], [0.12, 0.26, 0.12], sharedMaterials.monitorBody);
        addBox(monitor, [0, -0.2, 0.04], [0.54, 0.06, 0.34], sharedMaterials.monitorBody);
        addBox(desk, [0, 1.15, 0.38], [0.86, 0.07, 0.32], sharedMaterials.keyboard);

        const lampX = -0.94;
        const lampZ = -0.28;
        addBox(desk, [lampX, 1.14, lampZ], [0.32, 0.055, 0.3], sharedMaterials.lampBase);
        addBox(desk, [lampX, 1.36, lampZ], [0.07, 0.4, 0.07], sharedMaterials.lampBase);
        const lampShade = makeMaterial('#d7a860', {
          emissive: '#ffbb68',
          emissiveIntensity: 0.16,
          roughness: 0.68,
        });
        const shadeMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.22, 0.2, 8), lampShade);
        shadeMesh.position.set(lampX, 1.58, lampZ);
        shadeMesh.castShadow = true;
        desk.add(shadeMesh);
        lampShadeMaterials.set(name, lampShade);
        const deskLamp = new THREE.PointLight('#ffc77a', 0.12, 3.8, 2);
        deskLamp.position.set(lampX, 1.55, lampZ);
        desk.add(deskLamp);
        deskLampLights.set(name, deskLamp);

        const seat = new THREE.Group();
        seat.position.set(x, 0, 0.4);
        scene.add(seat);
        addBox(seat, [0, 0.62, 0], [0.95, 0.18, 0.86], sharedMaterials.chair);
        addBox(seat, [0, 1.04, -0.34], [0.95, 0.9, 0.16], sharedMaterials.chair);
        addBox(seat, [0, 0.25, 0], [0.16, 0.55, 0.16], sharedMaterials.leg);

        const plaque = addLabel(name.toUpperCase(), '#c9d1c8', '#101a21ed', 512, 72);
        plaque.position.set(x, 2.25, -2.75);
        plaque.scale.set(2.15, 0.3, 1);
        scene.add(plaque);

        const selectionRing = new THREE.Mesh(
          new THREE.RingGeometry(1.23, 1.3, 48),
          new THREE.MeshBasicMaterial({
            color: '#70dfc0',
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.46,
          }),
        );
        selectionRing.rotation.x = -Math.PI / 2;
        selectionRing.position.set(x, 0.018, -1.65);
        selectionRing.visible = name === selectedAgentRef.current;
        scene.add(selectionRing);
        selectionRings.set(name, selectionRing);

        const avatar = new THREE.Group();
        avatar.userData.agentName = name;
        scene.add(avatar);
        const coat = makeMaterial(AGENT_COLORS[index], { roughness: 0.68 });
        const skin = makeMaterial(['#f0bd91', '#d99b76', '#e5b496', '#e8b494'][index]);
        addBox(avatar, [0, 0.78, 0], [0.48, 0.58, 0.34], coat);
        addBox(avatar, [0, 1.23, -0.01], [0.37, 0.37, 0.34], skin);
        addBox(avatar, [-0.14, 0.31, 0], [0.14, 0.36, 0.16], sharedMaterials.leg);
        addBox(avatar, [0.14, 0.31, 0], [0.14, 0.36, 0.16], sharedMaterials.leg);
        addBox(avatar, [-0.31, 0.83, 0], [0.14, 0.46, 0.14], coat);
        addBox(avatar, [0.31, 0.83, 0], [0.14, 0.46, 0.14], coat);
        agentGroups.set(name, avatar);
        statusSprites.set(name, null);

        const statusLight = new THREE.PointLight('#5ee4c3', 0, 2.4);
        statusLight.position.set(x, 2.05, -2.0);
        scene.add(statusLight);
        statusLights.set(name, statusLight);
      });

      const loungeMat = makeMaterial('#344a4d');
      const cushionMat = makeMaterial('#53686a');
      const lounge = new THREE.Group();
      lounge.position.set(0, 0, 3.25);
      scene.add(lounge);
      addBox(lounge, [0, 0.48, 0], [3.8, 0.72, 0.9], loungeMat);
      addBox(lounge, [0, 1.08, -0.34], [3.9, 0.82, 0.22], cushionMat);
      addBox(lounge, [-1.82, 0.82, 0.02], [0.24, 0.72, 0.96], cushionMat);
      addBox(lounge, [1.82, 0.82, 0.02], [0.24, 0.72, 0.96], cushionMat);
      addBox(scene, [0, 0.34, 1.35], [2.5, 0.18, 0.9], makeMaterial('#46565a'));
      [-0.95, 0.95].forEach((x) => addBox(scene, [x, 0.16, 1.35], [0.08, 0.34, 0.08], sharedMaterials.leg));

      const coffee = new THREE.Group();
      coffee.position.set(7.7, 0, 3.1);
      scene.add(coffee);
      addBox(coffee, [0, 0.72, 0], [1.1, 1.38, 0.88], makeMaterial('#35494d'));
      addBox(coffee, [0, 1.14, 0.46], [0.72, 0.42, 0.045], makeMaterial('#142326'));
      addBox(coffee, [0, 0.48, 0.48], [0.2, 0.3, 0.16], makeMaterial('#b68d59'));
      const coffeeGlow = new THREE.PointLight('#79dfbd', 1.2, 3);
      coffeeGlow.position.set(0, 1.4, 0.85);
      coffee.add(coffeeGlow);

      [-8.1, -7.5, 8.3, 8.85].forEach((x, index) => {
        const plant = new THREE.Group();
        plant.position.set(x, 0, index % 2 ? 3.9 : 4.5);
        scene.add(plant);
        addBox(plant, [0, 0.25, 0], [0.52, 0.5, 0.52], makeMaterial('#795e49'));
        const leaves = makeMaterial('#4e9872', { roughness: 0.9 });
        for (let leaf = 0; leaf < 5; leaf += 1) {
          const angle = (leaf / 5) * Math.PI * 2;
          const sprout = addBox(
            plant,
            [Math.cos(angle) * 0.22, 0.76 + (leaf % 2) * 0.12, Math.sin(angle) * 0.22],
            [0.16, 0.72, 0.16],
            leaves,
          );
          sprout.rotation.z = Math.cos(angle) * 0.3;
          sprout.rotation.x = Math.sin(angle) * 0.3;
        }
      });

      const loungeLabel = addLabel('LOUNGE  /  COFFEE STATION', '#82d9bc', '#10201fed', 512, 72);
      loungeLabel.position.set(0, 1.98, 4.5);
      loungeLabel.scale.set(2.7, 0.38, 1);
      scene.add(loungeLabel);

      const updateCamera = () => {
        camera.position.set(
          cameraTarget.x + cameraDistance * Math.sin(polar) * Math.sin(azimuth),
          cameraTarget.y + cameraDistance * Math.cos(polar),
          cameraTarget.z + cameraDistance * Math.sin(polar) * Math.cos(azimuth),
        );
        camera.lookAt(cameraTarget);
      };
      updateCamera();

      const resize = () => {
        if (!renderer) return;
        const width = Math.max(1, mount.clientWidth);
        const height = Math.max(1, mount.clientHeight);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        renderer.setSize(width, height, false);
      };
      mount.appendChild(renderer.domElement);
      const resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(mount);
      resize();

      const canvas = renderer.domElement;
      const pointer = new THREE.Vector2();
      const raycaster = new THREE.Raycaster();
      const selectAgentAt = (clientX: number, clientY: number) => {
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        pointer.set(
          ((clientX - rect.left) / rect.width) * 2 - 1,
          -((clientY - rect.top) / rect.height) * 2 + 1,
        );
        raycaster.setFromCamera(pointer, camera);
        const hit = raycaster.intersectObjects(
          [...deskGroups.values(), ...agentGroups.values()],
          true,
        )[0];
        let target = hit?.object;
        while (target && typeof target.userData.agentName !== 'string') {
          target = target.parent;
        }
        const agentName = target?.userData.agentName as AgentName | undefined;
        if (!agentName) return;
        focusedAgentName = agentName;
        onSelectAgentRef.current(agentName);
      };
      const handlePointerDown = (event: PointerEvent) => {
        event.preventDefault();
        pointerDown = true;
        hasDragged = false;
        pointerStart = { x: event.clientX, y: event.clientY };
        previousPointer = { x: event.clientX, y: event.clientY };
        canvas.setPointerCapture(event.pointerId);
      };
      const handlePointerMove = (event: PointerEvent) => {
        if (!pointerDown) return;
        const dx = event.clientX - previousPointer.x;
        const dy = event.clientY - previousPointer.y;
        previousPointer = { x: event.clientX, y: event.clientY };
        if (Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y) > 4) {
          hasDragged = true;
        }
        azimuth -= dx * 0.006;
        polar = THREE.MathUtils.clamp(polar + dy * 0.0045, 0.35, 1.38);
        updateCamera();
      };
      const handlePointerUp = (event: PointerEvent) => {
        if (!pointerDown) return;
        pointerDown = false;
        if (!hasDragged) selectAgentAt(event.clientX, event.clientY);
      };
      const handleWheel = (event: WheelEvent) => {
        event.preventDefault();
        cameraDistance = THREE.MathUtils.clamp(cameraDistance + event.deltaY * 0.012, 11, 28);
        updateCamera();
      };
      const handleContextLost = (event: Event) => {
        event.preventDefault();
        reportFallback();
      };
      canvas.addEventListener('pointerdown', handlePointerDown);
      canvas.addEventListener('pointermove', handlePointerMove);
      canvas.addEventListener('pointerup', handlePointerUp);
      canvas.addEventListener('pointercancel', handlePointerUp);
      canvas.addEventListener('wheel', handleWheel, { passive: false });
      canvas.addEventListener('webglcontextlost', handleContextLost);

      let elapsed = 0;
      let previousTime = 0;
      const animate = (time: number) => {
        if (failed || !renderer) return;
        const delta = Math.min(40, time - (previousTime || time));
        elapsed += delta;
        previousTime = time;
        const pulse = 0.62 + (Math.sin(elapsed / 220) + 1) * 0.16;
        if (resetViewTokenRef.current !== lastResetViewToken) {
          lastResetViewToken = resetViewTokenRef.current;
          const preset = CAMERA_PRESETS[cameraPresetRef.current];
          azimuth = preset.azimuth;
          polar = preset.polar;
          cameraDistance = preset.distance;
          cameraTarget.set(preset.target[0], preset.target[1], preset.target[2]);
          focusedAgentName = null;
          lastSelectedAgent = selectedAgentRef.current;
        }
        if (selectedAgentRef.current !== lastSelectedAgent) {
          lastSelectedAgent = selectedAgentRef.current;
          focusedAgentName = lastSelectedAgent;
        }
        if (focusedAgentName) {
          const x = deskPositions.get(focusedAgentName) ?? 0;
          focusTarget.set(
            THREE.MathUtils.clamp(x, -2.35, 2.35),
            0.4,
            THREE.MathUtils.clamp(-1.65, -1.35, 1.8),
          );
          cameraTarget.lerp(focusTarget, 1 - Math.exp(-delta * 0.004));
        }
        cameraTarget.x = THREE.MathUtils.clamp(cameraTarget.x, -2.35, 2.35);
        cameraTarget.z = THREE.MathUtils.clamp(cameraTarget.z, -1.35, 1.8);
        updateCamera();

        agentsRef.current.forEach((agent, index) => {
          const avatar = agentGroups.get(agent.agent_name);
          const monitor = monitorMaterials.get(agent.agent_name);
          const lamp = statusLights.get(agent.agent_name);
          const deskLamp = deskLampLights.get(agent.agent_name);
          const lampShade = lampShadeMaterials.get(agent.agent_name);
          if (!avatar || !monitor || !lamp || !deskLamp || !lampShade) return;
          const selectionRing = selectionRings.get(agent.agent_name);
          if (selectionRing) selectionRing.visible = agent.agent_name === selectedAgentRef.current;
          const isIdle = agent.status === 'idle';
          const targetX = isIdle ? LOUNGE_XS[index] : (deskPositions.get(agent.agent_name) ?? DESK_XS[index]);
          const targetZ = isIdle ? 2.9 : -0.1;
          avatar.position.x += (targetX - avatar.position.x) * 0.045;
          avatar.position.z += (targetZ - avatar.position.z) * 0.045;
          avatar.position.y = Math.sin(elapsed / (isIdle ? 330 : 105) + index) * 0.035;

          const statusColor = agent.status === 'error'
            ? '#ff5b5e'
            : agent.status === 'done'
              ? '#a8e68a'
              : agent.status === 'working'
                ? '#48dfbd'
                : '#293f3c';
          monitor.emissive.set(statusColor);
          monitor.emissiveIntensity = agent.status === 'error'
            ? pulse * 0.72
            : agent.status === 'working'
              ? 0.68
              : agent.status === 'done'
                ? 0.42
                : 0.22;
          lamp.color.set(statusColor);
          lamp.intensity = agent.status === 'working'
            ? 0.58
            : agent.status === 'error'
              ? pulse * 0.68
              : agent.status === 'done'
                ? 0.36
                : 0.16;
          deskLamp.intensity = agent.status === 'working' ? 1.3 : 0.12;
          lampShade.emissiveIntensity = agent.status === 'working' ? 0.76 : 0.12;

          const previousSprite = statusSprites.get(agent.agent_name);
          const currentText = previousSprite
            ? previousSprite.userData.label as string
            : '';
          const nextText = agent.status === 'idle'
            ? ''
            : agent.status === 'done'
              ? '✓ DONE'
              : agent.status === 'error'
                ? '! ERROR'
                : (agent.current_task.trim() || 'Working…').slice(0, 34);
          if (currentText !== nextText) {
            if (previousSprite) {
              avatar.remove(previousSprite);
              previousSprite.material.map?.dispose();
              previousSprite.material.dispose();
            }
            if (nextText) {
              const label = makeStatusLabel(agent);
              if (label) {
                label.position.set(0, 2.0, 0);
                label.userData.label = nextText;
                avatar.add(label);
                statusSprites.set(agent.agent_name, label);
              } else {
                statusSprites.set(agent.agent_name, null);
              }
            } else {
              statusSprites.set(agent.agent_name, null);
            }
          }
        });

        try {
          renderer.render(scene, camera);
        } catch {
          reportFallback();
          return;
        }
        frame = window.requestAnimationFrame(animate);
      };
      frame = window.requestAnimationFrame(animate);

      return () => {
        resizeObserver.disconnect();
        window.cancelAnimationFrame(frame);
        canvas.removeEventListener('pointerdown', handlePointerDown);
        canvas.removeEventListener('pointermove', handlePointerMove);
        canvas.removeEventListener('pointerup', handlePointerUp);
        canvas.removeEventListener('pointercancel', handlePointerUp);
        canvas.removeEventListener('wheel', handleWheel);
        canvas.removeEventListener('webglcontextlost', handleContextLost);
        disposeScene(scene);
        renderer?.dispose();
        renderer?.forceContextLoss();
        canvas.remove();
      };
    } catch {
      disposeScene(scene);
      renderer?.dispose();
      renderer?.forceContextLoss();
      renderer?.domElement.remove();
      if (!renderer) webglContext?.getExtension('WEBGL_lose_context')?.loseContext();
      reportFallback();
      return undefined;
    }
  }, []);

  return <div ref={mountRef} className="office-3d-stage" />;
}
