(function () {
  'use strict';

  var prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  window.SRG_STATE = window.SRG_STATE || {
    heroProgress: 0,
    chainProgress: 0,
    valuationStage: 0,
    journeyStep: 0
  };

  /* =========================================================
     1. ADAPTIVE HEADER & ACTIVE SECTION TRACKING
     ========================================================= */
  var header = document.querySelector('.site-header');
  var heroSection = document.getElementById('home');
  var heroThreshold = 240;

  function measureHeaderThreshold() {
    heroThreshold = heroSection ? Math.max(120, heroSection.offsetHeight - 100) : 240;
  }

  function updateHeaderTone() {
    if (!header) return;
    header.classList.toggle('is-light', window.scrollY > heroThreshold);
  }

  measureHeaderThreshold();
  updateHeaderTone();
  window.addEventListener('scroll', updateHeaderTone, { passive: true });
  window.addEventListener('resize', function () {
    measureHeaderThreshold();
    updateHeaderTone();
  }, { passive: true });

  var navLinks = document.querySelectorAll('.nav-links a[href^="#"], .drawer-links a[href^="#"]');
  var trackedSections = [];
  navLinks.forEach(function (link) {
    var sec = document.querySelector(link.getAttribute('href'));
    if (sec && trackedSections.indexOf(sec) === -1) trackedSections.push(sec);
  });

  if (trackedSections.length && 'IntersectionObserver' in window) {
    var navObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          var id = '#' + entry.target.id;
          navLinks.forEach(function (a) {
            a.classList.toggle('active', a.getAttribute('href') === id);
          });
        }
      });
    }, { rootMargin: '-35% 0px -55% 0px' });

    trackedSections.forEach(function (sec) {
      navObs.observe(sec);
    });
  }

  /* =========================================================
     2. MOBILE DRAWER NAVIGATION
     ========================================================= */
  var drawer = document.getElementById('mobile-drawer');
  var openBtn = document.getElementById('menu-toggle');
  var closeBtn = document.getElementById('drawer-close');

  function openDrawer() {
    if (!drawer) return;
    drawer.classList.add('is-open');
    drawer.setAttribute('aria-hidden', 'false');
    if (openBtn) openBtn.setAttribute('aria-expanded', 'true');
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
  }

  function closeDrawer() {
    if (!drawer) return;
    drawer.classList.remove('is-open');
    drawer.setAttribute('aria-hidden', 'true');
    if (openBtn) openBtn.setAttribute('aria-expanded', 'false');
    document.documentElement.style.overflow = '';
    document.body.style.overflow = '';
  }

  if (openBtn && drawer) openBtn.addEventListener('click', openDrawer);
  if (closeBtn) closeBtn.addEventListener('click', closeDrawer);
  if (drawer) {
    drawer.addEventListener('click', function (e) {
      if (e.target === drawer) closeDrawer();
    });
    drawer.querySelectorAll('a').forEach(function (link) {
      link.addEventListener('click', closeDrawer);
    });
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && drawer && drawer.classList.contains('is-open')) {
      closeDrawer();
      if (openBtn) openBtn.focus();
    }
  });

  /* =========================================================
     3. INTERACTIVE 4-STAGE VALUATION CONSOLE (ILLUSTRATIVE)
     ========================================================= */
  var stageData = [
    {
      title: '01 — Weight Assessment',
      badge: 'Stage 1 of 4 · Illustrative',
      desc: 'Your gold or silver jewellery is weighed clearly in front of you so you understand how gross and net weight are considered.',
      fill: '25%'
    },
    {
      title: '02 — Purity Assessment',
      badge: 'Stage 2 of 4 · Illustrative',
      desc: 'Our representative evaluates your gold or silver purity and explains the assessment method and result in simple language.',
      fill: '50%'
    },
    {
      title: '03 — Applicable Market Rate',
      badge: 'Stage 3 of 4 · Illustrative',
      desc: 'Market rates fluctuate daily. We explain the applicable buying rate used at the time of your doorstep valuation.',
      fill: '75%'
    },
    {
      title: '04 — Deduction Clarity',
      badge: 'Stage 4 of 4 · Illustrative',
      desc: 'Every applicable deduction—such as stones, impurities or solder—is clearly explained before you decide whether to proceed.',
      fill: '100%'
    }
  ];

  var stageTabs = document.querySelectorAll('.stage-tab');
  var readoutTitle = document.getElementById('readout-title');
  var readoutBadge = document.getElementById('readout-badge');
  var readoutDesc = document.getElementById('readout-desc');
  var meterFill = document.getElementById('meter-fill');

  function setValuationStage(index) {
    var data = stageData[index];
    if (!data) return;
    window.SRG_STATE.valuationStage = index;

    stageTabs.forEach(function (btn, idx) {
      var active = idx === index;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });

    if (readoutTitle) readoutTitle.textContent = data.title;
    if (readoutBadge) readoutBadge.textContent = data.badge;
    if (readoutDesc) readoutDesc.textContent = data.desc;
    if (meterFill) meterFill.style.width = data.fill;
  }

  stageTabs.forEach(function (btn, idx) {
    btn.addEventListener('click', function () {
      setValuationStage(idx);
    });
  });

  /* =========================================================
     4. INTERACTIVE 5-STEP DOORSTEP JOURNEY
     ========================================================= */
  var journeySteps = document.querySelectorAll('.journey-step');
  var hudStep = document.getElementById('journey-hud-step');
  var hudDesc = document.getElementById('journey-hud-desc');
  var routeFill = document.getElementById('journey-route-fill');

  var journeyCopy = [
    { step: 'Step 01 · Booking', desc: 'Call or WhatsApp with your location and items.', fill: '20%' },
    { step: 'Step 02 · Doorstep Visit', desc: 'Representative visits after confirming appointment.', fill: '40%' },
    { step: 'Step 03 · Evaluation', desc: 'Review weight, purity and applicable rate.', fill: '60%' },
    { step: 'Step 04 · Offer Review', desc: 'Understand the valuation and decide freely.', fill: '80%' },
    { step: 'Step 05 · Documentation', desc: 'Agreed payment process & transaction record.', fill: '100%' }
  ];

  function setJourneyStep(index) {
    window.SRG_STATE.journeyStep = index;
    journeySteps.forEach(function (el, idx) {
      el.classList.toggle('is-active', idx === index);
    });
    if (journeyCopy[index]) {
      if (hudStep) hudStep.textContent = journeyCopy[index].step;
      if (hudDesc) hudDesc.textContent = journeyCopy[index].desc;
      if (routeFill) routeFill.style.width = journeyCopy[index].fill;
    }
  }

  journeySteps.forEach(function (stepEl, idx) {
    stepEl.addEventListener('click', function () {
      setJourneyStep(idx);
    });
  });

  /* =========================================================
     5. FAQ ACCORDION (SMOOTH ACCESSIBLE TOGGLE)
     ========================================================= */
  var faqButtons = document.querySelectorAll('.faq-trigger');
  faqButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var item = btn.closest('.faq-item');
      if (!item) return;
      var willOpen = !item.classList.contains('is-open');
      item.classList.toggle('is-open', willOpen);
      btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    });
  });

  /* =========================================================
     6. WHATSAPP APPOINTMENT REQUEST BUILDER
     ========================================================= */
  var bookingForm = document.getElementById('booking-form');
  if (bookingForm) {
    var statusEl = document.getElementById('form-status');
    var copyBtn = document.getElementById('copy-message-btn');

    function buildMessage() {
      var name = (bookingForm.elements['name'].value || '').trim();
      var phone = (bookingForm.elements['phone'].value || '').trim();
      var location = (bookingForm.elements['location'].value || '').trim();
      var metal = (bookingForm.elements['metal'].value || '').trim();
      var condition = (bookingForm.elements['condition'].value || '').trim();
      var slot = (bookingForm.elements['slot'].value || '').trim();
      var notes = (bookingForm.elements['notes'].value || '').trim();

      var phoneDigits = phone.replace(/\D/g, '');
      var validPhone = phoneDigits.length >= 10;
      var errorMsg = '';
      if (!name || !phone || !location) {
        errorMsg = 'Please enter your name, mobile number, and town/locality in Tiruppur.';
      } else if (!validPhone) {
        errorMsg = 'Please enter a valid 10-digit mobile number.';
      }

      return {
        valid: Boolean(name && validPhone && location),
        error: errorMsg,
        text: [
          'Hi Smart Rate Gold,',
          'I would like to request a doorstep valuation appointment.',
          'Name: ' + name,
          'Phone: ' + phone,
          'Town / Locality (Tiruppur): ' + location,
          'Items to Assess: ' + metal + ' (' + condition + ')',
          slot ? 'Preferred Time: ' + slot : '',
          notes ? 'Notes: ' + notes : ''
        ].filter(Boolean).join('\n')
      };
    }

    function showStatus(msg, isError) {
      if (!statusEl) return;
      statusEl.textContent = msg;
      statusEl.className = 'form-status is-visible ' + (isError ? 'is-error' : 'is-success');
    }

    bookingForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var result = buildMessage();
      if (!result.valid) {
        showStatus(result.error, true);
        return;
      }
      var waUrl = 'https://wa.me/918056545500?text=' + encodeURIComponent(result.text);
      showStatus('Appointment summary prepared! Opening WhatsApp to send your request.', false);
      window.open(waUrl, '_blank', 'noopener,noreferrer');
    });

    if (copyBtn) {
      copyBtn.addEventListener('click', function () {
        var result = buildMessage();
        if (!result.valid) {
          showStatus(result.error || 'Please fill in your name, mobile number, and town/locality first.', true);
          return;
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(result.text).then(function () {
            showStatus('Request message copied! You can paste it directly into WhatsApp (+91 80565 45500).', false);
          }).catch(function () {
            showStatus('Please use "Send via WhatsApp" or call +91 80565 45500 directly.', false);
          });
        } else {
          showStatus('Please use "Send via WhatsApp" or call +91 80565 45500 directly.', false);
        }
      });
    }
  }

  /* =========================================================
     7. GSAP + SCROLLTRIGGER CINEMATIC MOTION (WITH FALLBACK)
     ========================================================= */
  function initMotion() {
    if (prefersReduced) return;

    if (typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined') {
      var gsap = window.gsap;
      gsap.registerPlugin(window.ScrollTrigger);

      // Opening Hero Typography Stagger
      gsap.from('.hero-stagger', {
        y: 26,
        opacity: 0,
        duration: 0.9,
        stagger: 0.1,
        ease: 'power3.out',
        clearProps: 'transform,opacity'
      });

      // Scroll-driven Hero Photo Zoom & Golden Light Sweep
      if (heroSection) {
        gsap.to('.hero-light-sweep', {
          x: '110%',
          ease: 'none',
          scrollTrigger: {
            trigger: heroSection,
            start: 'top top',
            end: 'bottom top',
            scrub: 0.8,
            onUpdate: function (self) {
              window.SRG_STATE.heroProgress = self.progress;
            }
          }
        });

        gsap.to('.hero-photo', {
          scale: 1.12,
          ease: 'none',
          scrollTrigger: {
            trigger: heroSection,
            start: 'top top',
            end: 'bottom top',
            scrub: 0.8
          }
        });
      }

      // Desktop 3D subtle tilt on Hero Showcase Frame
      var heroFrame = document.querySelector('.hero-3d-wrap');
      if (heroFrame && window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
        heroFrame.addEventListener('pointermove', function (e) {
          var r = heroFrame.getBoundingClientRect();
          var rx = -(((e.clientY - r.top) / r.height) - 0.5) * 6;
          var ry = (((e.clientX - r.left) / r.width) - 0.5) * 6;
          heroFrame.style.transform = 'perspective(1000px) rotateX(' + rx.toFixed(2) + 'deg) rotateY(' + ry.toFixed(2) + 'deg)';
        });
        heroFrame.addEventListener('pointerleave', function () {
          heroFrame.style.transform = '';
        });
      }

      // Section 2: Story Cards Entrance
      var valueSec = document.getElementById('value-story');
      if (valueSec) {
        gsap.from('.story-card', {
          y: 26,
          opacity: 0,
          duration: 0.75,
          stagger: 0.14,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: '.story-stack',
            start: 'top 80%',
            once: true
          }
        });
      }

      // Section 4: Auto-advance Doorstep Journey Route on Scroll
      var journeySec = document.getElementById('how-it-works');
      if (journeySec) {
        window.ScrollTrigger.create({
          trigger: '.steps-list',
          start: 'top 72%',
          end: 'bottom 48%',
          onUpdate: function (self) {
            var idx = Math.min(4, Math.floor(self.progress * 5));
            setJourneyStep(idx);
          }
        });
      }

      // Smooth Section Reveal for .reveal-item
      gsap.utils.toArray('.reveal-item').forEach(function (el) {
        gsap.from(el, {
          y: 24,
          opacity: 0,
          duration: 0.7,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: el,
            start: 'top 95%',
            once: true
          }
        });
      });

      window.ScrollTrigger.refresh();
      document.querySelectorAll('img[loading="lazy"]').forEach(function (img) {
        if (!img.complete) {
          img.addEventListener('load', function () {
            window.ScrollTrigger.refresh();
          }, { once: true });
        }
      });
    } else if ('IntersectionObserver' in window) {
      document.documentElement.classList.add('js-ready');
      var revObs = new IntersectionObserver(function (entries, obs) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            obs.unobserve(entry.target);
          }
        });
      }, { threshold: 0.08 });

      document.querySelectorAll('.reveal-item').forEach(function (el) {
        revObs.observe(el);
      });
    }
  }

  if (document.readyState === 'complete') {
    initMotion();
  } else {
    window.addEventListener('load', initMotion);
  }
})();
