import * as THREE from 'three';
import { CreatureLibrary } from './creatures';
import { mulberry32, TAU } from './geometryBuilder';
import { createGroundNoiseTexture } from './textures';
import { DAYS } from './types';

function wrapf(val: number, min: number, max: number): number {
  const range = max - min;
  return ((((val - min) % range) + range) % range) + min;
}

/**
 * The barn's surroundings: a village clearing transitioning from dawn through noon
 * and dusk to a rainy monsoon night, plus dynamic Scarecrow, Timber Fence, Guard Dog,
 * Barn Cat, orbiting Mantra Ghosts, and the Night Oil Lamp beam.
 */
export class World {
  readonly group = new THREE.Group();
  readonly studioGroup = new THREE.Group();
  readonly villageGroup = new THREE.Group();
  readonly lampsGroup = new THREE.Group();

  // Dynamic defense visuals
  readonly scarecrowGroup: THREE.Group;
  readonly fenceGroup: THREE.Group;
  readonly dogGroup: THREE.Group;
  readonly catGroup: THREE.Group;
  readonly ghostsGroup = new THREE.Group();
  private ghosts: THREE.Group[] = [];
  private lampBeam: THREE.Mesh;
  private lampBeamMat: THREE.MeshBasicMaterial;
  private lampSpot: THREE.PointLight;
  private lampFade = 0;

  readonly sun = new THREE.DirectionalLight(0xffdcb8, 1.8);
  readonly hemi = new THREE.HemisphereLight(0x88b0e0, 0x554030, 0.7);
  readonly studioLights: THREE.DirectionalLight[] = [];
  readonly studioAmbient = new THREE.AmbientLight(0xffffff, 0.9);
  readonly villageAmbient = new THREE.AmbientLight(0xffffff, 0.65);

  private skyDome: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private groundMat: THREE.ShaderMaterial;
  private noiseTex: THREE.DataTexture;
  private rainMesh: THREE.InstancedMesh;
  private rainCount = 460;
  private rainDrops: { x: number; y: number; z: number; speed: number }[] = [];
  private rainDummy = new THREE.Object3D();

  isStudio = true;
  private timeAccum = 0;
  private targetTop = new THREE.Color(DAYS[0].top);
  private targetHorizon = new THREE.Color(DAYS[0].horizon);
  private targetSun = new THREE.Color(DAYS[0].sun);
  private targetGround = new THREE.Vector3(...DAYS[0].ground);
  private targetAmbient = DAYS[0].ambient;
  private targetEnergy = DAYS[0].energy;
  private targetSunDir = new THREE.Vector3();
  private fog: THREE.FogExp2;

  constructor(private scene: THREE.Scene, creatures: CreatureLibrary, isSoftwareGl: boolean) {
    this.group.add(this.studioGroup);
    this.group.add(this.villageGroup);
    this.group.add(this.lampsGroup);

    // Sky dome gradient
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(DAYS[0].top) },
        horizonColor: { value: new THREE.Color(DAYS[0].horizon) },
        bottomColor: { value: new THREE.Color(DAYS[0].horizon).multiplyScalar(0.85) },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 bottomColor;
        varying vec3 vDir;
        void main() {
          float h = vDir.y;
          vec3 col = h >= 0.0
            ? mix(horizonColor, topColor, pow(clamp(h, 0.0, 1.0), 0.55))
            : mix(horizonColor, bottomColor, pow(clamp(-h, 0.0, 1.0), 0.55));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(220, 24, 16), this.skyMat);
    this.villageGroup.add(this.skyDome);

    this.fog = new THREE.FogExp2(DAYS[0].horizon, 0.007);

    // Primary sun directional light
    this.sun.castShadow = !isSoftwareGl;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 2;
    this.sun.shadow.camera.far = 70;
    const d = 16;
    this.sun.shadow.camera.left = -d;
    this.sun.shadow.camera.right = d;
    this.sun.shadow.camera.top = d;
    this.sun.shadow.camera.bottom = -d;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.02;
    this.group.add(this.sun);
    this.group.add(this.hemi);
    this.group.add(this.studioAmbient);
    this.group.add(this.villageAmbient);

    // Even shadowless studio lights (for title screen presentation)
    const studioSpecs: [[number, number, number], number][] = [
      [[-35, -35, 0], 1.1],
      [[-20, 70, 0], 0.72],
      [[-30, 190, 0], 0.8],
    ];
    for (const [deg, energy] of studioSpecs) {
      const l = new THREE.DirectionalLight(0xffffff, energy);
      const euler = new THREE.Euler(
        THREE.MathUtils.degToRad(deg[0]),
        THREE.MathUtils.degToRad(deg[1]),
        THREE.MathUtils.degToRad(deg[2]),
        'YXZ'
      );
      l.position.set(0, 0, 20).applyEuler(euler);
      this.group.add(l);
      this.studioLights.push(l);
    }

