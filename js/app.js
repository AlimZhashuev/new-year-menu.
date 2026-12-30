/* Новогоднее меню на даче — интерактив */
(function () {
  'use strict';

  var D = window.NY_DATA;
  var $ = function (sel, ctx) { return (ctx || document).querySelector(sel); };
  var $$ = function (sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); };

  /* ── Утилиты ─────────────────────────────────────────────── */
  function fmt(n) {
    return Math.round(n).toLocaleString('ru-RU');
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function icon(id, cls) {
    return '<svg' + (cls ? ' class="' + cls + '"' : '') + ' viewBox="0 0 24 24" aria-hidden="true"><use href="#' + id + '"></use></svg>';
  }
  function plural(n, forms) {
    var n10 = n % 10, n100 = n % 100;
    if (n10 === 1 && n100 !== 11) return forms[0];
    if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return forms[1];
    return forms[2];
  }
  function parseDate(str) {
    var p = str.split('.').map(Number);
    return new Date(p[2], p[1] - 1, p[0]);
  }
  function weekday(str) {
    return parseDate(str).toLocaleDateString('ru-RU', { weekday: 'long' });
  }
  function longDate(str) {
    return parseDate(str).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
  }
  function debounce(fn, ms) {
    var t;
    return function () {
      var args = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, args); }, ms);
    };
  }
  var PEOPLE_FORMS = ['человек', 'человека', 'человек'];
  var MEALS = [
    { key: 'breakfast', label: 'Завтрак', icon: 'ui-sunrise' },
    { key: 'lunch', label: 'Обед', icon: 'ui-sun' },
    { key: 'dinner', label: 'Ужин', icon: 'ui-moon', wide: true }
  ];

  var state = {
    day: 1,          /* по умолчанию — 31 декабря, главный день меню */
    cat: 'all',
    personDays: D.PERSON_DAYS   /* 46 чел.-дней: 4 + 13 + 16 + 9 + 4 */
  };

  /* ═══════════════════════════════════════════════════════════
     01 · Меню по дням
     ═══════════════════════════════════════════════════════════ */
  var tabsEl = $('#dayTabs');
  var dayPanelEl = $('#dayPanel');

  function renderDayTabs() {
    tabsEl.innerHTML = D.DAYS.map(function (d, i) {
      var active = i === state.day;
      return '<button class="day-tab' + (active ? ' is-active' : '') + '" type="button" role="tab"' +
        ' id="tab-' + d.id + '" aria-selected="' + active + '" aria-controls="dayPanel"' +
        ' tabindex="' + (active ? 0 : -1) + '" data-day="' + i + '">' +
        '<span class="day-tab__date">' + esc(d.short) + '</span>' +
        '<span class="day-tab__meta">' + icon('ui-users') + d.people + ' чел.</span>' +
        '<span class="day-tab__kcal">' + fmt(d.kcal) + ' ккал</span>' +
        '</button>';
    }).join('');
  }

  function dishCard(item) {
    var d = D.DISHES[item.id];
    if (!d) {
      /* блюдо появилось в таблице, но его ещё нет в каталоге сайта — показываем без рецепта */
      if (!item.name) return '';
      d = { name: item.name, cat: 'mains', art: 'ill-separate', sub: '', ready: true };
    }
    var cat = D.CATEGORIES[d.cat] || { label: '', tone: 'cream' };
    var hasRecipe = Array.isArray(d.steps);
    var qtyBits = [];
    if (item.total) qtyBits.push('<b>' + esc(item.total) + '</b>');
    if (item.per) qtyBits.push('<span>' + esc(item.per) + '</span>');
    var qty = qtyBits.length ? '<span class="dish-card__qty">' + qtyBits.join('') + '</span>' : '';
    var foot = hasRecipe
      ? '<span class="dish-card__more">Рецепт ' + icon('ui-arrow') + '</span>'
      : '<span class="dish-card__stub">' + esc(d.sub || '') + '</span>';
    var inner =
      '<span class="dish-card__art tone-' + cat.tone + '"><svg viewBox="0 0 240 200" aria-hidden="true"><use href="#' + d.art + '"></use></svg></span>' +
      '<span class="dish-card__body">' +
        '<span class="dish-card__name">' + esc(d.name) + '</span>' +
        qty + foot +
      '</span>';
    if (hasRecipe) {
      return '<button class="dish-card" type="button" data-dish="' + item.id + '" aria-label="' + esc(d.name) + ' — открыть рецепт">' + inner + '</button>';
    }
    return '<div class="dish-card dish-card--static">' + inner + '</div>';
  }

  function mealColumn(meal, items, day) {
    var listHtml = items.map(dishCard).join('');
    var att = day && day.attendance ? day.attendance[meal.key] : null;
    var countText = '';
    if (items.length) {
      countText = items.length + ' ' + plural(items.length, ['блюдо', 'блюда', 'блюд']);
      if (att) countText += ' · ' + att + ' чел.';
    }
    return '<section class="meal' + (meal.wide ? ' meal--wide' : '') + '" aria-label="' + meal.label + '">' +
      '<h4 class="meal__head">' +
        '<span class="meal__icon">' + icon(meal.icon) + '</span>' + meal.label +
        (countText ? '<span class="meal__count">' + countText + '</span>' : '') +
      '</h4>' +
      '<div class="meal__list">' +
        (items.length ? listHtml : '<div class="meal-empty">' + icon('ui-snow') + 'Приём пищи не запланирован</div>') +
      '</div>' +
    '</section>';
  }

  function renderDayPanel() {
    var d = D.DAYS[state.day];
    var diff = d.kcal - D.REF_KCAL;
    var diffText = diff > 0
      ? 'на <b>' + fmt(diff) + ' ккал</b> выше среднего ' + fmt(D.REF_KCAL)
      : 'на <b>' + fmt(-diff) + ' ккал</b> ниже среднего ' + fmt(D.REF_KCAL);
    dayPanelEl.innerHTML =
      '<div class="day-anim">' +
        '<div class="day-head">' +
          '<div>' +
            '<h3 class="day-head__title">' + longDate(d.date) + ' <span>' + weekday(d.date) + '</span></h3>' +
            '<p class="day-head__sub">Калорийность дня — <b>' + fmt(d.kcal) + ' ккал/чел.</b>: ' + diffText + '.</p>' +
          '</div>' +
          '<div class="day-head__chips">' +
            '<span class="pill pill--people">' + icon('ui-users') + d.people + ' ' + plural(d.people, PEOPLE_FORMS) + '</span>' +
            '<span class="pill pill--kcal">' + icon('ui-fire') + fmt(d.kcal) + ' ккал/чел.</span>' +
          '</div>' +
        '</div>' +
        '<div class="meals">' +
          MEALS.map(function (m) { return mealColumn(m, d.meals[m.key] || [], d); }).join('') +
        '</div>' +
      '</div>';
    dayPanelEl.setAttribute('aria-labelledby', 'tab-' + d.id);
  }

  function selectDay(i, focus) {
    if (i < 0 || i >= D.DAYS.length) return;
    if (i === state.day && !focus) return;
    state.day = i;
    renderDayTabs();
    renderDayPanel();
    if (focus) {
      var tab = tabsEl.querySelector('[data-day="' + i + '"]');
      if (tab) tab.focus();
    }
  }

  /* ═══════════════════════════════════════════════════════════
     02 · Рецепты
     ═══════════════════════════════════════════════════════════ */
  var filtersEl = $('#recipeFilters');
  var recipeGridEl = $('#recipeGrid');
  var recipeIds = Object.keys(D.DISHES).filter(function (id) { return Array.isArray(D.DISHES[id].steps); });

  function renderFilters() {
    var items = [{ key: 'all', label: 'Все' }].concat(Object.keys(D.CATEGORIES).map(function (k) {
      return { key: k, label: D.CATEGORIES[k].label };
    }));
    filtersEl.innerHTML = items.map(function (it) {
      var count = it.key === 'all'
        ? recipeIds.length
        : recipeIds.filter(function (id) { return D.DISHES[id].cat === it.key; }).length;
      var active = state.cat === it.key;
      return '<button type="button" class="filter' + (active ? ' is-active' : '') + '"' +
        ' aria-pressed="' + active + '" data-cat="' + it.key + '">' +
        esc(it.label) + '<span>' + count + '</span></button>';
    }).join('');
  }

  function renderRecipes() {
    var list = recipeIds.filter(function (id) { return state.cat === 'all' || D.DISHES[id].cat === state.cat; });
    recipeGridEl.innerHTML = list.map(function (id, i) {
      var d = D.DISHES[id];
      var cat = D.CATEGORIES[d.cat];
      return '<button class="recipe-card" type="button" data-dish="' + id + '" style="animation-delay:' + Math.min(i * 35, 350) + 'ms">' +
        '<span class="recipe-card__art tone-' + cat.tone + '"><svg viewBox="0 0 240 200" aria-hidden="true"><use href="#' + d.art + '"></use></svg></span>' +
        '<span class="recipe-card__body">' +
          '<span class="recipe-card__cat">' + esc(cat.label) + '</span>' +
          '<span class="recipe-card__name">' + esc(d.name) + '</span>' +
          '<span class="recipe-card__meta">' +
            '<span>' + icon('ui-clock') + esc(d.time) + '</span>' +
            '<span>' + icon('ui-users') + esc(d.output) + '</span>' +
          '</span>' +
          '<span class="recipe-card__go">Открыть рецепт ' + icon('ui-arrow') + '</span>' +
        '</span>' +
      '</button>';
    }).join('');
  }

  function selectCat(key, focus) {
    state.cat = key;
    renderFilters();
    renderRecipes();
    if (focus) {
      var btn = filtersEl.querySelector('[data-cat="' + key + '"]');
      if (btn) btn.focus();
    }
  }

  /* ═══════════════════════════════════════════════════════════
     03 · Свободный доступ
     ═══════════════════════════════════════════════════════════ */
  var calcEl = $('#calc');
  var freeDailyEl = $('#freeDaily');
  var freeTripEl = $('#freeTrip');

  function formatAmount(value, unit) {
    var isMass = unit === 'г';
    var big = isMass ? 'кг' : 'л';
    var small = isMass ? 'г' : 'мл';
    if (value >= 1000) return fmtUnit(value / 1000, big);
    return Math.round(value).toLocaleString('ru-RU') + ' ' + small;
  }
  function fmtUnit(num, unit) {
    var rounded = Math.round(num * 100) / 100;
    return rounded.toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + ' ' + unit;
  }

  function renderFree() {
    freeDailyEl.innerHTML = D.FREE_DAILY.map(function (item) {
      return '<article class="free-card">' +
        '<div class="free-card__icon tone-' + item.tone + '"><svg viewBox="0 0 64 64" aria-hidden="true"><use href="#' + item.icon + '"></use></svg></div>' +
        '<div class="free-card__main">' +
          '<h4>' + esc(item.name) + '</h4>' +
          '<p class="free-card__rate"><b>' + item.rate + ' ' + item.unit + '</b> на человеко-день</p>' +
          '<p class="free-card__total">≈ <b data-total="' + item.id + '"></b><small data-basis="' + item.id + '"></small></p>' +
          (item.note ? '<p class="free-card__note">' + esc(item.note) + '</p>' : '') +
        '</div>' +
      '</article>';
    }).join('');

    freeTripEl.innerHTML = D.FREE_TRIP.map(function (item) {
      var wide = item.breakdown ? ' free-card--wide' : '';
      var breakdown = '';
      if (item.breakdown) {
        breakdown = '<div class="chips-wrap">' + item.breakdown.map(function (g) {
          return '<div class="chips-group"><span class="chips-brand">' + esc(g.brand) + '</span>' +
            g.items.map(function (pair) {
              return '<span class="chip">' + esc(pair[0]) + '<b>×' + pair[1] + '</b></span>';
            }).join('') +
          '</div>';
        }).join('') + '</div>';
      }
      var tagCls = item.id === 'water' ? ' free-card__tag--muted' : '';
      return '<article class="free-card' + wide + '">' +
        '<div class="free-card__icon tone-' + item.tone + '"><svg viewBox="0 0 64 64" aria-hidden="true"><use href="#' + item.icon + '"></use></svg></div>' +
        '<div class="free-card__main">' +
          '<h4>' + esc(item.name) + '</h4>' +
          '<p class="free-card__value">' + esc(item.value) + '</p>' +
          (item.tag ? '<span class="free-card__tag' + tagCls + '">' + esc(item.tag) + '</span>' : '') +
          (item.note ? '<p class="free-card__note">' + esc(item.note) + '</p>' : '') +
          breakdown +
        '</div>' +
      '</article>';
    }).join('');

    updateFreeTotals();
  }

  function updateFreeTotals() {
    var pd = state.personDays;
    D.FREE_DAILY.forEach(function (item) {
      var total = (item.rateCalc || item.rate) * pd;
      var el = freeDailyEl.querySelector('[data-total="' + item.id + '"]');
      if (el) el.textContent = formatAmount(total, item.unit);
      var basis = freeDailyEl.querySelector('[data-basis="' + item.id + '"]');
      if (basis) {
        basis.textContent = 'на ' + pd + ' ' + plural(pd, ['человеко-день', 'человеко-дня', 'человеко-дней']);
      }
    });
  }

  function updateCalc() {
    $('#calcPersonDays').textContent = state.personDays;
    $$('[data-step]', calcEl).forEach(function (btn) {
      var dir = Number(btn.dataset.dir);
      var v = state[btn.dataset.step];
      btn.disabled = (dir < 0 && v <= 1) || (dir > 0 && v >= 100);
    });
    updateFreeTotals();
  }

  /* ═══════════════════════════════════════════════════════════
     04 · Калорийность: KPI и график
     ═══════════════════════════════════════════════════════════ */
  var kpiRowEl = $('#kpiRow');
  var chartCardEl = $('#chartCard');
  var AXIS_MAX = 4000;
  var TICKS = [0, 1000, 2000, 3000, 4000];

  function renderKpis() {
    var pd = D.DAYS.reduce(function (a, d) { return a + d.people; }, 0);
    var kcalTotal = D.DAYS.reduce(function (a, d) { return a + d.kcal * d.people; }, 0);
    var avg = Math.round(kcalTotal / pd);          /* средневзвешенное по человеко-дням */
    var maxD = D.DAYS.reduce(function (a, b) { return b.kcal > a.kcal ? b : a; });
    var minD = D.DAYS.reduce(function (a, b) { return b.kcal < a.kcal ? b : a; });
    kpiRowEl.innerHTML =
      '<div class="kpi">' +
        '<span class="kpi__label">Среднее за поездку</span>' +
        '<span class="kpi__value">' + fmt(avg) + '<small>ккал/чел.</small></span>' +
        '<span class="kpi__sub">' + fmt(pd) + ' чел.-дней · ' + fmt(D.KCAL_TOTAL) + ' ккал всего</span>' +
      '</div>' +
      '<div class="kpi">' +
        '<span class="kpi__label">Пик калорийности</span>' +
        '<span class="kpi__value">' + fmt(maxD.kcal) + '<small>ккал/чел.</small></span>' +
        '<span class="kpi__sub">' + longDate(maxD.date) + ' · ' + maxD.people + ' ' + plural(maxD.people, PEOPLE_FORMS) + ' · +' + fmt(maxD.kcal - D.REF_KCAL) + ' к среднему</span>' +
      '</div>' +
      '<div class="kpi">' +
        '<span class="kpi__label">Самый лёгкий день</span>' +
        '<span class="kpi__value">' + fmt(minD.kcal) + '<small>ккал/чел.</small></span>' +
        '<span class="kpi__sub">' + longDate(minD.date) + ' · ' + minD.people + ' ' + plural(minD.people, PEOPLE_FORMS) + ' · −' + fmt(D.REF_KCAL - minD.kcal) + ' к среднему</span>' +
      '</div>';
  }

  function deltaText(d) {
    var diff = d.kcal - D.REF_KCAL;
    return diff >= 0
      ? '+' + fmt(diff) + ' к среднему ' + fmt(D.REF_KCAL)
      : '−' + fmt(-diff) + ' к среднему ' + fmt(D.REF_KCAL);
  }

  function renderChart() {
    var maxKcal = Math.max.apply(null, D.DAYS.map(function (d) { return d.kcal; }));
    var refP = (D.REF_KCAL / AXIS_MAX * 100).toFixed(2) + '%';

    var rows = D.DAYS.map(function (d, i) {
      var p = (d.kcal / AXIS_MAX * 100).toFixed(2) + '%';
      var peak = d.kcal === maxKcal;
      var aria = longDate(d.date) + ' ' + d.year + ': ' + fmt(d.kcal) + ' килокалорий на человека, ' +
        d.people + ' ' + plural(d.people, PEOPLE_FORMS) + ', ' + deltaText(d).replace('+', 'плюс ').replace('−', 'минус ');
      return '<div class="viz-row" tabindex="0" role="listitem" data-i="' + i + '"' +
        ' style="--p:' + p + ';--d:' + (i * 90) + 'ms" aria-label="' + esc(aria) + '">' +
        '<span class="viz-row__label"><b>' + esc(d.short) + '</b><i>' + esc(d.year) + '</i></span>' +
        '<span class="viz-cell">' +
          '<span class="viz-bar"></span>' +
          '<span class="viz-value">' + fmt(d.kcal) + '</span>' +
        '</span>' +
        '<span></span>' +
      '</div>';
    }).join('');

    var tableRows = D.DAYS.map(function (d) {
      var peak = d.kcal === maxKcal;
      var diff = d.kcal - D.REF_KCAL;
      return '<tr' + (peak ? ' class="is-peak"' : '') + '>' +
        '<td>' + esc(d.date) + (peak ? ' <small>· пик</small>' : '') + '</td>' +
        '<td>' + d.people + '</td>' +
        '<td>' + fmt(d.kcal) + '</td>' +
        '<td>' + (diff >= 0 ? '+' : '−') + fmt(Math.abs(diff)) + '</td>' +
      '</tr>';
    }).join('');

    chartCardEl.innerHTML =
      '<div class="viz-head">' +
        '<div>' +
          '<h3 class="viz-title">Калорийность по дням</h3>' +
          '<p class="viz-sub">ккал на человека · среднее ' + fmt(D.REF_KCAL) + '</p>' +
        '</div>' +
        '<button class="viz-toggle" type="button" aria-expanded="false" aria-controls="vizTable">Показать таблицей</button>' +
      '</div>' +
      '<div class="viz-plot">' +
        '<div class="viz-frame" aria-hidden="true">' +
          TICKS.map(function (t) {
            return '<span class="viz-gl' + (t === 0 ? ' viz-gl--base' : '') + '" style="--x:' + (t / AXIS_MAX * 100) + '%"></span>';
          }).join('') +
          '<span class="viz-refline" style="--x:' + refP + '"><em>среднее ' + fmt(D.REF_KCAL) + '</em></span>' +
        '</div>' +
        '<div class="viz-rows" role="list" aria-label="Калорийность по дням, килокалорий на человека">' + rows + '</div>' +
        '<div class="viz-ticks" aria-hidden="true">' +
          TICKS.map(function (t) {
            return '<span style="--x:' + (t / AXIS_MAX * 100) + '%">' + fmt(t) + '</span>';
          }).join('') +
        '</div>' +
      '</div>' +
      '<div class="viz-tip" role="tooltip" aria-hidden="true"></div>' +
      '<div class="viz-table-wrap" id="vizTable" hidden>' +
        '<table class="viz-table">' +
          '<caption>Таблица данных: калорийность по дням, ккал на человека</caption>' +
          '<thead><tr><th scope="col">Дата</th><th scope="col">Человек</th><th scope="col">Ккал/чел.</th><th scope="col">К среднему ' + fmt(D.REF_KCAL) + '</th></tr></thead>' +
          '<tbody>' + tableRows + '</tbody>' +
        '</table>' +
      '</div>';
    initChartInteractions();
  }

  function initChartInteractions() {
    var tip = $('.viz-tip', chartCardEl);
    var rowsEl = $('.viz-rows', chartCardEl);
    var toggle = $('.viz-toggle', chartCardEl);
    var tableWrap = $('#vizTable', chartCardEl);
    var current = null;

    function fillTip(d) {
      tip.textContent = '';
      var val = document.createElement('div');
      val.className = 'viz-tip__val';
      val.appendChild(document.createTextNode(fmt(d.kcal)));
      var unit = document.createElement('small');
      unit.textContent = 'ккал/чел.';
      val.appendChild(unit);

      var label = document.createElement('div');
      label.className = 'viz-tip__label';
      label.textContent = longDate(d.date) + ' ' + d.year + ' · ' + d.people + ' ' + plural(d.people, PEOPLE_FORMS);

      var delta = document.createElement('div');
      delta.className = 'viz-tip__delta';
      delta.textContent = deltaText(d);

      var key = document.createElement('div');
      key.className = 'viz-tip__key';
      var stroke = document.createElement('i');
      key.appendChild(stroke);
      key.appendChild(document.createTextNode('ккал на человека'));

      tip.appendChild(val);
      tip.appendChild(label);
      tip.appendChild(delta);
      tip.appendChild(key);
    }

    function positionTip(row, clientX, clientY) {
      var cardRect = chartCardEl.getBoundingClientRect();
      var tipW = tip.offsetWidth;
      var tipH = tip.offsetHeight;
      var x, y;
      if (typeof clientX === 'number') {
        x = clientX - cardRect.left + 16;
        y = clientY - cardRect.top - tipH - 12;
      } else {
        var rowRect = row.getBoundingClientRect();
        x = rowRect.left - cardRect.left + rowRect.width * 0.45;
        y = rowRect.top - cardRect.top - tipH - 8;
      }
      x = Math.max(8, Math.min(x, cardRect.width - tipW - 8));
      y = Math.max(8, Math.min(y, cardRect.height - tipH - 8));
      tip.style.left = x + 'px';
      tip.style.top = y + 'px';
    }

    function show(row, clientX, clientY) {
      if (current !== row) {
        current = row;
        fillTip(D.DAYS[Number(row.dataset.i)]);
        tip.classList.add('is-on');
        tip.setAttribute('aria-hidden', 'false');
      }
      positionTip(row, clientX, clientY);
    }
    function hide() {
      current = null;
      tip.classList.remove('is-on');
      tip.setAttribute('aria-hidden', 'true');
      $$('.viz-row.is-active', rowsEl).forEach(function (r) { r.classList.remove('is-active'); });
    }

    rowsEl.addEventListener('pointermove', function (e) {
      var row = e.target.closest('.viz-row');
      if (row) show(row, e.clientX, e.clientY);
    });
    rowsEl.addEventListener('pointerleave', hide);
    rowsEl.addEventListener('pointerdown', function (e) {
      var row = e.target.closest('.viz-row');
      if (row) show(row, e.clientX, e.clientY);
    });
    rowsEl.addEventListener('focusin', function (e) {
      var row = e.target.closest('.viz-row');
      if (row) {
        row.classList.add('is-active');
        show(row);
      }
    });
    rowsEl.addEventListener('focusout', function () { hide(); });
    rowsEl.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') hide();
    });

    toggle.addEventListener('click', function () {
      var open = tableWrap.hasAttribute('hidden');
      if (open) tableWrap.removeAttribute('hidden'); else tableWrap.setAttribute('hidden', '');
      toggle.setAttribute('aria-expanded', String(open));
      toggle.textContent = open ? 'Скрыть таблицу' : 'Показать таблицей';
    });
  }

  /* ═══════════════════════════════════════════════════════════
     05 · Список покупок
     ═══════════════════════════════════════════════════════════ */
  var SHOP_KEY = 'ny-menu-2027-shopping-v3';
  var shopGroupsEl = $('#shopGroups');
  var shopFillEl = $('#shopFill');
  var shopDoneEl = $('#shopDone');
  var shopTotalEl = $('#shopTotal');
  var shopPercentEl = $('#shopPercent');
  var shopProgressEl = $('#shopProgress');
  var shopState = loadShop();

  function loadShop() {
    try {
      var raw = window.localStorage.getItem(SHOP_KEY);
      var parsed = raw ? JSON.parse(raw) : {};
      return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (err) { return {}; }
  }
  function saveShop() {
    try { window.localStorage.setItem(SHOP_KEY, JSON.stringify(shopState)); } catch (err) { /* недоступно — просто не сохраняем */ }
  }
  /* ключ отметки — «раздел :: позиция», чтобы отметки переживали обновление списка из таблицы */
  function shopItemId(group, item) { return group + ' :: ' + item.name; }

  function renderShopping() {
    var total = 0;
    shopGroupsEl.innerHTML = D.SHOPPING.map(function (g, gi) {
      return '<section class="shop-group" aria-label="' + esc(g.group) + '">' +
        '<header class="shop-group__head">' +
          '<span class="shop-group__icon tone-' + g.tone + '"><svg viewBox="0 0 64 64" aria-hidden="true"><use href="#' + g.icon + '"></use></svg></span>' +
          '<h3 class="shop-group__title">' + esc(g.group) + '</h3>' +
          '<span class="shop-group__count" data-count="' + gi + '"></span>' +
        '</header>' +
        '<ul class="shop-list">' +
          g.items.map(function (item) {
            var id = shopItemId(g.group, item);
            total++;
            var checked = !!shopState[id];
            var flag = item.flag ? '<em class="shop-item__flag">' + esc(item.flag) + '</em>' : '';
            return '<li><label class="shop-item' + (checked ? ' is-done' : '') + '">' +
              '<input type="checkbox" data-shop="' + esc(id) + '"' + (checked ? ' checked' : '') + '>' +
              '<span class="shop-item__box"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#ui-check"></use></svg></span>' +
              '<span class="shop-item__text">' +
                '<span class="shop-item__line"><b>' + esc(item.name) + '</b> — ' + esc(item.qty) + flag + '</span>' +
                (item.note ? '<small>' + esc(item.note) + '</small>' : '') +
              '</span>' +
            '</label></li>';
          }).join('') +
        '</ul>' +
      '</section>';
    }).join('');
    shopTotalEl.textContent = total;
    updateShoppingUI();
  }

  function updateShoppingUI() {
    var done = 0, total = 0;
    D.SHOPPING.forEach(function (g, gi) {
      var gDone = 0;
      g.items.forEach(function (item) {
        total++;
        if (shopState[shopItemId(g.group, item)]) { done++; gDone++; }
      });
      var c = shopGroupsEl.querySelector('[data-count="' + gi + '"]');
      if (c) {
        c.textContent = gDone + '/' + g.items.length;
        c.classList.toggle('is-done', gDone === g.items.length);
      }
    });
    var pct = total ? Math.round(done / total * 100) : 0;
    shopDoneEl.textContent = done;
    shopPercentEl.textContent = pct + '%';
    shopFillEl.style.width = pct + '%';
    shopProgressEl.setAttribute('aria-valuenow', String(pct));
  }

  /* ═══════════════════════════════════════════════════════════
     Модальное окно рецепта
     ═══════════════════════════════════════════════════════════ */
  var modalEl = $('#modal');
  var modalContentEl = $('#modalContent');
  var modalOpen = false;
  var lastFocus = null;
  var currentRecipeId = null;

  function recipeHtml(id) {
    var d = D.DISHES[id];
    if (!d || !Array.isArray(d.steps)) return '';
    var cat = D.CATEGORIES[d.cat] || { label: '', tone: 'cream' };
    return '<div class="modal__head tone-' + cat.tone + '">' +
        '<div class="modal__art"><svg viewBox="0 0 240 200" aria-hidden="true"><use href="#' + d.art + '"></use></svg></div>' +
        '<div class="modal__intro">' +
          '<span class="modal__cat">' + esc(cat.label) + '</span>' +
          '<h2 id="modalTitle">' + esc(d.name) + '</h2>' +
          '<p class="modal__desc">' + esc(d.desc) + '</p>' +
          '<ul class="modal__meta">' +
            '<li>' + icon('ui-clock') + '<span><i>Время</i><b>' + esc(d.time) + '</b></span></li>' +
            '<li>' + icon('ui-users') + '<span><i>Выход</i><b>' + esc(d.output) + '</b></span></li>' +
            (d.kcal ? '<li>' + icon('ui-fire') + '<span><i>Калорийность</i><b>' + esc(d.kcal) + '</b></span></li>' : '') +
          '</ul>' +
        '</div>' +
      '</div>' +
      '<div class="modal__body">' +
        (d.note ? '<p class="modal__note">' + esc(d.note) + '</p>' : '') +
        '<div class="recipe-cols">' +
          '<section class="recipe-block" aria-label="Ингредиенты">' +
            '<h3>Ингредиенты</h3>' +
            '<ul class="ing-list">' +
              d.ingredients.map(function (pair) {
                return '<li><span>' + esc(pair[0]) + '</span><b>' + esc(pair[1]) + '</b></li>';
              }).join('') +
            '</ul>' +
          '</section>' +
          '<section class="recipe-block" aria-label="Приготовление">' +
            '<h3>Приготовление</h3>' +
            '<ol class="steps">' +
              d.steps.map(function (s) { return '<li><span>' + esc(s) + '</span></li>'; }).join('') +
            '</ol>' +
          '</section>' +
        '</div>' +
        (d.tip ? '<div class="recipe-tip"><b>Совет</b><span>' + esc(d.tip) + '</span></div>' : '') +
      '</div>';
  }

  function openRecipe(id, trigger) {
    var d = D.DISHES[id];
    if (!d || !Array.isArray(d.steps)) return;
    lastFocus = trigger || document.activeElement;
    currentRecipeId = id;
    modalContentEl.innerHTML = recipeHtml(id);

    modalEl.classList.add('is-open');
    modalEl.setAttribute('aria-hidden', 'false');
    document.body.classList.add('no-scroll');
    modalOpen = true;

    var dialog = $('.modal__dialog', modalEl);
    dialog.scrollTop = 0;
    var focusClose = function () {
      var closeBtn = $('.modal__close', modalEl);
      if (closeBtn && modalOpen) closeBtn.focus({ preventScroll: true });
    };
    window.requestAnimationFrame(focusClose);
    window.setTimeout(focusClose, 80);
  }

  function closeRecipe() {
    if (!modalOpen) return;
    modalEl.classList.remove('is-open');
    modalEl.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('no-scroll');
    modalOpen = false;
    currentRecipeId = null;
    if (lastFocus && typeof lastFocus.focus === 'function') {
      lastFocus.focus({ preventScroll: true });
    }
    lastFocus = null;
  }

  function trapFocus(e) {
    if (!modalOpen || e.key !== 'Tab') return;
    var dialog = $('.modal__dialog', modalEl);
    var nodes = $$('button, a[href], [tabindex]:not([tabindex="-1"])', dialog).filter(function (n) {
      return !n.disabled && n.offsetParent !== null;
    });
    if (!nodes.length) return;
    var first = nodes[0], last = nodes[nodes.length - 1];
    var active = document.activeElement;
    if (!dialog.contains(active)) {
      e.preventDefault();
      (e.shiftKey ? last : first).focus();
      return;
    }
    if (e.shiftKey && active === first) {
      e.preventDefault(); last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault(); first.focus();
    }
  }

  /* ═══════════════════════════════════════════════════════════
     Обратный отсчёт до Нового года
     ═══════════════════════════════════════════════════════════ */
  function initCountdown() {
    var el = $('#countdown');
    if (!el) return;
    var target = new Date(2027, 0, 1, 0, 0, 0);
    var daysEl = $('#cdDays'), hoursEl = $('#cdHours'), minsEl = $('#cdMins'), secsEl = $('#cdSecs');
    var labels = { d: $('#cdDaysL'), h: $('#cdHoursL'), m: $('#cdMinsL'), s: $('#cdSecsL') };
    var timer = null;

    function render() {
      var diff = target.getTime() - Date.now();
      if (diff <= 0) {
        el.innerHTML = '<div class="countdown__done">С Новым годом! Пусть всё будет вкусно 🎄</div>';
        if (timer) clearInterval(timer);
        return;
      }
      var totalSec = Math.floor(diff / 1000);
      var dd = Math.floor(totalSec / 86400);
      var hh = Math.floor(totalSec % 86400 / 3600);
      var mm = Math.floor(totalSec % 3600 / 60);
      var ss = totalSec % 60;
      daysEl.textContent = String(dd).padStart(2, '0');
      hoursEl.textContent = String(hh).padStart(2, '0');
      minsEl.textContent = String(mm).padStart(2, '0');
      secsEl.textContent = String(ss).padStart(2, '0');
      labels.d.textContent = plural(dd, ['день', 'дня', 'дней']);
      labels.h.textContent = plural(hh, ['час', 'часа', 'часов']);
      labels.m.textContent = plural(mm, ['минута', 'минуты', 'минут']);
      labels.s.textContent = plural(ss, ['секунда', 'секунды', 'секунд']);
    }
    render();
    if (target.getTime() > Date.now()) timer = setInterval(render, 1000);
  }

  /* ═══════════════════════════════════════════════════════════
     Снег в hero на canvas
     ═══════════════════════════════════════════════════════════ */
  function initSnow() {
    var canvas = $('#snow');
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext('2d');
    var hero = canvas.parentElement;
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var W = 1, H = 1, dpr = 1, flakes = [], raf = null, visible = true, t = 0;

    function spawn(initial) {
      var gold = Math.random() < 0.14;
      return {
        x: Math.random() * W,
        y: initial ? Math.random() * H : -10,
        r: 0.8 + Math.random() * 2.2,
        vy: 0.25 + Math.random() * 0.75,
        vx: -0.25 + Math.random() * 0.5,
        phase: Math.random() * Math.PI * 2,
        sway: 0.25 + Math.random() * 0.6,
        alpha: 0.3 + Math.random() * 0.55,
        gold: gold
      };
    }
    function makeFlakes() {
      var count = Math.max(28, Math.min(150, Math.round(W * Math.min(H, 900) / 11000)));
      flakes = [];
      for (var i = 0; i < count; i++) flakes.push(spawn(true));
    }
    function paint() {
      ctx.beginPath();
      for (var i = 0; i < flakes.length; i++) {
        var f = flakes[i];
        ctx.fillStyle = f.gold ? 'rgba(246,217,138,' + f.alpha + ')' : 'rgba(255,255,255,' + f.alpha + ')';
        ctx.moveTo(f.x + f.r, f.y);
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      }
      ctx.fill();
    }
    function resize() {
      var rect = hero.getBoundingClientRect();
      W = Math.max(1, rect.width);
      H = Math.max(1, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      makeFlakes();
      if (reduce) { ctx.clearRect(0, 0, W, H); paint(); }
    }
    function frame() {
      raf = null;
      if (!visible || document.hidden) return;
      t += 0.016;
      ctx.clearRect(0, 0, W, H);
      for (var i = 0; i < flakes.length; i++) {
        var f = flakes[i];
        f.y += f.vy;
        f.x += f.vx + Math.sin(t * 1.4 + f.phase) * f.sway * 0.4;
        if (f.y > H + 8) { var nf = spawn(false); for (var k in nf) f[k] = nf[k]; }
        if (f.x < -10) f.x = W + 8;
        if (f.x > W + 10) f.x = -8;
      }
      paint();
      raf = window.requestAnimationFrame(frame);
    }
    function start() {
      if (reduce) return;
      if (!raf && visible && !document.hidden) raf = window.requestAnimationFrame(frame);
    }
    function stop() { if (raf) { window.cancelAnimationFrame(raf); raf = null; } }

    resize();
    window.addEventListener('resize', debounce(resize, 200));
    if (reduce) return;

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
        if (visible) start(); else stop();
      }, { threshold: 0.02 }).observe(hero);
    }
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stop(); else start();
    });
    start();
  }

  /* ═══════════════════════════════════════════════════════════
     Шапка: фон при прокрутке, мобильное меню, scrollspy
     ═══════════════════════════════════════════════════════════ */
  function initHeader() {
    var header = $('#header');
    var nav = $('#nav');
    var toggle = $('#navToggle');

    var onScroll = function () { header.classList.toggle('is-scrolled', window.scrollY > 24); };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });

    function closeNav() {
      nav.classList.remove('is-open');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-label', 'Открыть навигацию');
    }
    toggle.addEventListener('click', function () {
      var open = nav.classList.toggle('is-open');
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Закрыть навигацию' : 'Открыть навигацию');
    });
    nav.addEventListener('click', function (e) { if (e.target.closest('a')) closeNav(); });
    document.addEventListener('click', function (e) {
      if (!nav.contains(e.target) && !toggle.contains(e.target)) closeNav();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeNav();
    });

    var links = $$('a', nav);
    var map = {};
    links.forEach(function (a) { map[a.getAttribute('href').slice(1)] = a; });
    var sections = Object.keys(map).map(function (id) { return document.getElementById(id); }).filter(Boolean);
    if ('IntersectionObserver' in window && sections.length) {
      var spy = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) {
            links.forEach(function (a) { a.classList.remove('is-active'); });
            var link = map[en.target.id];
            if (link) link.classList.add('is-active');
          }
        });
      }, { rootMargin: '-42% 0px -52% 0px', threshold: 0 });
      sections.forEach(function (s) { spy.observe(s); });
    }
  }

  /* ═══════════════════════════════════════════════════════════
     Появление блоков при прокрутке
     ═══════════════════════════════════════════════════════════ */
  function initReveal() {
    var els = $$('[data-reveal]');
    function showAll() {
      els.forEach(function (el) {
        el.classList.add('is-visible');
        if (el.id === 'chartCard') el.classList.add('is-in');
      });
    }
    if (!('IntersectionObserver' in window)) { showAll(); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          en.target.classList.add('is-visible');
          if (en.target.id === 'chartCard') en.target.classList.add('is-in');
          io.unobserve(en.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -30px 0px' });
    els.forEach(function (el) { io.observe(el); });
  }

  /* ═══════════════════════════════════════════════════════════
     События
     ═══════════════════════════════════════════════════════════ */
  function bindEvents() {
    /* открыть рецепт по клику на карточку блюда или рецепта */
    document.addEventListener('click', function (e) {
      var trg = e.target.closest('[data-dish]');
      if (trg) openRecipe(trg.getAttribute('data-dish'), trg);
    });

    /* вкладки дней */
    tabsEl.addEventListener('click', function (e) {
      var tab = e.target.closest('.day-tab');
      if (tab) selectDay(Number(tab.dataset.day), false);
    });
    tabsEl.addEventListener('keydown', function (e) {
      var tab = e.target.closest('.day-tab');
      if (!tab) return;
      var idx = Number(tab.dataset.day);
      var next = null;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (idx + 1) % D.DAYS.length;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (idx - 1 + D.DAYS.length) % D.DAYS.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = D.DAYS.length - 1;
      if (next === null) return;
      e.preventDefault();
      selectDay(next, true);
    });

    /* фильтры рецептов */
    filtersEl.addEventListener('click', function (e) {
      var btn = e.target.closest('.filter');
      if (btn) selectCat(btn.dataset.cat, false);
    });
    filtersEl.addEventListener('keydown', function (e) {
      var btns = $$('.filter', filtersEl);
      var idx = btns.indexOf(e.target.closest('.filter'));
      if (idx < 0) return;
      var next = null;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (idx + 1) % btns.length;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (idx - 1 + btns.length) % btns.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = btns.length - 1;
      if (next === null) return;
      e.preventDefault();
      selectCat(btns[next].dataset.cat, true);
    });

    /* калькулятор запасов */
    calcEl.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-step]');
      if (!btn || btn.disabled) return;
      var which = btn.dataset.step;
      var dir = Number(btn.dataset.dir);
      state[which] = Math.min(100, Math.max(1, state[which] + dir));
      updateCalc();
    });

    /* список покупок */
    shopGroupsEl.addEventListener('change', function (e) {
      var input = e.target;
      if (!input.matches || !input.matches('input[data-shop]')) return;
      var id = input.getAttribute('data-shop');
      if (input.checked) shopState[id] = true; else delete shopState[id];
      var label = input.closest('.shop-item');
      if (label) label.classList.toggle('is-done', input.checked);
      updateShoppingUI();
      saveShop();
    });
    $('#shopReset').addEventListener('click', function () {
      shopState = {};
      $$('input[data-shop]', shopGroupsEl).forEach(function (inp) {
        inp.checked = false;
        var label = inp.closest('.shop-item');
        if (label) label.classList.remove('is-done');
      });
      updateShoppingUI();
      saveShop();
    });

    /* модальное окно */
    modalEl.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) closeRecipe();
    });
    document.addEventListener('keydown', function (e) {
      if (!modalOpen) return;
      if (e.key === 'Escape') { e.preventDefault(); closeRecipe(); }
      else trapFocus(e);
    });
  }

  /* ═══════════════════════════════════════════════════════════
     Синхронизация с Google-таблицей поездки (живое обновление)
     ═══════════════════════════════════════════════════════════
     Сайт статический, но раз в SYNC_INTERVAL_MS перечитывает таблицу через
     Google Visualization API (JSONP) и, если данные изменились, обновляет
     меню, калории, составы рецептов, «свободный доступ» и список покупок.
     Интервал: ?sync=10 — каждые 10 секунд (минимум 3 с), ?sync=0 — выключить.
     Шаги приготовления, иллюстрации и описания остаются локальными. */
  var SYNC_SHEET_ID = '1Onu8DxRbG90Z2w_Evu_sZeTzrniwQFGK13P4AefJTcc';
  /* Максимальная частота — не чаще раза в секунду: следующая проверка стартует
     не раньше чем через SYNC_INTERVAL_MS после предыдущей. */
  var SYNC_INTERVAL_MS = 1000;
  var gvizSeq = 0;
  var syncState = { running: null, timer: null, intervalMs: SYNC_INTERVAL_MS, lastOk: null, lastStart: 0, error: '', warning: '' };

  var SHEET_DISH = [
    ['Яичница', 'eggs'], ['Нарезка', 'coldcuts'], ['Мюсли/каша', 'muesli'], ['Кофе', 'coffee'],
    ['Стейки', 'steaks'], ['Пицца', 'pizza'], ['Куриный шашлык', 'chickenSkewer'], ['Свиной шашлык', 'porkSkewer'],
    ['Фаршированные шампиньоны', 'stuffedMushrooms'], ['Овощи на мангале', 'grilledVeg'],
    ['Крабовый салат', 'crabSalad'], ['Грузинский овощной салат', 'georgianSalad'],
    ['Салат с руколой, инжиром и брынзой', 'arugulaSalad'],
    ['Бутерброды со шпротами', 'spratsSandwich'], ['Бутерброды с красной рыбой', 'salmonSandwich'],
    ['Канапе из огурца с красной рыбой', 'cucumberCanape'], ['Канапе с мясной нарезкой', 'meatCanape'],
    ['Фруктовая нарезка', 'fruitPlatter'], ['Лагман', 'lagman'], ['Дошираки', 'doshirak'],
    ['Глинтвейн', 'mulledWine'],
    ['Остатки праздничного ужина', 'leftovers'], ['Остатки лагмана', 'lagmanLeftovers'],
    ['Сметана к лагману', 'sourCream'], ['Корнишоны', 'pickles'], ['Отдельная закупка', 'separate']
  ];
  var SHOP_META = {
    'Овощи, фрукты и зелень': ['ic-carrot', 'sage'],
    'Мясо и колбасные изделия': ['ic-meat', 'peach'],
    'Рыба и морепродукты': ['ic-fish', 'sky'],
    'Молочные продукты и яйца': ['ic-milk', 'butter'],
    'Хлеб и выпечка': ['ic-bread', 'sand'],
    'Бакалея и крупы': ['ic-basket', 'cream'],
    'Консервы и соусы': ['ic-jar', 'berry'],
    'Сладости и снеки': ['ic-chips', 'sun'],
    'Безалкогольные напитки': ['ic-cola', 'sky'],
    'Хозяйственные товары': ['ic-paper', 'mint'],
    'Алкоголь': ['ic-beer', 'amber']
  };

  function sheetDishId(name) {
    var n = String(name || '').trim().toLowerCase();
    if (!n) return null;
    var i, k;
    for (i = 0; i < SHEET_DISH.length; i++) if (SHEET_DISH[i][0].toLowerCase() === n) return SHEET_DISH[i][1];
    for (i = 0; i < SHEET_DISH.length; i++) {
      k = SHEET_DISH[i][0].toLowerCase();
      if (n.indexOf(k) === 0) return SHEET_DISH[i][1];
    }
    return null;
  }

  function sheetNum(v) {
    if (typeof v === 'number') return v;
    if (v === null || v === undefined) return NaN;
    var s = String(v).replace(/\s| /g, '').replace(',', '.');
    return s === '' ? NaN : Number(s);
  }
  function truthy(v) {
    return v === true || v === 1 || v === '1' || v === 'TRUE' || v === 'true' || v === 'ИСТИНА';
  }
  function sheetDate(v) {
    if (typeof v !== 'string') return '';
    var m = v.trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
    if (!m) return '';
    return ('0' + m[1]).slice(-2) + '.' + ('0' + m[2]).slice(-2) + '.' + m[3];
  }
  function fmtNum(x, digits) {
    var p = Math.pow(10, digits);
    var r = Math.round(x * p) / p;
    return r.toLocaleString('ru-RU', { maximumFractionDigits: digits });
  }
  function sheetQty(amt, unit, mult) {
    var v = (Number(amt) || 0) * (mult || 1);
    if (unit === 'г' && v >= 1000) return fmtNum(v / 1000, 3) + ' кг';
    if (unit === 'мл' && v >= 1000) return fmtNum(v / 1000, 3) + ' л';
    return fmtNum(v, 2) + (unit ? ' ' + unit : '');
  }

  /* JSONP-запрос к gviz (работает и с GitHub Pages, и при открытии файла локально) */
  function gvizJsonp(sheet, range) {
    return new Promise(function (resolve, reject) {
      var cbName = '__nyGviz' + (++gvizSeq) + '_' + Date.now();
      var script = document.createElement('script');
      var settled = false;
      var timer = window.setTimeout(function () { done(new Error('таймаут запроса')); }, 15000);
      function done(err, data) {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        try { delete window[cbName]; } catch (e) { window[cbName] = undefined; }
        if (script.parentNode) script.parentNode.removeChild(script);
        if (err) reject(err); else resolve(data);
      }
      window[cbName] = function (resp) {
        if (!resp || resp.status === 'error') {
          var err = resp && resp.errors && resp.errors[0];
          done(new Error(err ? (err.detailed_message || err.message || 'ошибка таблицы') : 'ошибка таблицы'));
        } else done(null, resp);
      };
      script.onerror = function () { done(new Error('нет сети')); };
      script.src = 'https://docs.google.com/spreadsheets/d/' + SYNC_SHEET_ID +
        '/gviz/tq?tqx=responseHandler:' + cbName + '&headers=0' +
        '&sheet=' + encodeURIComponent(sheet) + '&range=' + encodeURIComponent(range) + '&_=' + Date.now();
      document.head.appendChild(script);
    });
  }
  function gvizRows(resp) {
    var out = [];
    var rows = (resp && resp.table && resp.table.rows) || [];
    rows.forEach(function (r) {
      out.push((r.c || []).map(function (c) {
        if (!c) return null;
        if (c.v !== undefined && c.v !== null) return c.v;
        if (c.f !== undefined && c.f !== null) return c.f;
        return null;
      }));
    });
    return out;
  }

  /* ── Разбор строк листа «Меню» ─────────────────────────────── */
  function parseMenuLines(text) {
    var t = text === null || text === undefined ? '' : String(text).trim();
    if (!t || t === '—' || t === '-' || t === '–') return [];
    return t.split('\n').map(function (s) { return s.trim(); }).filter(Boolean).map(function (line) {
      var idx = line.indexOf(' — ');
      var name = idx >= 0 ? line.slice(0, idx).trim() : line;
      var rest = idx >= 0 ? line.slice(idx + 3).trim() : '';
      var total = rest, per = '';
      var m = rest.match(/^(.*?)\s*\((.+)\)\s*$/);
      if (m) { total = m[1].trim(); per = m[2].trim(); }
      var id = sheetDishId(name);
      var item = {};
      if (id) item.id = id;
      else {
        item.id = 'sheet:' + name.toLowerCase().replace(/[^a-zа-яё0-9]+/gi, '-');
        item.name = name;
      }
      if (total) item.total = total;
      if (per) item.per = per;
      return item;
    });
  }

  function parseMenuRows(rows, attendance, prevDays) {
    var days = [];
    rows.forEach(function (r, i) {
      if (i === 0) return;
      var ds = sheetDate(r[0]);
      if (!ds) return;
      var people = Math.round(sheetNum(r[1]));
      var kcal = Math.round(sheetNum(r[5]));
      if (isNaN(people) || isNaN(kcal)) return;
      var short = ds.slice(0, 5);
      var att = attendance && attendance[short];
      var prev = null;
      (prevDays || []).forEach(function (p) { if (p.date === ds) prev = p; });
      var attendanceOut = { breakfast: 0, lunch: 0, dinner: 0 };
      if (att) { attendanceOut = { breakfast: att.breakfast, lunch: att.lunch, dinner: att.dinner }; }
      else if (prev && prev.attendance) { attendanceOut = { breakfast: prev.attendance.breakfast, lunch: prev.attendance.lunch, dinner: prev.attendance.dinner }; }
      days.push({
        id: 'd' + ds.slice(0, 2),
        date: ds, short: short, year: ds.slice(6),
        people: people, kcal: kcal,
        attendance: attendanceOut,
        meals: {
          breakfast: parseMenuLines(r[2]),
          lunch: parseMenuLines(r[3]),
          dinner: parseMenuLines(r[4])
        }
      });
    });
    return days;
  }

  /* ── Явка по приёмам пищи из листа «2027» ──────────────────────
     Колонки листа: A — №, B — имя, далее блоки по 3 колонки (З, О, У)
     для дней 30.12, 31.12, 01.01, 02.01, 03.01 (начиная с колонки E).
     Заголовки gviz может «съесть» как строку заголовков таблицы, поэтому
     даты берём из листа «Меню» по порядку дней. */
  function parseAttendanceRows(rows, days) {
    var res = {};
    var keys = (days && days.length) ? days.map(function (d) { return d.short; }) : ['30.12', '31.12', '01.01', '02.01', '03.01'];
    var blocks = keys.map(function (k) { return { dd: k, breakfast: 0, lunch: 0, dinner: 0 }; });
    rows.forEach(function (r) {
      var first = r[0];
      var isPerson = (typeof first === 'number' && first > 0) || (typeof first === 'string' && /^\d+([.,]0+)?$/.test(first.trim()));
      if (!isPerson) return;
      for (var i = 0; i < blocks.length; i++) {
        if (truthy(r[4 + i * 3])) blocks[i].breakfast++;
        if (truthy(r[5 + i * 3])) blocks[i].lunch++;
        if (truthy(r[6 + i * 3])) blocks[i].dinner++;
      }
    });
    blocks.forEach(function (b) { res[b.dd] = b; });
    return res;
  }

  /* ── Составы рецептов из листа «Нормы и рецепты» ───────────── */
  function parseNormsRows(rows) {
    var map = {};
    rows.forEach(function (r, i) {
      if (i === 0) return;
      var dish = r[0] ? String(r[0]).trim() : '';
      var ing = r[2] ? String(r[2]).trim() : '';
      if (!dish || !ing) return;
      var g = map[dish] || (map[dish] = { base: sheetNum(r[1]) || 1, items: [], kcal: 0 });
      g.items.push({ name: ing, amt: sheetNum(r[4]) || 0, unit: r[3] ? String(r[3]).trim() : '' });
      var o = sheetNum(r[6]);
      if (!isNaN(o)) g.kcal += o;
    });
    return map;
  }
  function applyNormsMap(map) {
    var changed = false;
    Object.keys(map).forEach(function (dish) {
      var id = sheetDishId(dish);
      if (!id) return;
      var d = D.DISHES[id];
      if (!d || !Array.isArray(d.steps)) return;
      var g = map[dish];
      if (!g.items.length) return;
      var mult = id === 'pizza' ? 2 : 1;   /* в рецепте пицца указана на 1 пиццу = 2 порции */
      var ings = g.items.map(function (it) { return [it.name, sheetQty(it.amt, it.unit, mult)]; });
      var kcalN = Math.round(g.kcal);
      var kcal = kcalN > 0 ? '≈ ' + kcalN.toLocaleString('ru-RU') + ' ккал/порция' : '';
      if (JSON.stringify(ings) !== JSON.stringify(d.ingredients)) { d.ingredients = ings; changed = true; }
      if (kcal && d.kcal !== kcal) { d.kcal = kcal; changed = true; }
    });
    return changed;
  }

  /* ── Список покупок из листа «Список покупок» ──────────────── */
  function parseShopRows(rows) {
    var groups = [];
    rows.forEach(function (r, i) {
      if (i === 0) return;
      var mark = r[0];
      var name = r[1] !== null && r[1] !== undefined ? String(r[1]).trim() : '';
      var qty = r[2] !== null && r[2] !== undefined ? String(r[2]).trim() : '';
      var note = r[3] !== null && r[3] !== undefined ? String(r[3]).trim() : '';
      if (!name) return;
      if (!qty && (mark === null || mark === undefined)) {
        var meta = SHOP_META[name] || ['ic-basket', 'cream'];
        groups.push({ group: name, icon: meta[0], tone: meta[1], items: [] });
        return;
      }
      if (!groups.length) return;
      /* джин в закупку не входит — он уже есть в наличии */
      if (name === 'Джин' && (/^0\s/.test(qty) || qty === '0' || /уже есть/i.test(qty + ' ' + note))) {
        groups[groups.length - 1].items.push({
          name: name, qty: 'уже есть — 2,5 л', note: 'В закупку не входит, брать не нужно', flag: 'не покупать'
        });
        return;
      }
      if (/^0\s*[а-яa-z.]*$/i.test(qty)) return;      /* нулевые позиции не показываем */
      var item = { name: name, qty: qty };
      if (note) item.note = note;
      if (mark === false) item.flag = 'не отмечено';
      groups[groups.length - 1].items.push(item);
    });
    return groups.filter(function (g) { return g.items.length > 0; });
  }

  /* ── «В свободном доступе» из текстового блока листа «Меню» ── */
  function parseFreeText(text, personDays) {
    if (!text) return false;
    var lines = String(text).split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
    var changed = false;
    function find(re) {
      for (var i = 0; i < lines.length; i++) { var m = lines[i].match(re); if (m) return m; }
      return null;
    }
    function day(id) { for (var i = 0; i < D.FREE_DAILY.length; i++) if (D.FREE_DAILY[i].id === id) return D.FREE_DAILY[i]; return null; }
    function trip(id) { for (var i = 0; i < D.FREE_TRIP.length; i++) if (D.FREE_TRIP[i].id === id) return D.FREE_TRIP[i]; return null; }
    function upd(obj, key, val) {
      if (!obj || val === undefined || val === null || val === '') return;
      if (obj[key] !== val) { obj[key] = val; changed = true; }
    }
    var m, o;
    m = find(/^Мандарины\s*—\s*(\d+)\s*г\/чел\.\/день/); if (m) upd(day('mandarins'), 'rate', +m[1]);
    m = find(/^Печенье\s*—\s*(\d+)\s*г/); if (m) upd(day('cookies'), 'rate', +m[1]);
    m = find(/Чай чёрный\s*—\s*(\d+)\s*г/); if (m) upd(day('tea-black'), 'rate', +m[1]);
    m = find(/Чай зелёный\s*—\s*(\d+)\s*г/); if (m) upd(day('tea-green'), 'rate', +m[1]);
    m = find(/^Сахар\s*—\s*(\d+)\s*г/); if (m) upd(day('sugar'), 'rate', +m[1]);
    m = find(/Кола\s*—\s*([\d.,]+)\s*л\s*\(≈\s*(\d+)\s*мл\/чел\.\/день\)/);
    if (m) {
      o = day('cola');
      upd(o, 'rate', +m[2]);
      upd(o, 'rateCalc', Math.round(sheetNum(m[1]) * 1000 / Math.max(1, personDays) * 10000) / 10000);
      upd(o, 'note', 'В закупке — ' + m[1] + ' л на поездку');
    }
    m = find(/сок\s*—\s*([\d.,]+)\s*л\s*\(≈\s*(\d+)\s*мл\/чел\.\/день\)/i);
    if (m) {
      o = day('juice');
      upd(o, 'rate', +m[2]);
      upd(o, 'rateCalc', Math.round(sheetNum(m[1]) * 1000 / Math.max(1, personDays) * 10000) / 10000);
      upd(o, 'note', 'В закупке — ' + m[1] + ' л на поездку');
    }
    m = find(/^Чипсы\s*—\s*(\d+)\s*пач/); if (m) upd(trip('chips'), 'value', m[1] + ' пачек');
    m = find(/^Семечки[^—]*—\s*(\d+)\s*больш\w*\s*пач\w*\s*\(по\s*(\d+)\s*г/);
    if (m) upd(trip('seeds'), 'value', m[1] + ' × ' + m[2] + ' г');
    m = find(/^Тоник.*—\s*([\d.,]+)\s*л/); if (m) upd(trip('tonic'), 'value', m[1] + ' л');
    m = find(/пиво тёмное\s*—\s*(\d+)\s*банок,\s*светлое\s*—\s*(\d+)/);
    if (m) {
      upd(trip('beer'), 'value', m[1] + ' + ' + m[2] + ' банки');
      upd(trip('beer'), 'note', 'Жигули Барное: тёмное — ' + m[1] + ' банок, светлое — ' + m[2] + ' банки');
    }
    m = find(/джин\s*—\s*([\d.,]+)\s*л/); if (m) upd(trip('gin'), 'value', m[1] + ' л');
    m = find(/^Помидоры черри\s*—\s*(\d+)\s+(\S+)/); if (m) upd(trip('cherry'), 'value', m[1] + ' ' + m[2]);
    m = find(/^Рычал-Су\s*—\s*([\d.,]+)\s*л/); if (m) upd(trip('rychal'), 'value', m[1] + ' л');
    m = find(/Лимоны\s*—\s*(\d+)\s*шт/); if (m) upd(trip('lemons'), 'value', '+' + m[1] + ' шт.');
    m = find(/горчичное масло\s*—\s*(\d+)\s*бутылк/); if (m) upd(trip('mustard-oil'), 'value', m[1] + ' бутылка');
    m = find(/кетчуп шашлычный\s*—\s*(\d+)\s*г/); if (m) upd(trip('ketchup'), 'value', m[1] + ' г');
    return changed;
  }

  /* ── Применение полученных из таблицы данных к сайту ───────── */
  function daysSignature(days) {
    return JSON.stringify(days.map(function (d) {
      return [d.date, d.people, d.kcal, d.attendance.breakfast, d.attendance.lunch, d.attendance.dinner,
        ['breakfast', 'lunch', 'dinner'].map(function (k) {
          return (d.meals[k] || []).map(function (it) { return [it.id, it.name || '', it.total || '', it.per || '']; });
        })];
    }));
  }

  function applySheetData(payload) {
    var report = { menu: false, norms: false, shop: false, free: false, shopSkipped: 0 };

    /* 1. Меню, явка, калорийность */
    if (payload.menu) {
      var preDays = parseMenuRows(payload.menu, null, D.DAYS);
      var att = (payload.attendance && preDays.length) ? parseAttendanceRows(payload.attendance, preDays) : null;
      var days = parseMenuRows(payload.menu, att, D.DAYS);
      if (days.length && daysSignature(days) !== daysSignature(D.DAYS)) {
        D.DAYS = days;
        D.PERSON_DAYS = days.reduce(function (a, d) { return a + d.people; }, 0);
        D.KCAL_TOTAL = days.reduce(function (a, d) { return a + d.kcal * d.people; }, 0);
        D.REF_KCAL = Math.round(D.KCAL_TOTAL / Math.max(1, D.PERSON_DAYS));
        state.personDays = D.PERSON_DAYS;
        if (state.day >= D.DAYS.length) state.day = 0;
        renderDayTabs();
        renderDayPanel();
        renderKpis();
        renderChart();
        report.menu = true;
      }
    }

    /* 2. Составы и калорийность рецептов */
    if (payload.norms) {
      var map = parseNormsRows(payload.norms);
      if (applyNormsMap(map)) {
        report.norms = true;
        if (modalOpen && currentRecipeId) modalContentEl.innerHTML = recipeHtml(currentRecipeId);
      }
    }

    /* 3. Список покупок (только если ответ полный — фильтр в таблице мог скрыть строки) */
    if (payload.shop) {
      var groups = parseShopRows(payload.shop);
      var itemsCount = groups.reduce(function (a, g) { return a + g.items.length; }, 0);
      if (groups.length >= 8 && itemsCount >= 40) {
        if (JSON.stringify(groups) !== JSON.stringify(D.SHOPPING)) {
          D.SHOPPING = groups;
          renderShopping();
          report.shop = true;
        }
      } else {
        report.shopSkipped = itemsCount;
      }
    }

    /* 4. Текст «В свободном доступе» */
    if (payload.freeText && parseFreeText(payload.freeText, D.PERSON_DAYS || 1)) {
      renderFree();
      report.free = true;
    }

    if (report.menu || report.free) updateCalc();
    updateSummaryTexts();
    return report;
  }

  function updateSummaryTexts() {
    function set(sel, text) { var el = $(sel); if (el) el.textContent = text; }
    var pd = D.DAYS.reduce(function (a, d) { return a + d.people; }, 0);
    var total = D.DAYS.reduce(function (a, d) { return a + d.kcal * d.people; }, 0);
    var peak = Math.max.apply(null, D.DAYS.map(function (d) { return d.kcal; }));
    set('#statPersonDays', fmt(pd));
    set('#statPeak', fmt(peak));
    set('#kcalAvgText', fmt(D.REF_KCAL) + ' ккал');
    set('#calcTripText', 'В поездке ' + pd + ' ' + plural(pd, ['человеко-день', 'человеко-дня', 'человеко-дней']) + ': ' +
      D.DAYS.map(function (d) { return d.people; }).join(' + ') + ' гостей по дням.');
    var groups = D.SHOPPING.length;
    var items = D.SHOPPING.reduce(function (a, g) { return a + g.items.length; }, 0);
    set('#shopGroupsCount', groups + ' ' + plural(groups, ['раздел', 'раздела', 'разделов']));
    set('#shopItemsCount', items + ' ' + plural(items, ['позиция', 'позиции', 'позиций']));
    set('#footerCalcText', 'Среднее — ' + fmt(D.REF_KCAL) + ' ккал на человека в день (' + pd + ' чел.-дней, ' + fmt(total) + ' ккал).');
  }

  /* ── Индикатор и периодическая проверка ────────────────────── */
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function clockText(d) { return pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds()); }
  function setSyncChip(stateName, text, title, noteText) {
    var chip = $('#syncChip');
    if (!chip) return;
    chip.setAttribute('data-state', stateName);
    var t = $('#syncText');
    if (t) t.textContent = text;
    chip.title = title || '';
    var noteBody = noteText || title || '';
    syncState.note = noteBody;
    var note = $('#syncNote');
    if (note) {
      while (note.firstChild) note.removeChild(note.firstChild);
      if (noteBody) {
        var head = document.createElement('b');
        head.textContent = stateName === 'warn' ? 'Почему «частично»' : stateName === 'error' ? 'Нет связи с таблицей' : 'Синхронизация';
        note.appendChild(head);
        note.appendChild(document.createTextNode(noteBody));
      } else {
        note.hidden = true;
      }
    }
  }
  function renderSyncChip() {
    if (syncState.running) return;
    var sec = Math.round(syncState.intervalMs / 1000);
    var every = 'Проверка не чаще раза в ' + (sec === 1 ? 'секунду' : sec + ' с') + '; нажмите ↻, чтобы проверить сейчас.';
    if (syncState.error) {
      var errMsg = 'Не удалось получить таблицу: ' + syncState.error + '.';
      setSyncChip('error',
        syncState.lastOk ? ('Нет связи с таблицей · данные на ' + clockText(syncState.lastOk)) : 'Нет связи с таблицей · показаны сохранённые данные',
        errMsg + ' ' + every, errMsg + ' Сайт продолжает попытки каждую секунду.');
    } else if (syncState.warning) {
      setSyncChip('warn', 'Синхронизировано частично · ' + clockText(syncState.lastOk || new Date()), syncState.warning + ' ' + every, syncState.warning);
    } else if (syncState.lastOk) {
      setSyncChip('ok', 'Таблица синхронизирована · ' + clockText(syncState.lastOk),
        'Данные совпадают с Google-таблицей. ' + every, 'Данные совпадают с Google-таблицей.');
    }
  }

  function runSync() {
    if (syncState.running) return syncState.running;
    function settle(p) { return p.then(function (v) { return { ok: true, v: v }; }, function (e) { return { ok: false, e: e }; }); }
    var tasks = [
      gvizJsonp('Меню', 'A1:J8').then(gvizRows).then(function (rows) {
        return { menu: rows, freeText: rows[7] && rows[7][0] ? String(rows[7][0]) : '' };
      }),
      gvizJsonp('2027', 'A1:S31').then(gvizRows).then(function (rows) { return { attendance: rows }; }),
      gvizJsonp('Нормы и рецепты', 'I1:Q151').then(gvizRows).then(function (rows) { return { norms: rows }; }),
      gvizJsonp('Список покупок', 'A1:D112').then(gvizRows).then(function (rows) { return { shop: rows }; })
    ];
    syncState.running = Promise.all(tasks.map(settle)).then(function (results) {
      var payload = {};
      var okCount = 0;
      var firstErr = '';
      results.forEach(function (r) {
        if (r.ok) {
          okCount++;
          Object.keys(r.v).forEach(function (k) {
            if (k === 'freeText') { if (r.v[k]) payload[k] = r.v[k]; }
            else if (r.v[k]) payload[k] = r.v[k];
          });
        } else if (!firstErr) {
          firstErr = r.e && r.e.message ? r.e.message : 'ошибка';
        }
      });
      if (!okCount) throw new Error(firstErr || 'нет связи');
      syncState.running = null;
      var report = applySheetData(payload);
      syncState.lastOk = new Date();
      syncState.error = '';
      syncState.warning = '';
      if (report.shopSkipped) {
        syncState.warning = 'Список покупок не обновлён: на листе «Список покупок» включён фильтр, и Google вернул только ' +
          report.shopSkipped + ' видимых позиций. Снимите фильтр в таблице (Данные → Удалить фильтр), и список тоже начнёт обновляться автоматически.';
      }
      if (okCount < results.length) {
        syncState.warning = syncState.warning || 'Часть листов не ответила (' + firstErr + ') — показаны последние полученные данные.';
      }
      renderSyncChip();
      return report;
    }).catch(function (err) {
      syncState.running = null;
      syncState.error = err && err.message ? err.message : 'ошибка';
      renderSyncChip();
      throw err;
    });
    return syncState.running;
  }

  function initSync() {
    var chip = $('#syncChip');
    if (!chip) return;
    var q = {};
    try {
      (window.location.search || '').replace(/^\?/, '').split('&').forEach(function (kv) {
        if (!kv) return;
        var p = kv.split('=');
        q[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || '');
      });
    } catch (e) {}
    var intervalMs = SYNC_INTERVAL_MS;
    if (q.sync !== undefined && q.sync !== '') {
      var sec = parseFloat(String(q.sync).replace(',', '.'));
      if (sec === 0) { chip.style.display = 'none'; return; }   /* ?sync=0 — синхронизация выключена */
      if (!isNaN(sec)) intervalMs = Math.min(3600000, Math.max(1000, sec * 1000));   /* не чаще раза в секунду */
    }
    syncState.intervalMs = intervalMs;

    function schedule(delay) {
      if (syncState.timer) window.clearTimeout(syncState.timer);
      syncState.timer = window.setTimeout(function () {
        syncState.timer = null;
        if (document.hidden) { schedule(syncState.intervalMs); return; }
        triggerSync();
      }, delay == null ? syncState.intervalMs : delay);
    }
    function triggerSync() {
      if (syncState.timer) { window.clearTimeout(syncState.timer); syncState.timer = null; }
      if (syncState.running) return;      /* проверка уже идёт — следующая запланируется после её завершения */
      var started = Date.now();
      syncState.lastStart = started;
      function next() { schedule(Math.max(0, syncState.intervalMs - (Date.now() - started))); }
      runSync().then(next, next);
    }
    window.NY_SYNC.trigger = triggerSync;
    $('#syncNow').addEventListener('click', function (e) {
      e.stopPropagation();
      if (syncState.running) return;
      setSyncChip('syncing', 'Проверяю таблицу…', 'Читаю листы «Меню», «Нормы и рецепты», «Список покупок» и «2027»');
      triggerSync();
    });
    /* нажатие на сам индикатор показывает/скрывает пояснение (важно на телефоне, где нет hover-подсказки) */
    chip.addEventListener('click', function (e) {
      if (e.target.closest('#syncNow')) return;
      var note = $('#syncNote');
      if (!note || !syncState.note) return;
      note.hidden = !note.hidden;
    });
    document.addEventListener('click', function (e) {
      var note = $('#syncNote');
      if (note && !note.hidden && !chip.contains(e.target)) note.hidden = true;
    });
    document.addEventListener('visibilitychange', function () { if (!document.hidden) triggerSync(); });
    window.addEventListener('online', function () { triggerSync(); });
    setSyncChip('syncing', 'Проверяю таблицу…', 'Читаю листы «Меню», «Нормы и рецепты», «Список покупок» и «2027»');
    triggerSync();
  }

  window.NY_SYNC = {
    refresh: function () { return runSync(); },
    apply: applySheetData,
    trigger: null,
    state: syncState,
    parsers: {
      menu: parseMenuRows, attendance: parseAttendanceRows, norms: parseNormsRows,
      shop: parseShopRows, free: parseFreeText, lines: parseMenuLines, dishId: sheetDishId
    }
  };

  /* ═══════════════════════════════════════════════════════════
     Старт
     ═══════════════════════════════════════════════════════════ */
  function init() {
    renderDayTabs();
    renderDayPanel();
    renderFilters();
    renderRecipes();
    renderFree();
    updateCalc();
    renderKpis();
    renderChart();
    renderShopping();
    initCountdown();
    initSnow();
    initHeader();
    bindEvents();
    initReveal();
    updateSummaryTexts();
    initSync();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
