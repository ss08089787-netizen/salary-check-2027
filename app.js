/* =========================================================
   2027 연봉·퇴직금 10초 계산기 — app.js
   순수 브라우저 계산. 서버 전송·개인정보 수집 없음.
   기준(2026-12-31 확인, 2027-01-01 시행):
   · 국민연금 10%(근로자 5.0%) — 국민연금법 제88조·부칙(2025.4 개정)
     기준소득월액 하한 410,000원 · 상한 6,590,000원 (2026.7~2027.6)
   · 건강보험 7.19%(근로자 3.595%) — 건정심 2026.9.8 의결(동결)
   · 장기요양 0.9994% = 건강보험료의 13.90% — 대통령령 제37003호(2026.12.29)
   · 고용보험 실업급여 2.0%(근로자 1.0%) — 대통령령 제37053호(2026.12.31)
   · 소득세: 소득세법 시행령 별표 2 근로소득 간이세액표(2026.2.27. 개정)
   · 지방소득세: 소득세의 10%
   · 최저임금: 시간급 10,700원 / 월 2,236,300원 — 고용노동부고시 제2026-60호
   · 비과세 식대: 월 20만 원 — 소득세법 제12조(2027.1.1 시행)
   · 퇴직금: 근로자퇴직급여 보장법 제4조·제8조 (1년 이상 · 주 15시간 이상)
   ========================================================= */
