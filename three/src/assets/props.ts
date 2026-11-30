import * as THREE from 'three';

export function createParcel(): THREE.Group {
  const group = new THREE.Group();

  const paper = new THREE.MeshStandardMaterial({ color: 0xf4e6c4, roughness: 0.72, metalness: 0.02 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.34, 0.09), paper);
  group.add(body);

  const flapGeometry = new THREE.BufferGeometry();
  flapGeometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([-0.26, 0.17, 0.05, 0.26, 0.17, 0.05, 0, -0.02, 0.05], 3),
  );
  flapGeometry.computeVertexNormals();
  const flap = new THREE.Mesh(
    flapGeometry,
    new THREE.MeshStandardMaterial({ color: 0xe4cd98, roughness: 0.72, side: THREE.DoubleSide }),
  );
  group.add(flap);

  const stamp = new THREE.Mesh(
    new THREE.PlaneGeometry(0.12, 0.12),
    new THREE.MeshStandardMaterial({ color: 0xff6a6a, roughness: 0.6 }),
  );
  stamp.position.set(0.14, 0.08, 0.05);
  group.add(stamp);

  return group;
}

export function createSalt(): THREE.Group {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.18,
    metalness: 0.05,
    emissive: 0x7f9bff,
    emissiveIntensity: 0.3,
  });

  const shards: Array<[number, number, number, number]> = [
    [0, 0.16, 0, 0.24],
    [0.22, 0.11, 0.12, 0.16],
    [-0.18, 0.1, -0.14, 0.15],
    [0.08, 0.09, -0.22, 0.12],
  ];
  for (const [x, y, z, size] of shards) {
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(size), material);
    crystal.position.set(x, y, z);
    crystal.rotation.set(Math.random(), Math.random(), Math.random());
    group.add(crystal);
  }

  return group;
}

export function createSlug(): THREE.Group {
  const group = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: 0x9a63ff, roughness: 0.5, metalness: 0.1 });

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 18, 14), skin);
  body.scale.set(1, 0.72, 1.5);
  body.position.y = 0.32;
  group.add(body);

  const foot = new THREE.Mesh(new THREE.SphereGeometry(0.45, 18, 10), skin);
  foot.scale.set(1.05, 0.25, 1.55);
  foot.position.y = 0.12;
  group.add(foot);

  const eyeWhite = new THREE.MeshStandardMaterial({ color: 0xffffff });
  const pupil = new THREE.MeshStandardMaterial({ color: 0x1a0f2e });
  for (const side of [-1, 1]) {
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.28), skin);
    stalk.position.set(side * 0.13, 0.6, 0.34);
    stalk.rotation.x = 0.4;
    group.add(stalk);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), eyeWhite);
    eye.position.set(side * 0.15, 0.7, 0.42);
    group.add(eye);

    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), pupil);
    dot.position.set(side * 0.15, 0.7, 0.5);
    group.add(dot);
  }

  const cannon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.09, 0.3, 10),
    new THREE.MeshStandardMaterial({ color: 0xff5a7a, emissive: 0xff2040, emissiveIntensity: 0.6 }),
  );
  cannon.rotation.x = Math.PI / 2;
  cannon.position.set(0, 0.3, 0.62);
  group.add(cannon);

  return group;
}

export function createHealth(): THREE.Group {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({
    color: 0x57ffb0,
    emissive: 0x18b06a,
    emissiveIntensity: 0.7,
    roughness: 0.35,
  });
  const horizontal = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.14, 0.14), material);
  const vertical = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.44, 0.14), material);
  group.add(horizontal, vertical);
  return group;
}

export function createBolt(player: boolean): THREE.Mesh {
  const color = player ? 0x66e0ff : 0xff5a7a;
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.12, 0.9),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending }),
  );
  return mesh;
}
