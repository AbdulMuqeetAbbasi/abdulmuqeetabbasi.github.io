/**
 * Particle sculptures: one shape per project, morphing between them on the homepage.
 * Decorative only. Names, results, and links are plain HTML and work without this file.
 */
const SHAPES = ['eclipse', 'antivenom', 'chaukidar', 'soc-lab', 'network-security'];
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

document.querySelectorAll('[data-sculpture]').forEach(host => {
  const stage = host.closest('[data-project-stage]');
  const sculpture = createSculpture(host);
  if (stage) startStage(stage, sculpture);
});

/** Homepage: project buttons, their panels, and the automatic tour. */
function startStage(stage, sculpture) {
  const tabs = [...stage.querySelectorAll('[data-stage-tab]')];
  const panels = [...stage.querySelectorAll('[data-stage-panel]')];
  const live = stage.querySelector('[data-stage-panels]');
  let current = 0, elapsed = 0, touring = true, held = false;
  function show(index, byVisitor) {
    current = index; elapsed = 0;
    if (byVisitor) { touring = false; live.setAttribute('aria-live', 'polite'); }
    tabs.forEach((tab, i) => tab.setAttribute('aria-pressed', String(i === index)));
    panels.forEach((panel, i) => panel.classList.toggle('is-active', i === index));
    sculpture.show(tabs[index].dataset.stageTab);
  }
  tabs.forEach((tab, i) => tab.addEventListener('click', () => show(i, true)));
  // The tour never moves on while someone is reading, pointing, or tabbing through the stage.
  stage.addEventListener('pointerenter', () => { held = true; });
  stage.addEventListener('pointerleave', () => { held = false; });
  stage.addEventListener('focusin', () => { held = true; });
  stage.addEventListener('focusout', () => { held = false; });
  sculpture.onFrame = dt => {
    if (!touring || held) return;
    elapsed += dt;
    if (elapsed > 6) show((current + 1) % tabs.length, false);
  };
}