(function () {
  'use strict';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var STORE_KEY = 'salary10-theme';

  /* ---------- 2027 / 2026 요율 ---------- */
  var RATE = {
    2027: { pension: 0.05, health: 0.03595, ltc: 0.139, employ: 0.01 },
    2026: { pension: 0.0475, health: 0.03595, ltc: 0.1314, employ: 0.009 }
  };
  var PENSION_MIN = 410000;
  var PENSION_MAX = 6590000;          // 2026.7.1~2027.6.30 기준소득월액 상한
  var HEALTH_MAX_WORKER = 4715790;    // 2027.1분부터 근로자 건강보험료 월 상한
  var MEAL_LIMIT = 200000;            // 2027-01-01 시행 소득세법 제12조
  var MIN_WAGE = { hourly: 10700, monthly: 2236300, hours: 209 };

  /* ---------- formatting ---------- */
  function fmt(n) { return Math.round(n).toLocaleString('ko-KR'); }
  function won(n) { return fmt(n) + '원'; }
  function floor10(n) { return Math.floor((n + 1e-6) / 10) * 10; } // 10원 미만 절사 (부동소수 오차 보정)
  function clamp(n, lo, hi) { return Math.min(Math.max(n, lo), hi); }

  /* ---------- amount inputs ---------- */
  function formatAmountInput(input) {
    var raw = input.value;
    var caret = input.selectionStart;
    if (caret === null || caret === undefined) caret = raw.length;
    var digitsBefore = raw.slice(0, caret).replace(/[^\d]/g, '').length;

    var digits = raw.replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '').slice(0, 11);
    input.dataset.value = digits;
    var formatted = digits ? Number(digits).toLocaleString('ko-KR') : '';
    input.value = formatted;

    if (document.activeElement === input) {
      var seen = 0, pos = formatted.length;
      if (digitsBefore === 0) {
        pos = 0;
      } else {
        for (var i = 0; i < formatted.length; i++) {
          if (formatted.charCodeAt(i) >= 48 && formatted.charCodeAt(i) <= 57) seen++;
          if (seen >= digitsBefore) { pos = i + 1; break; }
        }
      }
      try { input.setSelectionRange(pos, pos); } catch (e) { /* noop */ }
    }
  }

  function setupAmount(input, initial) {
    if (!input) return;
    input.dataset.value = '';
    input.addEventListener('input', function () {
      formatAmountInput(input);
      if (typeof input.onAmountChange === 'function') input.onAmountChange();
    });
    input.addEventListener('blur', function () { formatAmountInput(input); });
    input.setAmount = function (n) {
      var v = Math.max(0, Math.round(Number(n) || 0));
      var digits = v ? String(v).slice(0, 11) : '';
      input.dataset.value = digits;
      input.value = digits ? v.toLocaleString('ko-KR') : '';
    };
    input.getAmount = function () { return Number(input.dataset.value || 0); };
    if (initial) input.setAmount(initial);
  }

  /* ---------- theme ---------- */
  var themeToggle = $('#themeToggle');
  function updateThemeBtn() {
    if (!themeToggle) return;
    var dark = document.documentElement.dataset.theme === 'dark';
    themeToggle.setAttribute('aria-label', dark ? '라이트 모드로 바꾸기' : '다크 모드로 바꾸기');
    themeToggle.setAttribute('title', dark ? '라이트 모드로 바꾸기' : '다크 모드로 바꾸기');
  }
  function initTheme() {
    var saved = null;
    try { saved = localStorage.getItem(STORE_KEY); } catch (e) { saved = null; }
    var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    var theme = (saved === 'dark' || saved === 'light') ? saved : (prefersDark ? 'dark' : 'light');
    document.documentElement.dataset.theme = theme;
    updateThemeBtn();
    if (themeToggle) {
      themeToggle.addEventListener('click', function () {
        var next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
        document.documentElement.dataset.theme = next;
        try { localStorage.setItem(STORE_KEY, next); } catch (e) { /* noop */ }
        updateThemeBtn();
      });
    }
  }

  /* ---------- tabs ---------- */
  function initTabs() {
    var tabs = $$('.tab');
    function activate(tab) {
      if (!tab) return;
      tabs.forEach(function (t) {
        var on = t === tab;
        t.classList.toggle('is-active', on);
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        t.tabIndex = on ? 0 : -1;
        var panel = document.getElementById(t.getAttribute('aria-controls'));
        if (panel) panel.hidden = !on;
      });
    }
    tabs.forEach(function (t) {
      t.addEventListener('click', function () { activate(t); });
      t.addEventListener('keydown', function (e) {
        var i = tabs.indexOf(t);
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault();
          var next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
          next.focus(); activate(next);
        } else if (e.key === 'Home') { e.preventDefault(); tabs[0].focus(); activate(tabs[0]); }
        else if (e.key === 'End') { e.preventDefault(); tabs[tabs.length - 1].focus(); activate(tabs[tabs.length - 1]); }
      });
    });
    return activate;
  }

  /* ---------- clipboards ---------- */
  function legacyCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.top = '-1000px'; ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select(); ta.setSelectionRange(0, text.length);
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return legacyCopy(text); });
    }
    return Promise.resolve(legacyCopy(text));
  }
  function bindCopy(btn, msg, getText, emptyMsg) {
    if (!btn) return;
    btn.addEventListener('click', function () {
      var text = getText();
      if (!text) {
        if (msg) { msg.style.color = 'var(--muted)'; msg.textContent = emptyMsg || '먼저 금액을 입력해 주세요.'; }
        return;
      }
      copyText(text).then(function (ok) {
        var prev = btn.dataset.label || btn.textContent;
        btn.dataset.label = prev;
        if (ok) {
          if (msg) { msg.style.color = 'var(--good)'; msg.textContent = '복사됐어요. 카카오톡·메모장에 붙여넣기 하세요.'; }
          btn.textContent = '복사됨 ✓';
          setTimeout(function () { btn.textContent = prev; }, 1800);
        } else {
          if (msg) { msg.style.color = 'var(--bad)'; msg.textContent = '복사가 안 됐어요. 결과를 길게 눌러 직접 복사해 주세요.'; }
        }
      });
    });
  }

  /* =========================================================
     1) 근로소득 간이세액표 (별표 2, 2026.2.27. 개정)
     ========================================================= */
  var TAX = null;
  function loadTax() {
    if (TAX) return TAX;
    if (!window.SALARY_TAX || !window.SALARY_TAX.data) return null;
    var parts = window.SALARY_TAX.data.split(';');
    TAX = [];
    for (var c = 0; c < parts.length; c++) {
      var vals = parts[c].split('|');
      var arr = new Array(vals.length);
      for (var i = 0; i < vals.length; i++) arr[i] = parseInt(vals[i], 36) * 10;
      TAX.push(arr);
    }
    return TAX;
  }
  // 월급여액(천원) → 표 행 인덱스 (770~1,500: 5천원 간격 / 1,500~3,000: 10천원 / 3,000~10,000: 20천원)
  function taxIndex(thousand) {
    if (thousand < 1500) return Math.floor((thousand - 770) / 5);
    if (thousand < 3000) return 146 + Math.floor((thousand - 1500) / 10);
    return 296 + Math.floor((thousand - 3000) / 20);
  }
  function withholdTax(taxable, family, children) {
    var t = loadTax();
    if (!t) return 0;
    var fam = clamp(family | 0, 1, 11);
    children = Math.max(0, children | 0);
    var tax;
    if (taxable < 770000) {
      tax = 0;
    } else if (taxable < 10000000) {
      tax = t[fam - 1][taxIndex(taxable / 1000)];
    } else {
      var base = t[fam - 1][645]; // 10,000천원 행
      if (taxable <= 14000000) {
        tax = base + Math.floor((taxable - 10000000) * 0.98 * 0.35) + 25000;
      } else if (taxable <= 28000000) {
        tax = base + 1397000 + Math.floor((taxable - 14000000) * 0.98 * 0.38);
      } else if (taxable <= 30000000) {
        tax = base + 6610600 + Math.floor((taxable - 28000000) * 0.98 * 0.40);
      } else if (taxable <= 45000000) {
        tax = base + 7394600 + Math.floor((taxable - 30000000) * 0.40);
      } else if (taxable <= 87000000) {
        tax = base + 13394600 + Math.floor((taxable - 45000000) * 0.42);
      } else {
        tax = base + 31034600 + Math.floor((taxable - 87000000) * 0.45);
      }
    }
    // 8세 이상 20세 이하 자녀 세액공제 (간이세액표 기준)
    var credit = 0;
    if (children === 1) credit = 20830;
    else if (children === 2) credit = 45830;
    else if (children >= 3) credit = 45830 + (children - 2) * 33330;
    return Math.max(0, tax - credit);
  }

  /* =========================================================
     2) 연봉 · 월급 실수령액
     ========================================================= */
  function calcSalary(gross, meal, family, children, year) {
    var r = RATE[year];
    var mealFree = Math.min(Math.max(meal, 0), MEAL_LIMIT, Math.max(gross, 0));
    var taxable = Math.max(0, gross - mealFree);

    var pBase = taxable > 0 ? Math.min(taxable, PENSION_MAX) : 0;
    var pension = floor10(pBase * r.pension);
    var health = Math.min(floor10(taxable * r.health), HEALTH_MAX_WORKER);
    var ltc = Math.floor(health * r.ltc + 1e-6);
    var employ = floor10(taxable * r.employ);
    var incomeTax = withholdTax(taxable, family, children);
    var local = floor10(incomeTax * 0.1);

    var insurance = pension + health + ltc + employ;
    var taxTotal = incomeTax + local;
    var totalDeduct = insurance + taxTotal;
    var net = gross - totalDeduct;
    return {
      gross: gross, mealFree: mealFree, taxable: taxable,
      pension: pension, health: health, ltc: ltc, employ: employ,
      incomeTax: incomeTax, local: local,
      insurance: insurance, taxTotal: taxTotal, totalDeduct: totalDeduct,
      net: net
    };
  }

  var salaryState = { mode: 'annual', gross: 0, meal: 200000, family: 1, children: 0, res: null, res2026: null };

  function renderSalary() {
    var els = {
      badge: $('#salaryBadge'), pill: $('#salaryPill'),
      net: $('#netMonthly'), sub: $('#netSub'), pillRow: $('#pillRow'), hint: $('#salaryHint'),
      bGross: $('#bGross'), bMeal: $('#bMeal'), bTaxable: $('#bTaxable'),
      bPension: $('#bPension'), bHealth: $('#bHealth'), bLtc: $('#bLtc'), bEmploy: $('#bEmploy'),
      bIncomeTax: $('#bIncomeTax'), bLocal: $('#bLocal'), bTotalDeduct: $('#bTotalDeduct'),
      bNet: $('#bNet'), bNetYear: $('#bNetYear')
    };
    var pay = salaryState.mode === 'annual' ? payInput.getAmount() / 12 : payInput.getAmount();
    var gross = Math.round(pay);
    salaryState.gross = gross;

    if (!gross || gross <= 0) {
      els.badge.className = 'badge badge-idle'; els.badge.textContent = '입력 대기';
      els.net.className = 'result-amount is-idle'; els.net.textContent = '—';
      els.sub.textContent = '연봉 또는 월급을 입력하면 바로 계산돼요.';
      els.pillRow.hidden = true; els.hint.hidden = true;
      ['bGross', 'bMeal', 'bTaxable', 'bPension', 'bHealth', 'bLtc', 'bEmploy', 'bIncomeTax', 'bLocal', 'bTotalDeduct', 'bNet', 'bNetYear'].forEach(function (k) { els[k].textContent = '—'; });
      salaryState.res = null; salaryState.res2026 = null;
      return;
    }

    var res = calcSalary(gross, salaryState.meal, salaryState.family, salaryState.children, 2027);
    var res2026 = calcSalary(gross, salaryState.meal, salaryState.family, salaryState.children, 2026);
    salaryState.res = res; salaryState.res2026 = res2026;

    els.net.className = 'result-amount';
    els.net.textContent = won(res.net);
    els.sub.innerHTML = '연 실수령액 <strong>' + won(res.net * 12) + '</strong> · 월 총공제 <strong>' + won(res.totalDeduct) + '</strong> (세전 월급여 ' + won(gross) + ')';

    els.bGross.textContent = won(gross);
    els.bMeal.textContent = '−' + won(res.mealFree);
    els.bTaxable.textContent = won(res.taxable);
    els.bPension.textContent = '−' + won(res.pension);
    els.bHealth.textContent = '−' + won(res.health);
    els.bLtc.textContent = '−' + won(res.ltc);
    els.bEmploy.textContent = '−' + won(res.employ);
    els.bIncomeTax.textContent = '−' + won(res.incomeTax);
    els.bLocal.textContent = '−' + won(res.local);
    els.bTotalDeduct.textContent = '−' + won(res.totalDeduct);
    els.bNet.textContent = won(res.net);
    els.bNetYear.textContent = won(res.net * 12);

    // 배지 + 비교 필
    var over = gross - MIN_WAGE.monthly;
    var hourly = gross / MIN_WAGE.hours;
    var pills = [];
    if (over >= 0) {
      els.badge.className = 'badge badge-good'; els.badge.textContent = '2027 최저임금 이상';
      pills.push({ cls: 'is-good', text: '최저임금 월 환산 2,236,300원보다 +' + fmt(over) + '원' });
    } else {
      els.badge.className = 'badge badge-warn'; els.badge.textContent = '2027 최저임금 미달';
      pills.push({ cls: 'is-warn', text: '최저임금 월 환산 2,236,300원보다 ' + fmt(-over) + '원 낮음' });
    }
    pills.push({ cls: hourly >= MIN_WAGE.hourly ? 'is-good' : 'is-warn', text: '시급 환산 ' + won(hourly) + ' (기준 10,700원)' });

    var diff = res2026.net - res.net; // 2026년 요율이면 더 받는 금액
    if (diff > 0) pills.push({ cls: '', text: '2026년 요율이면 월 +' + fmt(diff) + '원' });
    else if (diff < 0) pills.push({ cls: '', text: '2026년 요율보다 월 +' + fmt(-diff) + '원' });
    else pills.push({ cls: '', text: '2026년 요율과 동일' });

    els.pillRow.innerHTML = '';
    pills.forEach(function (p) {
      var span = document.createElement('span');
      span.className = 'pill ' + p.cls;
      span.textContent = p.text;
      els.pillRow.appendChild(span);
    });
    els.pillRow.hidden = false;

    // 힌트박스
    var hintText = '';
    if (res.taxable >= PENSION_MAX) hintText = '월 과세대상 급여가 659만 원을 넘어 국민연금은 기준소득월액 상한(659만 원) 기준으로 계산했어요.';
    else if (res.taxable < PENSION_MIN) hintText = '과세대상 월급여가 기준소득월액 하한(41만 원)보다 적어요. 사업장가입자라면 하한 41만 원 기준(근로자 20,500원)으로 부과될 수 있어요.';
    else if (gross > 10000000) hintText = '월 1,000만 원 초과 구간은 간이세액표의 상한 계산식을 그대로 적용했어요.';
    else hintText = '';
    if (diff > 0) {
      hintText = (hintText ? hintText + ' ' : '') + '2027년 요율 인상(국민연금 4.75→5.0%, 장기요양 13.14→13.90%, 고용보험 0.9→1.0%)으로 2026년보다 월 ' + fmt(diff) + '원 적게 받아요.';
    }
    if (hintText) {
      els.hint.className = 'hintbox';
      els.hint.textContent = hintText;
      els.hint.hidden = false;
    } else {
      els.hint.hidden = true;
    }
  }

  function salaryCopyText() {
    var res = salaryState.res;
    if (!res) return '';
    var modeLabel = salaryState.mode === 'annual' ? '연봉 ' + won(payInput.getAmount()) : '월급 ' + won(payInput.getAmount());
    var lines = [
      '[2027 연봉 실수령액 계산 결과]',
      '· ' + modeLabel + ' · 세전 월급여 ' + won(res.gross),
      '· 비과세 식대 ' + won(res.mealFree) + ' → 과세대상 ' + won(res.taxable),
      '· 국민연금(5.0%): −' + won(res.pension),
      '· 건강보험(3.595%): −' + won(res.health),
      '· 장기요양(건보료×13.90%): −' + won(res.ltc),
      '· 고용보험(1.0%): −' + won(res.employ),
      '· 소득세: −' + won(res.incomeTax) + ' / 지방소득세: −' + won(res.local),
      '· 총 공제액: −' + won(res.totalDeduct),
      '· 월 실수령액: ' + won(res.net),
      '· 연 실수령액: ' + won(res.net * 12),
      '· 2027 최저임금 월 환산 2,236,300원 대비 ' + (res.gross >= MIN_WAGE.monthly ? '+' : '−') + fmt(Math.abs(res.gross - MIN_WAGE.monthly)) + '원',
      '· 부양가족 ' + salaryState.family + '명 / 8~20세 자녀 ' + salaryState.children + '명',
      '※ 2027년 요율(2027-01-01 시행) 기준 참고용 · 세무 자문 아님',
      'https://ss08089787-netizen.github.io/salary-check-2027/'
    ];
    return lines.join('\n');
  }

  var payInput;
  function initSalary() {
    payInput = $('#pay');
    setupAmount(payInput);
    var mealInput = $('#meal');
    setupAmount(mealInput, 200000);
    var familySel = $('#family');
    var childrenSel = $('#children');

    function readForm() {
      salaryState.meal = mealInput.getAmount();
      salaryState.family = Number(familySel.value) || 1;
      salaryState.children = Number(childrenSel.value) || 0;
      renderSalary();
    }

    payInput.onAmountChange = renderSalary;

    $$('input[name="mode"]').forEach(function (radio) {
      radio.addEventListener('change', function () {
        salaryState.mode = radio.checked ? radio.value : salaryState.mode;
        var annual = salaryState.mode === 'annual';
        $('#payLabel').innerHTML = annual ? '연봉 <span class="unit">세전 · 비과세 포함</span>' : '월급 <span class="unit">세전 · 비과세 포함</span>';
        $('#payHelp').textContent = annual ? '세전 연봉(상여 포함). 12로 나눠 월 급여로 계산해요.' : '세전 월 급여(상여 포함). 그대로 월 실수령액을 계산해요.';
        payInput.placeholder = annual ? '예: 40,000,000' : '예: 3,500,000';
        $('#chipsAnnual').hidden = !annual;
        $('#chipsMonthly').hidden = annual;
        payInput.value = ''; payInput.dataset.value = '';
        renderSalary();
        payInput.focus();
      });
    });

    function bindChips(container) {
      $$('.chip', container).forEach(function (chip) {
        chip.addEventListener('click', function () {
          payInput.setAmount(chip.dataset.value);
          renderSalary();
        });
      });
    }
    bindChips($('#chipsAnnual'));
    bindChips($('#chipsMonthly'));

    mealInput.addEventListener('input', readForm);
    familySel.addEventListener('change', readForm);
    childrenSel.addEventListener('change', readForm);

    bindCopy($('#copySalaryBtn'), $('#copySalaryMsg'), salaryCopyText, '먼저 연봉 또는 월급을 입력해 주세요.');

    // 딥링크: ?pay=40000000&mode=annual
    try {
      var q = new URLSearchParams(window.location.search);
      if (q.get('mode') === 'monthly') {
        var r = document.querySelector('input[name="mode"][value="monthly"]');
        if (r) { r.checked = true; r.dispatchEvent(new Event('change')); }
      }
      if (q.get('pay')) { payInput.setAmount(Number(q.get('pay')) || 0); }
      if (q.get('meal') !== null && q.get('meal') !== '') { mealInput.setAmount(Number(q.get('meal')) || 0); }
      if (q.get('family')) familySel.value = String(clamp(Number(q.get('family')) || 1, 1, 11));
      if (q.get('children')) childrenSel.value = String(clamp(Number(q.get('children')) || 0, 0, 5));
    } catch (e) { /* noop */ }

    renderSalary();
  }

  /* =========================================================
     3) 퇴직금
     ========================================================= */
  function parseDate(str) {
    if (!str) return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
    if (!m) return null;
    var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    if (d.getMonth() !== Number(m[2]) - 1 || d.getDate() !== Number(m[3])) return null;
    return d;
  }
  function dayDiff(a, b) { return Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 86400000); }
  function startOfAvgPeriod(leave) {
    var y = leave.getFullYear(), m = leave.getMonth() - 3, d = leave.getDate();
    var last = new Date(y, m + 1, 0).getDate();
    var base = new Date(y, m, Math.min(d, last));
    base.setDate(base.getDate() + 1);
    return base;
  }
  function tenureText(days) {
    var years = Math.floor(days / 365);
    var rem = days - years * 365;
    var months = Math.floor(rem / 30.4375);
    return years + '년 ' + months + '개월 (' + fmt(days) + '일)';
  }

  function calcSeverance(hire, leave, p1, p2, p3, bonus, leavePay, weekly) {
    var days = dayDiff(hire, leave) + 1;
    if (days < 1) return null;
    var start3 = startOfAvgPeriod(leave);
    var days3 = dayDiff(start3, leave) + 1;
    var monthsPay = p1 + p2 + p3;
    var bonusAdd = Math.round(bonus * 3 / 12);
    var leaveAdd = Math.round(leavePay * 3 / 12);
    var wageTotal = monthsPay + bonusAdd + leaveAdd;
    var avgDaily = days3 > 0 ? wageTotal / days3 : 0;
    var raw = avgDaily * 30 * days / 365;
    var eligible = days >= 365 && weekly >= 15;
    return {
      days: days, start3: start3, days3: days3,
      monthsPay: monthsPay, bonusAdd: bonusAdd, leaveAdd: leaveAdd,
      wageTotal: wageTotal, avgDaily: avgDaily,
      severance: eligible ? Math.floor(raw) : 0,
      raw: raw, eligible: eligible, tenureDaysOk: days >= 365, weeklyOk: weekly >= 15
    };
  }

  var sevState = { res: null, weekly: 40, hire: null, leave: null };

  function renderSeverance() {
    var els = {
      badge: $('#sevBadge'), amount: $('#sevAmount'), sub: $('#sevSub'), pillRow: $('#sevPillRow'), hint: $('#sevHint'),
      daysTotal: $('#sDaysTotal'), tenure: $('#sTenure'), monthsPay: $('#sMonthsPay'), bonusAdd: $('#sBonusAdd'),
      leaveAdd: $('#sLeaveAdd'), wageTotal: $('#sWageTotal'), days3: $('#sDays3'), avgDaily: $('#sAvgDaily'), sev: $('#sSeverance')
    };
    var hire = parseDate($('#hireDate').value);
    var leave = parseDate($('#leaveDate').value);
    var p1 = pay1Input.getAmount(), p2 = pay2Input.getAmount(), p3 = pay3Input.getAmount();
    var bonus = bonusInput.getAmount(), leavePay = leavePayInput.getAmount();
    var weekly = Number($('#weeklyHours').value) || 0;
    sevState.weekly = weekly; sevState.hire = hire; sevState.leave = leave;

    function reset() {
      els.badge.className = 'badge badge-idle'; els.badge.textContent = '입력 대기';
      els.amount.className = 'result-amount is-idle'; els.amount.textContent = '—';
      els.sub.textContent = '입사일·퇴사일과 최근 3개월 급여를 넣으면 바로 계산돼요.';
      els.pillRow.hidden = true; els.hint.hidden = true;
      ['daysTotal', 'tenure', 'monthsPay', 'bonusAdd', 'leaveAdd', 'wageTotal', 'days3', 'avgDaily', 'sev'].forEach(function (k) { els[k].textContent = '—'; });
      sevState.res = null;
    }

    if (!hire || !leave || hire > leave) {
      reset();
      if (hire && leave && hire > leave) {
        els.badge.className = 'badge badge-warn'; els.badge.textContent = '날짜 확인';
        els.sub.textContent = '퇴사일이 입사일보다 빠르면 계산할 수 없어요.';
      }
      return;
    }
    if (!(p1 + p2 + p3)) { reset(); return; }

    var res = calcSeverance(hire, leave, p1, p2, p3, bonus, leavePay, weekly);
    if (!res) { reset(); return; }
    sevState.res = res;

    els.daysTotal.textContent = fmt(res.days) + '일';
    els.tenure.textContent = tenureText(res.days);
    els.monthsPay.textContent = won(res.monthsPay);
    els.bonusAdd.textContent = '+' + won(res.bonusAdd);
    els.leaveAdd.textContent = '+' + won(res.leaveAdd);
    els.wageTotal.textContent = won(res.wageTotal);
    els.days3.textContent = res.days3 + '일 (' + (res.start3.getMonth() + 1) + '/' + res.start3.getDate() + '~' + (leave.getMonth() + 1) + '/' + leave.getDate() + ')';
    els.avgDaily.textContent = won(res.avgDaily);
    els.sev.textContent = won(res.severance);

    if (res.eligible) {
      els.badge.className = 'badge badge-good'; els.badge.textContent = '퇴직금 수급 가능';
      els.amount.className = 'result-amount';
      els.amount.textContent = won(res.severance);
      els.sub.innerHTML = '근속 <strong>' + tenureText(res.days) + '</strong> · 1일 평균임금 <strong>' + won(res.avgDaily) + '</strong>';
    } else {
      els.badge.className = 'badge badge-warn'; els.badge.textContent = '퇴직금 수급 불가';
      els.amount.className = 'result-amount is-idle';
      els.amount.textContent = '0원';
      els.sub.innerHTML = res.tenureDaysOk ? '주 ' + weekly + '시간 근무로는 법정 퇴직금이 없어요.' : '근속 1년 미만이라 법정 퇴직금이 없어요. (' + fmt(res.days) + '일)';
    }

    var pills = [];
    pills.push({ cls: res.tenureDaysOk ? 'is-good' : 'is-warn', text: res.tenureDaysOk ? '1년 이상 근로 ✓' : '1년 미만 (' + fmt(res.days) + '일)' });
    pills.push({ cls: res.weeklyOk ? 'is-good' : 'is-warn', text: res.weeklyOk ? '주 ' + weekly + '시간 (15시간 이상)' : '주 ' + weekly + '시간 (15시간 미만)' });
    pills.push({ cls: '', text: '평균임금 × 30일 × ' + fmt(res.days) + '/365' });
    els.pillRow.innerHTML = '';
    pills.forEach(function (p) {
      var s = document.createElement('span');
      s.className = 'pill ' + p.cls; s.textContent = p.text; els.pillRow.appendChild(s);
    });
    els.pillRow.hidden = false;

    if (res.eligible) {
      els.hint.className = 'hintbox good';
      els.hint.textContent = '퇴직금은 퇴직한 날부터 14일 이내에 지급하는 게 원칙이에요(근로자퇴직급여 보장법 제9조). 위 금액은 세전이며, 퇴직소득세는 근속연수·퇴직금에 따라 따로 떼요.';
      els.hint.hidden = false;
    } else if (!res.tenureDaysOk) {
      els.hint.className = 'hintbox bad';
      els.hint.textContent = '계속 근로 기간이 1년 미만이면 법정 퇴직금을 받을 수 없어요(근로자퇴직급여 보장법 제4조). 1년 이상 근무하면 1년에 30일분 이상의 평균임금을 퇴직금으로 계산해요.';
      els.hint.hidden = false;
    } else {
      els.hint.className = 'hintbox bad';
      els.hint.textContent = '4주를 평균한 주 소정근로시간이 15시간 미만이면 퇴직금 지급 대상이 아니에요(근로자퇴직급여 보장법 제4조).';
      els.hint.hidden = false;
    }
  }

  function severanceCopyText() {
    var res = sevState.res;
    if (!res) return '';
    var hire = sevState.hire, leave = sevState.leave;
    function ymd(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
    var lines = [
      '[2027 퇴직금 계산 결과]',
      '· 입사일 ' + ymd(hire) + ' / 퇴사일 ' + ymd(leave) + ' · 재직 ' + fmt(res.days) + '일 (' + tenureText(res.days) + ')',
      '· 주당 소정근로시간 ' + sevState.weekly + '시간 → ' + (res.eligible ? '퇴직금 수급 가능' : '퇴직금 수급 불가'),
      '· 최근 3개월 급여 합계 ' + won(res.monthsPay),
      '· 상여금 가산(+3/12) ' + won(res.bonusAdd) + ' / 연차수당 가산(+3/12) ' + won(res.leaveAdd),
      '· 3개월 임금 총액 ' + won(res.wageTotal) + ' ÷ ' + res.days3 + '일 = 1일 평균임금 ' + won(res.avgDaily),
      '· 예상 퇴직금(세전): ' + won(res.severance),
      '※ 평균임금 × 30일 × 재직일수/365 · 참고용, 노무 자문 아님',
      'https://ss08089787-netizen.github.io/salary-check-2027/'
    ];
    return lines.join('\n');
  }

  var pay1Input, pay2Input, pay3Input, bonusInput, leavePayInput;
  function initSeverance() {
    pay1Input = $('#pay1');
    pay2Input = $('#pay2'); pay3Input = $('#pay3');
    setupAmount(pay1Input); setupAmount(pay2Input); setupAmount(pay3Input);
    bonusInput = $('#bonus'); leavePayInput = $('#leavePay');
    setupAmount(bonusInput); setupAmount(leavePayInput);

    // 첫 칸에 입력하면 비어 있는 다른 칸을 같은 금액으로 채움
    pay1Input.addEventListener('input', function () {
      var v = pay1Input.getAmount();
      if (!pay2Input.dataset.touched) pay2Input.setAmount(v);
      if (!pay3Input.dataset.touched) pay3Input.setAmount(v);
      renderSeverance();
    });
    [pay2Input, pay3Input].forEach(function (inp) {
      inp.addEventListener('input', function () { inp.dataset.touched = '1'; renderSeverance(); });
    });
    ['#hireDate', '#leaveDate', '#weeklyHours'].forEach(function (sel) {
      var el = $(sel);
      if (el) el.addEventListener('input', renderSeverance);
      if (el) el.addEventListener('change', renderSeverance);
    });
    bonusInput.addEventListener('input', renderSeverance);
    leavePayInput.addEventListener('input', renderSeverance);

    bindCopy($('#copySevBtn'), $('#copySevMsg'), severanceCopyText, '먼저 근무 기간과 급여를 입력해 주세요.');

    renderSeverance();
  }

  /* =========================================================
     유입 경로(?ref=·utm_*) → 크몽 CTA UTM 자동 부착
     ?ref=xxx 로 들어오면 utm_source=xxx · utm_campaign=salary_check_2027 로 붙는다.
     개인정보 수집 0 · 서버 전송 없음 · sessionStorage에만 임시 저장
     ========================================================= */
  var ATTR_KEY = 'salary2027-attr-v1';
  var ATTR_CAMPAIGN = 'salary_check_2027';
  var REF_MAP = {
    hub:           { source: 'hub', medium: 'referral' },
    thread_salary: { source: 'threads', medium: 'thread_salary' },
    threads:       { source: 'threads', medium: 'organic' },
    threads_bio:   { source: 'threads', medium: 'bio' },
    kin:           { source: 'naver_kin', medium: 'answer' },
    blog:          { source: 'naver_blog', medium: 'post' },
    slack:         { source: 'slack', medium: 'internal' }
  };

  function cleanParam(v, max) {
    if (!v) return '';
    v = String(v).trim().toLowerCase().replace(/[^a-z0-9_\-]/g, '_').replace(/_+/g, '_').replace(/^_+|_+$/g, '');
    return v.slice(0, max || 40);
  }

  function parseSearch(search) {
    var out = {};
    var s = String(search || '');
    if (s.charAt(0) === '?') s = s.slice(1);
    if (!s) return out;
    s.split('&').forEach(function (kv) {
      if (!kv) return;
      var i = kv.indexOf('=');
      var k = i === -1 ? kv : kv.slice(0, i);
      var v = i === -1 ? '' : kv.slice(i + 1);
      try { k = decodeURIComponent(k.replace(/\+/g, ' ')); v = decodeURIComponent(v.replace(/\+/g, ' ')); } catch (e) { /* noop */ }
      out[k] = v;
    });
    return out;
  }

  /* URL 검색어·저장값(JSON)에서 유입 속성 결정 (순수 함수) */
  function resolveAttribution(search, savedJson) {
    var q = parseSearch(search);
    var ref = cleanParam(q.ref, 40);
    var us = cleanParam(q.utm_source, 40);
    var um = cleanParam(q.utm_medium, 40);
    var uc = cleanParam(q.utm_campaign, 40);
    if (ref || us || um || uc) {
      var mapped = ref && REF_MAP[ref] ? REF_MAP[ref] : null;
      return {
        ref: ref,
        source: us || (mapped ? mapped.source : (ref || 'direct')),
        medium: um || (mapped ? mapped.medium : (ref ? 'referral' : 'organic')),
        campaign: uc || ATTR_CAMPAIGN
      };
    }
    if (savedJson) {
      try {
        var saved = typeof savedJson === 'string' ? JSON.parse(savedJson) : savedJson;
        if (saved && (saved.ref || saved.source)) {
          return {
            ref: cleanParam(saved.ref, 40),
            source: cleanParam(saved.source, 40) || 'direct',
            medium: cleanParam(saved.medium, 40) || 'organic',
            campaign: cleanParam(saved.campaign, 40) || ATTR_CAMPAIGN
          };
        }
      } catch (e) { /* noop */ }
    }
    return { ref: '', source: 'direct', medium: 'organic', campaign: ATTR_CAMPAIGN };
  }

  var CTA_BASE = {
    t7: 'https://www.postype.com/@lacointechnote/post/24091010'
  };

  function buildCtaUrl(id, place, attr) {
    var cid = cleanParam(id, 20);
    var plc = cleanParam(place, 20) || 'cta';
    var a = attr || { source: 'direct', medium: 'organic', campaign: ATTR_CAMPAIGN };
    var base = CTA_BASE[cid] || ('https://kmong.com/gig/' + cid);
    return base +
      '?utm_source=' + encodeURIComponent(a.source) +
      '&utm_medium=' + encodeURIComponent(a.medium) +
      '&utm_campaign=' + encodeURIComponent(a.campaign) +
      '&utm_content=' + encodeURIComponent(cid + '_' + plc);
  }

  function loadAttr() {
    var saved = null;
    try { saved = sessionStorage.getItem(ATTR_KEY); } catch (e) { saved = null; }
    var attr = resolveAttribution(window.location.search, saved);
    if (window.location.search) {
      try { sessionStorage.setItem(ATTR_KEY, JSON.stringify(attr)); } catch (e) { /* noop */ }
    }
    return attr;
  }

  function applyCtaAttribution() {
    var attr = loadAttr();
    $$('a[data-cta]').forEach(function (a) {
      var id = a.getAttribute('data-cta');
      var place = a.getAttribute('data-cta-place') || 'cta';
      a.href = buildCtaUrl(id, place, attr);
      a.setAttribute('data-cta-ref', attr.ref || 'direct');
    });
    document.documentElement.setAttribute('data-cta-ref', attr.ref || 'direct');
    document.documentElement.setAttribute('data-cta-source', attr.source);
  }

  /* ---------- init ---------- */
  function applyDeepLink(activateTab) {
    try {
      var q = new URLSearchParams(window.location.search);
      if (q.get('tab') === 'severance' && activateTab) activateTab($('#tab-severance'));
      var hire = $('#hireDate'), leave = $('#leaveDate');
      if (q.get('hire') && parseDate(q.get('hire'))) hire.value = q.get('hire');
      if (q.get('leave') && parseDate(q.get('leave'))) leave.value = q.get('leave');
      if (q.get('pay1')) { pay1Input.setAmount(Number(q.get('pay1')) || 0); pay1Input.dispatchEvent(new Event('input')); }
      if (q.get('pay2')) { var e2 = $('#pay2'); e2.setAmount(Number(q.get('pay2')) || 0); e2.dataset.touched = '1'; }
      if (q.get('pay3')) { var e3 = $('#pay3'); e3.setAmount(Number(q.get('pay3')) || 0); e3.dataset.touched = '1'; }
      if (q.get('bonus')) { bonusInput.setAmount(Number(q.get('bonus')) || 0); }
      if (q.get('leavePay')) { leavePayInput.setAmount(Number(q.get('leavePay')) || 0); }
      if (q.get('weekly') !== null && q.get('weekly') !== '') { $('#weeklyHours').value = String(Number(q.get('weekly')) || 0); }
      renderSeverance();
    } catch (e) { /* noop */ }
  }

  function init() {
    initTheme();
    applyCtaAttribution();
    var activateTab = initTabs();
    loadTax();
    initSalary();
    initSeverance();
    applyDeepLink(activateTab);
  }
  function boot() {
    try { init(); document.documentElement.dataset.js = 'ok'; }
    catch (e) { document.documentElement.dataset.js = 'err:' + (e && e.message ? e.message : e); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
