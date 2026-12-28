/** "Can you reach storage?" An illustration of the design's policy, not live traffic. */
const root = document.querySelector('[data-network-map]');
if (root) startNetworkMap(root);

function startNetworkMap(root) {
  const map = root.querySelector('.network-map'), canvas = root.querySelector('canvas'), labels = root.querySelector('.network-labels');
  const from = root.querySelector('#network-from'), to = root.querySelector('#network-to');
  const title = root.querySelector('[data-network-title]'), copy = root.querySelector('[data-network-copy]'), result = root.querySelector('.network-result');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const nodes = {
    pc: { label: 'User PC', at: [-4.6, 3.3], start: true }, laptop: { label: 'Unknown laptop', at: [-4.6, 1.1], start: true },
    spoof: { label: 'ARP spoofer', at: [-4.6, -1.1], start: true }, admin: { label: 'Network admin', at: [-4.6, -3.3], start: true },
    access: { label: 'Access switch', at: [-2.1, 0], control: true }, firewall: { label: 'Firewall', at: [.5, 0], control: true },
    app: { label: 'App server', at: [2.7, -1.7] }, management: { label: 'Management', at: [2.7, 1.8] }, storage: { label: 'Storage', at: [4.9, -1.7] }
  };
  const names = { app: 'the application server', storage: 'storage', management: 'switch management' };
  /** The policy: where a request stops, or that it arrives, and why. */
  function decide(source, target) {
    if (source === 'app') {
      if (target === 'storage') return { path: ['app', 'storage'], allowed: true, title: 'Allowed.', copy: 'The application server is an approved host on the dedicated storage network, so it has its own path to the SAN.' };
      return { path: ['app', 'firewall'], allowed: false, title: 'Stopped at the firewall.', copy: 'A server has no reason to configure switches. Management sits in its own zone, so a hacked server cannot rewrite the network.' };
    }
    if (source === 'laptop') return { path: ['laptop', 'access'], allowed: false, title: 'Stopped at the switch port.', copy: `802.1X asks every device to authenticate before it gets normal network access. This one cannot, so it never gets close to ${names[target]}.` };
    if (source === 'spoof') return { path: ['spoof', 'access'], allowed: false, title: 'Stopped at the access switch.', copy: 'It signs in, then pretends to be the gateway. Dynamic ARP Inspection compares the claim with the DHCP snooping table and drops it.' };
    if (target === 'app') return { path: [source, 'access', 'firewall', 'app'], allowed: true, title: 'Allowed.', copy: 'Documented application traffic may cross zones. It still passes 802.1X at the port and policy at the firewall.' };
    if (target === 'management') return source === 'admin'
      ? { path: ['admin', 'access', 'firewall', 'management'], allowed: true, title: 'Allowed.', copy: 'Network administrators use a protected management path, kept apart from ordinary user traffic.' }
      : { path: ['pc', 'access', 'firewall'], allowed: false, title: 'Stopped at the firewall.', copy: 'Management is off limits from user machines, even signed-in ones. A stolen user session cannot touch the switches.' };
    return { path: [source, 'access', 'firewall'], allowed: false, title: 'Stopped at the firewall.', copy: 'Storage only talks to approved hosts and servers. No user or admin machine has a route to the SAN.' };
  }
  let decision, scene;
  function update() {
    // A server cannot ask for itself.
    [...to.options].forEach(option => { option.disabled = option.value === from.value; });
    if (to.value === from.value || to.selectedOptions[0]?.disabled) to.value = 'storage';
    decision = decide(from.value, to.value);
    title.textContent = decision.title; copy.textContent = decision.copy;
    result.dataset.result = decision.allowed ? 'allowed' : 'blocked';
    scene?.play();
  }
  from.addEventListener('change', update); to.addEventListener('change', update);
  root.querySelector('[data-network-replay]').addEventListener('click', () => scene?.play());
  update();

  const loader = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    loader.disconnect();
    build().catch(error => { map.dataset.renderer = 'unavailable'; console.warn('Network map uses its text fallback:', error.message); });
  }, { rootMargin: '300px' });
  loader.observe(map);

  async function build() {
    const THREE = await import('./vendor/three/three.module.min.js');
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.setClearColor(0, 0);
    const world = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 100);
    world.add(new THREE.HemisphereLight(0xffffff, 0x647088, 2.2));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(-4, 8, 5); world.add(sun);
    const css = token => getComputedStyle(document.documentElement).getPropertyValue(token).trim();
    const paints = [];
    const paint = (material, token) => { material.color.set(css(token)); paints.push([material, token]); return material; };
    const solid = token => paint(new THREE.MeshStandardMaterial({ roughness: .75, metalness: .1 }), token);
    const edge = paint(new THREE.LineBasicMaterial(), '--scene-edge'), wire = paint(new THREE.LineBasicMaterial(), '--line-strong');
    const body = solid('--scene-object'), controlBody = solid('--accent'), storageBody = solid('--acid-ink');
    function block(parent, size, y, material) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material); mesh.position.y = y;
      mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), edge)); parent.add(mesh); return mesh;
    }
    const heights = { access: .3, firewall: 1.05, app: 1.05, management: .7, storage: .95 };
    for (const [id, node] of Object.entries(nodes)) {
      node.top = heights[id] ?? .6; node.group = new THREE.Group(); world.add(node.group);
      if (node.start) { block(node.group, [.8, .08, .6], .04, body); block(node.group, [.7, .46, .08], .36, body); }
      else if (id === 'access') block(node.group, [.9, .3, 1.5], .15, controlBody);
      else if (id === 'firewall') block(node.group, [.32, 1.05, 1.7], .52, controlBody);
      else if (id === 'storage') for (let i = 0; i < 3; i++) block(node.group, [.9, .26, .8], .14 + i * .34, storageBody);
      else block(node.group, [.7, id === 'app' ? 1.05 : .7, .7], id === 'app' ? .52 : .35, body);
      node.tag = document.createElement('span'); node.tag.textContent = node.label; node.tag.className = 'network-label'; labels.append(node.tag);
    }
    const links = [['pc', 'access'], ['laptop', 'access'], ['spoof', 'access'], ['admin', 'access'], ['access', 'firewall'], ['firewall', 'app'], ['firewall', 'management'], ['app', 'storage']]
      .map(([a, b]) => { const line = new THREE.Line(new THREE.BufferGeometry(), wire); world.add(line); return { a, b, line }; });
    const packetMaterial = new THREE.MeshBasicMaterial(), packet = new THREE.Mesh(new THREE.BoxGeometry(.26, .26, .26), packetMaterial);
    const trailMaterial = new THREE.LineBasicMaterial(), trail = new THREE.Line(new THREE.BufferGeometry(), trailMaterial);
    // Drawn over everything, so the object that stopped the request never hides it.
    const cross = new THREE.Group(), crossMaterial = paint(new THREE.MeshBasicMaterial({ depthTest: false, transparent: true }), '--blocked');
    for (const angle of [Math.PI / 4, -Math.PI / 4]) { const bar = new THREE.Mesh(new THREE.BoxGeometry(.95, .13, .13), crossMaterial); bar.rotation.z = angle; bar.renderOrder = 5; cross.add(bar); }
    world.add(packet, trail, cross);

    let route = [], length = 0, travelled = 0, raf = 0, last = 0, visible = true, lost = false;
    const point = new THREE.Vector3(), above = new THREE.Vector3();
    const place = id => nodes[id].group.position.clone().setY(.14);
    function play() {
      route = decision.path.map(place);
      length = route.slice(1).reduce((sum, p, i) => sum + p.distanceTo(route[i]), 0);
      travelled = reducedMotion.matches ? length : 0;
      Object.entries(nodes).forEach(([id, node]) => { node.tag.classList.toggle('is-active', id === from.value || id === to.value); });
      wake();
    }
    function at(distance) {
      for (let i = 1; i < route.length; i++) {
        const step = route[i].distanceTo(route[i - 1]);
        if (distance <= step || i === route.length - 1) return { index: i, point: point.lerpVectors(route[i - 1], route[i], Math.min(1, distance / step)) };
        distance -= step;
      }
    }
    function draw(now) {
      raf = 0;
      const dt = last ? Math.min((now - last) / 1000, .05) : 0; last = now;
      travelled = Math.min(length, travelled + dt * 4.2);
      const done = travelled >= length, position = at(travelled);
      packet.position.copy(position.point); packet.position.y = .3;
      const tone = css(done ? (decision.allowed ? '--mint' : '--blocked') : '--investigation');
      packetMaterial.color.set(tone); trailMaterial.color.set(tone);
      trail.geometry.dispose(); trail.geometry = new THREE.BufferGeometry().setFromPoints([...route.slice(0, position.index), position.point.clone()].map(p => p.clone().setY(.2)));
      cross.visible = done && !decision.allowed; packet.visible = !cross.visible;
      if (cross.visible) { cross.position.copy(route.at(-1)); cross.position.y = nodes[decision.path.at(-1)].top * cross.scale.x / 2; }
      renderer.render(world, camera); map.dataset.renderer = 'ready';
      if (!done) wake(); else last = 0;
    }
    function wake() { if (!raf && visible && !lost && !document.hidden) raf = requestAnimationFrame(draw); }
    function resize() {
      const width = map.clientWidth, height = map.clientHeight; if (!width || !height) return;
      const compact = width < 560;
      camera.position.set(compact ? 0 : 3, 10, 14); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(true); cross.quaternion.copy(camera.quaternion);
      // Phones get a top-to-bottom layout with larger devices.
      const size = compact ? 1.5 : 1;
      for (const node of Object.values(nodes)) { node.group.position.set(compact ? node.at[1] : node.at[0], 0, compact ? node.at[0] * 1.6 : node.at[1]); node.group.scale.setScalar(size); }
      cross.scale.setScalar(size); packet.scale.setScalar(size);
      nodes.access.group.rotation.y = nodes.firewall.group.rotation.y = compact ? Math.PI / 2 : 0;
      links.forEach(({ a, b, line }) => { line.geometry.dispose(); line.geometry = new THREE.BufferGeometry().setFromPoints([place(a), place(b)].map(p => p.setY(.06))); });
      const ratio = Math.min(devicePixelRatio || 1, 2);
      renderer.setSize(Math.round(width * ratio), Math.round(height * ratio), false);
      // Fit every device, leaving room in pixels for the labels.
      const view = new THREE.Box3(), pad = compact ? { left: 34, right: 34, top: 44, bottom: 20 } : { left: 128, right: 40, top: 46, bottom: 26 };
      for (const { group, top } of Object.values(nodes)) for (const x of [-.6, .6]) for (const y of [0, top * size]) for (const z of [-.6, .6])
        view.expandByPoint(above.copy(group.position).add(point.set(x, y, z)).applyMatrix4(camera.matrixWorldInverse));
      const unit = Math.max((view.max.x - view.min.x) / (width - pad.left - pad.right), (view.max.y - view.min.y) / (height - pad.top - pad.bottom));
      const middleX = (view.min.x + view.max.x) / 2 + (pad.right - pad.left) / 2 * unit, middleY = (view.min.y + view.max.y) / 2 + (pad.top - pad.bottom) / 2 * unit;
      Object.assign(camera, { left: middleX - width / 2 * unit, right: middleX + width / 2 * unit, top: middleY + height / 2 * unit, bottom: middleY - height / 2 * unit });
      camera.updateProjectionMatrix();
      map.classList.toggle('is-compact', compact);
      Object.values(nodes).forEach(node => {
        const side = node.start && !compact; node.tag.classList.toggle('is-side', side);
        above.copy(node.group.position).add(point.set(side ? -.4 : 0, side ? .3 : node.top * size + .3, 0)).project(camera);
        node.tag.style.left = `${(above.x * .5 + .5) * 100}%`; node.tag.style.top = `${(-above.y * .5 + .5) * 100}%`;
      });
      play(); travelled = length; wake();
    }
    new ResizeObserver(resize).observe(map);
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) wake(); else { cancelAnimationFrame(raf); raf = 0; last = 0; } }).observe(map);
    new MutationObserver(() => { paints.forEach(([material, token]) => material.color.set(css(token))); wake(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    document.addEventListener('visibilitychange', () => { last = 0; if (!document.hidden) wake(); });
    canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); lost = true; map.dataset.renderer = 'unavailable'; });
    canvas.addEventListener('webglcontextrestored', () => { lost = false; resize(); });
    scene = { play }; resize();
  }
}
