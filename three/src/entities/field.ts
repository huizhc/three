import * as THREE from 'three';
import {
  CELL_SIZE,
  PLAYER_BOLT_SPEED,
  ROW_SIZE,
  SLUG_BOLT_SPEED,
  SLUG_FIRE_INTERVAL,
  SLUG_RANGE,
  TRACK_COLS,
} from '../config';
import { createBolt, createHealth, createParcel, createSalt, createSlug } from '../assets/props';
import { cellKind } from '../data/glyphs';
import type { TrackRow } from '../data/types';
import type { TrackPath } from '../track/path';

export interface PlayerPose {
  distance: number;
  lateral: number;
}

export interface FieldEvents {
  parcels: number;
  slugs: number;
  pickups: number;
  hits: number;
}

type SpawnKind = 'parcel' | 'salt' | 'slug' | 'health';

interface SpawnDef {
  kind: SpawnKind;
  distance: number;
  lateral: number;
}

interface Item {
  def: SpawnDef;
  group: THREE.Group;
  alive: boolean;
  phase: number;
  cooldown: number;
}

interface Bolt {
  distance: number;
  lateral: number;
  speed: number;
  player: boolean;
  mesh: THREE.Mesh;
}

const HOVER: Record<SpawnKind, number> = {
  parcel: 0.95,
  salt: 0.22,
  slug: 0.46,
  health: 0.85,
};

function near(a: PlayerPose, b: PlayerPose, distTol: number, latTol: number): boolean {
  return Math.abs(a.distance - b.distance) <= distTol && Math.abs(a.lateral - b.lateral) <= latTol;
}

export class EntityField {
  private readonly scene: THREE.Scene;
  private readonly path: TrackPath;
  private readonly defs: SpawnDef[] = [];
  private readonly items: Item[] = [];
  private readonly bolts: Bolt[] = [];
  private time = 0;

  constructor(scene: THREE.Scene, path: TrackPath, rows: TrackRow[]) {
    this.scene = scene;
    this.path = path;

    for (let r = 0; r < rows.length; r += 1) {
      const cells = rows[r].cells;
      for (let c = 0; c < TRACK_COLS; c += 1) {
        const kind = cellKind(cells[c] ?? ' ');
        if (kind !== 'parcel' && kind !== 'salt' && kind !== 'slug' && kind !== 'health') continue;
        this.defs.push({
          kind,
          distance: (r + 0.5) * ROW_SIZE,
          lateral: (c + 0.5 - TRACK_COLS / 2) * CELL_SIZE,
        });
      }
    }

    this.spawnAll();
  }

  get parcelTotal(): number {
    return this.defs.filter((def) => def.kind === 'parcel').length;
  }

  firePlayer(pose: PlayerPose): void {
    this.spawnBolt(pose.distance + 0.8, pose.lateral, PLAYER_BOLT_SPEED, true);
  }

  update(dt: number, pose: PlayerPose, active: boolean): FieldEvents {
    this.time += dt;
    const events: FieldEvents = { parcels: 0, slugs: 0, pickups: 0, hits: 0 };

    for (const item of this.items) {
      if (!item.alive) continue;
      const def = item.def;
      const bob = Math.sin(this.time * 2.2 + item.phase);
      const lift =
        def.kind === 'parcel' ? bob * 0.12 : def.kind === 'health' ? bob * 0.1 : def.kind === 'slug' ? bob * 0.04 : 0;
      this.place(item.group, def.distance, def.lateral, HOVER[def.kind] + lift);

      if (def.kind === 'parcel') item.group.rotation.y += this.time * 2.2 + item.phase;
      else if (def.kind === 'salt') item.group.rotation.y += this.time * 0.7 + item.phase;
      else if (def.kind === 'health') item.group.rotation.y += this.time * 2.6;
      else item.group.rotation.y += Math.PI;

      if (!active) continue;

      switch (def.kind) {
        case 'parcel':
          if (near(pose, def, 0.9, 0.85)) {
            this.remove(item);
            events.parcels += 1;
          }
          break;
        case 'health':
          if (near(pose, def, 0.9, 0.85)) {
            this.remove(item);
            events.pickups += 1;
          }
          break;
        case 'salt':
          if (near(pose, def, 0.75, 0.78)) {
            this.remove(item);
            events.hits += 1;
          }
          break;
        case 'slug': {
          if (near(pose, def, 0.8, 0.72)) events.hits += 1;
          const inFront = def.distance > pose.distance && def.distance - pose.distance < SLUG_RANGE;
          if (inFront) {
            item.cooldown -= dt;
            if (item.cooldown <= 0) {
              this.spawnBolt(def.distance - 0.5, def.lateral, -SLUG_BOLT_SPEED, false);
              item.cooldown = SLUG_FIRE_INTERVAL;
            }
          } else {
            item.cooldown = Math.max(item.cooldown, 0.5);
          }
          break;
        }
      }
    }

    this.updateBolts(dt, pose, events, active);
    return events;
  }