function createSculpture(host) {
  const canvas = host.querySelector('canvas');
  const button = host.querySelector('[data-sculpture-motion]');
  let shape = host.dataset.sculpture, scene = null;
  let paused = reducedMotion.matches || navigator.connection?.saveData === true;
  const api = { show(name) { shape = name; scene?.morph(name); }, onFrame: null };
  function updateButton() { button.textContent = paused ? 'Resume motion' : 'Pause motion'; }
  button.addEventListener('click', () => { paused = !paused; updateButton(); scene?.wake(); });
  reducedMotion.addEventListener('change', event => { paused = event.matches; updateButton(); scene?.wake(); });
  updateButton();

  const loader = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    loader.disconnect();
    build().catch(error => {
      host.dataset.renderer = 'unavailable';
      console.warn('Project sculpture unavailable:', error.message);
    });
  }, { rootMargin: '200px' });
  loader.observe(host);
  return api;

  async function build() {
    const THREE = await import('./vendor/three/three.module.min.js');
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'low-power' });
    renderer.setClearColor(0, 0);
    const count = host.clientWidth < 600 ? 3200 : 6400;
    const shapes = Object.fromEntries(SHAPES.map(name => [name, sample(name, count)]));
    const camera = new THREE.PerspectiveCamera(36, 1, .1, 50);
    const world = new THREE.Scene(), geometry = new THREE.BufferGeometry();
    const seeds = Float32Array.from({ length: count }, Math.random);
    const buffer = size => new THREE.BufferAttribute(new Float32Array(count * size), size);
    const from = buffer(3), to = buffer(3), fromColor = buffer(3), toColor = buffer(3);
    geometry.setAttribute('position', from); geometry.setAttribute('target', to);
    geometry.setAttribute('fromColor', fromColor); geometry.setAttribute('toColor', toColor);
    geometry.setAttribute('seed', new THREE.BufferAttribute(seeds, 1));
    const uniforms = { progress: { value: 0 }, scale: { value: 1 }, time: { value: 0 }, pointer: { value: new THREE.Vector2(99, 99) } };
    const material = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: `
        attribute vec3 target, fromColor, toColor; attribute float seed;
        uniform float progress, scale, time; uniform vec2 pointer; varying vec3 tint;
        void main() {
          float k = clamp(progress * 1.7 - seed * .7, 0., 1.); k = k * k * (3. - 2. * k);
          vec3 p = mix(position, target, k);
          p += sin(k * 3.14159) * .55 * vec3(sin(seed * 40.), cos(seed * 57.), sin(seed * 23.));
          p += .012 * vec3(sin(time + seed * 50.), cos(time * 1.2 + seed * 70.), 0.);
          vec4 view = modelViewMatrix * vec4(p, 1.);
          vec2 away = view.xy - pointer; float reach = length(away);
          view.xy += away / max(reach, .001) * .4 * smoothstep(.75, 0., reach);
          tint = mix(fromColor, toColor, k);
          gl_PointSize = scale * (2.1 + seed * 1.5) * 6.6 / -view.z;
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: 'varying vec3 tint; void main() { gl_FragColor = vec4(tint, 1.); }'
    });
    const points = new THREE.Points(geometry, material); points.frustumCulled = false; world.add(points);

    let palette = readPalette(), visible = true, lost = false, raf = 0, last = 0, time = 0, tiltX = 0, tiltY = 0;
    const paint = (attribute, roles) => roles.forEach((role, i) => attribute.array.set(palette[role], i * 3));
    const flush = () => [from, to, fromColor, toColor].forEach(attribute => { attribute.needsUpdate = true; });
    // Open with a scattered cloud that gathers into the first shape.
    for (let i = 0; i < count; i++) from.array.set(onSphere(2.4 + Math.random() * 1.6), i * 3);
    to.array.set(shapes[shape].positions); paint(fromColor, shapes[shape].roles); paint(toColor, shapes[shape].roles);
    if (paused) uniforms.progress.value = 1;
    points.rotation.set(TILT[shape], 0, 0);

    function morph(name) {
      // Freeze the particles where they are now, then aim them at the new shape.
      for (let i = 0; i < count; i++) {
        let k = Math.min(1, Math.max(0, uniforms.progress.value * 1.7 - seeds[i] * .7)); k = k * k * (3 - 2 * k);
        for (let j = i * 3; j < i * 3 + 3; j++) {
          from.array[j] += (to.array[j] - from.array[j]) * k;
          fromColor.array[j] += (toColor.array[j] - fromColor.array[j]) * k;
        }
      }
      to.array.set(shapes[name].positions); paint(toColor, shapes[name].roles); flush();
      uniforms.progress.value = reducedMotion.matches ? 1 : 0;
      wake();
    }
    function resize() {
      const width = host.clientWidth, height = host.clientHeight;
      if (!width || !height) return;
      const ratio = Math.min(devicePixelRatio || 1, 2);
      renderer.setSize(Math.round(width * ratio), Math.round(height * ratio), false);
      camera.aspect = width / height;
      camera.position.z = Math.max(6.6, 7.4 / Math.max(.5, camera.aspect));
      camera.updateProjectionMatrix(); uniforms.scale.value = ratio; wake();
    }
    const covered = () => document.hidden || document.body.classList.contains('command-open');
    function wake() { if (!raf && visible && !covered() && !lost) raf = requestAnimationFrame(draw); }
    function stop() { cancelAnimationFrame(raf); raf = 0; last = 0; }
    function draw(now) {
      raf = 0;
      if (covered()) { last = 0; return; }
      const dt = last ? Math.min((now - last) / 1000, .05) : 0; last = now;
      const morphing = uniforms.progress.value < 1;
      uniforms.progress.value = Math.min(1, uniforms.progress.value + dt / 1.5);
      if (!paused) { time += dt; uniforms.time.value = time; api.onFrame?.(dt); }
      const spin = paused ? .3 : shape === 'antivenom' ? time * .35 % (Math.PI * 2) : Math.sin(time * .45) * .34;
      let turn = spin + tiltX * .25 - points.rotation.y;
      if (turn < -Math.PI) { points.rotation.y -= Math.PI * 2; turn += Math.PI * 2; }
      const lean = TILT[shape] - tiltY * .15 - points.rotation.x;
      const ease = reducedMotion.matches ? 1 : 1 - Math.exp(-4 * (dt || .016));
      points.rotation.y += turn * ease; points.rotation.x += lean * ease;
      renderer.render(world, camera);
      host.dataset.renderer = 'ready';
      if (!paused || morphing || Math.abs(turn) + Math.abs(lean) > .002) wake(); else last = 0;
    }

    new ResizeObserver(resize).observe(host);
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) wake(); else stop(); }).observe(host);
    document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else wake(); });
    new MutationObserver(() => { if (covered()) stop(); else wake(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    new MutationObserver(() => {
      palette = readPalette(); paint(fromColor, shapes[shape].roles); paint(toColor, shapes[shape].roles); flush(); wake();
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    canvas.addEventListener('pointermove', event => {
      if (paused) return;
      const box = canvas.getBoundingClientRect(), halfHeight = Math.tan(Math.PI / 10) * camera.position.z;
      tiltX = (event.clientX - box.left) / box.width * 2 - 1; tiltY = 1 - (event.clientY - box.top) / box.height * 2;
      uniforms.pointer.value.set(tiltX * halfHeight * camera.aspect, tiltY * halfHeight);
    });
    canvas.addEventListener('pointerleave', () => { tiltX = tiltY = 0; uniforms.pointer.value.set(99, 99); });
    canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); lost = true; stop(); host.dataset.renderer = 'unavailable'; });
    canvas.addEventListener('webglcontextrestored', () => { lost = false; resize(); });
    window.addEventListener('pageshow', wake);
    window.addEventListener('pagehide', event => { stop(); if (!event.persisted) { geometry.dispose(); material.dispose(); renderer.dispose(); } });
    scene = { morph, wake };
    resize();
  }
}

const TILT = { eclipse: .05, antivenom: .32, chaukidar: 0, 'soc-lab': .5, 'network-security': .42 };

/** Particle colours follow the site theme. */
function readPalette() {
  const css = getComputedStyle(document.documentElement);
  const read = token => {
    const hex = Number.parseInt(css.getPropertyValue(token).trim().slice(1), 16);
    return [hex >> 16 & 255, hex >> 8 & 255, hex & 255].map(value => value / 255);
  };
  return { lemon: read('--acid-ink'), lilac: read('--accent'), mint: read('--mint'), peach: read('--peach'), blue: read('--blue'), bright: read('--text'), dim: read('--line-strong') };
}

function sample(name, count) {
  const positions = new Float32Array(count * 3), roles = [];
  for (let i = 0; i < count; i++) {
    const [point, role] = FORMS[name](i / count, i, count);
    positions.set(point, i * 3); roles.push(role);
  }
  return { positions, roles };
}

const random = Math.random, TURN = Math.PI * 2;
function onSphere(radius) {
  const y = random() * 2 - 1, angle = random() * TURN, ring = Math.sqrt(1 - y * y);
  return [radius * ring * Math.cos(angle), radius * y, radius * ring * Math.sin(angle)];
}
/** A point on a box, with extra density along the edges so it reads as a building. */
function onBox([x, y, z], [w, h, d]) {
  const face = Math.floor(random() * 3), a = random() - .5, b = random() - .5, side = random() < .5 ? -.5 : .5;
  const v = face === 0 ? [side, a, b] : face === 1 ? [a, side, b] : [a, b, side];
  if (random() < .55) { const axis = face === 0 ? 1 : 0; v[axis] = v[axis] < 0 ? -.5 : .5; }
  return [x + v[0] * w, y + v[1] * h, z + v[2] * d];
}

const FORMS = {
  eclipse(t) {
    if (t < .36) return [onSphere(1.12), 'dim'];
    const angle = random() * TURN;
    if (t < .94) {
      const flare = .5 + .5 * Math.abs(Math.sin(angle * 3.5 + .6)) ** 3, r = 1.17 + random() ** 2.6 * 1.05 * flare;
      return [[r * Math.cos(angle), r * Math.sin(angle), (random() - .5) * .12], 'lemon'];
    }
    const r = .24 * random() ** 1.6;
    return [[.97 + r * Math.cos(angle), .7 + r * Math.sin(angle), .2], 'bright'];
  },
  antivenom(t) {
    if (t > .94) { const angle = random() * TURN, r = 1.55 + random() * .05; return [[r * Math.cos(angle), -1.28, r * Math.sin(angle)], 'mint']; }
    const k = t / .94, head = k > .9, coil = k * 19, around = random() * TURN;
    const width = head ? .3 * Math.sin((k - .9) / .1 * 2.6 + .4) : .21 * Math.min(1, k * 9);
    const r = 1.2 - .68 * k + width * Math.cos(around);
    return [[r * Math.cos(coil), -1.15 + k * 2.2 + width * Math.sin(around), r * Math.sin(coil)], head ? 'lemon' : Math.floor(k * 46) % 5 === 0 ? 'peach' : 'lilac'];
  },
  chaukidar(t) {
    const side = random() < .5 ? -1 : 1, angle = random() * TURN;
    if (t < .34) { const r = .36 + random() * .2; return [[side * .56 + r * Math.cos(angle), .42 + r * Math.sin(angle), .42], 'lemon']; }
    if (t < .42) { const r = Math.sqrt(random()) * .17; return [[side * .56 + r * Math.cos(angle), .42 + r * Math.sin(angle), .5], 'bright']; }
    if (t < .47) { const v = random(); return [[(random() - .5) * .3 * (1 - v), .2 - v * .36, .56], 'peach']; }
    if (t < .55) { const e = random(); return [[side * (.55 + e * .55 + (random() - .5) * .22 * (1 - e)), 1.12 + e * .55, .05], 'blue']; }
    const r = Math.sqrt(random()), x = 1.2 * r * Math.cos(angle); let y = -.12 + 1.42 * r * Math.sin(angle);
    if (y < .05 && Math.floor((y + 1.6) * 7) % 2) y += .06 * Math.abs(Math.sin(x * 11));
    return [[x, y, .36 * Math.sqrt(1 - r * r) * side], y < -.05 && Math.abs(x) < .62 ? 'bright' : 'blue'];
  },
  'soc-lab'(t, i, count) {
    if (i % 16 === 0) { const h = random(), angle = random() * TURN, r = .13 * (1 - h * .8); return [[.7 + r * Math.cos(angle), -.6 + h * 1.9, .1 + r * Math.sin(angle)], 'peach']; }
    const columns = 80, x = i % columns / columns * 4.6 - 2.3, z = Math.floor(i / columns) / (count / columns) * 3.2 - 1.6;
    const d = Math.hypot(x - .7, z - .1);
    return [[x, -.7 + .1 * Math.sin(x * 5 + z * 3) + .08 * random() + .35 * Math.exp(-d * d * 9), z], d < .6 ? 'lilac' : random() < .12 ? 'mint' : 'dim'];
  },
  'network-security'(t) {
    if (t < .24) return [onBox([-1.5, -.25, .4], [.8, 1.3, .8]), 'mint'];
    if (t < .52) return [onBox([0, .05, -.3], [.9, 1.9, .9]), 'mint'];
    if (t < .74) return [onBox([1.5, -.35, .4], [.8, 1.1, .8]), 'mint'];
    if (t < .84) return [onBox([0, -.72, 1.35], [.62, .36, .5]), 'lemon'];
    const k = random(), side = random() < .5 ? -1.5 : 1.5;
    return t < .96 ? [[side * (1 - k), -.88, .4 - .7 * k], 'bright'] : [[(random() - .5) * .04, -.88, .15 + k * .95], 'lemon'];
  }
};
