(function(){
  // ===== Sidebar navigation, collapse, reading position and per-chapter progress =====
  var sidebar = document.getElementById('sidebar');
  if (!sidebar) return;
  var html = document.documentElement, body = document.body;
  var PFX = 'baudit-guide:';
  function lsGet(k){ try { return localStorage.getItem(PFX + k); } catch (e) { return null; } }
  function lsSet(k, v){ try { localStorage.setItem(PFX + k, v); } catch (e) {} }
  function lsDel(k){ try { localStorage.removeItem(PFX + k); } catch (e) {} }
  function lsJson(k, def){ try { var v = JSON.parse(lsGet(k)); return v == null ? def : v; } catch (e) { return def; } }
  function lsList(k){ var v = lsJson(k, []); return Array.isArray(v) ? v : []; }

  var LINE = 120;                 // reading line: px below the viewport top
  var loadT = Date.now();
  var tree = sidebar.querySelector('.sb-tree');
  var showBtn = document.getElementById('sbShow');
  var scrim = document.getElementById('sbScrim');
  var mqDesk = window.matchMedia('(min-width:1024px)');
  var mqDrawer = window.matchMedia('(min-width:760px) and (max-width:1023.98px)');
  function qa(sel, root){ return [].slice.call((root || document).querySelectorAll(sel)); }
  function goTo(id, noHist, y){ if (window.goTo) return window.goTo(id, noHist, y); var t = document.getElementById(id); if (t) t.scrollIntoView({block:'start'}); }
  function aligning(){ return !!(window.goTo && window.goTo.aligning && window.goTo.aligning()); }

  // ---------- state ----------
  var seen = new Set(lsList('seen'));
  var done = new Set(lsList('done'));
  var last = lsJson('last', null);
  if (!last || typeof last.id !== 'string') last = null;

  // ---------- sidebar index ----------
  var linkMap = {};
  qa('[data-t]', sidebar).forEach(function(a){ linkMap[a.getAttribute('data-t')] = a; });
  var chaps = qa('.sb-ch', sidebar);
  var artIds = {};
  chaps.forEach(function(ch){
    artIds[ch.getAttribute('data-chap')] = qa('.sb-arts a', ch).map(function(a){ return a.getAttribute('data-t'); }).filter(function(t){ return t.indexOf('qs-') !== 0; });
  });

  // ---------- collapse (desktop) / drawer (tablet) ----------
  if (html.classList.contains('nav-off')) body.classList.add('nav-off');
  function isOff(){ return html.classList.contains('nav-off'); }
  function syncShow(){
    if (!showBtn) return;
    var open = mqDesk.matches ? !isOff() : body.classList.contains('sb-open');
    showBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  function setOff(off){
    var p = mqDesk.matches ? pos() : null;
    html.classList.toggle('nav-off', off);
    body.classList.toggle('nav-off', off);
    if (off) lsSet('nav-off', '1'); else lsDel('nav-off');
    syncShow();
    // the column width changes for ~0.45s: keep the reading place anchored while the layout settles
    if (p && p.el.id) goTo(p.el.id, true, LINE - p.offset);
    if (!off) setTimeout(function(){ var a = tree.querySelector('.sb-link.active, .sb-ch-link.active'); if (a) ensureVisible(a); }, 480);
  }
  function setDrawer(open){
    body.classList.toggle('sb-open', open);
    syncShow();
    if (open) { var a = tree.querySelector('.sb-link.active, .sb-ch-link.active'); if (a) ensureVisible(a, true); }
  }
  if (showBtn) showBtn.addEventListener('click', function(){
    if (mqDesk.matches) setOff(false); else setDrawer(!body.classList.contains('sb-open'));
  });
  var hideBtn = sidebar.querySelector('[data-sb="hide"]');
  if (hideBtn) hideBtn.addEventListener('click', function(){ if (mqDesk.matches) setOff(true); else setDrawer(false); });
  if (scrim) scrim.addEventListener('click', function(){ setDrawer(false); });
  sidebar.addEventListener('click', function(e){
    if (mqDrawer.matches && e.target.closest('a[href^="#"], [data-continue]')) setDrawer(false);
  });
  document.addEventListener('keydown', function(e){
    if (e.key === 'Escape' && body.classList.contains('sb-open')) setDrawer(false);
    if (e.key === '[' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      var t = e.target, tn = t && t.tagName;
      if (tn === 'INPUT' || tn === 'TEXTAREA' || tn === 'SELECT' || (t && t.isContentEditable)) return;
      if (mqDesk.matches) setOff(!isOff()); else if (mqDrawer.matches) setDrawer(!body.classList.contains('sb-open'));
    }
  });
  var onMq = function(){ if (mqDesk.matches) body.classList.remove('sb-open'); syncShow(); };
  if (mqDesk.addEventListener) { mqDesk.addEventListener('change', onMq); } else if (mqDesk.addListener) { mqDesk.addListener(onMq); }
  syncShow();

  // chapter expand / collapse by hand
  chaps.forEach(function(ch){
    var tg = ch.querySelector('.sb-tg');
    tg.addEventListener('click', function(){
      var open = !ch.classList.contains('open');
      ch.classList.toggle('open', open);
      tg.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) ch.setAttribute('data-man', ''); else ch.removeAttribute('data-man');
    });
  });
  function openChapter(target){
    chaps.forEach(function(ch){
      var open = ch === target || ch.hasAttribute('data-man');
      ch.classList.toggle('open', open);
      ch.querySelector('.sb-tg').setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }

  function ensureVisible(a, center){
    if (!tree.offsetParent || !a.offsetParent) return;
    var tr = tree.getBoundingClientRect(), r = a.getBoundingClientRect();
    if (center || r.top < tr.top + 36 || r.bottom > tr.bottom - 36) tree.scrollTop += (r.top - tr.top) - tr.height / 3;
  }

  // ---------- progress ----------
  function persistSets(){ lsSet('seen', JSON.stringify(Array.from(seen))); lsSet('done', JSON.stringify(Array.from(done))); }
  var doneCountEl = sidebar.querySelector('[data-done-count]'), doneBarEl = sidebar.querySelector('[data-done-bar]');
  var doneBtns = qa('[data-done-ch]');
  var tickBtns = qa('[data-sb-done]');   // round toggles in the sidebar tree and the mobile sheet
  function refreshProgress(){
    var nd = 0;
    chaps.forEach(function(ch){
      var cid = ch.getAttribute('data-chap'), ids = artIds[cid] || [], n = 0;
      ids.forEach(function(id){ if (seen.has(id)) n++; });
      var isDone = done.has(cid); if (isDone) nd++;
      if (isDone) ch.setAttribute('data-done', ''); else ch.removeAttribute('data-done');
      ch.querySelector('[data-cnt]').textContent = n + '/' + ids.length;
      var mp = document.querySelector('.mprog[data-mp="' + cid + '"]');
      if (mp) { mp.textContent = n + '/' + ids.length + (isDone ? ' ✓' : ''); mp.classList.toggle('done', isDone); }
    });
    var total = chaps.length;
    if (doneCountEl) doneCountEl.textContent = 'הושלמו ' + nd + ' מתוך ' + total + ' פרקים';
    if (doneBarEl) doneBarEl.style.width = (total ? nd / total * 100 : 0) + '%';
    doneBtns.forEach(function(b){
      var on = done.has(b.getAttribute('data-done-ch'));
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.textContent = on ? '✓ הושלם · ביטול' : (b.classList.contains('done-sm') ? 'סימון כהושלם' : 'סימון הפרק כהושלם');
    });
    tickBtns.forEach(function(b){
      var on = done.has(b.getAttribute('data-sb-done')), t = b.getAttribute('data-title') || '';
      var label = (on ? 'ביטול סימון הפרק ״' : 'סימון הפרק ״') + t + (on ? '״ כהושלם' : '״ כהושלם');
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.setAttribute('aria-label', label); b.title = label;
    });
  }
  function toggleDone(cid){
    if (done.has(cid)) done.delete(cid); else done.add(cid);
    persistSets(); refreshProgress();
  }
  tickBtns.forEach(function(b){
    b.addEventListener('click', function(e){
      e.preventDefault(); e.stopPropagation();
      toggleDone(b.getAttribute('data-sb-done'));
    });
  });
  doneBtns.forEach(function(b){
    b.addEventListener('click', function(){ toggleDone(b.getAttribute('data-done-ch')); });
  });
  var resetBtn = sidebar.querySelector('[data-reset]');
  if (resetBtn) resetBtn.addEventListener('click', function(){
    if (!confirm('למחוק את כל ההתקדמות: פרקים שסומנו כהושלמו, מאמרים שנצפו ונקודת ההמשך השמורה?')) return;
    seen = new Set(); done = new Set(); last = null;
    ['seen', 'done', 'last'].forEach(lsDel);   // reading progress only: the sidebar open/collapsed preference stays
    refreshProgress(); refreshContinue(); markHere();
  });

  // ---------- where am I ----------
  var secs = qa('section.chapter').map(function(s){ return { el: s, items: qa('article.standard, .qs, article.qcase', s) }; });
  function shown(r){ return r.width > 0 || r.height > 0; }
  // innermost article / question card / question bank (else the chapter) at the reading line, plus the line's offset inside it
  function pos(){
    var y = LINE, sec = null, i;
    for (i = 0; i < secs.length; i++) {
      var r = secs[i].el.getBoundingClientRect();
      if (shown(r) && r.top <= y) sec = secs[i]; else if (shown(r)) break;
    }
    if (!sec) return null;
    var best = sec.el, bt = sec.el.getBoundingClientRect().top;
    for (i = 0; i < sec.items.length; i++) {
      var ir = sec.items[i].getBoundingClientRect();
      if (!shown(ir)) continue;
      if (ir.top <= y) { best = sec.items[i]; bt = ir.top; } else break;
    }
    return { el: best, offset: y - bt, sec: sec.el };
  }
  function linkIdOf(el, sec){
    var id = el.id;
    if (el.matches('article.qcase')) { var q = el.closest('.qs'); id = q ? q.id : sec.id; }
    return linkMap[id] ? id : sec.id;
  }
  var curEl = undefined, curSec = null, seenTimer = 0, activeA = null;
  function setActive(linkId){
    if (activeA) activeA.classList.remove('active');
    qa('.sb-ch.active', sidebar).forEach(function(c){ c.classList.remove('active'); });
    var a = linkMap[linkId] || null; activeA = a;
    if (!a) return;
    a.classList.add('active');
    var ch = a.closest('.sb-ch');
    if (ch) ch.classList.add('active');
    var secKey = ch ? ch.getAttribute('data-chap') : linkId;
    if (secKey !== curSec) { curSec = secKey; openChapter(ch); }
    ensureVisible(a);
  }
  function markSeen(id){
    if (seen.has(id)) return;
    seen.add(id); persistSets(); refreshProgress();
  }
  function spy(){
    var p = pos();
    var el = p ? p.el : null;
    if (el === curEl) return;
    curEl = el;
    clearTimeout(seenTimer);
    if (!el) { setActive('top'); return; }
    setActive(linkIdOf(el, p.sec));
    if (el.matches('article.standard')) {
      seenTimer = setTimeout(function(){ if (curEl === el && !document.hidden) markSeen(el.id); }, 5000);
    }
  }

  // ---------- saved reading position ----------
  var userMoved = false, lastInput = 0, pointerDown = false;
  function touchInput(){ lastInput = Date.now(); }
  ['wheel', 'touchmove', 'keydown'].forEach(function(ev){ window.addEventListener(ev, touchInput, { passive: true }); });
  ['mousedown', 'touchstart'].forEach(function(ev){ window.addEventListener(ev, function(){ pointerDown = true; touchInput(); }, { passive: true }); });
  ['mouseup', 'touchend', 'touchcancel', 'blur'].forEach(function(ev){ window.addEventListener(ev, function(){ pointerDown = false; touchInput(); }, { passive: true }); });

  function savePos(){
    if (!userMoved || Date.now() - loadT < 1000 || aligning()) return;
    var p = pos(); if (!p || !p.el.id) return;
    last = { id: p.el.id, offset: Math.round(p.offset), t: Date.now() };
    lsSet('last', JSON.stringify(last));
    // an old #hash would win over the saved place on the next visit: drop it once the user has read on from it
    if (location.hash) {
      var h = decodeURIComponent(location.hash.slice(1)), ht = document.getElementById(h);
      if (h !== p.el.id && !(ht && (ht.contains(p.el) || p.el.contains(ht)))) { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} }
    }
    refreshContinue(); markHere();
  }
  var saveTimer = 0;
  function scheduleSave(){
    if (saveTimer) return;
    saveTimer = setTimeout(function(){
      saveTimer = 0;
      if (userMoved && aligning()) { scheduleSave(); return; }   // still re-aligning after a jump: try again
      savePos();
    }, 1000);
  }
  var tick = false, idleTimer = 0;
  window.addEventListener('scroll', function(){
    if (pointerDown || Date.now() - lastInput < 2000) userMoved = true;
    if (!tick) { tick = true; requestAnimationFrame(function(){ tick = false; spy(); }); }
    if (userMoved) {
      scheduleSave();                                   // at most once a second while scrolling...
      clearTimeout(idleTimer); idleTimer = setTimeout(function(){ if (!aligning()) savePos(); }, 400);   // ...and once more when it stops
    }
  }, { passive: true });
  document.addEventListener('visibilitychange', function(){ if (document.hidden) savePos(); });
  window.addEventListener('pagehide', savePos);
  window.addEventListener('resize', function(){ spy(); });

  // ---------- "continue where I stopped" ----------
  var contBtns = qa('[data-continue]');
  var heroCont = document.querySelector('.hero-continue');
  function plainText(el){ return el ? el.textContent.replace(/\s+/g, ' ').trim() : ''; }
  function labelFor(id){
    var el = document.getElementById(id); if (!el) return null;
    var sec = el.closest('section.chapter') || el;
    var chap = plainText(sec.querySelector('h2'));
    var item = '';
    if (el.matches('article.standard')) item = plainText(el.querySelector('.standard-header h3'));
    else if (el.matches('.qs')) item = 'שאלות מבחינות';
    else if (el.matches('article.qcase')) item = plainText(el.querySelector('.qc-title h5'));
    return item ? chap + ' · ' + item : chap;
  }
  function refreshContinue(){
    var label = last ? labelFor(last.id) : null;
    contBtns.forEach(function(b){
      b.disabled = !label;
      var s = b.querySelector('[data-continue-sub]');
      if (s) s.textContent = label || 'עדיין אין מקום שמור';
    });
    if (heroCont) heroCont.hidden = !label;
  }
  function markHere(){
    qa('.here', sidebar).forEach(function(a){ a.classList.remove('here'); });
    if (!last) return;
    var el = document.getElementById(last.id); if (!el) return;
    var sec = el.closest('section.chapter') || el;
    var a = linkMap[linkIdOf(el, sec)];
    if (a) a.classList.add('here');
  }
  function doContinue(){
    if (!last) return;
    var el = document.getElementById(last.id); if (!el) return;
    if (mqDrawer.matches) setDrawer(false);
    var off = last.offset, h = el.offsetHeight;
    if (off > h) off = Math.max(0, h - 20);      // the card may be shorter now (e.g. a solution that was open is closed)
    userMoved = true;
    goTo(last.id, false, LINE - off);
  }
  document.addEventListener('click', function(e){
    var b = e.target.closest && e.target.closest('[data-continue]');
    if (!b || b.disabled) return;
    if (b.closest('.msheet')) { body.classList.remove('sheet-open'); setTimeout(doContinue, 250); }
    else doContinue();
  });

  refreshProgress(); refreshContinue(); markHere();
  spy();
  window.addEventListener('load', function(){ spy(); });
})();
