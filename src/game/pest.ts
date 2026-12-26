import * as THREE from 'three';
import { CreatureLibrary } from './creatures';
import { PEST_KINDS, PestKind } from './types';

export enum PestState {
  APPROACH,
  ATTACK_FENCE,
  FEED,
  FLEE,
}

const _tmpV = new THREE.Vector3();

function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/**
 * One raider of the barn: travels along its approach path, rams the timber fence
 * (boars & elephants), steals paddy while feeding, reacts to stones/firebrand/lamp/shouts,
 * and flees when repelled or scared away by Scarecrow, allies, or Spirit Mantra.
 */
export class Pest {
  readonly group = new THREE.Group();
  readonly kind: PestKind;
  readonly angle: number;
  readonly drain: number;
  readonly points: number;
  readonly radius: number;
  readonly sound: 'bird' | 'rat' | 'monkey' | 'boar' | 'elephant' | 'thief';
  readonly canBypassFence: boolean;
  readonly fenceHitsToBreak: number;
  readonly maxHp: number;

  state = PestState.APPROACH;
  hp: number;
  removed = false;
  targetedByAlly = false;
  scaredByScarecrow = false;
  burnTimer = 0;
  dazzleTimer = 0;

  private path: THREE.Vector3[] = [];
  private lengths: number[] = [];
  private travelled = 0;
  private speed: number;
  private time = 0;
  private stagger = 0;
  private knock = 0;
  private fenceAttackTimer = 0;
  private dir = new THREE.Vector3();
  private fleeVelocity = new THREE.Vector3();
  private parts: Record<string, THREE.Object3D> = {};

  // Golden paddy crumbs while stealing
  private crumbs: THREE.Points;
  private crumbVel: Float32Array;
  private crumbPos: Float32Array;
  private crumbAge: Float32Array;

  // Firebrand flame particles while burning
  private flames: THREE.Points;
  private flamePos: Float32Array;
  private flameAge: Float32Array;

