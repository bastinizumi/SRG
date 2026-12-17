(function () {
  'use strict';

  var AUTO_REFRESH_MS = 5 * 60 * 1000;
  var WEIGHT_LABELS = [
    { label: '1 Gram', grams: 1 },
    { label: '2 Grams', grams: 2 },
    { label: '4 Grams', grams: 4 },
    { label: '8 Grams (1 Sovereign)', grams: 8 },
    { label: '10 Grams', grams: 10 },
    { label: '100 Grams', grams: 100 }
  ];

  var inrFormatter = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  });

  function formatINR(value) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
      return '₹ —';
    }
    return inrFormatter.format(Math.round(value));
  }

  function formatIstDate(dateObj) {
    try {
      return new Intl.DateTimeFormat('en-IN', {
        timeZone: 'Asia/Kolkata',
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      }).format(dateObj);
    } catch (e) {
      return dateObj.toDateString();
    }
  }

  function formatIstTimestamp(isoString) {
    if (!isoString) return '—';
    var d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return '—';
    try {
      return new Intl.DateTimeFormat('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      }).format(d) + ' IST';
    } catch (e) {
      return d.toLocaleString();
    }
  }

  function getApiUrl(forceRefresh) {
    var metaEl = document.querySelector('meta[name="srg-api-url"]');
    var configured = window.SRG_GOLD_API_URL || (metaEl ? metaEl.getAttribute('content') : '') || '';
    var base = configured.trim().replace(/\/+$/, '');
    var endpoint = base ? base + '/api/gold-rate' : '/api/gold-rate';
    return forceRefresh ? endpoint + '?refresh=1' : endpoint;
  }

  var sectionEl = document.getElementById('gold-rates');
  if (!sectionEl) return;

  var dateEl = document.getElementById('gold-rate-date');
  var badgeEl = document.getElementById('gold-rate-badge');
  var badgeTextEl = document.getElementById('gold-rate-badge-text');
  var refreshBtn = document.getElementById('gold-rate-refresh');
  var card22El = document.getElementById('rate-22k-gram');
  var card24El = document.getElementById('rate-24k-gram');
  var card18El = document.getElementById('rate-18k-gram');
  var tbodyEl = document.getElementById('gold-rate-tbody');
  var providerEl = document.getElementById('gold-rate-provider');
  var updatedEl = document.getElementById('gold-rate-updated');
  var noticeEl = document.getElementById('gold-rate-notice');
  var noticeTextEl = document.getElementById('gold-rate-notice-text');

  if (dateEl) {
    dateEl.textContent = formatIstDate(new Date());
  }

  function setStatusBadge(state, label) {
    if (!badgeEl || !badgeTextEl) return;
    badgeEl.className = 'rate-status-pill is-' + state;
    badgeTextEl.textContent = label;
  }

  function renderRows(rows, animateFlash) {
    if (!tbodyEl) return;
    var list = Array.isArray(rows) && rows.length ? rows : WEIGHT_LABELS.map(function (w) {
      return { label: w.label, grams: w.grams, k22: null, k24: null, k18: null };
    });

    tbodyEl.innerHTML = '';
    list.forEach(function (row) {
      var tr = document.createElement('tr');
      if (row.grams === 8) tr.className = 'is-sovereign';

      var tdWeight = document.createElement('td');
      tdWeight.className = 'col-weight';
      tdWeight.textContent = row.label;

      var td22 = document.createElement('td');
      td22.className = 'col-22k';
      td22.setAttribute('data-karat', '22K (916)');
      td22.textContent = formatINR(row.k22);

      var td24 = document.createElement('td');
      td24.className = 'col-24k';
      td24.setAttribute('data-karat', '24K (99.9%)');
      td24.textContent = formatINR(row.k24);

      var td18 = document.createElement('td');
      td18.className = 'col-18k';
      td18.setAttribute('data-karat', '18K (75%)');
      td18.textContent = formatINR(row.k18);

      tr.appendChild(tdWeight);
      tr.appendChild(td22);
      tr.appendChild(td24);
      tr.appendChild(td18);
      tbodyEl.appendChild(tr);
    });

    if (animateFlash) {
      tbodyEl.classList.remove('rate-flash');
      void tbodyEl.offsetWidth;
      tbodyEl.classList.add('rate-flash');
    }
  }

  function showNotice(message, show) {
    if (!noticeEl || !noticeTextEl) return;
    noticeTextEl.textContent = message || '';
    noticeEl.hidden = !show;
  }

  function clearValuesToPlaceholder() {
    if (card22El) card22El.textContent = '₹ —';
    if (card24El) card24El.textContent = '₹ —';
    if (card18El) card18El.textContent = '₹ —';
    renderRows(null, false);
  }

  var isFetching = false;

  async function loadGoldRates(forceRefresh) {
    if (isFetching) return;

    if (window.location.protocol === 'file:') {
      setStatusBadge('offline', 'SERVER REQUIRED');
      clearValuesToPlaceholder();
      if (providerEl) providerEl.textContent = 'Node.js API proxy (/api/gold-rate)';
      if (updatedEl) updatedEl.textContent = '—';
      showNotice('Start the Node.js server (npm start) to load live rates via /api/gold-rate, or call +91 80565 45500 for today\'s rate.', true);
      return;
    }

    isFetching = true;
    if (refreshBtn) {
      refreshBtn.disabled = true;
      refreshBtn.classList.add('is-loading');
    }
    setStatusBadge('loading', 'UPDATING...');

    try {
      var res = await fetch(getApiUrl(Boolean(forceRefresh)), {
        method: 'GET',
        headers: { Accept: 'application/json' },
        cache: 'no-store'
      });

      var contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error('Live rate API server is not active on this host.');
      }

      var data = await res.json();
      if (!res.ok || !data || !data.ok) {
        var errMsg = (data && data.error) || 'Unable to fetch live gold rates right now.';
        throw new Error(errMsg);
      }

      if (card22El) card22El.textContent = formatINR(data.ratesPerGram && data.ratesPerGram.k22);
      if (card24El) card24El.textContent = formatINR(data.ratesPerGram && data.ratesPerGram.k24);
      if (card18El) card18El.textContent = formatINR(data.ratesPerGram && data.ratesPerGram.k18);

      var computedRows = Array.isArray(data.rows) && data.rows.length
        ? data.rows
        : WEIGHT_LABELS.map(function (w) {
            return {
              label: w.label,
              grams: w.grams,
              k22: data.ratesPerGram.k22 * w.grams,
              k24: data.ratesPerGram.k24 * w.grams,
              k18: data.ratesPerGram.k18 * w.grams
            };
          });

      renderRows(computedRows, true);

      if (providerEl) {
        var purityLabel = data.puritySource === 'provider-purity'
          ? ' (provider 24K/22K/18K)'
          : ' (22K & 18K calculated from 24K)';
        providerEl.textContent = (data.provider || 'Configured API') + purityLabel;
      }

      if (updatedEl) {
        updatedEl.textContent = formatIstTimestamp(data.fetchedAt || data.providerUpdatedAt);
      }

      if (data.isLive) {
        setStatusBadge('live', 'LIVE');
        showNotice('', false);
      } else {
        setStatusBadge('stale', 'CACHED (STALE)');
        showNotice(data.warning || 'Showing previously fetched rate while live refresh recovers.', true);
      }
    } catch (err) {
      setStatusBadge('offline', 'RATE UNAVAILABLE');
      clearValuesToPlaceholder();
      if (providerEl) providerEl.textContent = 'Unavailable';
      if (updatedEl) updatedEl.textContent = '—';
      showNotice(
        (err && err.message ? err.message + ' ' : '') +
        'Call +91 80565 45500 or WhatsApp us for today\'s applicable buying rate in Tiruppur.',
        true
      );
    } finally {
      isFetching = false;
      if (refreshBtn) {
        refreshBtn.disabled = false;
        refreshBtn.classList.remove('is-loading');
      }
    }
  }

  if (refreshBtn) {
    refreshBtn.addEventListener('click', function () {
      loadGoldRates(true);
    });
  }

  loadGoldRates(false);
  setInterval(function () {
    loadGoldRates(false);
  }, AUTO_REFRESH_MS);
})();
