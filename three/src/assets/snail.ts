import * as THREE from 'three';

export interface SnailModel {
  group: THREE.Group;
  shell: THREE.Mesh;
  body: THREE.Mesh;
}

export function createSnail(): SnailModel {
  const group = new THREE.Group();

  const bodyMaterial = new THREE.MeshStandardMaterial({
    color: 0x7ef29a,
    roughness: 0.55,
    metalness: 0.05,
  });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.55, 24, 16), bodyMaterial);
  body.scale.set(1, 0.8, 1.45);
  body.position.y = 0.45;
  group.add(body);

  const shellMaterial = new THREE.MeshStandardMaterial({
    color: 0xffa53d,
    roughness: 0.45,
    metalness: 0.15,
  });
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 16), shellMaterial);
  shell.scale.set(1, 1, 0.9);
  shell.position.set(0, 0.95, -0.2);
  group.add(shell);

  const ridge = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.07, 10, 28), shellMaterial);
  ridge.rotation.x = Math.PI / 2;
  ridge.position.set(0, 0.95, 0.2);
  group.add(ridge);

  const eyeMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff });
  const pupilMaterial = new THREE.MeshStandardMaterial({ color: 0x111111 });

  for (const side of [-1, 1]) {
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.5), bodyMaterial);
    stalk.position.set(side * 0.18, 0.95, 0.75);
    stalk.rotation.x = 0.5;
    group.add(stalk);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), eyeMaterial);
    eye.position.set(side * 0.22, 1.2, 0.95);
    group.add(eye);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), pupilMaterial);
    pupil.position.set(side * 0.22, 1.22, 1.06);
    group.add(pupil);
  }

  const outlineMaterial = new THREE.MeshBasicMaterial({
    color: 0x090c16,
    side: THREE.BackSide,
  });
  const outline = group.clone(true);
  outline.traverse((object) => {
    if (object instanceof THREE.Mesh) object.material = outlineMaterial;
  });
  outline.scale.setScalar(1.07);
  group.add(outline);

  return { group, shell, body };
}
