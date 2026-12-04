// Reflection cards and lighting shared by the model viewer and the garage.
export function lightCarStudio(THREE, renderer, scene) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  // Studio environment for reflections (softboxes in a grey room)
  {
    const env = new THREE.Scene();
    env.add(new THREE.Mesh(new THREE.BoxGeometry(40, 20, 40), new THREE.MeshBasicMaterial({ color: 0x5c5853, side: THREE.BackSide })));
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshBasicMaterial({ color: 0x2a2826 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -1; env.add(floor);
    const box = (w, h, s, p, r) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(s, s, s * 0.97), side: THREE.DoubleSide })); m.position.set(...p); m.rotation.set(...r); env.add(m); };
    box(16, 5, 3.2, [0, 9.5, 0], [Math.PI / 2, 0, 0]);
    box(3, 10, 2.5, [14, 4, 6], [0, -Math.PI / 2, 0]);
    box(3, 10, 2.0, [-14, 4, -6], [0, Math.PI / 2, 0]);
    box(14, 2, 1.6, [0, 3, 19], [0, Math.PI, 0]);
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(env, 0.03).texture;
    pm.dispose();
    env.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
    scene.environmentIntensity = 0.9;
  }
  { const under = new THREE.DirectionalLight(0xffffff, 1.1); under.name = 'under_fill'; under.position.set(1, -6, 2); scene.add(under); }
}
