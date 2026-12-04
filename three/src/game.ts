import * as THREE from 'three';
import {
  CAM_BANK_SMOOTH,
  CAM_BASE_HEIGHT,
  CAM_BASE_PITCH_DEG,
  CAM_BEHIND,
  CAM_HEIGHT_TRACK,
  CAM_LATERAL_HUG,
  CAM_LATERAL_ROLL,
  CAM_MIN_CLEARANCE,
  CAM_PITCH_BIAS_DEG,
  CAM_PITCH_CLAMP,
  CAM_PITCH_REF_Y,
  CAM_PITCH_SLOPE_DEG,
  CAM_ROLL_BLEND,
  CAM_SMOOTH_FINAL,
  CAM_SMOOTH_LIVE,
  CAMERA_FOV,
  COLORS,
  FALL_TIME,
  FINISH_TIME,
  INVULN_TIME,
  LATERAL_MAX_SPEED,
  LATERAL_RESPONSE,
  MAX_LIVES,
  ROW_SIZE,
  SCORE,
  SCREW_SLIDE_ACCEL,
  SHOOT_COOLDOWN,
  SPEED_SCALE,
  START_DISTANCE,
  START_HEALTH,
  START_LIVES,
  TRACK_COLS,
  TURN_BANK_GAIN,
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
  private readonly camDesired = new THREE.Vector3();
  private readonly camDesiredQuat = new THREE.Quaternion();
  private readonly livePos = new THREE.Vector3();
  private readonly liveQuat = new THREE.Quaternion();
  private readonly camPivotQuat = new THREE.Quaternion();
  private readonly camRight = new THREE.Vector3();
  private readonly camUp = new THREE.Vector3();
  private readonly camForward = new THREE.Vector3();
  private readonly camXAxis = new THREE.Vector3();
  private readonly camYAxis = new THREE.Vector3();
  private readonly camZAxis = new THREE.Vector3();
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
  private liveInit = false;
  private bank = 0;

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

    // Across a screw the strip's centre slides steadily one way beneath the
    // rider, so a rider that does not follow drifts the other way and must be
    // steered back the whole time or it leaves the band on that side.
    const ride = this.rollBlendAt(this.distance);
    if (ride > 0) {
      const behind = this.path.loopLaneAt(this.distance - 0.25);
      const ahead = this.path.loopLaneAt(this.distance + 0.25);
      if (behind && ahead) {
        const centerSlope = ahead.center - behind.center;
        if (centerSlope !== 0) {
          this.lateralVelocity -= SCREW_SLIDE_ACCEL * Math.sign(centerSlope) * ride * dt;
        }
      }
    }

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

    // The snail sits on the strip surface (the centreline plus its lateral
    // lane); the strip's rotating up only changes its posture, not its height.
    const x = position.x + this.rightVec.x * this.lateral;
    let y = position.y + this.rightVec.y * this.lateral;
    const z = position.z + this.rightVec.z * this.lateral;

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
    const distance = this.distance;
    const sample = this.path.sample(distance);
    const base = this.snail.group.position;
    const deg = Math.PI / 180;

    // Over a vertical loop the tangent turns vertical, so the view heading comes
    // from the loop's fixed entry axis instead (the original's level loop camera
    // keeps looking down that fixed forward while the snail loops in front).
    const heroLoop = this.path.loops.find(
      (loop) => loop.hero && distance >= loop.start && distance <= loop.end,
    );
    const fx = heroLoop ? heroLoop.axis.z : sample.forward.x;
    const fz = heroLoop ? -heroLoop.axis.x : sample.forward.z;

    // Absolute-height chase: rise only a third of the snail's height so the
    // camera stays low and looks up as it climbs. Off a loop, keep a minimum
    // clearance above the local track surface so it never sinks into a hill.
    const trackedY = CAM_BASE_HEIGHT + CAM_HEIGHT_TRACK * base.y;
    const surfaceClearance = sample.position.y + CAM_MIN_CLEARANCE;
    const camY = heroLoop ? trackedY : Math.max(trackedY, surfaceClearance);

    // Lateral hug: the original keeps the camera at ~73% of the snail's steer,
    // so the snail drifts inside the frame. Snail-right is (-fz, 0, fx).
    const hug = (CAM_LATERAL_HUG - 1) * this.lateral;
    this.camDesired.set(
      base.x - fx * CAM_BEHIND - fz * hug,
      camY,
      base.z - fz * CAM_BEHIND + fx * hug,
    );

    // Orientation: track heading pitched down CAM_BASE_PITCH_DEG, then the
    // original's height-coupled pitch (up as it climbs), then lane + lateral
    // roll and curve bank. The SCREW's full-turn twist is handled below.
    const basePitch = CAM_BASE_PITCH_DEG * deg;
    const cosB = Math.cos(basePitch);
    const sinB = Math.sin(basePitch);
    this.camForward.set(fx * cosB, -sinB, fz * cosB).normalize();
    this.camUp.set(fx * sinB, cosB, fz * sinB).normalize();
    this.camRight.crossVectors(this.camUp, this.camForward).normalize();

    const pitch = clamp(
      (CAM_PITCH_BIAS_DEG - (base.y - CAM_PITCH_REF_Y) * CAM_PITCH_SLOPE_DEG) * deg,
      -CAM_PITCH_CLAMP,
      CAM_PITCH_CLAMP,
    );
    this.rotateCameraLocalX(pitch);

    const bankTarget = heroLoop ? 0 : this.turnBankAt(distance);
    this.bank += (bankTarget - this.bank) * (1 - Math.exp(-CAM_BANK_SMOOTH * dt));

    const lateralRoll = this.lateral * CAM_LATERAL_ROLL;
    // cRCameraman::AI() rolls the desired matrix about local Z by the lane lean
    // and, while following a path piece, by follow_state.orientation_a (over
    // SCREW that is the ribbon's twist angle, a full turn). orientation_b
    // (installed_heading_delta) is zero for ordinary straight pieces and is not
    // modelled here.
    const screwRoll = this.screwRollAt(distance, sample.up, fx, fz);
    this.rotateCameraLocalZ(lateralRoll + this.bank + screwRoll);

    // The camera sits well off the snail's axis, so rolling the basis about the
    // camera would swing the snail out of frame over the full turn. Pivot the
    // camera position about the snail by the same angle instead: identical
    // on-screen roll, but the rider stays planted while the world rolls around it.
    if (screwRoll !== 0) {
      this.camPivotQuat.setFromAxisAngle(this.camForward, screwRoll);
      this.camDesired.sub(base).applyQuaternion(this.camPivotQuat).add(base);
    }

    this.camQuatFromBasis(this.camDesiredQuat);

    if (this.cameraSnap || !this.liveInit) {
      this.camera.position.copy(this.camDesired);
      this.camera.quaternion.copy(this.camDesiredQuat);
      this.livePos.copy(this.camDesired);
      this.liveQuat.copy(this.camDesiredQuat);
      this.cameraSnap = false;
      this.liveInit = true;
      return;
    }

    // Two-stage chase like the original: live_matrix eases toward desired at
    // subgame_rate*0.3, then the rendered camera snaps toward live at 0.9/tick.
    const kLive = 1 - Math.exp(-CAM_SMOOTH_LIVE * dt);
    this.livePos.lerp(this.camDesired, kLive);
    this.liveQuat.slerp(this.camDesiredQuat, kLive);
    const kFinal = 1 - Math.exp(-CAM_SMOOTH_FINAL * dt);
    this.camera.position.lerp(this.livePos, kFinal);
    this.camera.quaternion.slerp(this.liveQuat, kFinal);
  }

  // Signed yaw rate over +/-0.5 units, clamped off over loops.
  private turnBankAt(distance: number): number {
    const ahead = this.path.sample(distance + 0.5).forward;
    const behind = this.path.sample(distance - 0.5).forward;
    let dy = Math.atan2(ahead.x, ahead.z) - Math.atan2(behind.x, behind.z);
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    return -dy * TURN_BANK_GAIN;
  }

  // cRCameraman applies follow_state.orientation_a as a RotLocalZ over the
  // piece: level over LOOPTHELOOP but a full turn over SCREW. It is the signed
  // angle of the ribbon's up about the horizontal forward. Eased over the
  // piece's edges like `rollBlendAt` so it ramps in instead of snapping, and
  // gated to rolling pieces so ordinary hills and loops never roll the view.
  private screwRollAt(
    distance: number,
    up: { x: number; y: number; z: number },
    fx: number,
    fz: number,
  ): number {
    const blend = this.rollBlendAt(distance);
    if (blend <= 0) return 0;
    return Math.atan2(up.z * fx - up.x * fz, up.y) * blend;
  }

  // How strongly the rider is on a rolling (SCREW) piece at this distance,
  // eased a couple of units past each edge like the camera roll.
  private rollBlendAt(distance: number): number {
    let blend = 0;
    for (const loop of this.path.loops) {
      if (!loop.rollCamera) continue;
      const b = smoothstep(
        Math.min(
          (distance - (loop.start - CAM_ROLL_BLEND)) / CAM_ROLL_BLEND,
          (loop.end + CAM_ROLL_BLEND - distance) / CAM_ROLL_BLEND,
        ),
      );
      if (b > blend) blend = b;
    }
    return blend;
  }

  private rotateCameraLocalX(angle: number): void {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const f = this.camForward;
    const u = this.camUp;
    const fx = f.x;
    const fy = f.y;
    const fz = f.z;
    f.set(c * fx - s * u.x, c * fy - s * u.y, c * fz - s * u.z);
    u.set(s * fx + c * u.x, s * fy + c * u.y, s * fz + c * u.z);
  }

  private rotateCameraLocalZ(angle: number): void {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const r = this.camRight;
    const u = this.camUp;
    const rx = r.x;
    const ry = r.y;
    const rz = r.z;
    r.set(c * rx + s * u.x, c * ry + s * u.y, c * rz + s * u.z);
    u.set(c * u.x - s * rx, c * u.y - s * ry, c * u.z - s * rz);
  }

  // three cameras look down local -Z: build the lookAt basis from view
  // forward/up (z = -forward, x = up x z, y = z x x).
  private camQuatFromBasis(out: THREE.Quaternion): void {
    this.camZAxis.copy(this.camForward).multiplyScalar(-1).normalize();
    this.camXAxis.crossVectors(this.camUp, this.camZAxis).normalize();
    this.camYAxis.crossVectors(this.camZAxis, this.camXAxis).normalize();
    this.basisMatrix.makeBasis(this.camXAxis, this.camYAxis, this.camZAxis);
    out.setFromRotationMatrix(this.basisMatrix);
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

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
