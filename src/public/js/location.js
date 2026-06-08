// Calendar de disponibilitate + estimare pret pe pagina de detaliu locatie.
(function () {
  var unavailable = window.UNAVAILABLE || [];
  var unavailableSet = new Set(unavailable);

  // ---- FullCalendar ----
  var el = document.getElementById('calendar');
  if (el && window.FullCalendar) {
    var events = unavailable.map(function (d) {
      return { start: d, allDay: true, display: 'background', color: '#fca5a5' };
    });
    var calendar = new FullCalendar.Calendar(el, {
      initialView: 'dayGridMonth',
      locale: 'ro',
      height: 'auto',
      firstDay: 1,
      headerToolbar: { left: 'prev,next', center: 'title', right: 'today' },
      events: events,
      dayCellClassNames: function (arg) {
        var iso = arg.date.toISOString().slice(0, 10);
        return unavailableSet.has(iso) ? ['fc-unavailable'] : [];
      },
    });
    calendar.render();
  }

  // ---- Estimare pret ----
  var form = document.getElementById('bookForm');
  if (!form) return;
  var base = parseFloat(form.dataset.base) || 0;
  var weekend = parseFloat(form.dataset.weekend) || 0;
  var startInput = document.getElementById('start_date');
  var endInput = document.getElementById('end_date');
  var priceEst = document.getElementById('priceEst');

  var today = new Date().toISOString().slice(0, 10);
  startInput.min = today;
  endInput.min = today;

  function datesBetween(a, b) {
    var out = [];
    var s = new Date(a + 'T12:00:00');
    var e = new Date(b + 'T12:00:00');
    for (var d = new Date(s); d <= e; d.setDate(d.getDate() + 1)) {
      out.push(d.toISOString().slice(0, 10));
    }
    return out;
  }

  function recompute() {
    if (!startInput.value || !endInput.value) { priceEst.textContent = '—'; return; }
    if (endInput.value < startInput.value) { priceEst.textContent = 'Interval invalid'; return; }
    var days = datesBetween(startInput.value, endInput.value);
    var conflict = days.some(function (d) { return unavailableSet.has(d); });
    if (conflict) { priceEst.textContent = 'Indisponibil'; priceEst.style.color = '#dc2626'; return; }
    priceEst.style.color = '';
    var total = 0;
    days.forEach(function (d) {
      var dow = new Date(d + 'T12:00:00').getDay();
      total += (dow === 0 || dow === 6) ? weekend : base;
    });
    priceEst.textContent = total.toFixed(2) + ' RON (' + days.length + ' zile)';
  }

  startInput.addEventListener('change', function () {
    if (endInput.value < startInput.value) endInput.value = startInput.value;
    endInput.min = startInput.value;
    recompute();
  });
  endInput.addEventListener('change', recompute);

  form.addEventListener('submit', function (e) {
    var days = datesBetween(startInput.value, endInput.value);
    if (days.some(function (d) { return unavailableSet.has(d); })) {
      e.preventDefault();
      alert('Intervalul selectat conține zile indisponibile. Te rugăm alege alte date.');
    }
  });
})();
