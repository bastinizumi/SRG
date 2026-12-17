(function () {
  'use strict';

  var prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  window.SRG_STATE = window.SRG_STATE || {
    heroProgress: 0,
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
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.25 : 2));
    renderer.setScissorTest(true);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;

    var mx = 0;
    var my = 0;
    window.addEventListener('pointermove', function (e) {
      mx = (e.clientX / window.innerWidth - 0.5) * 2;
      my = (e.clientY / window.innerHeight - 0.5) * 2;
    }, { passive: true });

    var views = [];

    /* =========================================================
       1. HERO AMBIENT 3D GOLDEN DUST PARTICLES (OVER REAL PHOTO)
       ========================================================= */
    var heroEl = document.getElementById('hero-3d-viewport');
    if (heroEl) {
      var hScene = new THREE.Scene();
      var hCam = new THREE.PerspectiveCamera(42, 1, 0.1, 40);
      hCam.position.z = 6;

      var pCount = isMobile ? 45 : 95;
      var pPos = new Float32Array(pCount * 3);
      for (var i = 0; i < pCount; i++) {
        pPos[i * 3] = (Math.random() - 0.5) * 7.2;
        pPos[i * 3 + 1] = (Math.random() - 0.5) * 4.8;
        pPos[i * 3 + 2] = (Math.random() - 0.5) * 3.0;
      }
      var pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));

      var hParticles = new THREE.Points(pGeo, new THREE.PointsMaterial({
        color: 0xf7d560,
        size: 0.055,
        transparent: true,
        opacity: 0.80,
        blending: THREE.AdditiveBlending
      }));
      hScene.add(hParticles);

      views.push({
        el: heroEl,
        scene: hScene,
        camera: hCam,
        update: function (t) {
          var scrollP = window.SRG_STATE.heroProgress || 0;
          hParticles.rotation.y = t * 0.045 + mx * 0.09;
          hParticles.rotation.x = my * 0.05;
          hParticles.position.y = scrollP * 0.7;
        }
      });
    }

    /* =========================================================
       2. FINAL CTA FLOATING TWIN GOLD RINGS (USER FAVORITE)
       ========================================================= */
    var ctaEl = document.getElementById('cta-3d-viewport');
    if (ctaEl) {
      ctaEl.classList.add('webgl-active');
      var fScene = new THREE.Scene();
      var fCam = new THREE.PerspectiveCamera(36, 1, 0.1, 30);
      fCam.position.set(0, 0, 5.2);

      fScene.add(new THREE.HemisphereLight(0xfff6dc, 0x04184f, 1.38));
      var key = new THREE.DirectionalLight(0xffe9a6, 2.8);
      key.position.set(4, 6, 5);
      fScene.add(key);
      var fill = new THREE.DirectionalLight(0xd2e1ff, 1.35);
      fill.position.set(-5, 2, 4);
      fScene.add(fill);
      var movingSpec = new THREE.PointLight(0xfff0be, 3.2, 16);
      movingSpec.position.set(2.5, 2.2, 3.5);
      fScene.add(movingSpec);

      var goldPolished = new THREE.MeshStandardMaterial({
        color: 0xf2c249,
        metalness: 0.96,
        roughness: 0.14
      });

      var goldBrushed = new THREE.MeshStandardMaterial({
        color: 0xd9a226,
        metalness: 0.90,
        roughness: 0.28
      });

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
          ctaGroup.rotation.y = t * 0.45 + mx * 0.18;
          ctaGroup.rotation.x = Math.sin(t * 0.6) * 0.25 + my * 0.12;
          ringB.rotation.z = -t * 0.55;
          movingSpec.position.x = Math.cos(t * 1.2) * 3.0;
        }
      });
    }

    var lastW = 0;
    var lastH = 0;
    function resizeCanvas() {
      var w = window.innerWidth;
      var h = window.innerHeight;
      if (lastW !== w || lastH !== h) {
        lastW = w;
        lastH = h;
        var mobile = w < 640;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.25 : 2));
        renderer.setSize(w, h, false);
      }
    }
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas, { passive: true });

    var clock = new THREE.Clock();
    var rafId = null;
    var visibleCount = 'IntersectionObserver' in window ? 0 : views.length;

    function shouldRender() {
      return !document.hidden && visibleCount > 0;
    }

    function clearCanvas() {
      renderer.setScissorTest(false);
      renderer.clear();
      renderer.setScissorTest(true);
    }

    function startLoop() {
      if (rafId === null && shouldRender()) {
        clock.getDelta();
        rafId = requestAnimationFrame(renderLoop);
      }
    }

    function stopLoop() {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    if ('IntersectionObserver' in window) {
      var visibleSet = new Set();
      var viewObserver = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              visibleSet.add(entry.target);
            } else {
              visibleSet.delete(entry.target);
            }
          });
          visibleCount = visibleSet.size;
          if (shouldRender()) {
            startLoop();
          } else {
            stopLoop();
            clearCanvas();
          }
        },
        { rootMargin: '120px 0px' }
      );
      views.forEach(function (v) {
        viewObserver.observe(v.el);
      });
    }

    document.addEventListener('visibilitychange', function () {
      if (shouldRender()) {
        startLoop();
      } else {
        stopLoop();
      }
    });

    function renderLoop() {
      rafId = null;
      if (!shouldRender()) return;

      var t = clock.getElapsedTime();
      var viewH = window.innerHeight;
      var renderedAny = false;

      clearCanvas();

      for (var i = 0; i < views.length; i++) {
        var view = views[i];
        var rect = view.el.getBoundingClientRect();
        if (rect.bottom < 0 || rect.top > viewH || rect.width <= 0 || rect.height <= 0) {
          continue;
        }

        renderedAny = true;
        var width = rect.width;
        var height = rect.height;
        var left = rect.left;
        var bottom = viewH - rect.bottom;
        var aspect = width / height;

        if (Math.abs(view.camera.aspect - aspect) > 0.001) {
          view.camera.aspect = aspect;
          view.camera.updateProjectionMatrix();
        }

        renderer.setViewport(left, bottom, width, height);
        renderer.setScissor(left, bottom, width, height);

        view.update(t);
        renderer.render(view.scene, view.camera);
      }

      if (shouldRender() && (renderedAny || visibleCount > 0)) {
        rafId = requestAnimationFrame(renderLoop);
      }
    }
    startLoop();
  }

  if (document.readyState === 'complete') {
    initThreeEngine();
  } else {
    window.addEventListener('load', initThreeEngine);
  }
})();
