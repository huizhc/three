import * as THREE from 'three';
import {
  CAMERA_DISTANCE,
  CAMERA_FOV,
  CAMERA_HEIGHT,
  CAMERA_LOOK_AHEAD,
  CAMERA_SMOOTH,
  COLORS,
  FALL_TIME,
  FINISH_TIME,
  INVULN_TIME,
  LATERAL_MAX_SPEED,
  LATERAL_RESPONSE,
  LOOP_CAM_BLEND,
  LOOP_CAM_DISTANCE,
  LOOP_CAM_HEIGHT,
  MAX_LIVES,
  ROW_SIZE,
  SCORE,
  SHOOT_COOLDOWN,
  SNAIL_HEIGHT,
  SPEED_SCALE,
  START_DISTANCE,
  START_HEALTH,
  START_LIVES,
  TRACK_COLS,
} from './config';
import { createSnail } from './assets/snail';
import type { SnailModel } from './assets/snail';
import { createCellTexture, createSkyTexture, createSparkTexture } from './assets/textures';
import { Input } from './core/input';
import { cellKind } from './data/glyphs';
import { instantiateLevel } from './data/instance';
import { LEVELS } from './data/levels';
import type { TrackRow } from './data/types';
import { EntityField } from './entities/field';
import { buildTrack } from './track/builder';
import type { TrackPath } from './track/path';

type DriveState = 'driving' | 'falling' | 'finished';

export interface RunResult {
  success: boolean;
  delivered: number;
  quota: number;
  score: number;
  time: number;
}

export class Game {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly levelName: string;
  readonly rowCount: number;
  readonly segmentCount: number;

  tick = 0;
  score = 0;
  health = START_HEALTH;
  lives = START_LIVES;
  parcels = 0;
  result: RunResult | null = null;

  private readonly path: TrackPath;
  private readonly rows: TrackRow[];
  private readonly snail: SnailModel;
  private readonly input = new Input();
  private readonly field: EntityField;
  private readonly quota: number;
  private readonly targetSpeed: number;
  private readonly healthMax = START_HEALTH;
  private readonly lookTarget = new THREE.Vector3();
  private readonly camDesired = new THREE.Vector3();
  private readonly lookDesired = new THREE.Vector3();
  private readonly basisMatrix = new THREE.Matrix4();
  private readonly axisX = new THREE.Vector3();
  private readonly axisY = new THREE.Vector3();
  private readonly axisZ = new THREE.Vector3();
  private readonly rightVec = new THREE.Vector3();
  private readonly tangentVec = new THREE.Vector3();
  private readonly upVec = new THREE.Vector3();

  private distance = START_DISTANCE;
  private lateral = 0;
  private lateralVelocity = 0;
  private forwardSpeed = 0;
  private state: DriveState = 'driving';
  private stateTimer = 0;
  private falls = 0;
  private laps = 0;
  private elapsed = 0;
  private invuln = 0;
  private shootCooldown = 0;
  private lastLifeBucket = 0;
  private cameraSnap = true;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.toneMapping = THREE.NoToneMapping;

    const level = LEVELS[0];
    const instance = instantiateLevel(level);
    this.levelName = level.name;
    this.rowCount = instance.rows.length;
    this.segmentCount = instance.segments.length;
    this.rows = instance.rows;
    this.quota = level.quota;
    this.targetSpeed = level.speed * SPEED_SCALE;

    this.scene.background = new THREE.Color(COLORS.sky);
    this.scene.fog = new THREE.Fog(COLORS.fog, COLORS.fogNear, COLORS.fogFar);
    this.addEnvironment();

    const aspect = window.innerWidth / window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(this.verticalFov(), aspect, 0.1, 600);

    const anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    const track = buildTrack(instance, createCellTexture(anisotropy));
    this.path = track.path;
    this.scene.add(track.group);

    this.snail = createSnail();
    this.snail.group.rotation.order = 'YXZ';
    this.scene.add(this.snail.group);

