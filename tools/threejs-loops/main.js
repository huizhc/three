import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import { VARIANTS, buildLoop, pointAt } from './path.js';

const app = document.getElementById('app');
const info = document.getElementById('info');
const variantsEl = document.getElementById('variants');
const playButton = document.getElementById('play');
const speedInput = document.getElementById('speed');
const resetButton = document.getElementById('reset');

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a1020);
scene.fog = new THREE.Fog(0x0a1020, 70, 170);

const camera = new THREE.PerspectiveCamera(
  48,
  window.innerWidth / window.innerHeight,
  0.1,
  600,
);
camera.position.set(20, 16, 30);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.maxPolarAngle = Math.PI * 0.96;

// --- lighting -------------------------------------------------------------

const hemi = new THREE.HemisphereLight(0x9fc4ff, 0x0a1020, 1.15);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xffffff, 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
scene.add(sun);
scene.add(sun.target);

const rim = new THREE.PointLight(0x4f8cff, 2.0, 120, 2);
scene.add(rim);

// --- ground ---------------------------------------------------------------

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(400, 400),
  new THREE.ShadowMaterial({ opacity: 0.28 }),
);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.02;
ground.receiveShadow = true;
scene.add(ground);

const grid = new THREE.GridHelper(200, 200, 0x2b3a5e, 0x172036);
grid.position.y = -0.01;
grid.material.transparent = true;
grid.material.opacity = 0.55;
scene.add(grid);

// --- track materials ------------------------------------------------------

// Face 0 and face 1 are the two windings of the strip. The game textures them
// Track/Slide + Back; colors stand in for the texture atlases here.
const outsideMaterial = new THREE.MeshStandardMaterial({
  color: 0x3b82f6,
  roughness: 0.5,
  metalness: 0.25,
  flatShading: true,
});
const insideMaterial = new THREE.MeshStandardMaterial({
  color: 0x1b3a72,
  roughness: 0.72,
  metalness: 0.12,
  emissive: 0x0a1a33,
  emissiveIntensity: 0.5,
  flatShading: true,
});
const centerlineMaterial = new THREE.LineBasicMaterial({
  color: 0xffd166,
  transparent: true,
  opacity: 0.9,
});

const trackGroup = new THREE.Group();
const markerGroup = new THREE.Group();
scene.add(trackGroup, markerGroup);

// --- moving ball ----------------------------------------------------------

const ball = new THREE.Group();
const ballBody = new THREE.Mesh(
  new THREE.SphereGeometry(0.5, 32, 24),
  new THREE.MeshStandardMaterial({
    color: 0xffb020,
    roughness: 0.32,
    metalness: 0.3,
    emissive: 0x5a3300,
    emissiveIntensity: 0.6,
  }),
);
ballBody.castShadow = true;
ball.add(ballBody);

const nose = new THREE.Mesh(
  new THREE.ConeGeometry(0.26, 0.72, 24),
  new THREE.MeshStandardMaterial({ color: 0xff5d73, roughness: 0.4 }),
);
nose.rotation.x = Math.PI / 2; // cone +Y -> +Z
nose.position.z = 0.6;
nose.castShadow = true;
ball.add(nose);
scene.add(ball);

// --- state ----------------------------------------------------------------

let path = null;
let currentVariant = null;
let distance = 0;
let speed = 6;
let playing = true;
const clock = new THREE.Clock();

const up = new THREE.Vector3();
const tangent = new THREE.Vector3();
const xAxis = new THREE.Vector3();
const yAxis = new THREE.Vector3();
const zAxis = new THREE.Vector3();
const basis = new THREE.Matrix4();

function updateBall() {
  if (!path) return;
  const p = pointAt(path, distance);

  up.set(p.up.x, p.up.y, p.up.z).normalize();
  tangent.set(p.tangent.x, p.tangent.y, p.tangent.z).normalize();

  // Ball sits on the track surface; +Z of the nose follows the tangent.
  ball.position
    .set(p.position.x, p.position.y, p.position.z)
    .addScaledVector(up, 0.55);

  zAxis.copy(tangent);
  xAxis.crossVectors(up, zAxis).normalize();
  yAxis.crossVectors(zAxis, xAxis).normalize();
  basis.makeBasis(xAxis, yAxis, zAxis);
  ball.quaternion.setFromRotationMatrix(basis);
}

function clearGroup(group, disposeMaterials) {
  for (const child of [...group.children]) {
    group.remove(child);
    child.geometry?.dispose();
    if (disposeMaterials) {
      if (Array.isArray(child.material)) {
        child.material.forEach((material) => material.dispose());
      } else {
        child.material?.dispose();
      }
    }
  }
}

function addRing(sample, color) {
  const ringTangent = new THREE.Vector3(
    sample.delta.x,
    sample.delta.y,
    sample.delta.z,
  ).normalize();
  const ringUp = new THREE.Vector3(
    sample.up.x,
    sample.up.y,
    sample.up.z,
  ).normalize();
  const ringX = new THREE.Vector3().crossVectors(ringUp, ringTangent).normalize();
  const ringY = new THREE.Vector3().crossVectors(ringTangent, ringX).normalize();
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(ringX, ringY, ringTangent),
  );

  const radius = (path.widthCells + 1) * 0.5;
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 0.07, 8, 48),
    new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.55,
      roughness: 0.4,
    }),
  );
  ring.position.set(sample.position.x, sample.position.y, sample.position.z);
  ring.quaternion.copy(quaternion);
  ring.castShadow = true;
  markerGroup.add(ring);
}

