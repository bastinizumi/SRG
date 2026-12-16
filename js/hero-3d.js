(function () {
  'use strict';

  var prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Shared state read by Three.js and updated by GSAP ScrollTrigger / UI interactions
  window.SRG_STATE = window.SRG_STATE || {
    heroProgress: 0,
    chainProgress: 0,
    valuationStage: 0,
    journeyStep: 0
  };

  function initThreeEngine() {
    if (prefersReduced || typeof window.THREE === 'undefined') {
      return;
    }

    var canvas = document.getElementById('srg-3d-stage');
    if (!canvas) return;

    var THREE = window.THREE;
    var renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas: canvas,
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance'
      });
    } catch (err) {
      return;
    }

    var isMobile = window.innerWidth < 640;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
    renderer.setScissorTest(true);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;

    // Shared Studio Materials
    var goldPolished = new THREE.MeshStandardMaterial({
      color: 0xe6be63,
      metalness: 0.96,
      roughness: 0.14
    });

    var goldBrushed = new THREE.MeshStandardMaterial({
      color: 0xc99c3c,
      metalness: 0.9,
      roughness: 0.30
    });

    var emeraldMat = new THREE.MeshStandardMaterial({
      color: 0x183c2b,
      metalness: 0.35,
      roughness: 0.45
    });

    var ivoryMat = new THREE.MeshStandardMaterial({
      color: 0xf8f6ef,
      metalness: 0.1,
      roughness: 0.55
    });

    var mx = 0;
    var my = 0;
    window.addEventListener('pointermove', function (e) {
      mx = (e.clientX / window.innerWidth - 0.5) * 2;
      my = (e.clientY / window.innerHeight - 0.5) * 2;
    }, { passive: true });

    function addStudioLights(scene) {
      scene.add(new THREE.HemisphereLight(0xfff6dc, 0x0f2218, 1.35));

      var key = new THREE.DirectionalLight(0xffe8aa, 2.8);
      key.position.set(4, 6, 5);
      scene.add(key);

      var fill = new THREE.DirectionalLight(0xd9f0e3, 1.3);
      fill.position.set(-5, 2, 4);
      scene.add(fill);

      var movingSpec = new THREE.PointLight(0xfff0be, 3.2, 16);
      movingSpec.position.set(2.5, 2.2, 3.5);
      scene.add(movingSpec);

      return { movingSpec: movingSpec };
    }

    var views = [];

    /* =========================================================
       SCENE 1: HERO — PEDESTAL, GOLDEN TRAIL & REALISTIC RING
       ========================================================= */
    var heroEl = document.getElementById('hero-3d-viewport');
    if (heroEl) {
      heroEl.classList.add('webgl-active');
      var hScene = new THREE.Scene();
      var hCam = new THREE.PerspectiveCamera(38, 1, 0.1, 50);
      hCam.position.set(0, 0.75, 6.4);
      var hLights = addStudioLights(hScene);

      // Pedestal
      var pedGroup = new THREE.Group();
      pedGroup.position.set(0, -1.45, 0);
      var pedBase = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.62, 0.26, 48), emeraldMat);
      var pedTrim = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.035, 16, 64), goldPolished);
      pedTrim.rotation.x = Math.PI / 2;
      pedTrim.position.y = 0.13;
      pedGroup.add(pedBase, pedTrim);
      hScene.add(pedGroup);

      // Golden Light Trail Arc around pedestal
      var trailPts = [];
      for (var tIdx = 0; tIdx <= 48; tIdx++) {
        var ang = (tIdx / 48) * Math.PI * 1.85;
        trailPts.push(new THREE.Vector3(Math.cos(ang) * 1.72, -1.1 + tIdx * 0.022, Math.sin(ang) * 1.72));
      }
      var trailCurve = new THREE.CatmullRomCurve3(trailPts);
      var trailMat = new THREE.MeshBasicMaterial({
        color: 0xf0d58b,
        transparent: true,
        opacity: 0.75
      });
      var trailMesh = new THREE.Mesh(new THREE.TubeGeometry(trailCurve, 64, 0.022, 8, false), trailMat);
      hScene.add(trailMesh);

      // Sculpted Gold Ring
      var ringGroup = new THREE.Group();
      var ringMat = goldPolished.clone();
      ringMat.transparent = true;
      ringMat.opacity = 0;

      var band = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.21, 32, 96), ringMat);
      var innerEdge = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.04, 16, 80), goldBrushed);
      var outerBevel = new THREE.Mesh(new THREE.TorusGeometry(1.31, 0.025, 16, 80), ringMat);

      // Crown bezel & solitaire crest
      var crown = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.18, 24), ringMat);
      crown.position.set(0, 1.32, 0);
      var gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.20, 0), new THREE.MeshStandardMaterial({
        color: 0xfff8e6,
        metalness: 0.25,
        roughness: 0.06,
        emissive: 0x3b2c0a,
        emissiveIntensity: 0.25
      }));
      gem.position.set(0, 1.46, 0);

      ringGroup.add(band, innerEdge, outerBevel, crown, gem);
      ringGroup.position.set(0, 0.15, 0);
      ringGroup.rotation.set(0.32, -0.4, 0.12);
      ringGroup.scale.setScalar(0.84);
      hScene.add(ringGroup);

      // Floating gold dust particles
      var pCount = isMobile ? 55 : 120;
      var pPos = new Float32Array(pCount * 3);
      for (var p = 0; p < pCount; p++) {
        pPos[p * 3] = (Math.random() - 0.5) * 6.5;
        pPos[p * 3 + 1] = (Math.random() - 0.5) * 4.8;
        pPos[p * 3 + 2] = (Math.random() - 0.5) * 4.0;
      }
      var pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
      var hParticles = new THREE.Points(pGeo, new THREE.PointsMaterial({
        color: 0xf0d58b,
        size: 0.05,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending
      }));
      hScene.add(hParticles);

      var openStart = performance.now();

      views.push({
        el: heroEl,
        scene: hScene,
        camera: hCam,
        update: function (t) {
          var intro = Math.min((performance.now() - openStart) / 1400, 1);
          var easeIntro = 1 - Math.pow(1 - intro, 3);
          var scrollP = window.SRG_STATE.heroProgress || 0;

          ringMat.opacity = easeIntro;
          var targetScale = (0.84 + easeIntro * 0.16) * (1 + scrollP * 0.42);
          ringGroup.scale.setScalar(targetScale);
          ringGroup.position.y = 0.15 + Math.sin(t * 1.2) * 0.07 - scrollP * 0.18;
          ringGroup.rotation.y = t * 0.36 + mx * 0.32 + scrollP * 1.6;
          ringGroup.rotation.x = 0.32 + my * 0.18 - scrollP * 0.25;

          trailMesh.rotation.y = t * 0.55;
          trailMat.opacity = Math.max(0.18, 0.78 - scrollP * 0.5);

          // Travelling studio highlight reflection
          hLights.movingSpec.position.x = Math.cos(t * 0.9) * 3.2;
          hLights.movingSpec.position.z = Math.sin(t * 0.9) * 3.2;

          hCam.position.z = 6.4 - scrollP * 2.1;
          hCam.lookAt(0, 0.05, 0);

          hParticles.rotation.y = t * 0.06 + mx * 0.08;
          hParticles.position.y = scrollP * 0.8;
        }
      });
    }

    /* =========================================================
       SCENE 2: BROKEN GOLD CHAIN ASSEMBLY ON SCROLL
       ========================================================= */
    var chainEl = document.getElementById('chain-3d-viewport');
    if (chainEl) {
      chainEl.classList.add('webgl-active');
      var cScene = new THREE.Scene();
      var cCam = new THREE.PerspectiveCamera(36, 1, 0.1, 40);
      cCam.position.set(0, 0.4, 6.8);
      var cLights = addStudioLights(cScene);

      var chainGroup = new THREE.Group();
      var links = [];
      var linkCount = 7;
      for (var l = 0; l < linkCount; l++) {
        var link = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.10, 18, 42), goldPolished);
        var norm = l - (linkCount - 1) / 2;
        var assembledPos = new THREE.Vector3(norm * 0.62, Math.sin(norm * 0.45) * 0.16, 0);
        var brokenOffset = new THREE.Vector3(
          norm * 0.34 + (l % 2 === 0 ? -0.35 : 0.35),
          (l % 2 === 0 ? 0.85 : -0.82),
          (l - 3) * 0.25
        );
        var assembledRot = new THREE.Euler(l % 2 === 0 ? 0.25 : 1.35, 0.1, 0);
        var brokenRot = new THREE.Euler(l * 0.9, l * 0.6, l * 0.5);

        link.userData = {
          assembledPos: assembledPos,
          brokenOffset: brokenOffset,
          assembledRot: assembledRot,
          brokenRot: brokenRot
        };
        links.push(link);
        chainGroup.add(link);
      }
      cScene.add(chainGroup);

      views.push({
        el: chainEl,
        scene: cScene,
        camera: cCam,
        update: function (t) {
          var p = window.SRG_STATE.chainProgress || 0;
          var smooth = p * p * (3 - 2 * p);
          links.forEach(function (link, idx) {
            var d = link.userData;
            var scatter = 1 - smooth;
            link.position.x = d.assembledPos.x + d.brokenOffset.x * scatter;
            link.position.y = d.assembledPos.y + d.brokenOffset.y * scatter + Math.sin(t * 1.4 + idx) * 0.04 * scatter;
            link.position.z = d.assembledPos.z + d.brokenOffset.z * scatter;

            link.rotation.x = d.assembledRot.x + (d.brokenRot.x - d.assembledRot.x) * scatter;
            link.rotation.y = d.assembledRot.y + (d.brokenRot.y - d.assembledRot.y) * scatter;
            link.rotation.z = d.assembledRot.z + (d.brokenRot.z - d.assembledRot.z) * scatter;
          });
          chainGroup.rotation.y = Math.sin(t * 0.45) * 0.22 + mx * 0.2;
          cLights.movingSpec.position.x = Math.cos(t * 1.1) * 3.5;
        }
      });
    }

    /* =========================================================
       SCENE 3: VALUATION SCALE, 3D GOLD BAR & PURITY SCANNER
       ========================================================= */
    var valEl = document.getElementById('valuation-3d-viewport');
    if (valEl) {
      valEl.classList.add('webgl-active');
      var vScene = new THREE.Scene();
      var vCam = new THREE.PerspectiveCamera(35, 1, 0.1, 40);
      vCam.position.set(0, 1.35, 5.2);
      vCam.lookAt(0, 0.1, 0);
      var vLights = addStudioLights(vScene);

      var scaleGroup = new THREE.Group();
      // Minimalist digital scale platform
      var scaleBase = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.22, 1.9), emeraldMat);
      scaleBase.position.y = -0.45;
      var scalePlate = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 1.45), goldBrushed);
      scalePlate.position.y = -0.30;

      // 3D Bullion Bar
      var bar = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.36, 0.72), goldPolished);
      bar.position.y = -0.05;
      var barRidge = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.06, 0.48), goldBrushed);
      barRidge.position.y = 0.15;

      // Laser-gold purity scanner frame
      var scanRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.95, 0.018, 12, 64),
        new THREE.MeshBasicMaterial({ color: 0xf0d58b, transparent: true, opacity: 0.78 })
      );
      scanRing.rotation.x = Math.PI / 2;
      scanRing.position.y = 0.2;

      scaleGroup.add(scaleBase, scalePlate, bar, barRidge, scanRing);
      vScene.add(scaleGroup);

      views.push({
        el: valEl,
        scene: vScene,
        camera: vCam,
        update: function (t) {
          var stage = window.SRG_STATE.valuationStage || 0;
          var targetRot = stage * 0.45 - 0.35;
          scaleGroup.rotation.y += (targetRot + Math.sin(t * 0.5) * 0.12 - scaleGroup.rotation.y) * 0.06;
          scanRing.position.y = 0.05 + Math.sin(t * 2.1) * 0.24;
          scanRing.scale.setScalar(stage === 1 ? 1.08 : 0.96);
          vLights.movingSpec.position.x = Math.sin(t) * 3.0;
        }
      });
    }

    /* =========================================================
       SCENE 4: 3D HOUSE & ANIMATED GOLDEN ROUTE LINE
       ========================================================= */
    var journeyEl = document.getElementById('journey-3d-viewport');
    if (journeyEl) {
      journeyEl.classList.add('webgl-active');
      var jScene = new THREE.Scene();
      var jCam = new THREE.PerspectiveCamera(36, 1, 0.1, 40);
      jCam.position.set(2.4, 2.5, 5.4);
      jCam.lookAt(0, 0.2, 0);
      addStudioLights(jScene);

      var worldGroup = new THREE.Group();

      // Base disc
      var mapDisc = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.25, 0.14, 48), emeraldMat);
      mapDisc.position.y = -0.55;
      worldGroup.add(mapDisc);

      // Minimalist Apple-style 3D House
      var houseGroup = new THREE.Group();
      houseGroup.position.set(0.65, -0.1, -0.35);
      var houseBody = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.78, 0.95), ivoryMat);
      var roofGeo = new THREE.ConeGeometry(0.95, 0.62, 4);
      var roof = new THREE.Mesh(roofGeo, goldPolished);
      roof.position.y = 0.68;
      roof.rotation.y = Math.PI / 4;
      var door = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.42, 0.05), goldBrushed);
      door.position.set(0, -0.18, 0.48);
      houseGroup.add(houseBody, roof, door);
      worldGroup.add(houseGroup);

      // Golden Route Curve from booking origin to doorstep
      var routeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-1.35, -0.44, 0.85),
        new THREE.Vector3(-0.65, -0.44, 0.25),
        new THREE.Vector3(-0.05, -0.44, 0.65),
        new THREE.Vector3(0.65, -0.44, 0.22)
      ]);
      var routeMesh = new THREE.Mesh(
        new THREE.TubeGeometry(routeCurve, 48, 0.035, 10, false),
        goldPolished
      );
      worldGroup.add(routeMesh);

      // Moving golden beacon along route
      var beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 20, 20),
        new THREE.MeshBasicMaterial({ color: 0xf0d58b })
      );
      worldGroup.add(beacon);

      jScene.add(worldGroup);

      var currentRouteT = 0;
      views.push({
        el: journeyEl,
        scene: jScene,
        camera: jCam,
        update: function (t) {
          var targetT = Math.min(1, Math.max(0.05, (window.SRG_STATE.journeyStep || 0) / 4));
          currentRouteT += (targetT - currentRouteT) * 0.06;
          var pos = routeCurve.getPointAt(currentRouteT);
          beacon.position.copy(pos);
          beacon.position.y += 0.10 + Math.sin(t * 3) * 0.03;
          worldGroup.rotation.y = Math.sin(t * 0.35) * 0.16 + mx * 0.14;
        }
      });
    }

    /* =========================================================
       SCENE 5: FINAL CTA FLOATING GOLD EMBLEM
       ========================================================= */
    var ctaEl = document.getElementById('cta-3d-viewport');
    if (ctaEl) {
      ctaEl.classList.add('webgl-active');
      var fScene = new THREE.Scene();
      var fCam = new THREE.PerspectiveCamera(36, 1, 0.1, 30);
      fCam.position.set(0, 0, 5.2);
      var fLights = addStudioLights(fScene);

      var ctaGroup = new THREE.Group();
      var ringA = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.14, 24, 72), goldPolished);
      var ringB = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.08, 20, 64), goldBrushed);
      ringB.rotation.set(0.7, 0.5, 0);
      ctaGroup.add(ringA, ringB);
      fScene.add(ctaGroup);

      views.push({
        el: ctaEl,
        scene: fScene,
        camera: fCam,
        update: function (t) {
          ctaGroup.rotation.y = t * 0.45;
          ctaGroup.rotation.x = Math.sin(t * 0.6) * 0.25;
          ringB.rotation.z = -t * 0.55;
          fLights.movingSpec.position.x = Math.cos(t * 1.2) * 3.0;
        }
      });
    }

    function resizeCanvas() {
      var w = window.innerWidth;
      var h = window.innerHeight;
      if (canvas.width !== w || canvas.height !== h) {
        renderer.setSize(w, h, false);
      }
    }
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas, { passive: true });

    var clock = new THREE.Clock();
    function renderLoop() {
      requestAnimationFrame(renderLoop);
      var t = clock.getElapsedTime();
      var viewW = window.innerWidth;
      var viewH = window.innerHeight;

      renderer.setScissorTest(false);
      renderer.clear();
      renderer.setScissorTest(true);

      for (var i = 0; i < views.length; i++) {
        var view = views[i];
        var rect = view.el.getBoundingClientRect();
        if (rect.bottom < 0 || rect.top > viewH || rect.width <= 0 || rect.height <= 0) {
          continue;
        }

        var width = rect.width;
        var height = rect.height;
        var left = rect.left;
        var bottom = viewH - rect.bottom;

        view.camera.aspect = width / height;
        view.camera.updateProjectionMatrix();

        renderer.setViewport(left, bottom, width, height);
        renderer.setScissor(left, bottom, width, height);

        view.update(t);
        renderer.render(view.scene, view.camera);
      }
    }
    renderLoop();
  }

  if (document.readyState === 'complete') {
    initThreeEngine();
  } else {
    window.addEventListener('load', initThreeEngine);
  }
})();