    this.noiseTex = createGroundNoiseTexture();
    this.groundMat = new THREE.ShaderMaterial({
      uniforms: {
        noiseTex: { value: this.noiseTex },
        tint: { value: new THREE.Vector3(1, 1, 1) },
      },
      vertexShader: `
        varying vec3 wp;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0);
          wp = w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }
      `,
      fragmentShader: `
        uniform sampler2D noiseTex;
        uniform vec3 tint;
        varying vec3 wp;
        void main() {
          float big = texture2D(noiseTex, wp.xz * 0.035).r;
          float fine = texture2D(noiseTex, wp.xz * 0.45).r;
          float d = length(wp.xz);
          vec3 earth = mix(vec3(0.50, 0.37, 0.25), vec3(0.64, 0.50, 0.35), fine);
          vec3 grass = mix(vec3(0.18, 0.31, 0.09), vec3(0.36, 0.44, 0.15), fine);
          float g = smoothstep(4.6, 7.0, d + (big - 0.5) * 6.0);
          vec3 col = mix(earth, grass, g);
          col *= 1.0 - 0.07 * smoothstep(0.6, 1.0, sin(d * 11.0 + big * 4.0)) * (1.0 - g);
          float fogFactor = 1.0 - exp(-pow(d * 0.011, 2.0));
          gl_FragColor = vec4(col * tint, 1.0);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, tint * vec3(0.85, 0.85, 0.88), clamp(fogFactor * 0.35, 0.0, 0.35));
        }
      `,
    });

    this.buildStudioFloor();
    this.buildVillage(creatures);
    this.rainMesh = this.buildRain();
    this.buildLamps();

    // Scarecrow standing guard beside the barn
    this.scarecrowGroup = creatures.createScarecrow();
    this.scarecrowGroup.position.set(2.25, 0, 1.35);
    this.scarecrowGroup.rotation.y = 0.7;
    this.scarecrowGroup.visible = false;
    this.villageGroup.add(this.scarecrowGroup);

    // Timber fence ring around barn
    this.fenceGroup = creatures.createFenceRing();
    this.fenceGroup.visible = false;
    this.villageGroup.add(this.fenceGroup);

    // Guard dog ally
    this.dogGroup = creatures.createDog();
    this.dogGroup.position.set(-2.3, 0, 1.9);
    this.dogGroup.visible = false;
    this.villageGroup.add(this.dogGroup);

    // Barn cat ally
    this.catGroup = creatures.createCat();
    this.catGroup.position.set(1.6, 0, -1.8);
    this.catGroup.visible = false;
    this.villageGroup.add(this.catGroup);

    // 4 Spirit Mantra ghosts
    for (let i = 0; i < 4; i++) {
      const ghost = creatures.createGhost();
      this.ghosts.push(ghost);
      this.ghostsGroup.add(ghost);
    }
    this.ghostsGroup.visible = false;
    this.villageGroup.add(this.ghostsGroup);