function framePath() {
  const { min, max } = path.bounds;
  const center = new THREE.Vector3(
    (min.x + max.x) / 2,
    (min.y + max.y) / 2,
    (min.z + max.z) / 2,
  );
  const size = new THREE.Vector3(max.x - min.x, max.y - min.y, max.z - min.z);
  const span = Math.max(size.x, size.y, size.z, 6);

  const direction = new THREE.Vector3(0.78, 0.55, 1).normalize();
  camera.position.copy(center).addScaledVector(direction, span * 1.85);
  controls.target.copy(center);
  controls.minDistance = span * 0.6;
  controls.maxDistance = span * 7;
  camera.near = Math.max(0.05, span * 0.01);
  camera.far = span * 24;
  camera.updateProjectionMatrix();
  controls.update();

  rim.position.copy(center);
  rim.distance = span * 3.5;

  sun.position.copy(center).add(new THREE.Vector3(span * 0.7, span * 1.4, span * 0.6));
  sun.target.position.copy(center);
  sun.target.updateMatrixWorld();
  const shadow = span * 0.85;
  sun.shadow.camera.left = -shadow;
  sun.shadow.camera.right = shadow;
  sun.shadow.camera.top = shadow;
  sun.shadow.camera.bottom = -shadow;
  sun.shadow.camera.near = span * 0.1;
  sun.shadow.camera.far = span * 5;
  sun.shadow.camera.updateProjectionMatrix();

  scene.fog.near = span * 2.2;
  scene.fog.far = span * 7;
}

function updateInfo() {
  const triangles = path.positions.length / 9;
  info.innerHTML = [
    `变体  <b>${currentVariant.name}</b>   slot ${currentVariant.slot}`,
    `参数  curve=${currentVariant.curve}   width=${currentVariant.width}`,
    `环    圈数=${path.curveCount}   半径=${path.radius.toFixed(3)}`,
    `采样  ${path.segmentCount}  三角面 ${triangles}`,
    `长度  ${path.totalLength.toFixed(2)}`,
  ].join('\n');
}

function selectVariant(variant) {
  currentVariant = variant;
  path = buildLoop(variant.curve, variant.width);

  clearGroup(trackGroup, false);
  clearGroup(markerGroup, true);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.BufferAttribute(path.positions, 3),
  );
  geometry.setAttribute('uv', new THREE.BufferAttribute(path.uvs, 2));
  for (const group of path.groups) {
    geometry.addGroup(group.start, group.count, group.materialIndex);
  }
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();

  const mesh = new THREE.Mesh(geometry, [outsideMaterial, insideMaterial]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  trackGroup.add(mesh);

  const linePoints = path.samples.map(
    (sample) =>
      new THREE.Vector3(
        sample.position.x + sample.up.x * 0.04,
        sample.position.y + sample.up.y * 0.04,
        sample.position.z + sample.up.z * 0.04,
      ),
  );
  trackGroup.add(
    new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(linePoints),
      centerlineMaterial,
    ),
  );

  addRing(path.samples[0], 0x22c55e);
  addRing(path.samples[path.segmentCount - 1], 0xef4444);

  for (const button of variantsEl.children) {
    button.classList.toggle('active', button.dataset.name === variant.name);
  }

  distance = 0;
  updateBall();
  updateInfo();
  framePath();
}

for (const variant of VARIANTS) {
  const button = document.createElement('button');
  button.textContent = variant.name.replace('LOOPTHELOOP', 'LOOP');
  button.title = `${variant.name} · curve=${variant.curve} width=${variant.width}`;
  button.dataset.name = variant.name;
  button.addEventListener('click', () => selectVariant(variant));
  variantsEl.appendChild(button);
}

// --- controls -------------------------------------------------------------

function setPlaying(value) {
  playing = value;
  playButton.textContent = playing ? '暂停' : '播放';
}

playButton.addEventListener('click', () => setPlaying(!playing));
resetButton.addEventListener('click', framePath);
speedInput.addEventListener('input', () => {
  speed = Number(speedInput.value);
});

window.addEventListener('keydown', (event) => {
  if (event.code === 'Space') {
    event.preventDefault();
    setPlaying(!playing);
  }
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// --- loop -----------------------------------------------------------------

function animate() {
  requestAnimationFrame(animate);
  const delta = Math.min(clock.getDelta(), 0.05);
  if (playing && path) {
    distance = (distance + speed * delta) % path.totalLength;
    updateBall();
  }
  controls.update();
  renderer.render(scene, camera);
}

const requested = new URLSearchParams(window.location.search).get('variant');
selectVariant(
  VARIANTS.find((variant) => variant.name === requested) ?? VARIANTS[0],
);
animate();
