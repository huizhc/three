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

    if (kind === 'gap' || kind === 'wall') this.startFalling();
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
    const { forward, position } = sample;
    const rightX = -forward.z;
    const rightZ = forward.x;

    let y = position.y + SNAIL_HEIGHT + Math.sin(this.elapsed * 9) * 0.02;
    if (this.state === 'falling') {
      const t = 1 - Math.max(this.stateTimer, 0) / FALL_TIME;
      y -= 6 * t * t;
    }

    const x = position.x + rightX * this.lateral;
    const z = position.z + rightZ * this.lateral;

    this.snail.group.position.set(x, y, z);
    this.snail.group.rotation.y = Math.atan2(forward.x, forward.z);
    this.snail.group.rotation.x = -Math.atan(sample.slope);
    this.snail.group.rotation.z = this.lateralVelocity * 0.035;
    this.snail.group.visible =
      this.state !== 'driving' || this.invuln <= 0 || Math.floor(this.elapsed * 24) % 2 === 0;
  }

  private updateCamera(dt: number): void {
    const sample = this.path.sample(this.distance);
    const { forward, position } = sample;
    const rightX = -forward.z;
    const rightZ = forward.x;
    const baseX = position.x + rightX * this.lateral;
    const baseZ = position.z + rightZ * this.lateral;
    const baseY = this.snail.group.position.y;

    this.camDesired.set(
      baseX - forward.x * CAMERA_DISTANCE,
      baseY + CAMERA_HEIGHT,
      baseZ - forward.z * CAMERA_DISTANCE,
    );
    this.lookDesired.set(
      baseX + forward.x * CAMERA_LOOK_AHEAD,
      baseY + 1.1,
      baseZ + forward.z * CAMERA_LOOK_AHEAD,
    );

    if (this.cameraSnap) {
      this.camera.position.copy(this.camDesired);
      this.lookTarget.copy(this.lookDesired);
      this.cameraSnap = false;
    } else {
      const k = 1 - Math.exp(-CAMERA_SMOOTH * dt);
      this.camera.position.lerp(this.camDesired, k);
      this.lookTarget.lerp(this.lookDesired, k);
    }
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
