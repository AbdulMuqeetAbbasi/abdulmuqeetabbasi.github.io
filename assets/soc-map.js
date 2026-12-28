/** An illustrative investigation, not a connection to a live SOC. */
const root = document.querySelector('[data-soc-app]');
if (root) startInvestigation(root);

function startInvestigation(root) {
  const map = root.querySelector('#soc-map');
  const canvas = root.querySelector('canvas');
  const select = root.querySelector('#soc-asset');
  const motion = root.querySelector('#soc-motion');
  const reset = root.querySelector('#soc-reset');
  const instruction = root.querySelector('.soc-instruction');
  const normalInstruction = instruction.textContent;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let stage = 'observe', selected = 'ws01';
  let paused = reducedMotion.matches || navigator.connection?.saveData === true;
  let sceneController;
  const assets = {
    ws01: { label: 'WS-01', title: 'WS-01 / User endpoint', position: [-4.3, 0, 1.3], type: 'endpoint', source: 'Sysmon + Wazuh agent', copy: 'Sysmon events are collected by the Wazuh agent. Application access passes through the firewall.', href: '#event', link: 'See the event fields' },
    ws02: { label: 'WS-02', title: 'WS-02 / User endpoint', position: [-4.3, 0, -1.3], type: 'endpoint', source: 'Sysmon + Wazuh agent', copy: 'A second endpoint provides baseline context. Its application access remains available when WS-01 is contained.', href: 'network-security.html', link: 'Explore the network case study' },
    firewall: { label: 'Firewall', title: 'Firewall / Trust boundary', position: [-2, 0, 0], type: 'firewall', source: 'Firewall traffic logs', copy: 'Application traffic crosses this boundary. The containment step blocks WS-01 data traffic while preserving its separate monitoring path in this model.', href: 'network-security.html', link: 'Explore the network case study' },
    app: { label: 'APP-01', title: 'APP-01 / Application server', position: [-.3, 0, -1.6], type: 'server', source: 'Application + host logs', copy: 'A protected application in the server zone. Reachability is an exposure to assess; it is not evidence that the application has been compromised.', href: 'network-security.html', link: 'Explore the network case study' },
    manager: { label: 'Wazuh server', title: 'Wazuh server / Analysis', position: [.8, 0, 1.4], type: 'server', source: 'Collected endpoint + network events', copy: 'The Wazuh server receives and analyzes events with decoders and rules. The investigation step illustrates a lab rule for an unusual process chain.', href: '#rule', link: 'Read the detection rule' },
    indexer: { label: 'Indexer', title: 'Indexer / Alert storage', position: [3, 0, 1.4], type: 'storage', source: 'Analyzed alerts', copy: 'Alerts are indexed for search. Preserved host, user, process, and time fields allow the analyst to build a traceable sequence.', href: '#rule', link: 'Read the detection rule' },
    analyst: { label: 'Analyst', title: 'Analyst / Wazuh dashboard', position: [4.6, 0, -1], type: 'analyst', source: 'Wazuh dashboard + correlated evidence', copy: 'The analyst uses the Wazuh dashboard to inspect indexed alerts, process lineage, affected identity, and reachable assets before choosing a response. A single suspicious event is a lead, not a verdict.', href: '#triage', link: 'See how the decision is made' }
  };
  const stages = {
    observe: { label: '01 / OBSERVE', title: 'Establish the baseline.', summary: 'WS-01 can reach APP-01 through the firewall. Allowed application traffic and separate telemetry paths are visible.', status: 'Application route allowed', action: 'Establish expected behavior' },
    investigate: { label: '02 / INVESTIGATE', title: 'Follow the process chain.', summary: 'A simulated PowerShell process starts under WINWORD.EXE on WS-01. Trace the event to Wazuh, then investigate the host and its reachable application.', status: 'Reachable; investigation open', action: 'Verify lineage, user, and intent' },
    contain: { label: '03 / CONTAIN', title: 'Reduce the exposure.', summary: 'WS-01 application traffic is blocked at the firewall in this model. WS-02 remains connected; WS-01 telemetry is preserved for follow-up.', status: 'WS-01 application route blocked', action: 'Preserve evidence; verify the block' }
  };

  function setRendererState(state) {
    if (map.dataset.renderer === state) return;
    map.dataset.renderer = state;
    motion.hidden = reset.hidden = state !== 'ready';
    instruction.textContent = state === 'unavailable'
      ? 'The 3D view is unavailable. Use the stage buttons and asset inspector to explore the same investigation.'
      : normalInstruction;
  }

  function updateMotion() {
    motion.textContent = paused ? 'Resume motion' : 'Pause motion';
    motion.setAttribute('aria-pressed', String(paused));
  }
  function renderDetails() {
    const asset = assets[selected], current = stages[stage];
    root.querySelector('#soc-stage-label').textContent = current.label;
    root.querySelector('#soc-stage-title').textContent = current.title;
    root.querySelector('#soc-summary').textContent = current.summary;
    root.querySelector('#soc-detail-title').textContent = asset.title;
    root.querySelector('#soc-detail-copy').textContent = selected === 'ws01' && stage === 'contain'
      ? 'Application access is blocked for WS-01. Its Wazuh telemetry path stays available for follow-up and evidence preservation.'
      : selected === 'ws01' && stage === 'investigate'
      ? 'A simulated process creation event links WINWORD.EXE to PowerShell. Review this lead in context before deciding whether it is malicious.'
      : asset.copy;
    const rows = [['Source', asset.source]];
    if (selected === 'ws01') {
      if (stage !== 'observe') rows.push(['Lab evidence', 'Sysmon Event ID 1 / WINWORD.EXE > powershell.exe']);
      rows.push(['Network', current.status], ['Analyst action', current.action]);
    } else if (selected === 'ws02') rows.push(['Network', 'Application route allowed'], ['Status', 'No event in this scenario']);
    else if (selected === 'firewall') rows.push(['WS-01 policy', stage === 'contain' ? 'Block application traffic' : 'Allow application traffic'], ['WS-02 policy', 'Unchanged / allowed']);
    else if (selected === 'app') rows.push(['Exposure', stage === 'contain' ? 'WS-01 path blocked' : 'Reachable through firewall'], ['Evidence', 'No compromise established']);
    else rows.push(['Investigation', stage === 'observe' ? 'Baseline monitoring' : 'WS-01 / process creation'], ['Telemetry', 'Monitoring path retained']);
    const list = root.querySelector('#soc-evidence');
    list.replaceChildren(...rows.map(([key, value]) => {
      const row = document.createElement('div'), term = document.createElement('dt'), detail = document.createElement('dd');
      term.textContent = key; detail.textContent = value; row.append(term, detail); return row;
    }));
    const link = root.querySelector('#soc-case-link');
    link.textContent = asset.link + ' \u2192'; link.href = asset.href;
    select.value = selected;
    root.querySelectorAll('[data-asset]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.asset === selected)));
    root.querySelectorAll('[data-soc-stage]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.socStage === stage)));
    map.dataset.stage = stage;
    sceneController?.update();
  }
  function chooseAsset(id) { if (assets[id]) { selected = id; renderDetails(); } }
  root.querySelectorAll('[data-soc-stage]').forEach(button => button.addEventListener('click', () => {
    stage = button.dataset.socStage; selected = 'ws01'; renderDetails();
  }));
  select.addEventListener('change', () => chooseAsset(select.value));
  motion.addEventListener('click', () => { paused = !paused; updateMotion(); sceneController?.wake(); });
  reducedMotion.addEventListener('change', event => { paused = event.matches; updateMotion(); sceneController?.wake(); });
  reset.addEventListener('click', () => sceneController?.reset());
  updateMotion(); renderDetails();

  // Load the only renderer when the map approaches the viewport.
  const loader = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    loader.disconnect();
    initializeScene().catch(error => {
      setRendererState('unavailable');
      console.warn('SOC map uses its text fallback:', error.message);
    });
  }, { rootMargin: '300px' });
  loader.observe(map);

  async function initializeScene() {
    const THREE = await import('./vendor/three/three.module.min.js');
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0, 0);
    const scene = new THREE.Scene(), world = new THREE.Group(); scene.add(world);
    const camera = new THREE.OrthographicCamera(-7, 7, 4, -4, .1, 100);
    camera.position.set(4, 10, 17); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(true);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x647088, 2));
    const light = new THREE.DirectionalLight(0xffffff, 2.5); light.position.set(-4, 8, 5); scene.add(light);
    const colors = () => {
      const css = getComputedStyle(document.documentElement);
      const read = token => Number.parseInt(css.getPropertyValue(token).trim().slice(1), 16);
      return {
        plate: read('--scene-plate'), object: read('--scene-object'), edge: read('--scene-edge'),
        traffic: read('--traffic'), telemetry: read('--telemetry'), alert: read('--investigation'),
        selected: read('--accent'), blocked: read('--blocked')
      };
    };
    let palette = colors(), visible = true, obscured = document.body.classList.contains('command-open'), contextLost = false, disposed = false;
    let raf = 0, last = 0, time = 0, dirty = true, yaw = 0, targetYaw = 0;
    const materials = [], nodes = new Map(), routes = [];
    const raycaster = new THREE.Raycaster(), pointer = new THREE.Vector2();
    const vector = new THREE.Vector3(), position = new THREE.Vector3();
    function surface(role, extra = {}) {
      const mat = new THREE.MeshStandardMaterial({ color: palette[role], roughness: .7, metalness: .15, ...extra });
      materials.push([mat, role]); return mat;
    }
    function wire(role, opacity = 1) {
      const mat = new THREE.LineBasicMaterial({ color: palette[role], transparent: true, opacity });
      materials.push([mat, role]); return mat;
    }
    const objectMaterial = surface('object'), edgeMaterial = wire('edge', .8);
    const boxes = new Map();
    const packetGeometry = new THREE.SphereGeometry(.045, 8, 6);
    const haloGeometry = new THREE.RingGeometry(.54, .57, 48);
    function box(parent, size, point, material = objectMaterial) {
      const key = size.join(',');
      if (!boxes.has(key)) {
        const geometry = new THREE.BoxGeometry(...size);
        boxes.set(key, { geometry, edges: new THREE.EdgesGeometry(geometry) });
      }
      const cached = boxes.get(key), mesh = new THREE.Mesh(cached.geometry, material);
      mesh.position.set(...point); parent.add(mesh);
      const edges = new THREE.LineSegments(cached.edges, edgeMaterial);
      mesh.add(edges); return mesh;
    }
    const ground = surface('plate');
    const trays = [box(world, [4.9, .09, 5], [-3.1, -.13, 0], ground),
      box(world, [1.65, .09, 1.85], [-.3, -.13, -1.6], ground),
      box(world, [5.4, .09, 4.8], [2.8, -.13, .35], ground)];
    for (const [id, asset] of Object.entries(assets)) {
      const group = new THREE.Group(); group.position.set(...asset.position); world.add(group);
      const accent = surface(id === 'manager' || id === 'indexer' || id === 'analyst' ? 'telemetry' : 'traffic');
      box(group, [.8, .10, .65], [0, .04, 0]);
      if (asset.type === 'endpoint' || asset.type === 'analyst') {
        box(group, [.07, .24, .07], [0, .18, 0]);
        box(group, [.7, .47, .10], [0, .48, 0]);
        box(group, [.57, .33, .015], [0, .49, .058], accent);
      } else if (asset.type === 'firewall') {
        box(group, [.2, .7, .8], [0, .42, 0], accent);
        for (let i = 0; i < 3; i++) box(group, [.22, .025, .82], [0, .22 + i * .2, 0]);
      } else {
        box(group, [.52, .83, .52], [0, .51, 0]);
        for (let i = 0; i < 3; i++) box(group, [.35, .05, .016], [0, .31 + i * .2, .27], accent);
      }
      const halo = new THREE.Mesh(haloGeometry, new THREE.MeshBasicMaterial({ color: palette.selected, side: THREE.DoubleSide, transparent: true, opacity: .9 }));
      halo.rotation.x = -Math.PI / 2; halo.position.y = .11; group.add(halo);
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'soc-node-label'; button.dataset.asset = id;
      button.textContent = asset.label; button.setAttribute('aria-label', `Inspect ${asset.title}`);
      button.addEventListener('click', () => chooseAsset(id));
      root.querySelector('#soc-labels').append(button);
      group.traverse(object => { if (object.isMesh) object.userData.asset = id; });
      nodes.set(id, { group, accent, halo, button });
    }
    function connect(from, to, role, via = []) {
      const a = new THREE.Vector3(...assets[from].position), b = new THREE.Vector3(...assets[to].position);
      a.y = b.y = role === 'telemetry' ? .13 : .08;
      const points = [a, ...via.map(p => new THREE.Vector3(...p)), b];
      const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(44)), wire(role, .65));
      world.add(line);
      const packet = new THREE.Mesh(packetGeometry, new THREE.MeshBasicMaterial({ color: palette[role] }));
      world.add(packet);
      routes.push({ from, to, role, curve, line, packet, via, length: curve.getLength(), blocked: false });
    }
    connect('ws01', 'firewall', 'traffic'); connect('ws02', 'firewall', 'traffic'); connect('firewall', 'app', 'traffic');
    connect('ws01', 'manager', 'telemetry', [[-2.1, .13, 2.05]]);
    connect('ws02', 'manager', 'telemetry', [[-2.4, .13, -2.2], [.3, .13, -2.1]]);
    connect('app', 'manager', 'telemetry'); connect('firewall', 'manager', 'telemetry');
    connect('manager', 'indexer', 'telemetry'); connect('indexer', 'analyst', 'telemetry');
    const blockGroup = new THREE.Group();
    const crossGeometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-.14, 0, -.14), new THREE.Vector3(.14, 0, .14), new THREE.Vector3(-.14, 0, .14), new THREE.Vector3(.14, 0, -.14)]);
    blockGroup.add(new THREE.LineSegments(crossGeometry, wire('blocked')));
    blockGroup.position.set(-2.85, .18, .48); world.add(blockGroup);

    function update() {
      for (const [id, node] of nodes) {
        const role = id === 'ws01' && stage !== 'observe' ? (stage === 'contain' ? 'blocked' : 'alert') : ['manager', 'indexer', 'analyst'].includes(id) ? 'telemetry' : 'traffic';
        node.accent.color.setHex(palette[role]);
        node.halo.visible = id === selected; node.halo.material.color.setHex(palette.selected);
        node.button.classList.toggle('is-alert', id === 'ws01' && stage === 'investigate');
        node.button.classList.toggle('is-contained', id === 'ws01' && stage === 'contain');
        node.button.setAttribute('aria-pressed', String(id === selected));
      }
      blockGroup.visible = stage === 'contain';
      for (const route of routes) {
        route.blocked = stage === 'contain' && route.from === 'ws01' && route.role === 'traffic';
        const isInvestigation = stage !== 'observe' && route.role === 'telemetry' && ['ws01', 'manager', 'indexer'].includes(route.from);
        const role = route.blocked ? 'blocked' : isInvestigation ? 'alert' : route.role;
        route.line.material.color.setHex(palette[role]); route.packet.material.color.setHex(palette[role]);
        route.line.material.opacity = route.blocked ? .85 : isInvestigation ? 1 : .9;
        route.packet.visible = !route.blocked;
      }
      dirty = true; wake();
    }
    let compactLayout;
    function resize() {
      const w = map.clientWidth, h = map.clientHeight;
      const compact = w < 550;
      if (compact !== compactLayout) {
      const compactPositions = { ws01: [-1.6,0,3.1], ws02: [1.5,0,3.1], firewall: [-.7,0,1.1], app: [2,0,.3], manager: [-1.5,0,-1.2], indexer: [1.4,0,-2], analyst: [-1.2,0,-3.8] };
      for (const [id, node] of nodes) node.group.position.set(...(compact ? compactPositions[id] : assets[id].position));
      trays[0].position.set(...(compact ? [0,-.13,2.35] : [-3.1,-.13,0])); trays[0].scale.set(1,1,compact ? .7 : 1);
      trays[1].position.set(...(compact ? [2,-.13,.3] : [-.3,-.13,-1.6]));
      trays[2].position.set(...(compact ? [-.1,-.13,-2.2] : [2.8,-.13,.35])); trays[2].scale.set(compact ? .85 : 1,1,compact ? 1.1 : 1);
      for (const route of routes) {
        const a = nodes.get(route.from).group.position.clone(), b = nodes.get(route.to).group.position.clone();
        a.y = b.y = route.role === 'telemetry' ? .13 : .08;
        const via = compact ? [] : route.via.map(p => new THREE.Vector3(...p));
        route.curve = new THREE.CatmullRomCurve3([a,...via,b],false,'centripetal');
        route.length = route.curve.getLength();
        route.line.geometry.dispose(); route.line.geometry = new THREE.BufferGeometry().setFromPoints(route.curve.getPoints(44));
      }
      blockGroup.position.copy(nodes.get('ws01').group.position).lerp(nodes.get('firewall').group.position,.7); blockGroup.position.y = .18;
      compactLayout = compact;
      }
      const ratio = Math.min(devicePixelRatio || 1, 2, Math.sqrt(2000000 / Math.max(1, w * h)));
      renderer.setSize(Math.round(w * ratio), Math.round(h * ratio), false);
      const aspect = w / Math.max(1, h), halfHeight = compact ? Math.max(4.4, 3.2 / aspect) : Math.max(3.5, 6.35 / aspect);
      Object.assign(camera, { left: -halfHeight * aspect, right: halfHeight * aspect, top: halfHeight, bottom: -halfHeight });
      camera.updateProjectionMatrix(); dirty = true; wake();
    }
    function wake() { if (!raf && visible && !obscured && !document.hidden && !contextLost && !disposed) raf = requestAnimationFrame(draw); }
    function draw(now) {
      raf = 0;
      if (!visible || obscured || document.hidden || contextLost || disposed) { last = 0; return; }
      const dt = last ? Math.min((now - last) / 1000, .05) : 0; last = now;
      const settling = Math.abs(yaw - targetYaw) > .0001;
      if (paused && !dirty && !settling) return;
      if (!paused) time += dt;
      yaw = reducedMotion.matches ? targetYaw : THREE.MathUtils.damp(yaw, targetYaw, 12, dt || .016);
      world.rotation.y = yaw;
      routes.forEach((route, index) => {
        if (route.blocked) return;
        route.curve.getPointAt((time * .7 / Math.max(route.length, .1) + index * .117) % 1, position);
        route.packet.position.copy(position);
      });
      world.updateMatrixWorld(true);
      if (dirty || settling) for (const node of nodes.values()) {
        vector.set(0, 1.04, 0); node.group.localToWorld(vector); vector.project(camera);
        node.button.style.left = `${(vector.x * .5 + .5) * 100}%`;
        node.button.style.top = `${(-vector.y * .5 + .5) * 100}%`;
      }
      renderer.render(scene, camera); dirty = false;
      setRendererState('ready');
      if (!paused || settling) wake();
    }
    const resizeObserver = new ResizeObserver(resize); resizeObserver.observe(map);
    const visibleObserver = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (!visible) { cancelAnimationFrame(raf); raf = 0; last = 0; }
      else { dirty = true; wake(); }
    }); visibleObserver.observe(map);
    const themeObserver = new MutationObserver(() => {
      palette = colors(); materials.forEach(([mat, role]) => mat.color.setHex(palette[role])); update();
    }); themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    const overlayObserver = new MutationObserver(() => {
      obscured = document.body.classList.contains('command-open');
      if (obscured) { cancelAnimationFrame(raf); raf = 0; last = 0; }
      else { dirty = true; wake(); }
    });
    overlayObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    let drag = null;
    canvas.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      drag = { x: event.clientX, y: event.clientY, initialX: event.clientX, initialY: event.clientY, yaw: targetYaw, id: event.pointerId };
      canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener('pointermove', event => {
      if (!drag || drag.id !== event.pointerId) return;
      targetYaw = THREE.MathUtils.clamp(drag.yaw + (event.clientX - drag.x) * .003, -.3, .3); dirty = true; wake();
    });
    canvas.addEventListener('pointerup', event => {
      if (!drag) return;
      const click = Math.hypot(event.clientX - drag.initialX, event.clientY - drag.initialY) < 6;
      drag = null;
      if (!click) return;
      const rect = canvas.getBoundingClientRect();
      pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects([...nodes.values()].map(node => node.group), true).find(hit => hit.object.userData.asset);
      if (hit) chooseAsset(hit.object.userData.asset);
    });
    canvas.addEventListener('pointercancel', () => { drag = null; });
    canvas.addEventListener('lostpointercapture', () => { drag = null; });
    canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); contextLost = true; cancelAnimationFrame(raf); raf = 0; setRendererState('unavailable'); });
    canvas.addEventListener('webglcontextrestored', () => { contextLost = false; resize(); update(); });
    const onVisibility = () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; last = 0; } else { dirty = true; wake(); } };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pageshow', () => { dirty = true; last = 0; wake(); });
    window.addEventListener('pagehide', event => {
      cancelAnimationFrame(raf); raf = 0;
      if (event.persisted) return;
      disposed = true; resizeObserver.disconnect(); visibleObserver.disconnect(); themeObserver.disconnect(); overlayObserver.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      const resources = new Set();
      scene.traverse(object => { if (object.geometry) resources.add(object.geometry); if (object.material) for (const m of [object.material].flat()) resources.add(m); });
      resources.forEach(resource => resource.dispose()); renderer.dispose();
    });
    sceneController = { update, wake: () => { dirty = true; wake(); }, reset: () => { targetYaw = 0; dirty = true; wake(); } };
    resize(); update();
  }
}