  constructor(kind: PestKind, atAngle: number, creatures: CreatureLibrary, pace: number) {
    this.kind = kind;
    this.angle = atAngle;
    const spec = PEST_KINDS[kind];
    this.hp = spec.hp;
    this.maxHp = spec.hp;
    this.drain = spec.drain;
    this.points = spec.points;
    this.radius = spec.radius;
    this.sound = spec.sound;
    this.canBypassFence = spec.canBypassFence;
    this.fenceHitsToBreak = spec.fenceHitsToBreak;
    this.group.scale.setScalar(spec.scale);

    let model: THREE.Group;
    switch (kind) {
      case 'bird':
        model = creatures.createParakeet();
        break;
      case 'rat':
      case 'huge_rat':
        model = creatures.createRat();
        break;
      case 'monkey':
        model = creatures.createMacaque();
        break;
      case 'boar':
        model = creatures.createBoar();
        break;
      case 'elephant':
        model = creatures.createElephant();
        break;
      case 'thief':
        model = creatures.createThief();
        break;
    }
    this.group.add(model);

    for (const child of model.children) {
      this.parts[child.name] = child;
    }

    this.dir.set(Math.sin(atAngle), 0, Math.cos(atAngle));
    const side = new THREE.Vector3(this.dir.z, 0, -this.dir.x);

    switch (kind) {
      case 'bird': {
        const start = this.dir
          .clone()
          .multiplyScalar(7.4)
          .addScaledVector(side, randRange(-4, 4))
          .add(new THREE.Vector3(0, randRange(3.2, 4.1), 0));
        const goal = this.dir
          .clone()
          .multiplyScalar(1.02)
          .add(new THREE.Vector3(0, randRange(2.45, 2.95), 0));
        const control = this.dir
          .clone()
          .multiplyScalar(3.2)
          .addScaledVector(side, randRange(-2, 2))
          .add(new THREE.Vector3(0, 2.2, 0));
        for (let i = 0; i <= 16; i++) {
          const t = i / 16;
          const a = start.clone().lerp(control, t);
          const b = control.clone().lerp(goal, t);
          this.path.push(a.lerp(b, t));
        }
        this.speed = 2.45;
        break;
      }
      case 'rat':
      case 'huge_rat': {
        const sx = this.dir.x >= 0 ? 1 : -1;
        const sz = this.dir.z >= 0 ? 1 : -1;
        const post = new THREE.Vector3(sx * 0.66, 0, sz * 0.58);
        const out = new THREE.Vector3(sx, 0, sz).normalize();
        this.path = [
          this.dir.clone().multiplyScalar(8.0),
          this.dir.clone().multiplyScalar(3.6).addScaledVector(side, randRange(-0.9, 0.9)),
          post.clone().addScaledVector(out, 0.62),
          post.clone().addScaledVector(out, 0.3),
          post.clone().addScaledVector(out, 0.28).add(new THREE.Vector3(0, 0.45, 0)),
          post.clone().addScaledVector(out, 0.36).add(new THREE.Vector3(0, 0.8, 0)),
          this.dir.clone().multiplyScalar(0.93).add(new THREE.Vector3(0, 0.785, 0)),
        ];
        this.speed = kind === 'huge_rat' ? 1.55 : 1.9;
        break;
      }
      case 'monkey': {
        this.path = [
          this.dir.clone().multiplyScalar(9.0),
          this.dir.clone().multiplyScalar(4.5).addScaledVector(side, randRange(-1.5, 1.5)),
          this.dir.clone().multiplyScalar(2.2),
          this.dir.clone().multiplyScalar(1.7).add(new THREE.Vector3(0, 1.4, 0)),
          this.dir.clone().multiplyScalar(0.95).add(new THREE.Vector3(0, randRange(1.35, 1.8), 0)),
        ];
        this.speed = 2.15;
        break;
      }
      case 'boar': {
        this.path = [
          this.dir.clone().multiplyScalar(10.0),
          this.dir.clone().multiplyScalar(5.0).addScaledVector(side, randRange(-1.0, 1.0)),
          this.dir.clone().multiplyScalar(1.45),
        ];
        this.speed = 1.6;
        break;
      }
      case 'elephant': {
        this.path = [this.dir.clone().multiplyScalar(12.2), this.dir.clone().multiplyScalar(2.8)];
        this.speed = 0.78;
        break;
      }
      case 'thief': {
        this.path = [
          this.dir.clone().multiplyScalar(9.8),
          this.dir.clone().multiplyScalar(5.2).addScaledVector(side, randRange(-1.8, 1.8)),
          this.dir.clone().multiplyScalar(1.75),
        ];
        this.speed = 1.25;
        break;
      }
    }

    this.speed *= pace;
    for (let i = 0; i < this.path.length - 1; i++) {
      this.lengths.push(this.path[i].distanceTo(this.path[i + 1]));
    }
    this.group.position.copy(this.path[0]);
    this.face(this.path[1].clone().sub(this.path[0]));

    // Crumbs particle emitter
    const count = 12;
    this.crumbPos = new Float32Array(count * 3);
    this.crumbVel = new Float32Array(count * 3);
    this.crumbAge = new Float32Array(count);
    for (let i = 0; i < count; i++) this.crumbAge[i] = i / count;
    const cGeo = new THREE.BufferGeometry();
    cGeo.setAttribute('position', new THREE.BufferAttribute(this.crumbPos, 3));
    const cMat = new THREE.PointsMaterial({ color: 0xffd14f, size: 0.09, sizeAttenuation: true });
    this.crumbs = new THREE.Points(cGeo, cMat);
    this.crumbs.visible = false;
    this.crumbs.position.set(
      0,
      kind === 'rat' || kind === 'huge_rat'
        ? 0.15
        : kind === 'bird'
          ? 0.3
          : kind === 'monkey'
            ? 0.6
            : kind === 'boar'
              ? 0.45
              : kind === 'thief'
                ? 0.95
                : 1.0,
      kind === 'rat' || kind === 'huge_rat'
        ? 0.3
        : kind === 'bird'
          ? 0.28
          : kind === 'monkey'
            ? 0.2
            : kind === 'boar'
              ? 0.6
              : kind === 'thief'
                ? 0.25
                : 1.8
    );
    this.group.add(this.crumbs);

    // Flame particle emitter for firebrand burn
    const fCount = 14;
    this.flamePos = new Float32Array(fCount * 3);
    this.flameAge = new Float32Array(fCount);
    for (let i = 0; i < fCount; i++) this.flameAge[i] = i / fCount;
    const fGeo = new THREE.BufferGeometry();
    fGeo.setAttribute('position', new THREE.BufferAttribute(this.flamePos, 3));
    const fMat = new THREE.PointsMaterial({
      color: 0xff6b22,
      size: 0.22,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.flames = new THREE.Points(fGeo, fMat);
    this.flames.visible = false;
    this.flames.position.set(0, kind === 'elephant' ? 1.5 : kind === 'thief' ? 1.0 : 0.4, 0);
    this.group.add(this.flames);
  }

  active(): boolean {
    return this.state !== PestState.FLEE && !this.removed;
  }

  centre(out: THREE.Vector3): THREE.Vector3 {
    const localY =
      this.kind === 'bird'
        ? 0.25
        : this.kind === 'rat' || this.kind === 'huge_rat'
          ? 0.18
          : this.kind === 'monkey'
            ? 0.6
            : this.kind === 'boar'
              ? 0.5
              : this.kind === 'thief'
                ? 1.15
                : 1.9;
    const localZ = this.kind === 'elephant' ? 1.0 : this.kind === 'boar' ? 0.15 : 0;
    out.set(0, localY, localZ);
    return this.group.localToWorld(out);
  }

  private face(heading: THREE.Vector3, pitch = 0): void {
    if (Math.hypot(heading.x, heading.z) > 0.02) {
      this.group.rotation.order = 'YXZ';
      this.group.rotation.set(pitch, Math.atan2(heading.x, heading.z), 0);
    }
  }

  hit(damage = 1): boolean {
    this.hp -= damage;
    this.knock = 0.28;
    if (this.hp <= 0) {
      this.flee();
      return true;
    }
    if (this.kind === 'elephant') {
      this.pushBack(0.35);
    } else if (this.kind === 'boar') {
      this.pushBack(0.28);
    } else if (this.kind === 'thief') {
      this.pushBack(0.6);
      this.dazzleTimer = Math.max(this.dazzleTimer, 0.85);
    }
    return false;
  }

  ignite(): boolean {
    this.burnTimer = 2.4;
    this.flames.visible = true;
    // Elephant takes 3.5 damage per Firebrand hit -> 2 hits kill it (7 HP)
    const dmg = this.kind === 'elephant' ? 3.5 : this.maxHp;
    return this.hit(dmg);
  }

  dazzle(): boolean {
    this.dazzleTimer = 1.4;
    return this.hit(1.1);
  }

  pushBack(metres: number): void {
    if (this.state === PestState.FLEE) return;
    this.travelled = Math.max(this.travelled - metres, 0);
    this.state = PestState.APPROACH;
    this.stagger = this.kind === 'elephant' ? 0.65 : this.kind === 'boar' ? 0.5 : 0.4;
    this.crumbs.visible = false;
  }

  flee(): void {
    this.state = PestState.FLEE;
    this.time = 0;
    this.crumbs.visible = false;
    const out = new THREE.Vector3(this.group.position.x, 0, this.group.position.z);
    if (out.lengthSq() < 0.001) out.copy(this.dir);
    out.normalize();
    if (this.kind === 'bird') {
      this.fleeVelocity.copy(out.multiplyScalar(4.4)).add(new THREE.Vector3(randRange(-2, 2), 3.6, randRange(-2, 2)));
    } else if (this.kind === 'elephant') {
      this.fleeVelocity.copy(out.multiplyScalar(1.8));
    } else if (this.kind === 'thief') {
      this.fleeVelocity.copy(out.multiplyScalar(3.4));
    } else if (this.kind === 'boar') {
      this.fleeVelocity.copy(out.multiplyScalar(3.6));
    } else {
      this.fleeVelocity
        .copy(out.multiplyScalar(this.kind === 'rat' || this.kind === 'huge_rat' ? 4.6 : 4.2))
        .add(new THREE.Vector3(0, 2.8, 0));
    }
  }

  /**
   * Advances pest movement and returns fence damage dealt this tick (0..100).
   */
  update(delta: number, fenceIntact: boolean): number {
    this.time += delta;
    this.knock = Math.max(this.knock - delta, 0);
    this.stagger = Math.max(this.stagger - delta, 0);
    this.dazzleTimer = Math.max(this.dazzleTimer - delta, 0);
    if (this.burnTimer > 0) {
      this.burnTimer = Math.max(this.burnTimer - delta, 0);
      this.updateFlames(delta);
      if (this.burnTimer <= 0) this.flames.visible = false;
    }

    let moving = 1.0;
    let fenceDamage = 0;

    if (this.state === PestState.APPROACH || this.state === PestState.ATTACK_FENCE) {
      const dist = Math.hypot(this.group.position.x, this.group.position.z);
      const stopRadius = this.kind === 'elephant' ? 3.55 : 2.98;
      if (!this.canBypassFence && fenceIntact && dist <= stopRadius && dist >= 1.9) {
        this.state = PestState.ATTACK_FENCE;
        moving = 0.25;
        this.face(this.dir.clone().negate());
        this.fenceAttackTimer += delta;
        const interval = this.kind === 'elephant' ? 1.45 : 1.1;
        if (this.fenceAttackTimer >= interval) {
          this.fenceAttackTimer = 0;
          this.knock = 0.18;
          fenceDamage = 100 / Math.max(this.fenceHitsToBreak, 1);
        }
      } else {
        if (this.state === PestState.ATTACK_FENCE) {
          this.state = PestState.APPROACH;
          this.fenceAttackTimer = 0;
        }
        if (this.stagger <= 0 && this.dazzleTimer <= 0) {
          this.travelled += this.speed * delta;
        } else if (this.dazzleTimer > 0) {
          moving = 0.2;
        }

        let left = this.travelled;
        let done = true;
        for (let i = 0; i < this.lengths.length; i++) {
          if (left <= this.lengths[i]) {
            const t = left / Math.max(this.lengths[i], 0.001);
            this.group.position.lerpVectors(this.path[i], this.path[i + 1], t);
            _tmpV.subVectors(this.path[i + 1], this.path[i]);
            if ((this.kind === 'rat' || this.kind === 'huge_rat') && Math.abs(_tmpV.x) + Math.abs(_tmpV.z) < 0.05) {
              this.group.rotation.order = 'YXZ';
              this.group.rotation.set(-Math.PI / 2, Math.atan2(-this.dir.x, -this.dir.z), 0);
            } else {
              this.face(_tmpV, this.kind === 'monkey' && i >= 2 ? -0.8 : 0);
              if (this.kind === 'monkey' && i < 2) {
                this.group.position.y += Math.abs(Math.sin(this.travelled * 3.2)) * 0.28;
              }
              if (this.kind === 'boar' && this.stagger <= 0) {
                this.group.position.y += Math.abs(Math.sin(this.travelled * 5.0)) * 0.09;
              }
            }
            done = false;
            break;
          }
          left -= this.lengths[i];
        }
        if (done) {
          this.state = PestState.FEED;
          this.group.position.copy(this.path[this.path.length - 1]);
          this.crumbs.visible = true;
        }
      }
    } else if (this.state === PestState.FEED) {
      moving = 0.15;
      const peck = Math.max(Math.sin(this.time * 7.0), 0);
      const end = this.path[this.path.length - 1];
      this.group.rotation.order = 'YXZ';
      if (this.kind === 'bird') {
        this.group.position.copy(end);
        this.group.position.y += Math.sin(this.time * 5.0) * 0.06;
        this.group.rotation.set(0.25 * peck, this.angle + Math.PI, 0);
        moving = 0.7;
      } else if (this.kind === 'rat' || this.kind === 'huge_rat') {
        this.group.rotation.set(0.12 * peck, this.angle + Math.PI, 0);
      } else if (this.kind === 'monkey') {
        this.group.rotation.set(-1.05 + 0.08 * peck, this.angle + Math.PI, Math.sin(this.time * 2.0) * 0.06);
      } else if (this.kind === 'boar') {
        this.group.position.copy(end).addScaledVector(this.dir, 0.2 - 0.32 * Math.max(Math.sin(this.time * 4.5), 0));
      } else if (this.kind === 'thief') {
        this.group.rotation.set(0.16 * Math.sin(this.time * 3.8), this.angle + Math.PI, 0);
      } else {
        this.group.position.copy(end).addScaledVector(this.dir, 0.3 - 0.45 * Math.max(Math.sin(this.time * 2.6), 0));
      }
      this.updateCrumbs(delta);
    } else if (this.state === PestState.FLEE) {
      if (this.kind === 'elephant' || this.kind === 'boar' || this.kind === 'thief') {
        this.group.position.addScaledVector(this.fleeVelocity, delta);
        this.face(this.fleeVelocity);
        moving = 1.9;
      } else {
        this.fleeVelocity.y -= (this.kind === 'bird' ? 2.0 : 9.0) * delta;
        this.group.position.addScaledVector(this.fleeVelocity, delta);
        if (this.kind !== 'bird' && this.group.position.y < 0) {
          this.group.position.y = 0;
          this.fleeVelocity.y = 1.6;
        }
        this.face(this.fleeVelocity, 0);
        moving = 2.0;
      }
      if (this.time > (this.kind === 'elephant' ? 5.0 : this.kind === 'thief' ? 3.2 : 1.9)) {
        this.removed = true;
      }
    }

    this.animate(moving);
    return fenceDamage;
  }

  private updateCrumbs(delta: number): void {
    const count = this.crumbAge.length;
    for (let i = 0; i < count; i++) {
      this.crumbAge[i] += delta * 1.4;
      if (this.crumbAge[i] >= 1) {
        this.crumbAge[i] = 0;
        this.crumbPos[i * 3] = (Math.random() - 0.5) * 0.12;
        this.crumbPos[i * 3 + 1] = 0;
        this.crumbPos[i * 3 + 2] = (Math.random() - 0.5) * 0.12;
        this.crumbVel[i * 3] = (Math.random() - 0.5) * 0.9;
        this.crumbVel[i * 3 + 1] = 0.7 + Math.random() * 0.8;
        this.crumbVel[i * 3 + 2] = 0.4 + Math.random() * 0.9;
      } else {
        this.crumbVel[i * 3 + 1] -= 5.0 * delta;
        this.crumbPos[i * 3] += this.crumbVel[i * 3] * delta;
        this.crumbPos[i * 3 + 1] += this.crumbVel[i * 3 + 1] * delta;
        this.crumbPos[i * 3 + 2] += this.crumbVel[i * 3 + 2] * delta;
      }
    }
    (this.crumbs.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  }

  private updateFlames(delta: number): void {
    const count = this.flameAge.length;
    for (let i = 0; i < count; i++) {
      this.flameAge[i] += delta * 2.2;
      if (this.flameAge[i] >= 1) {
        this.flameAge[i] = 0;
        this.flamePos[i * 3] = (Math.random() - 0.5) * 0.4;
        this.flamePos[i * 3 + 1] = 0;
        this.flamePos[i * 3 + 2] = (Math.random() - 0.5) * 0.4;
      } else {
        this.flamePos[i * 3 + 1] += 1.6 * delta;
        this.flamePos[i * 3] += (Math.random() - 0.5) * 0.4 * delta;
      }
    }
    (this.flames.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  }

  private animate(moving: number): void {
    if (this.kind === 'bird') {
      const flap = Math.sin(this.time * (this.state !== PestState.FEED ? 22.0 : 14.0)) * 0.9 * Math.min(moving + 0.2, 1);
      if (this.parts.WingL) this.parts.WingL.rotation.z = flap;
      if (this.parts.WingR) this.parts.WingR.rotation.z = -flap;
      return;
    }
    const rate =
      this.kind === 'rat' || this.kind === 'huge_rat'
        ? 14.0
        : this.kind === 'monkey'
          ? 11.0
          : this.kind === 'boar'
            ? 10.5
            : this.kind === 'thief'
              ? 6.5
              : 3.6;
    const reach = this.kind === 'elephant' ? 0.35 : this.kind === 'thief' ? 0.52 : 0.7;
    const swing = Math.sin(this.time * rate) * reach * Math.min(moving, 1);
    for (const key of ['LegFL', 'LegFR', 'LegBL', 'LegBR']) {
      const leg = this.parts[key];
      if (leg) {
        const s = key === 'LegFL' || key === 'LegBR' ? 1 : -1;
        leg.rotation.x = swing * s;
      }
    }
    if (this.parts.ArmL) this.parts.ArmL.rotation.x = -swing * 0.8 - (this.dazzleTimer > 0 ? 1.2 : 0);
    if (this.parts.ArmR) this.parts.ArmR.rotation.x = swing * 0.8 - (this.dazzleTimer > 0 ? 1.2 : 0);
    if (this.parts.Tail) {
      this.parts.Tail.rotation.y = Math.sin(this.time * 4.0) * 0.3;
    }
    if (this.parts.Head) {
      this.parts.Head.rotation.x =
        Math.sin(this.time * 2.6) * (this.state === PestState.FEED ? 0.2 : 0.06) - this.knock * 0.8;
      this.parts.Head.rotation.y = Math.sin(this.time * 1.3) * 0.12;
    }
    const squash = 1.0 + Math.sin(this.knock * 25.0) * this.knock * 0.8;
    if (this.parts.Body) {
      this.parts.Body.scale.set(squash, 2.0 - squash, squash);
    }
  }

  dispose(): void {
    this.crumbs.geometry.dispose();
    (this.crumbs.material as THREE.Material).dispose();
    this.flames.geometry.dispose();
    (this.flames.material as THREE.Material).dispose();
  }
}