    // Night Oil Lamp beam (Level 7)
    const beamGeo = new THREE.CylinderGeometry(0.18, 1.25, 1, 14, 1, true);
    beamGeo.translate(0, -0.5, 0);
    beamGeo.rotateX(Math.PI / 2);
    this.lampBeamMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.0, 0.88, 0.5),
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.lampBeam = new THREE.Mesh(beamGeo, this.lampBeamMat);
    this.lampBeam.visible = false;
    this.villageGroup.add(this.lampBeam);

    this.lampSpot = new THREE.PointLight(0xffd275, 0, 10, 1.4);
    this.villageGroup.add(this.lampSpot);

    this.setStudio(true);
  }

  private buildStudioFloor(): void {
    const plane = new THREE.PlaneGeometry(200, 200);
    plane.rotateX(-Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      uniforms: {},
      vertexShader: `
        varying vec3 wp;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0);
          wp = w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }
      `,
      fragmentShader: `
        varying vec3 wp;
        float grid(vec2 p, float cell, float w) {
          vec2 g = abs(fract(p / cell - 0.5) - 0.5) * cell;
          vec2 l = 1.0 - smoothstep(vec2(w), vec2(w) + vec2(0.014), g);
          return max(l.x, l.y);
        }
        void main() {
          float d = length(wp.xz);
          float fade = 1.0 - smoothstep(4.0, 18.0, d);
          vec3 base = vec3(0.585, 0.572, 0.552);
          float line = grid(wp.xz, 0.5, 0.004) * 0.32 + grid(wp.xz, 2.5, 0.012) * 0.48;
          float contact = 0.0;
          for (int i = 0; i < 4; i++) {
            float sx = i < 2 ? -0.66 : 0.66;
            float sz = (i == 0 || i == 2) ? -0.58 : 0.58;
            contact += (1.0 - smoothstep(0.14, 0.42, length(wp.xz - vec2(sx, sz)))) * 0.22;
          }
          contact += (1.0 - smoothstep(0.3, 1.7, d)) * 0.12;
          vec3 col = mix(base, base * 0.80, line * fade) * (1.0 - contact);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const floor = new THREE.Mesh(plane, mat);
    floor.receiveShadow = false;
    this.studioGroup.add(floor);
  }

  private buildVillage(creatures: CreatureLibrary): void {
    const groundGeo = new THREE.PlaneGeometry(460, 460);
    groundGeo.rotateX(-Math.PI / 2);
    const ground = new THREE.Mesh(groundGeo, this.groundMat);
    ground.receiveShadow = true;
    this.villageGroup.add(ground);

    const rng = mulberry32(1505);
    const dummy = new THREE.Object3D();

    const palmCount = 34;
    const palms = new THREE.InstancedMesh(creatures.palmGeometry, creatures.material, palmCount);
    palms.castShadow = true;
    palms.receiveShadow = true;
    for (let i = 0; i < palmCount; i++) {
      const a = (TAU * i) / palmCount + (rng() * 0.16 - 0.08);
      const r = 23 + rng() * 17;
      dummy.position.set(Math.sin(a) * r, 0, Math.cos(a) * r);
      dummy.rotation.set(0, rng() * TAU, 0);
      const s = 0.8 + rng() * 0.45;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      palms.setMatrixAt(i, dummy.matrix);
    }
    palms.instanceMatrix.needsUpdate = true;
    palms.computeBoundingSphere();
    this.villageGroup.add(palms);

    const hutSpots: [number, number][] = [
      [2.55, 21],
      [4.1, 23],
      [0.9, 25],
      [5.4, 22],
    ];
    for (const [a, r] of hutSpots) {
      const hut = creatures.createHut();
      hut.position.set(Math.sin(a) * r, 0, Math.cos(a) * r);
      hut.rotation.y = a + Math.PI;
      this.villageGroup.add(hut);
    }

    const paddyCount = 1100;
    const paddies = new THREE.InstancedMesh(creatures.paddyGeometry, creatures.material, paddyCount);
    for (let i = 0; i < paddyCount; i++) {
      const a = rng() * TAU;
      let r = 7.2 + Math.pow(rng(), 1.3) * 12.0;
      if (Math.abs(wrapf(a, -Math.PI / 4, Math.PI / 4)) * r < 0.9) {
        r += 12.0;
      }
      dummy.position.set(Math.sin(a) * r, 0, Math.cos(a) * r);
      dummy.rotation.set(0, rng() * TAU, 0);
      const s = 0.8 + rng() * 0.55;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      paddies.setMatrixAt(i, dummy.matrix);
    }
    paddies.instanceMatrix.needsUpdate = true;
    paddies.computeBoundingSphere();
    this.villageGroup.add(paddies);

    const rockGeo = new THREE.SphereGeometry(0.18, 7, 4);
    rockGeo.scale(1, 0.72, 1);
    const rockMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.36, 0.33, 0.29), roughness: 1.0 });
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, 40);
    for (let i = 0; i < 40; i++) {
      const a = rng() * TAU;
      const r = 3.6 + rng() * 4.4;
      dummy.position.set(Math.sin(a) * r, 0.02, Math.cos(a) * r);
      dummy.rotation.set(rng(), rng() * TAU, rng());
      const s = 0.25 + rng() * 0.6;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      rocks.setMatrixAt(i, dummy.matrix);
    }
    rocks.instanceMatrix.needsUpdate = true;
    rocks.computeBoundingSphere();
    this.villageGroup.add(rocks);
  }

  private buildRain(): THREE.InstancedMesh {
    const streak = new THREE.BoxGeometry(0.012, 0.45, 0.012);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.7, 0.8, 1.0),
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    const inst = new THREE.InstancedMesh(streak, mat, this.rainCount);
    inst.frustumCulled = false;
    const rng = mulberry32(999);
    for (let i = 0; i < this.rainCount; i++) {
      this.rainDrops.push({
        x: (rng() - 0.5) * 22,
        y: rng() * 11,
        z: (rng() - 0.5) * 22,
        speed: 13 + rng() * 4,
      });
    }
    inst.visible = false;
    this.group.add(inst);
    return inst;
  }

  private buildLamps(): void {
    const flameGeo = new THREE.SphereGeometry(0.08, 8, 6);
    flameGeo.scale(1, 1.4, 1);
    const flameMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.78, 0.3) });
    const postGeo = new THREE.CylinderGeometry(0.09, 0.045, 0.7, 8);
    const brassMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0.55, 0.38, 0.14),
      roughness: 0.42,
      metalness: 0.65,
    });

    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      const x = Math.sin(a) * 2.9;
      const z = Math.cos(a) * 2.9;
      const stand = new THREE.Mesh(postGeo, brassMat);
      stand.position.set(x, 0.35, z);
      stand.castShadow = true;
      this.lampsGroup.add(stand);

      const fire = new THREE.Mesh(flameGeo, flameMat);
      fire.position.set(x, 0.8, z);
      this.lampsGroup.add(fire);

      const light = new THREE.PointLight(0xffa64d, 3.2, 7.5, 1.6);
      light.position.set(x, 1.05, z);
      this.lampsGroup.add(light);
    }
    this.lampsGroup.visible = false;
  }

  setDefenses(opts: {
    scarecrowVisible: boolean;
    scarecrowHp: number;
    fenceVisible: boolean;
    fenceHp: number;
    dogVisible: boolean;
    catVisible: boolean;
    mantraActive: boolean;
  }): void {
    this.scarecrowGroup.visible = opts.scarecrowVisible;
    if (opts.scarecrowVisible) {
      // Lean sideways when damaged
      const droop = opts.scarecrowHp < 60 ? 0.58 : 0.03 * Math.sin(this.timeAccum * 2.5);
      this.scarecrowGroup.rotation.z = droop;
    }

    this.fenceGroup.visible = opts.fenceVisible;
    if (opts.fenceVisible) {
      const hpFrac = Math.max(0, Math.min(1, opts.fenceHp / 100));
      const children = this.fenceGroup.children;
      for (let i = 0; i < children.length; i++) {
        const seg = children[i];
        const damaged = i / children.length >= hpFrac && hpFrac < 0.99;
        if (opts.fenceHp <= 0) {
          seg.scale.y = 0.28;
          seg.rotation.z = 0.25 * (i % 2 === 0 ? 1 : -1);
        } else if (damaged) {
          seg.scale.y = 0.55;
          seg.rotation.z = 0.14 * (i % 2 === 0 ? 1 : -1);
        } else {
          seg.scale.y = 1.0;
          seg.rotation.z = 0;
        }
      }
    }

    this.dogGroup.visible = opts.dogVisible;
    this.catGroup.visible = opts.catVisible;
    this.ghostsGroup.visible = opts.mantraActive;
  }

  flashLampBeam(from: THREE.Vector3, target: THREE.Vector3): void {
    const len = Math.max(from.distanceTo(target), 0.5);
    this.lampBeam.position.copy(from);
    this.lampBeam.lookAt(target);
    this.lampBeam.scale.set(1, 1, len);
    this.lampBeam.visible = true;
    this.lampSpot.position.copy(target).add(new THREE.Vector3(0, 0.4, 0));
    this.lampSpot.intensity = 10.0;
    this.lampFade = 0.55;
  }

  setStudio(on: boolean): void {
    this.isStudio = on;
    this.studioGroup.visible = on;
    this.villageGroup.visible = !on;
    this.sun.visible = !on;
    this.hemi.visible = !on;
    this.villageAmbient.visible = !on;
    this.studioAmbient.visible = on;
    for (const l of this.studioLights) l.visible = on;
    this.rainMesh.visible = false;
    this.lampsGroup.visible = false;

    if (on) {
      this.scene.background = new THREE.Color(0.66, 0.655, 0.645);
      this.scene.fog = null;
    } else {
      this.scene.background = new THREE.Color(DAYS[0].horizon);
      this.scene.fog = this.fog;
      this.setTime(0, true);
    }
  }

  setTime(index: number, instant = false): void {
    const d = DAYS[Math.max(0, Math.min(DAYS.length - 1, index))];
    this.targetTop.set(d.top);
    this.targetHorizon.set(d.horizon);
    this.targetSun.set(d.sun);
    this.targetGround.set(d.ground[0], d.ground[1], d.ground[2]);
    this.targetAmbient = d.ambient;
    this.targetEnergy = d.energy;

    const euler = new THREE.Euler(
      THREE.MathUtils.degToRad(d.angleDeg[0]),
      THREE.MathUtils.degToRad(d.angleDeg[1]),
      THREE.MathUtils.degToRad(d.angleDeg[2]),
      'YXZ'
    );
    this.targetSunDir.set(0, 0, 26).applyEuler(euler);

    if (instant) {
      this.skyMat.uniforms.topColor.value.copy(this.targetTop);
      this.skyMat.uniforms.horizonColor.value.copy(this.targetHorizon);
      this.skyMat.uniforms.bottomColor.value.copy(this.targetHorizon).multiplyScalar(0.85);
      this.fog.color.copy(this.targetHorizon);
      this.scene.background = this.targetHorizon.clone();
      this.sun.color.copy(this.targetSun);
      this.sun.intensity = this.targetEnergy * 1.9;
      this.sun.position.copy(this.targetSunDir);
      this.villageAmbient.intensity = this.targetAmbient * 0.72;
      this.hemi.color.copy(this.targetTop).lerp(new THREE.Color(0xffffff), 0.35);
      this.hemi.groundColor.copy(this.targetHorizon).multiplyScalar(0.6);
      this.groundMat.uniforms.tint.value.copy(this.targetGround);
    }

    this.rainMesh.visible = index === 4;
    this.lampsGroup.visible = index >= 3;
  }

  update(delta: number): void {
    this.timeAccum += delta;
    if (!this.isStudio) {
      const k = 1 - Math.exp(-1.8 * delta);
      this.skyMat.uniforms.topColor.value.lerp(this.targetTop, k);
      this.skyMat.uniforms.horizonColor.value.lerp(this.targetHorizon, k);
      this.skyMat.uniforms.bottomColor.value.copy(this.skyMat.uniforms.horizonColor.value).multiplyScalar(0.85);
      this.fog.color.copy(this.skyMat.uniforms.horizonColor.value);
      if (this.scene.background instanceof THREE.Color) {
        this.scene.background.copy(this.fog.color);
      }
      this.sun.color.lerp(this.targetSun, k);
      this.sun.intensity = THREE.MathUtils.lerp(this.sun.intensity, this.targetEnergy * 1.9, k);
      this.sun.position.lerp(this.targetSunDir, k);
      this.villageAmbient.intensity = THREE.MathUtils.lerp(this.villageAmbient.intensity, this.targetAmbient * 0.72, k);
      this.hemi.color.copy(this.targetTop).lerp(new THREE.Color(0xffffff), 0.35);
      this.groundMat.uniforms.tint.value.lerp(this.targetGround, k);
    }

    if (this.ghostsGroup.visible) {
      this.ghosts.forEach((g, idx) => {
        const a = this.timeAccum * 1.6 + (TAU * idx) / this.ghosts.length;
        const r = 3.25 + Math.sin(this.timeAccum * 2.5 + idx) * 0.45;
        g.position.set(Math.sin(a) * r, 0.35 + Math.sin(this.timeAccum * 3.8 + idx * 1.5) * 0.25, Math.cos(a) * r);
        g.rotation.y = a + Math.PI * 0.5;
      });
    }

    if (this.lampFade > 0) {
      this.lampFade = Math.max(0, this.lampFade - delta);
      const frac = this.lampFade / 0.55;
      this.lampBeamMat.opacity = frac * 0.34;
      this.lampSpot.intensity = frac * 10.0;
      if (this.lampFade <= 0) {
        this.lampBeam.visible = false;
      }
    }

    if (this.rainMesh.visible) {
      for (let i = 0; i < this.rainCount; i++) {
        const drop = this.rainDrops[i];
        drop.y -= drop.speed * delta;
        drop.x += drop.speed * 0.08 * delta;
        if (drop.y < 0) {
          drop.y = 10 + (i % 7) * 0.4;
          drop.x = ((i * 73) % 220) / 10 - 11;
        }
        this.rainDummy.position.set(drop.x, drop.y, drop.z);
        this.rainDummy.rotation.set(0, 0, -0.09);
        this.rainDummy.updateMatrix();
        this.rainMesh.setMatrixAt(i, this.rainDummy.matrix);
      }
      this.rainMesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose(): void {
    this.noiseTex.dispose();
    this.groundMat.dispose();
    this.skyMat.dispose();
    this.skyDome.geometry.dispose();
    this.rainMesh.geometry.dispose();
    (this.rainMesh.material as THREE.Material).dispose();
    this.lampBeam.geometry.dispose();
    this.lampBeamMat.dispose();
  }
}