  reset(): void {
    this.clear();
    this.time = 0;
    this.spawnAll();
  }

  private updateBolts(dt: number, pose: PlayerPose, events: FieldEvents, active: boolean): void {
    for (let i = this.bolts.length - 1; i >= 0; i -= 1) {
      const bolt = this.bolts[i];
      bolt.distance += bolt.speed * dt;
      this.place(bolt.mesh, bolt.distance, bolt.lateral, 0.55);
      if (!bolt.player) bolt.mesh.rotation.y += Math.PI;

      let remove = bolt.distance < -2 || bolt.distance > this.path.totalLength + 2;

      if (!remove && active) {
        if (bolt.player) {
          for (const item of this.items) {
            if (!item.alive || item.def.kind !== 'slug' || !near(bolt, item.def, 0.9, 0.95)) continue;
            this.remove(item);
            events.slugs += 1;
            remove = true;
            break;
          }
        } else if (near(bolt, pose, 0.7, 0.8)) {
          events.hits += 1;
          remove = true;
        }
      }

      if (!remove) continue;
      this.scene.remove(bolt.mesh);
      disposeMesh(bolt.mesh);
      this.bolts.splice(i, 1);
    }
  }

  private spawnBolt(distance: number, lateral: number, speed: number, player: boolean): void {
    const mesh = createBolt(player);
    this.scene.add(mesh);
    this.place(mesh, distance, lateral, 0.55);
    this.bolts.push({ distance, lateral, speed, player, mesh });
  }

  private spawnAll(): void {
    for (const def of this.defs) {
      const group =
        def.kind === 'parcel'
          ? createParcel()
          : def.kind === 'salt'
            ? createSalt()
            : def.kind === 'slug'
              ? createSlug()
              : createHealth();
      this.scene.add(group);
      this.place(group, def.distance, def.lateral, HOVER[def.kind]);
      this.items.push({
        def,
        group,
        alive: true,
        phase: Math.random() * Math.PI * 2,
        cooldown: Math.random() * SLUG_FIRE_INTERVAL,
      });
    }
  }

  private remove(item: Item): void {
    item.alive = false;
    this.scene.remove(item.group);
    disposeGroup(item.group);
  }

  private clear(): void {
    for (const item of this.items) {
      if (!item.alive) continue;
      this.scene.remove(item.group);
      disposeGroup(item.group);
    }
    this.items.length = 0;
    for (const bolt of this.bolts) {
      this.scene.remove(bolt.mesh);
      disposeMesh(bolt.mesh);
    }
    this.bolts.length = 0;
  }

  private place(object: THREE.Object3D, distance: number, lateral: number, yOffset: number): void {
    const sample = this.path.sample(distance);
    const rightX = -sample.forward.z;
    const rightZ = sample.forward.x;
    object.position.set(
      sample.position.x + rightX * lateral,
      sample.position.y + yOffset,
      sample.position.z + rightZ * lateral,
    );
    object.rotation.y = Math.atan2(sample.forward.x, sample.forward.z);
  }
}

function disposeMesh(mesh: THREE.Mesh): void {
  mesh.geometry.dispose();
  const material = mesh.material;
  if (Array.isArray(material)) material.forEach((entry) => entry.dispose());
  else material.dispose();
}

function disposeGroup(group: THREE.Object3D): void {
  group.traverse((object) => {
    if (object instanceof THREE.Mesh) disposeMesh(object);
  });
}