    this.field = new EntityField(this.scene, this.path, this.rows);

    this.placeSnail();
    this.updateCamera(0);
  }

  private verticalFov(): number {
    const aspect = window.innerWidth / window.innerHeight;
    const half = ((CAMERA_FOV * Math.PI) / 180) / 2;
    return ((2 * Math.atan(Math.tan(half) / aspect)) * 180) / Math.PI;
  }

  private addEnvironment(): void {
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(400, 32, 16),
      new THREE.MeshBasicMaterial({
        map: createSkyTexture(),
        side: THREE.BackSide,
        fog: false,
        depthWrite: false,
      }),
    );
    this.scene.add(sky);

    const count = 1800;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const radius = 120 + Math.random() * 240;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = radius * Math.cos(phi) * 0.6 + 40;
      positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
    }
    const starGeometry = new THREE.BufferGeometry();
    starGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const stars = new THREE.Points(
      starGeometry,
      new THREE.PointsMaterial({
        map: createSparkTexture(),
        color: 0xcfd8ff,
        size: 2.2,
        sizeAttenuation: true,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    this.scene.add(stars);

    this.scene.add(new THREE.AmbientLight(0xffffff, 1.1));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(12, 24, -10);
    this.scene.add(sun);
  }

  update(dt: number): void {
    this.tick += 1;
    this.elapsed += dt;
    this.invuln = Math.max(0, this.invuln - dt);
    this.shootCooldown = Math.max(0, this.shootCooldown - dt);

    if (this.state === 'driving') {
      this.drive(dt);
    } else if (this.state === 'falling') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        if (this.lives > 0) this.respawn();
        else this.finishRun(false);
      }
    }

    const pose = { distance: this.distance, lateral: this.lateral };
    const active = this.state === 'driving';
    if (active && this.input.shootHeld && this.shootCooldown <= 0) {
      this.field.firePlayer(pose);
      this.shootCooldown = SHOOT_COOLDOWN;
    }

    const events = this.field.update(dt, pose, active);
    if (events.parcels > 0) {
      this.parcels += events.parcels;
      this.addScore(SCORE.parcel * events.parcels);
    }
    if (events.slugs > 0) this.addScore(SCORE.slug * events.slugs);
    if (events.pickups > 0) this.health = Math.min(this.healthMax, this.health + events.pickups);
    if (events.hits > 0) this.hit();

    this.placeSnail();
    this.updateCamera(dt);
  }

  restart(): void {
    this.score = 0;
    this.parcels = 0;
    this.lives = START_LIVES;
    this.lastLifeBucket = 0;
    this.falls = 0;
    this.laps = 0;
    this.elapsed = 0;
    this.result = null;
    this.field.reset();
    this.respawn();
  }

  private drive(dt: number): void {
    const targetLateral = this.input.steer * LATERAL_MAX_SPEED;
    this.lateralVelocity +=
      (targetLateral - this.lateralVelocity) * (1 - Math.exp(-LATERAL_RESPONSE * dt));
    this.lateral += this.lateralVelocity * dt;

    this.forwardSpeed += (this.targetSpeed - this.forwardSpeed) * (1 - Math.exp(-3 * dt));
    this.distance += this.forwardSpeed * dt;

    if (this.distance >= this.path.totalLength) {
      this.finishRun(this.parcels >= this.quota);
      return;
    }

    const row = Math.min(Math.floor(this.distance / ROW_SIZE), this.rows.length - 1);
    const column = Math.floor(this.lateral + TRACK_COLS / 2);
    const glyph =
      column < 0 || column >= TRACK_COLS ? ' ' : (this.rows[row].cells[column] ?? ' ');
    const kind = cellKind(glyph);

    if (kind === 'gap' || kind === 'wall') {
      this.startFalling();
      return;
    }

    // Special pieces (loops) render as a narrow drifting ribbon half the normal
    // width; the authored rows underneath are full-width, so fall when the rider
    // strays off the ribbon instead of driving on invisible road.
    const lane = this.path.loopLaneAt(this.distance);
    if (lane && Math.abs(this.lateral - lane.center) > lane.halfWidth + 0.3) this.startFalling();
  }

  private addScore(points: number): void {
    this.score += points;
    const buckets = Math.floor(this.score / SCORE.lifeBonus);
    while (buckets > this.lastLifeBucket) {
      this.lastLifeBucket += 1;
      this.lives = Math.min(MAX_LIVES, this.lives + 1);
    }
  }

  private hit(): void {
    if (this.state !== 'driving' || this.invuln > 0) return;
    this.health -= 1;
    this.invuln = INVULN_TIME;
    if (this.health <= 0) this.startFalling();
  }

  private startFalling(): void {
    this.state = 'falling';
    this.stateTimer = FALL_TIME;
    this.lateralVelocity = 0;
    this.falls += 1;
    this.lives -= 1;
    this.health = 0;
    if (this.lives < 0) this.lives = 0;
  }

  private finishRun(success: boolean): void {
    if (this.state === 'finished') return;
    this.state = 'finished';
    this.stateTimer = FINISH_TIME;
    if (success) {
      this.addScore(SCORE.deliver * this.parcels);
      this.laps += 1;
    }
    this.result = {
      success,
      delivered: this.parcels,
      quota: this.quota,
      score: this.score,
      time: this.elapsed,
    };
  }

  private placeSnail(): void {
    const sample = this.path.sample(this.distance);
    const { position, tangent, up } = sample;

    this.tangentVec.set(tangent.x, tangent.y, tangent.z);
    this.upVec.set(up.x, up.y, up.z);
    this.rightVec.crossVectors(this.tangentVec, this.upVec).normalize();

    const lift = SNAIL_HEIGHT + Math.sin(this.elapsed * 9) * 0.02;
    const x = position.x + this.rightVec.x * this.lateral + this.upVec.x * lift;
    let y = position.y + this.rightVec.y * this.lateral + this.upVec.y * lift;
    const z = position.z + this.rightVec.z * this.lateral + this.upVec.z * lift;

    if (this.state === 'falling') {
      const t = 1 - Math.max(this.stateTimer, 0) / FALL_TIME;
      y -= 6 * t * t;
    }

    this.snail.group.position.set(x, y, z);

    this.axisZ.copy(this.tangentVec);
    this.axisX.crossVectors(this.upVec, this.axisZ).normalize();
    this.axisY.crossVectors(this.axisZ, this.axisX).normalize();
    this.basisMatrix.makeBasis(this.axisX, this.axisY, this.axisZ);
    this.snail.group.quaternion.setFromRotationMatrix(this.basisMatrix);

    this.snail.group.visible =
      this.state !== 'driving' || this.invuln <= 0 || Math.floor(this.elapsed * 24) % 2 === 0;
  }

  private updateCamera(dt: number): void {
    const sample = this.path.sample(this.distance);
    const heading = sample.forward;
    const base = this.snail.group.position;

    // Ground chase: behind the horizontal heading, fixed height, looking ahead.
    let camX = base.x - heading.x * CAMERA_DISTANCE;
    let camY = base.y + CAMERA_HEIGHT;
    let camZ = base.z - heading.z * CAMERA_DISTANCE;
    let lookX = base.x + heading.x * CAMERA_LOOK_AHEAD;
    let lookY = base.y + 1.1;
    let lookZ = base.z + heading.z * CAMERA_LOOK_AHEAD;

    // Loop camera: a vertical loop keeps the same horizontal heading, so the
    // chase keeps looking down that fixed forward instead of the tangent (which
    // flips at the top). Like the original, it tracks only 35% of the snail's
    // climb and never rolls the view, so the snail visibly loops up and over in
    // front of a level camera. On the flat lead-in/departure the loop camera
    // equals the ground chase, keeping the blend seamless.
    for (const loop of this.path.loops) {
      const camStart = loop.start - LOOP_CAM_BLEND;
      const camEnd = loop.end + LOOP_CAM_BLEND;
      if (this.distance < camStart || this.distance > camEnd) continue;
      const blend = smoothstep(
        Math.min(
          (this.distance - camStart) / LOOP_CAM_BLEND,
          (camEnd - this.distance) / LOOP_CAM_BLEND,
        ),
      );
      if (blend <= 0) continue;
      // Loop entry forward (world-horizontal); axis is the track right vector.
      // As the snail climbs, the chase pulls back and lifts (still level, still
      // behind the fixed entry heading) so the near arc never hides the snail;
      // at the bottom it equals the ground chase. Keyed to the fixed heading so
      // the view never swings when the tangent flips at the top.
      const fx = loop.axis.z;
      const fz = -loop.axis.x;
      const climb = Math.min(Math.max(base.y / (2 * loop.radius), 0), 1);
      const loopDist = CAMERA_DISTANCE + (LOOP_CAM_DISTANCE - CAMERA_DISTANCE) * climb;
      const loopHeight = CAMERA_HEIGHT + (LOOP_CAM_HEIGHT - CAMERA_HEIGHT) * climb;
      const loopAhead = CAMERA_LOOK_AHEAD * (1 - climb);
      const loopCamX = base.x - fx * loopDist;
      const loopCamY = base.y + loopHeight;
      const loopCamZ = base.z - fz * loopDist;
      const loopLookX = base.x + fx * loopAhead;
      const loopLookY = base.y + 1.0;
      const loopLookZ = base.z + fz * loopAhead;
      camX += (loopCamX - camX) * blend;
      camY += (loopCamY - camY) * blend;
      camZ += (loopCamZ - camZ) * blend;
      lookX += (loopLookX - lookX) * blend;
      lookY += (loopLookY - lookY) * blend;
      lookZ += (loopLookZ - lookZ) * blend;
    }

    this.camDesired.set(camX, camY, camZ);
    this.lookDesired.set(lookX, lookY, lookZ);

    if (this.cameraSnap) {
      this.camera.position.copy(this.camDesired);
      this.lookTarget.copy(this.lookDesired);
      this.cameraSnap = false;
    } else {
      const k = 1 - Math.exp(-CAMERA_SMOOTH * dt);
      this.camera.position.lerp(this.camDesired, k);
      this.lookTarget.lerp(this.lookDesired, k);
    }
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.lookTarget);
  }

  private respawn(): void {
    this.distance = START_DISTANCE;
    this.lateral = 0;
    this.lateralVelocity = 0;
    this.forwardSpeed = this.targetSpeed * 0.35;
    this.state = 'driving';
    this.stateTimer = 0;
    this.health = this.healthMax;
    this.invuln = INVULN_TIME;
    this.shootCooldown = 0;
    this.cameraSnap = true;
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  resize(): void {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.fov = this.verticalFov();
    this.camera.updateProjectionMatrix();
  }

  get speed(): number {
    return this.forwardSpeed;
  }

  get lateralOffset(): number {
    return this.lateral;
  }

  get progress(): number {
    return Math.min(this.distance / this.path.totalLength, 1);
  }

  get driveState(): DriveState {
    return this.state;
  }

  get fallCount(): number {
    return this.falls;
  }

  get lapCount(): number {
    return this.laps;
  }

  get maxHealth(): number {
    return this.healthMax;
  }

  get quotaCount(): number {
    return this.quota;
  }

  get drawCalls(): number {
    return this.renderer.info.render.calls;
  }

  get triangles(): number {
    return this.renderer.info.render.triangles;
  }
}

function smoothstep(value: number): number {
  const t = Math.min(Math.max(value, 0), 1);
  return t * t * (3 - 2 * t);
}
