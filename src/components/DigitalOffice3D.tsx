import { useEffect, useRef } from 'react';
import * as THREE from 'three';

type AgentStatus = 'idle' | 'working' | 'done' | 'error';
type AgentName =
  | 'App Builder'
  | 'Security & Deploy'
  | 'UI & 3D Designer'
  | 'AI Architect & Scout'
  | 'Locator'
  | 'Pricing'
  | 'Sales Agent'
  | 'Client Closer & Follow-Up';
type CameraPreset = 'overview' | 'desks' | 'lounge' | 'faceToFace';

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

const AGENT_COLORS = ['#c19a50', '#277d75', '#46508f', '#aa263b', '#438564', '#bd7045', '#bd8b38', '#416d91'];
const AGENT_SKIN_COLORS = ['#f0bd91', '#d99b76', '#e5b496', '#e8b494', '#c98567', '#e4ad85', '#d99c7d', '#e2ae90'];
const AGENT_HAIR_COLORS = ['#20232a', '#2a2529', '#24242e', '#352329', '#382d25', '#342934', '#28242b', '#302b31'];
const AGENT_BADGES = ['APP', 'SEC', '3D', 'AI', 'OPS', 'RATE', 'LEAD', 'CLOSE'];
const AGENT_NAMES: AgentName[] = [
  'App Builder',
  'Security & Deploy',
  'UI & 3D Designer',
  'AI Architect & Scout',
  'Locator',
  'Pricing',
  'Sales Agent',
  'Client Closer & Follow-Up',
];
const DESK_XS = [-20, -14.3, -8.6, -2.9, 2.9, 8.6, 14.3, 20];
const LOUNGE_XS = [-17.5, -12.5, -7.5, -2.5, 2.5, 7.5, 12.5, 17.5];
const CAMERA_PRESETS: Record<CameraPreset, {
  azimuth: number;
  polar: number;
  distance: number;
  target: [number, number, number];
}> = {
  overview: { azimuth: 0, polar: 0.9, distance: 39, target: [0, 0.45, 0] },
  desks: { azimuth: 0, polar: 0.76, distance: 36, target: [0, 0.5, -1.2] },
  lounge: { azimuth: 0, polar: 1.02, distance: 34, target: [0, 0.45, 2.35] },
  faceToFace: { azimuth: 0, polar: 0.9, distance: 39, target: [0, 0.45, 0] },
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

function makeFaceTexture(skinColor: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Unable to create character face texture.');

  context.clearRect(0, 0, 512, 512);
  context.save();
  context.scale(2, 2);
  const skin = context.createRadialGradient(112, 80, 14, 128, 128, 122);
  skin.addColorStop(0, '#fff0d9');
  skin.addColorStop(0.58, skinColor);
  skin.addColorStop(1, '#a76c56');
  context.fillStyle = skin;
  context.beginPath();
  context.ellipse(128, 128, 91, 112, 0, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = 'rgba(255, 242, 219, 0.55)';
  context.lineWidth = 3;
  context.stroke();

  context.lineCap = 'round';
  context.strokeStyle = '#493638';
  context.lineWidth = 6;
  context.beginPath();
  context.moveTo(77, 89);
  context.quadraticCurveTo(95, 78, 111, 87);
  context.moveTo(145, 87);
  context.quadraticCurveTo(163, 77, 180, 90);
  context.stroke();

  [94, 163].forEach((x) => {
    context.fillStyle = '#fffaf1';
    context.beginPath();
    context.ellipse(x, 109, 16, 11, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#35444a';
    context.beginPath();
    context.arc(x + 2, 110, 7, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#fff';
    context.beginPath();
    context.arc(x + 4, 107, 2.5, 0, Math.PI * 2);
    context.fill();
  });
  context.strokeStyle = 'rgba(120, 71, 62, 0.65)';
  context.lineWidth = 4;
  context.beginPath();
  context.moveTo(128, 118);
  context.quadraticCurveTo(119, 145, 130, 148);
  context.stroke();
  context.strokeStyle = '#9b4f4a';
  context.lineWidth = 5;
  context.beginPath();
  context.moveTo(103, 166);
  context.quadraticCurveTo(128, 186, 153, 165);
  context.stroke();
  context.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function makeRoleBadgeTexture(label: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Unable to create character role badge.');

  context.clearRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = 'rgba(14, 17, 24, 0.9)';
  context.beginPath();
  context.roundRect(12, 12, 488, 232, 44);
  context.fill();
  context.strokeStyle = '#d4af37';
  context.lineWidth = 10;
  context.stroke();
  context.fillStyle = '#fff0c1';
  context.font = '700 112px "Arial", sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(label, 256, 130, 420);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function makeHairMaterial(color: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Unable to create procedural hair texture.');

  context.fillStyle = color;
  context.fillRect(0, 0, canvas.width, canvas.height);
  for (let strand = 0; strand < 32; strand += 1) {
    const x = strand * 4;
    context.strokeStyle = strand % 3 === 0
      ? 'rgba(240, 218, 180, 0.18)'
      : 'rgba(0, 0, 0, 0.2)';
    context.lineWidth = strand % 3 === 0 ? 1.3 : 1;
    context.beginPath();
    context.moveTo(x, 0);
    context.bezierCurveTo(x + 18, 38, x - 14, 88, x + 5, 128);
    context.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 2);
  return makeMaterial(color, { map: texture, roughness: 0.92 });
}

function makeStudioBannerTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1536;
  canvas.height = 512;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Unable to create studio crest texture.');

  const background = context.createLinearGradient(0, 0, 1536, 512);
  background.addColorStop(0, '#c8102e');
  background.addColorStop(0.52, '#920b22');
  background.addColorStop(1, '#4b0915');
  context.fillStyle = background;
  context.fillRect(0, 0, canvas.width, canvas.height);

  context.fillStyle = 'rgba(255, 255, 255, 0.96)';
  context.beginPath();
  context.moveTo(0, 365);
  context.lineTo(0, 286);
  context.lineTo(395, 0);
  context.lineTo(502, 0);
  context.closePath();
  context.fill();
  context.fillStyle = 'rgba(255, 255, 255, 0.08)';
  context.fillRect(774, 0, 4, canvas.height);
  context.strokeStyle = 'rgba(244, 208, 112, 0.2)';
  context.lineWidth = 2;
  for (let y = 18; y < canvas.height; y += 24) {
    context.beginPath();
    context.moveTo(800, y);
    context.lineTo(canvas.width - 22, y);
    context.stroke();
  }

  context.fillStyle = '#e0bd59';
  const cx = 480;
  const cy = 275;
  context.beginPath();
  context.moveTo(cx, cy - 44);
  context.bezierCurveTo(cx - 82, cy - 146, cx - 206, cy - 166, cx - 297, cy - 128);
  context.bezierCurveTo(cx - 235, cy - 114, cx - 198, cy - 54, cx - 177, cy + 10);
  context.lineTo(cx - 282, cy - 10);
  context.lineTo(cx - 157, cy + 51);
  context.lineTo(cx - 245, cy + 65);
  context.lineTo(cx - 114, cy + 103);
  context.lineTo(cx - 54, cy + 50);
  context.lineTo(cx - 33, cy + 126);
  context.lineTo(cx, cy + 163);
  context.lineTo(cx + 33, cy + 126);
  context.lineTo(cx + 54, cy + 50);
  context.lineTo(cx + 114, cy + 103);
  context.lineTo(cx + 245, cy + 65);
  context.lineTo(cx + 157, cy + 51);
  context.lineTo(cx + 282, cy - 10);
  context.lineTo(cx + 177, cy + 10);
  context.bezierCurveTo(cx + 198, cy - 54, cx + 235, cy - 114, cx + 297, cy - 128);
  context.bezierCurveTo(cx + 206, cy - 166, cx + 82, cy - 146, cx, cy - 44);
  context.closePath();
  context.fill();
  context.fillStyle = '#761020';
  context.beginPath();
  context.ellipse(cx, cy + 4, 34, 96, 0, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = '#e0bd59';
  context.beginPath();
  context.arc(cx + 16, cy - 65, 26, 0, Math.PI * 2);
  context.fill();
  context.beginPath();
  context.moveTo(cx + 35, cy - 62);
  context.lineTo(cx + 72, cy - 51);
  context.lineTo(cx + 36, cy - 42);
  context.closePath();
  context.fill();
  context.fillStyle = '#861020';
  for (let feather = 0; feather < 5; feather += 1) {
    const offset = feather * 34;
    context.beginPath();
    context.moveTo(cx - 260 + offset, cy - 104 + feather * 8);
    context.lineTo(cx - 176 + offset, cy - 33 + feather * 7);
    context.lineTo(cx - 238 + offset, cy - 55 + feather * 4);
    context.closePath();
    context.fill();
    context.beginPath();
    context.moveTo(cx + 260 - offset, cy - 104 + feather * 8);
    context.lineTo(cx + 176 - offset, cy - 33 + feather * 7);
    context.lineTo(cx + 238 - offset, cy - 55 + feather * 4);
    context.closePath();
    context.fill();
  }

  context.fillStyle = '#f3d87a';
  for (let star = 0; star < 5; star += 1) {
    const x = cx - 100 + star * 50;
    const y = 58 + Math.abs(star - 2) * 9;
    context.beginPath();
    for (let point = 0; point < 10; point += 1) {
      const angle = -Math.PI / 2 + (point * Math.PI) / 5;
      const radius = point % 2 === 0 ? 15 : 6;
      const px = x + Math.cos(angle) * radius;
      const py = y + Math.sin(angle) * radius;
      if (point === 0) context.moveTo(px, py);
      else context.lineTo(px, py);
    }
    context.closePath();
    context.fill();
  }

  context.textAlign = 'center';
  context.fillStyle = '#f1d77a';
  context.font = '600 45px Georgia, serif';
  context.letterSpacing = '8px';
  context.fillText('AL AHLY SC', 1132, 130);
  context.font = '700 172px Georgia, serif';
  context.letterSpacing = '2px';
  context.fillText('1907', 1132, 315);
  context.fillStyle = '#fff0d0';
  context.font = '500 29px Arial, sans-serif';
  context.letterSpacing = '7px';
  context.fillText('CAIRO  ·  CLUB HERITAGE', 1132, 386);

  context.strokeStyle = '#e4c867';
  context.lineWidth = 10;
  context.strokeRect(12, 12, canvas.width - 24, canvas.height - 24);
  context.strokeStyle = 'rgba(255, 244, 210, 0.46)';
  context.lineWidth = 2;
  context.strokeRect(30, 30, canvas.width - 60, canvas.height - 60);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function makeContactShadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Unable to create character shadow texture.');

  const gradient = context.createRadialGradient(64, 64, 6, 64, 64, 62);
  gradient.addColorStop(0, 'rgba(0, 0, 0, 0.45)');
  gradient.addColorStop(0.45, 'rgba(0, 0, 0, 0.22)');
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const LIMB_AXIS = new THREE.Vector3(0, 1, 0);
const LIMB_START = new THREE.Vector3();
const LIMB_END = new THREE.Vector3();
const LIMB_DIRECTION = new THREE.Vector3();

function placeLimbSegment(
  mesh: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshStandardMaterial>,
  start: [number, number, number],
  end: [number, number, number],
) {
  LIMB_START.set(start[0], start[1], start[2]);
  LIMB_END.set(end[0], end[1], end[2]);
  LIMB_DIRECTION.subVectors(LIMB_END, LIMB_START);
  mesh.position.copy(LIMB_START).add(LIMB_END).multiplyScalar(0.5);
  mesh.scale.y = LIMB_DIRECTION.length();
  mesh.quaternion.setFromUnitVectors(LIMB_AXIS, LIMB_DIRECTION.normalize());
}

interface SculptedPose {
  group: THREE.Group;
  head: THREE.Group;
  torso: THREE.Mesh<THREE.CapsuleGeometry, THREE.MeshStandardMaterial>;
  leftForearm: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshStandardMaterial>;
  rightForearm: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshStandardMaterial>;
  leftHand: THREE.Mesh<THREE.SphereGeometry, THREE.MeshStandardMaterial>;
  rightHand: THREE.Mesh<THREE.SphereGeometry, THREE.MeshStandardMaterial>;
}

interface AgentRig {
  standing: SculptedPose;
  seated: SculptedPose;
  shadow: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
}

function addSphere(
  parent: THREE.Object3D,
  position: [number, number, number],
  radius: number,
  material: THREE.MeshStandardMaterial,
  scale: [number, number, number] = [1, 1, 1],
) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 18, 14), material);
  mesh.position.set(position[0], position[1], position[2]);
  mesh.scale.set(scale[0], scale[1], scale[2]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addLimbSegment(
  parent: THREE.Object3D,
  radius: number,
  material: THREE.MeshStandardMaterial,
) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 0.96, 1, 12), material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function createSculptedPose(
  index: number,
  seated: boolean,
  coat: THREE.MeshStandardMaterial,
  skin: THREE.MeshStandardMaterial,
  hair: THREE.MeshStandardMaterial,
  gold: THREE.MeshStandardMaterial,
  shoe: THREE.MeshStandardMaterial,
  faceTexture: THREE.Texture,
  badgeTexture: THREE.Texture,
): SculptedPose {
  const group = new THREE.Group();
  const torso = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.28, 0.52, 6, 16),
    coat,
  );
  torso.position.set(0, seated ? 1.3 : 1.04, 0);
  torso.castShadow = true;
  torso.receiveShadow = true;
  group.add(torso);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.22, 14), skin);
  neck.position.set(0, seated ? 1.73 : 1.55, 0);
  group.add(neck);
  const head = new THREE.Group();
  head.position.set(0, seated ? 1.99 : 1.78, 0);
  group.add(head);
  addSphere(head, [0, 0, 0], 0.29, skin, [0.93, 1.02, 0.88]);
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(0.42, 0.46),
    new THREE.MeshBasicMaterial({
      map: faceTexture,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  face.position.set(0, -0.025, 0.29);
  head.add(face);

  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.31, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.34),
    hair,
  );
  hairCap.position.set(0, 0.045, -0.005);
  hairCap.castShadow = true;
  head.add(hairCap);
  if (index === 0) {
    [-1, 1].forEach((side) => {
      const lens = new THREE.Mesh(
        new THREE.TorusGeometry(0.067, 0.012, 8, 20),
        gold,
      );
      lens.position.set(side * 0.087, -0.012, 0.312);
      head.add(lens);
    });
    const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.045, 8), gold);
    bridge.rotation.z = Math.PI / 2;
    bridge.position.set(0, -0.012, 0.313);
    head.add(bridge);
  } else if (index === 1) {
    [-1, 1].forEach((side) => {
      addSphere(head, [side * 0.275, -0.045, 0.015], 0.07, gold, [0.75, 1, 0.7]);
    });
    const mic = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.012, 6, 16, Math.PI), gold);
    mic.rotation.z = Math.PI / 2;
    mic.position.set(0.19, -0.11, 0.12);
    head.add(mic);
  } else if (index === 2) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.31, 0.15, 16), coat);
    cap.position.set(0, 0.25, 0);
    cap.castShadow = true;
    head.add(cap);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.3, 0.045, 16), hair);
    brim.position.set(0, 0.17, 0.08);
    head.add(brim);
    const headset = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.025, 8, 24), gold);
    headset.rotation.x = Math.PI / 2;
    headset.position.set(0, -0.02, -0.005);
    head.add(headset);
    [-1, 1].forEach((side) => addSphere(head, [side * 0.28, -0.04, 0.05], 0.06, coat));
  } else if (index === 3) {
    [-1, 1].forEach((side) => {
      addSphere(head, [side * 0.19, 0.13, 0.12], 0.12, hair, [1, 0.75, 0.8]);
    });
    const accent = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.018, 6, 16), gold);
    accent.position.set(0.2, 0.21, 0.12);
    accent.rotation.x = 0.35;
    head.add(accent);
  } else if (index === 4) {
    const scoutBand = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.025, 8, 24), gold);
    scoutBand.rotation.x = Math.PI / 2;
    scoutBand.position.y = 0.16;
    head.add(scoutBand);
    const scoutLens = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.018, 8, 18), gold);
    scoutLens.position.set(0.24, 0.025, 0.22);
    head.add(scoutLens);
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.18, 8), gold);
    antenna.position.set(-0.2, 0.27, -0.02);
    antenna.rotation.z = -0.35;
    head.add(antenna);
    addSphere(head, [-0.23, 0.36, -0.02], 0.035, gold);
  } else {
    const bookingBand = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.022, 8, 24), gold);
    bookingBand.rotation.x = Math.PI / 2;
    bookingBand.position.y = 0.11;
    head.add(bookingBand);
    const earpiece = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.13, 10), gold);
    earpiece.position.set(0.28, -0.04, 0.08);
    earpiece.rotation.z = Math.PI / 2;
    head.add(earpiece);
    const bookingPin = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.016, 8, 16), gold);
    bookingPin.position.set(0.16, 1.12, 0.28);
    group.add(bookingPin);
  }

  const badge = new THREE.Mesh(
    new THREE.PlaneGeometry(0.36, 0.18),
    new THREE.MeshBasicMaterial({
      map: badgeTexture,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  badge.position.set(0, seated ? 1.35 : 1.1, 0.3);
  group.add(badge);
  const jacketLine = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 8), gold);
  jacketLine.position.set(0, seated ? 1.25 : 1.0, 0.3);
  group.add(jacketLine);

  const leftUpperArm = addLimbSegment(group, 0.075, coat);
  const rightUpperArm = addLimbSegment(group, 0.075, coat);
  const leftForearm = addLimbSegment(group, 0.062, coat);
  const rightForearm = addLimbSegment(group, 0.062, coat);
  const leftElbow = addSphere(group, [-0.36, 0.94, 0], 0.078, coat);
  const rightElbow = addSphere(group, [0.36, 0.94, 0], 0.078, coat);
  const leftHand = addSphere(group, [-0.28, 0.85, 0], 0.075, skin, [0.9, 0.82, 1.15]);
  const rightHand = addSphere(group, [0.28, 0.85, 0], 0.075, skin, [0.9, 0.82, 1.15]);

  if (seated) {
    addSphere(group, [0, 0.88, 0], 0.18, coat, [1, 0.72, 1]);
    placeLimbSegment(leftUpperArm, [-0.25, 1.52, 0], [-0.37, 1.19, -0.28]);
    placeLimbSegment(rightUpperArm, [0.25, 1.52, 0], [0.37, 1.19, -0.28]);
    placeLimbSegment(leftForearm, [-0.37, 1.19, -0.28], [-0.28, 1.18, -0.82]);
    placeLimbSegment(rightForearm, [0.37, 1.19, -0.28], [0.28, 1.18, -0.82]);
    leftElbow.position.set(-0.37, 1.19, -0.28);
    rightElbow.position.set(0.37, 1.19, -0.28);
    leftHand.position.set(-0.28, 1.18, -0.82);
    rightHand.position.set(0.28, 1.18, -0.82);

    [-1, 1].forEach((side) => {
      const thigh = addLimbSegment(group, 0.105, coat);
      placeLimbSegment(thigh, [side * 0.13, 0.99, 0.03], [side * 0.15, 0.84, 0.62]);
      addSphere(group, [side * 0.15, 0.84, 0.62], 0.11, coat);
      const shin = addLimbSegment(group, 0.075, shoe);
      placeLimbSegment(shin, [side * 0.15, 0.79, 0.62], [side * 0.15, 0.13, 0.62]);
      addSphere(group, [side * 0.15, 0.09, 0.72], 0.12, shoe, [1, 0.58, 1.5]);
    });
  } else {
    placeLimbSegment(leftUpperArm, [-0.25, 1.28, 0], [-0.38, 0.91, 0.03]);
    placeLimbSegment(rightUpperArm, [0.25, 1.28, 0], [0.38, 0.91, 0.03]);
    placeLimbSegment(leftForearm, [-0.38, 0.91, 0.03], [-0.36, 0.79, 0.2]);
    placeLimbSegment(rightForearm, [0.38, 0.91, 0.03], [0.36, 0.79, 0.2]);
    leftElbow.position.set(-0.38, 0.91, 0.03);
    rightElbow.position.set(0.38, 0.91, 0.03);
    leftHand.position.set(-0.36, 0.79, 0.2);
    rightHand.position.set(0.36, 0.79, 0.2);

    [-1, 1].forEach((side) => {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.46, 4, 12), shoe);
      leg.position.set(side * 0.13, 0.37, 0);
      leg.castShadow = true;
      group.add(leg);
      addSphere(group, [side * 0.13, 0.08, 0.1], 0.12, shoe, [1, 0.58, 1.55]);
    });
  }

  return { group, head, torso, leftForearm, rightForearm, leftHand, rightHand };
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
    const agentGroups = new Map<string, THREE.Group>();
    const characterRigs = new Map<string, AgentRig>();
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
    const faceOffset = new THREE.Vector3();
    const faceLook = new THREE.Vector3(0, 1.7, 0);
    const faceDesired = new THREE.Vector3();
    const faceForward = new THREE.Vector3();
    const heldKeys = new Set<string>();
    let faceInitialized = false;
    let lastResetViewToken = resetViewTokenRef.current;
    const focusTarget = new THREE.Vector3();
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0b0d13');
    scene.fog = new THREE.Fog('#0b0d13', 45, 82);
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 80);
    const initialPreset = CAMERA_PRESETS[cameraPresetRef.current];
    let azimuth = initialPreset.azimuth;
    let polar = initialPreset.polar;
    const cameraTarget = new THREE.Vector3(...initialPreset.target);
    let cameraDistance = initialPreset.distance;
    const fitCameraDistance = (distance: number, frameWidth = 50) => {
      const halfHorizontalFov = Math.atan(
        Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect,
      );
      const minimumDistance = frameWidth / (2 * Math.tan(halfHorizontalFov)) * 1.03;
      return Math.min(54, Math.max(distance, minimumDistance));
    };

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
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.domElement.className = 'office-3d-canvas';
      renderer.domElement.setAttribute('aria-label', 'Interactive 3D operations floor. Click an agent to select; drag to orbit and tilt, and use the wheel to zoom.');
      renderer.domElement.setAttribute('role', 'img');
      renderer.domElement.tabIndex = 0;

      scene.add(new THREE.HemisphereLight('#d5d0c3', '#171924', 1.9));
      const keyLight = new THREE.DirectionalLight('#f0dfc1', 2.2);
      keyLight.position.set(-5, 12, 8);
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -26;
      keyLight.shadow.camera.right = 26;
      keyLight.shadow.camera.top = 12;
      keyLight.shadow.camera.bottom = -12;
      scene.add(keyLight);
      const warmWallWash = new THREE.PointLight('#d4af37', 1.8, 11, 1.7);
      warmWallWash.position.set(0, 3.75, -4.65);
      scene.add(warmWallWash);
      const crimsonWallWash = new THREE.PointLight('#c8102e', 1.05, 9, 1.8);
      crimsonWallWash.position.set(-19.2, 2.6, -4.2);
      scene.add(crimsonWallWash);

      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(50, 12),
        new THREE.MeshPhysicalMaterial({
          color: '#20232c',
          roughness: 0.34,
          metalness: 0.2,
          clearcoat: 0.66,
          clearcoatRoughness: 0.28,
        }),
      );
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -0.055;
      floor.receiveShadow = true;
      scene.add(floor);

      addBox(scene, [0, -0.32, 0], [50.35, 0.5, 12.35], makeMaterial('#172328'));
      addBox(scene, [0, -0.28, -5.85], [50, 0.45, 0.28], makeMaterial('#26383c'));
      addBox(scene, [-24.85, -0.28, 0], [0.28, 0.45, 12], makeMaterial('#26383c'));
      addBox(scene, [24.85, -0.28, 0], [0.28, 0.45, 12], makeMaterial('#26383c'));
      const floorBorder = makeMaterial('#334347', { roughness: 0.92 });
      addBox(scene, [0, -0.02, -5.84], [50, 0.07, 0.25], floorBorder);
      addBox(scene, [0, -0.02, 5.84], [50, 0.07, 0.25], floorBorder);
      addBox(scene, [-24.84, -0.02, 0], [0.25, 0.07, 12], floorBorder);
      addBox(scene, [24.84, -0.02, 0], [0.25, 0.07, 12], floorBorder);
      const goldFloorInlay = makeMaterial('#b49437', {
        metalness: 0.72,
        roughness: 0.34,
        emissive: '#6b4c18',
        emissiveIntensity: 0.18,
      });
      addBox(scene, [0, -0.045, 5.48], [38, 0.018, 0.028], goldFloorInlay);

      const wallMat = makeMaterial('#33333a', { roughness: 0.87, metalness: 0.12 });
      const wallTrim = makeMaterial('#6b604b', { roughness: 0.52, metalness: 0.5 });
      const woodSlatMaterials = [
        makeMaterial('#725d49', { roughness: 0.88 }),
        makeMaterial('#80684f', { roughness: 0.88 }),
        makeMaterial('#665644', { roughness: 0.88 }),
      ];
      const backWallZ = -5.85;
      addBox(scene, [-14, 2.18, backWallZ], [21.4, 4.36, 0.32], wallMat);
      addBox(scene, [14, 2.18, backWallZ], [21.4, 4.36, 0.32], wallMat);
      addBox(scene, [0, 0.5, backWallZ], [6.6, 1, 0.32], wallMat);
      addBox(scene, [0, 3.68, backWallZ], [6.6, 1.32, 0.32], wallMat);

      const sideWallMat = makeMaterial('#2b393e', { roughness: 0.96 });
      addBox(scene, [-24.84, 1.86, -2.68], [0.32, 3.72, 6.34], sideWallMat);
      addBox(scene, [24.84, 1.86, -2.68], [0.32, 3.72, 6.34], sideWallMat);

      const windowPane = new THREE.Mesh(
        new THREE.PlaneGeometry(6.12, 1.92),
        new THREE.MeshPhysicalMaterial({
          color: '#674831',
          emissive: '#503214',
          emissiveIntensity: 0.32,
          metalness: 0.22,
          roughness: 0.28,
          clearcoat: 0.85,
          clearcoatRoughness: 0.18,
        }),
      );
      windowPane.position.set(0, 2.04, -5.99);
      scene.add(windowPane);
      const windowFrame = makeMaterial('#809194', { roughness: 0.6 });
      addBox(scene, [0, 1.03, -5.68], [6.58, 0.14, 0.42], windowFrame);
      addBox(scene, [0, 3.05, -5.68], [6.58, 0.14, 0.42], windowFrame);
      [-3.22, 3.22].forEach((x) => addBox(scene, [x, 2.04, -5.68], [0.14, 2.12, 0.42], windowFrame));
      [-1.08, 1.08].forEach((x) => addBox(scene, [x, 2.04, -5.69], [0.065, 1.9, 0.24], windowFrame));
      const windowLight = new THREE.PointLight('#d4af62', 1.45, 10, 2);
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
            [side * 24.63, 2.0, z],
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
      addBox(scene, [14.75, 2.18, -5.59], [2.65, 1.62, 0.16], boardFrame);
      addBox(scene, [14.75, 2.18, -5.49], [2.42, 1.38, 0.035], boardSurface);
      const markerInk = makeMaterial('#598477', { roughness: 0.8 });
      addBox(scene, [14.37, 2.53, -5.465], [0.78, 0.035, 0.012], markerInk);
      addBox(scene, [14.19, 2.38, -5.465], [0.42, 0.025, 0.012], markerInk);
      addBox(scene, [15.15, 2.37, -5.465], [0.72, 0.025, 0.012], markerInk);
      const shelfMaterial = makeMaterial('#695641', { roughness: 0.88 });
      addBox(scene, [14.75, 1.3, -5.4], [2.95, 0.12, 0.48], shelfMaterial);
      [-0.95, 0.95].forEach((offset) => {
        addBox(scene, [14.75 + offset, 1.12, -5.52], [0.1, 0.28, 0.1], wallTrim);
      });

      const brushedGold = makeMaterial('#c8a644', {
        metalness: 0.78,
        roughness: 0.3,
        emissive: '#6f4a12',
        emissiveIntensity: 0.12,
      });
      addBox(scene, [0, 3.67, -5.51], [3.98, 1.4, 0.16], makeMaterial('#1b1b22', {
        metalness: 0.55,
        roughness: 0.38,
      }));
      addBox(scene, [0, 4.345, -5.39], [3.98, 0.055, 0.07], brushedGold);
      addBox(scene, [0, 2.995, -5.39], [3.98, 0.055, 0.07], brushedGold);
      addBox(scene, [-1.96, 3.67, -5.39], [0.055, 1.4, 0.07], brushedGold);
      addBox(scene, [1.96, 3.67, -5.39], [0.055, 1.4, 0.07], brushedGold);
      const banner = new THREE.Mesh(
        new THREE.PlaneGeometry(3.82, 1.28),
        new THREE.MeshPhysicalMaterial({
          color: '#ffffff',
          map: makeStudioBannerTexture(),
          metalness: 0.18,
          roughness: 0.31,
          clearcoat: 0.82,
          clearcoatRoughness: 0.2,
          side: THREE.DoubleSide,
        }),
      );
      banner.position.set(0, 3.67, -5.34);
      banner.castShadow = true;
      scene.add(banner);
      const crestAccentLight = new THREE.PointLight('#d4af37', 1.4, 5.2, 1.5);
      crestAccentLight.position.set(0, 3.68, -4.55);
      scene.add(crestAccentLight);

      const sharedMaterials = {
      desk: makeMaterial('#34343c', { roughness: 0.48, metalness: 0.16 }),
      deskEdge: makeMaterial('#8b7650', { roughness: 0.38, metalness: 0.55 }),
      leg: makeMaterial('#20232b', { roughness: 0.5, metalness: 0.32 }),
      monitorBody: makeMaterial('#1b1d25', { roughness: 0.4, metalness: 0.2 }),
      keyboard: makeMaterial('#b19650', { roughness: 0.38, metalness: 0.48 }),
      chair: makeMaterial('#282b35', { roughness: 0.68 }),
      lampBase: makeMaterial('#292b33', { roughness: 0.44, metalness: 0.36 }),
      };
      const shadowTexture = makeContactShadowTexture();
      const shadowMaterial = new THREE.MeshBasicMaterial({
      map: shadowTexture,
      color: '#08090e',
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
      });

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
        seat.position.set(x, 0, -0.33);
        scene.add(seat);
        addBox(seat, [0, 0.62, 0], [1.0, 0.18, 0.78], sharedMaterials.chair);
        addBox(seat, [0, 1.02, -0.52], [1.0, 0.76, 0.14], sharedMaterials.chair);
        [-0.39, 0.39].forEach((legX) => {
          addBox(seat, [legX, 0.28, 0], [0.07, 0.5, 0.07], sharedMaterials.leg);
        });

        const plaque = addLabel(name.toUpperCase(), '#c9d1c8', '#101a21ed', 512, 72);
        plaque.position.set(x, 2.25, -2.75);
        plaque.scale.set(2.15, 0.3, 1);
        scene.add(plaque);

        const selectionRing = new THREE.Mesh(
          new THREE.RingGeometry(1.23, 1.3, 48),
          new THREE.MeshBasicMaterial({
            color: '#d4af37',
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.54,
          }),
        );
        selectionRing.rotation.x = -Math.PI / 2;
        selectionRing.position.set(x, -0.047, -1.65);
        selectionRing.visible = name === selectedAgentRef.current;
        scene.add(selectionRing);
        selectionRings.set(name, selectionRing);

        const avatar = new THREE.Group();
        avatar.userData.agentName = name;
        const coat = new THREE.MeshPhysicalMaterial({
          color: AGENT_COLORS[index],
          roughness: 0.43,
          metalness: 0.18,
          clearcoat: 0.28,
          clearcoatRoughness: 0.42,
        });
        const skin = makeMaterial(AGENT_SKIN_COLORS[index], { roughness: 0.62 });
        const hair = makeHairMaterial(AGENT_HAIR_COLORS[index]);
        const gold = makeMaterial('#d4af37', { metalness: 0.68, roughness: 0.32 });
        const shoe = makeMaterial('#20232c', { roughness: 0.58, metalness: 0.08 });
        const faceTexture = makeFaceTexture(AGENT_SKIN_COLORS[index]);
        const badgeTexture = makeRoleBadgeTexture(AGENT_BADGES[index]);
        const standing = createSculptedPose(index, false, coat, skin, hair, gold, shoe, faceTexture, badgeTexture);
        const seated = createSculptedPose(index, true, coat, skin, hair, gold, shoe, faceTexture, badgeTexture);
        seated.group.visible = false;
        avatar.add(standing.group, seated.group);
        const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.65, 1.12), shadowMaterial);
        shadow.rotation.x = -Math.PI / 2;
        shadow.position.set(x, -0.048, -0.35);
        shadow.renderOrder = 1;
        scene.add(shadow);
        scene.add(avatar);
        const initialAgent = agentsRef.current.find((agent) => agent.agent_name === name);
        const startsInLounge = initialAgent?.status === 'idle';
        avatar.position.set(startsInLounge ? LOUNGE_XS[index] : x, 0, startsInLounge ? 4.55 : -0.33);
        agentGroups.set(name, avatar);
        characterRigs.set(name, { standing, seated, shadow });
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
      coffee.position.set(14.55, 0, 3.1);
      scene.add(coffee);
      addBox(coffee, [0, 0.72, 0], [1.1, 1.38, 0.88], makeMaterial('#35494d'));
      addBox(coffee, [0, 1.14, 0.46], [0.72, 0.42, 0.045], makeMaterial('#142326'));
      addBox(coffee, [0, 0.48, 0.48], [0.2, 0.3, 0.16], makeMaterial('#b68d59'));
      const coffeeGlow = new THREE.PointLight('#79dfbd', 1.2, 3);
      coffeeGlow.position.set(0, 1.4, 0.85);
      coffee.add(coffeeGlow);

      [-15.2, -14.4, 14.4, 15.2].forEach((x, index) => {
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

      const loungeLabel = addLabel('LOUNGE  /  COFFEE STATION', '#e3c56d', '#24151aed', 512, 72);
      loungeLabel.position.set(0, 3.35, 4.5);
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
        cameraDistance = fitCameraDistance(cameraDistance, 50 + Math.abs(cameraTarget.x) * 2);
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
        cameraDistance = THREE.MathUtils.clamp(cameraDistance + event.deltaY * 0.012, 12, 54);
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
          cameraDistance = fitCameraDistance(preset.distance);
          cameraTarget.set(preset.target[0], preset.target[1], preset.target[2]);
          focusedAgentName = null;
          lastSelectedAgent = selectedAgentRef.current;
          faceOffset.set(0, 0, 0);
        }
        if (selectedAgentRef.current !== lastSelectedAgent) {
          lastSelectedAgent = selectedAgentRef.current;
          focusedAgentName = lastSelectedAgent;
          faceOffset.set(0, 0, 0);
        }
        const faceMode = cameraPresetRef.current === 'faceToFace';
        if (faceMode) {
          const target = agentGroups.get(selectedAgentRef.current);
          if (target) {
            const step = delta * 0.006;
            if (heldKeys.has('w') || heldKeys.has('arrowup')) faceOffset.z -= step;
            if (heldKeys.has('s') || heldKeys.has('arrowdown')) faceOffset.z += step;
            if (heldKeys.has('a') || heldKeys.has('arrowleft')) faceOffset.x -= step;
            if (heldKeys.has('d') || heldKeys.has('arrowright')) faceOffset.x += step;
            faceOffset.x = THREE.MathUtils.clamp(faceOffset.x, -6, 6);
            faceOffset.z = THREE.MathUtils.clamp(faceOffset.z, -1.2, 6);
            // Avatars face their local +z axis; stand in front of them at eye level.
            faceForward.set(0, 0, 1).applyQuaternion(target.quaternion);
            faceDesired.set(
              target.position.x + faceForward.x * 2.4 + faceOffset.x,
              1.75,
              target.position.z + faceForward.z * 2.4 + faceOffset.z,
            );
            if (!faceInitialized) {
              faceInitialized = true;
              faceLook.set(target.position.x, 1.7, target.position.z);
            }
            const ease = 1 - Math.exp(-delta * 0.005);
            camera.position.lerp(faceDesired, ease);
            faceLook.lerp(faceDesired.set(target.position.x, 1.7, target.position.z), ease);
            camera.lookAt(faceLook);
          }
        } else {
          faceInitialized = false;
        }
        if (!faceMode) {
        if (focusedAgentName) {
          const x = deskPositions.get(focusedAgentName) ?? 0;
          focusTarget.set(
            THREE.MathUtils.clamp(x, -7.5, 7.5),
            0.4,
            THREE.MathUtils.clamp(-1.65, -1.35, 1.8),
          );
          cameraTarget.lerp(focusTarget, 1 - Math.exp(-delta * 0.004));
        }
        cameraTarget.x = THREE.MathUtils.clamp(cameraTarget.x, -7.5, 7.5);
        cameraTarget.z = THREE.MathUtils.clamp(cameraTarget.z, -1.35, 1.8);
        const framingDistance = fitCameraDistance(0, 50 + Math.abs(cameraTarget.x) * 2);
        if (cameraDistance < framingDistance) {
          cameraDistance += (framingDistance - cameraDistance) * (1 - Math.exp(-delta * 0.003));
        }
        updateCamera();
        }

        agentsRef.current.forEach((agent, index) => {
          const avatar = agentGroups.get(agent.agent_name);
          const rig = characterRigs.get(agent.agent_name);
          const monitor = monitorMaterials.get(agent.agent_name);
          const lamp = statusLights.get(agent.agent_name);
          const deskLamp = deskLampLights.get(agent.agent_name);
          const lampShade = lampShadeMaterials.get(agent.agent_name);
          if (!avatar || !rig || !monitor || !lamp || !deskLamp || !lampShade) return;
          const selectionRing = selectionRings.get(agent.agent_name);
          if (selectionRing) selectionRing.visible = agent.agent_name === selectedAgentRef.current;
          const isIdle = agent.status === 'idle';
          const isWorking = agent.status === 'working';
          const targetX = isIdle ? LOUNGE_XS[index] : (deskPositions.get(agent.agent_name) ?? DESK_XS[index]);
          const targetZ = isIdle ? 4.55 : -0.33;
          avatar.position.x += (targetX - avatar.position.x) * 0.045;
          avatar.position.z += (targetZ - avatar.position.z) * 0.045;
          const breathing = Math.sin(elapsed / (isIdle ? 570 : 760) + index * 1.4) * 0.022;
          avatar.position.y = breathing * 0.35;
          rig.standing.group.visible = !isWorking;
          rig.seated.group.visible = isWorking;
          const activePose = isWorking ? rig.seated : rig.standing;
          activePose.torso.position.y = (isWorking ? 1.3 : 1.04) + breathing;
          activePose.head.rotation.y = Math.sin(elapsed / 1050 + index * 1.7) * 0.11;
          activePose.head.rotation.x = Math.sin(elapsed / 1370 + index) * 0.035;
          rig.shadow.position.x = avatar.position.x;
          rig.shadow.position.z = avatar.position.z;
          if (isWorking) {
            const typing = Math.sin(elapsed / 82 + index) * 0.035;
            placeLimbSegment(rig.seated.leftForearm, [-0.37, 1.19, -0.28], [-0.28, 1.18 + typing, -0.82]);
            placeLimbSegment(rig.seated.rightForearm, [0.37, 1.19, -0.28], [0.28, 1.18 - typing, -0.82]);
            rig.seated.leftHand.position.set(-0.28, 1.18 + typing, -0.82);
            rig.seated.rightHand.position.set(0.28, 1.18 - typing, -0.82);
          }

          const statusColor = agent.status === 'error'
            ? '#c8102e'
            : agent.status === 'done'
              ? '#d4af37'
              : agent.status === 'working'
                ? '#e5c363'
                : '#555660';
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
                label.position.set(0, 2.78, 0);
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
      const handleKeyDown = (event: KeyboardEvent) => {
        if (cameraPresetRef.current !== 'faceToFace') return;
        const tag = (event.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        const key = event.key.toLowerCase();
        if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
          heldKeys.add(key);
          event.preventDefault();
        }
      };
      const handleKeyUp = (event: KeyboardEvent) => {
        heldKeys.delete(event.key.toLowerCase());
      };
      const clearKeys = () => heldKeys.clear();
      window.addEventListener('keydown', handleKeyDown);
      window.addEventListener('keyup', handleKeyUp);
      window.addEventListener('blur', clearKeys);
      frame = window.requestAnimationFrame(animate);

      return () => {
        window.removeEventListener('keydown', handleKeyDown);
        window.removeEventListener('keyup', handleKeyUp);
        window.removeEventListener('blur', clearKeys);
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
