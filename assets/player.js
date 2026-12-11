/* ============================================================
   پخش‌کنندهٔ پادکست یادداشت‌ها — منطق مشترک صفحهٔ خانه و مقاله‌ها.
   دادهٔ قسمت‌ها در assets/podcasts.js است (window.PODCAST_EPISODES)؛
   این فایل فقط از همان داده می‌خواند و برای قسمت تازه نیازی به
   ویرایش ندارد. هیچ وابستگی بیرونی (CDN) ندارد.
   ============================================================ */
(function(){
  'use strict';

  var FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
  var RATES = [0.75, 1, 1.25, 1.5, 2];
  var players = []; /* همهٔ پخش‌کننده‌های زندهٔ صفحه؛ فقط یکی هم‌زمان پخش می‌شود */

  function faNum(n){
    return String(n).replace(/[0-9]/g, function(d){ return FA_DIGITS[+d]; }).replace(/\./g, '٫');
  }
  function fmtTime(sec){
    if(!isFinite(sec) || sec == null || sec < 0) sec = 0;
    sec = Math.floor(sec);
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    var mm = (h > 0 && m < 10 ? '۰' : '') + faNum(m);
    var ss = (s < 10 ? '۰' : '') + faNum(s);
    return (h > 0 ? faNum(h) + ':' : '') + mm + ':' + ss;
  }
  function esc(s){
    return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }
  function store(key, value){
    try{
      if(value === undefined) return localStorage.getItem(key);
      if(value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    }catch(e){ return null; }
  }

  var ICON_PLAY = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.14v13.72c0 .8.87 1.3 1.56.88l10.5-6.86a1.04 1.04 0 0 0 0-1.76L9.56 4.26A1.04 1.04 0 0 0 8 5.14Z"/></svg>';
  var ICON_PAUSE = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="4.5" width="4" height="15" rx="1.2"/><rect x="14" y="4.5" width="4" height="15" rx="1.2"/></svg>';
  var ICON_BACK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 2.6-6.4"/><polyline points="3 4 3 9 8 9"/></svg>';
  var ICON_FWD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.6-6.4"/><polyline points="21 4 21 9 16 9"/></svg>';
  var ICON_VOL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5Z" fill="currentColor" stroke="none"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.4 5.6a9 9 0 0 1 0 12.8"/></svg>';

  function episodes(){ return window.PODCAST_EPISODES || []; }
  function bySlug(slug){
    var list = episodes();
    for(var i = 0; i < list.length; i++) if(list[i].slug === slug) return list[i];
    return null;
  }

  /* ---------- ساخت یک پخش‌کننده از دادهٔ یک قسمت ---------- */
  function build(ep, variant){
    var hasAudio = !!(ep.audio && String(ep.audio).trim());
    var root = document.createElement('section');
    root.className = 'pod' + (variant === 'compact' ? ' compact' : '') + (hasAudio ? '' : ' is-soon');
    root.setAttribute('aria-label', 'پخش‌کنندهٔ ' + (ep.badge || 'پادکست'));

    var durText = ep.duration ? fmtTime(ep.duration) : '';
    var head = '<div class="pod-head"><span class="pod-badge">' + esc(ep.badge || 'پادکست') + '</span>' +
      (hasAudio ? '' : '<span class="pod-soon">به‌زودی</span>') +
      (durText ? '<span class="pod-dur">' + durText + '</span>' : '') + '</div>' +
      '<h3 class="pod-title">' + esc(ep.title) + '</h3>' +
      (ep.description ? '<p class="pod-desc">' + esc(ep.description) + '</p>' : '');

    if(!hasAudio){
      root.innerHTML = head;
      return root;
    }

    var chapters = Array.isArray(ep.chapters) ? ep.chapters.slice() : [];
    chapters.sort(function(a, b){ return (a.start || 0) - (b.start || 0); });
    var terms = Array.isArray(ep.terms) ? ep.terms : [];

    root.innerHTML = head +
      '<p class="pod-resume" hidden></p>' +
      '<div class="pod-seek" role="slider" tabindex="0" aria-label="نوار پیشرفت پخش" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-valuetext="۰:۰۰">' +
        '<div class="pod-seek-track"><div class="pod-seek-buffered"></div><div class="pod-seek-fill"></div></div>' +
        '<div class="pod-seek-thumb"></div>' +
      '</div>' +
      '<div class="pod-times"><span class="pod-cur">۰:۰۰</span><span class="pod-total">' + (durText || '۰:۰۰') + '</span></div>' +
      '<div class="pod-controls">' +
        '<button type="button" class="pod-play" aria-label="پخش">' + ICON_PLAY + '</button>' +
        '<button type="button" class="pod-skip pod-back" aria-label="۱۵ ثانیه عقب">' + ICON_BACK + '<span class="pod-skip-n">۱۵</span></button>' +
        '<button type="button" class="pod-skip pod-fwd" aria-label="۱۵ ثانیه جلو">' + ICON_FWD + '<span class="pod-skip-n">۱۵</span></button>' +
        '<span class="pod-spacer"></span>' +
        (chapters.length ? '<button type="button" class="pod-toggle pod-ch-toggle" aria-expanded="false">فصل‌ها <span class="chev" aria-hidden="true">▾</span></button>' : '') +
        (terms.length ? '<button type="button" class="pod-toggle pod-terms-toggle" aria-expanded="false">اصطلاح‌ها <span class="chev" aria-hidden="true">▾</span></button>' : '') +
        '<button type="button" class="pod-speed" aria-label="سرعت پخش">۱×</button>' +
        '<span class="pod-vol">' + ICON_VOL + '<input type="range" min="0" max="1" step="0.05" value="1" aria-label="بلندی صدا" /></span>' +
      '</div>' +
      (chapters.length ?
        '<div class="pod-panel pod-ch-panel" hidden><ol class="pod-chapters">' +
        chapters.map(function(ch, i){
          return '<li><button type="button" class="pod-chapter" data-i="' + i + '">' +
            '<span class="pod-ch-time">' + fmtTime(ch.start || 0) + '</span>' +
            '<span>' + esc(ch.title) + '</span>' +
            '<span class="pod-ch-now">در حال پخش</span></button></li>';
        }).join('') + '</ol></div>' : '') +
      (terms.length ?
        '<div class="pod-panel pod-terms-panel" hidden><div class="pod-terms">' +
        terms.map(function(t){
          return '<span class="pod-term">' + esc(t.fa) +
            (t.en ? ' <span class="en">(' + esc(t.en) + ')</span>' : '') + '</span>';
        }).join('') + '</div>' +
        terms.filter(function(t){ return t.note; }).map(function(t){
          return '<p class="pod-term-note"><b>' + esc(t.fa) + ':</b> ' + esc(t.note) + '</p>';
        }).join('') + '</div>' : '') +
      '<audio preload="metadata" src="' + esc(ep.audio) + '"></audio>';

    var audio = root.querySelector('audio');
    var playBtn = root.querySelector('.pod-play');
    var seek = root.querySelector('.pod-seek');
    var fill = root.querySelector('.pod-seek-fill');
    var buffered = root.querySelector('.pod-seek-buffered');
    var thumb = root.querySelector('.pod-seek-thumb');
    var curEl = root.querySelector('.pod-cur');
    var totalEl = root.querySelector('.pod-total');
    var resumeEl = root.querySelector('.pod-resume');
    var speedBtn = root.querySelector('.pod-speed');
    var volInput = root.querySelector('.pod-vol input');
    var chapterBtns = Array.prototype.slice.call(root.querySelectorAll('.pod-chapter'));

    var posKey = 'podcast-pos:' + ep.slug;
    var savedRate = parseFloat(store('podcast-rate'));
    var rateIdx = RATES.indexOf(savedRate);
    if(rateIdx === -1) rateIdx = 1;
    var savedVol = parseFloat(store('podcast-volume'));
    if(isFinite(savedVol)) { audio.volume = Math.min(1, Math.max(0, savedVol)); volInput.value = audio.volume; }

    function duration(){
      return (isFinite(audio.duration) && audio.duration > 0) ? audio.duration : (ep.duration || 0);
    }
    function applyRate(){
      audio.playbackRate = RATES[rateIdx];
      speedBtn.textContent = faNum(RATES[rateIdx]) + '×';
      speedBtn.setAttribute('aria-label', 'سرعت پخش: ' + faNum(RATES[rateIdx]) + ' برابر');
    }
    applyRate();

    function paintTicks(){
      var d = duration();
      Array.prototype.forEach.call(seek.querySelectorAll('.pod-seek-tick'), function(t){ t.remove(); });
      if(!d || chapters.length < 2) return;
      chapters.forEach(function(ch){
        if(!ch.start) return;
        var tick = document.createElement('span');
        tick.className = 'pod-seek-tick';
        tick.style.right = Math.min(100, (ch.start / d) * 100) + '%';
        seek.appendChild(tick);
      });
    }

    function paint(){
      var d = duration(), t = audio.currentTime || 0;
      var ratio = d > 0 ? Math.min(1, t / d) : 0;
      fill.style.width = (ratio * 100) + '%';
      thumb.style.right = (ratio * 100) + '%';
      curEl.textContent = fmtTime(t);
      if(d > 0) totalEl.textContent = fmtTime(d);
      seek.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
      seek.setAttribute('aria-valuetext', fmtTime(t) + (d > 0 ? ' از ' + fmtTime(d) : ''));
      /* بافر: دورترین نقطهٔ بارگذاری‌شده */
      try{
        if(audio.buffered && audio.buffered.length && d > 0){
          buffered.style.width = Math.min(100, (audio.buffered.end(audio.buffered.length - 1) / d) * 100) + '%';
        }
      }catch(e){}
      /* فصل جاری */
      var current = -1;
      chapters.forEach(function(ch, i){ if(t >= (ch.start || 0)) current = i; });
      chapterBtns.forEach(function(b, i){
        b.classList.toggle('current', i === current);
        if(i === current) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
      });
    }

    var lastSave = 0;
    function savePos(){
      var t = audio.currentTime || 0, d = duration();
      if(t > 5 && (!d || t < d - 10)) store(posKey, String(t));
      else store(posKey, null);
    }

    function setPlayUI(){
      var playing = !audio.paused && !audio.ended;
      playBtn.innerHTML = playing ? ICON_PAUSE : ICON_PLAY;
      playBtn.setAttribute('aria-label', playing ? 'توقف' : 'پخش');
      if(playing) resumeEl.hidden = true;
    }

    function play(){
      players.forEach(function(p){ if(p.audio !== audio && !p.audio.paused) p.audio.pause(); });
      var pr = audio.play();
      if(pr && pr.catch) pr.catch(function(){});
      if('mediaSession' in navigator){
        try{
          navigator.mediaSession.metadata = new MediaMetadata({
            title: ep.title, artist: ep.badge || 'پادکست یادداشت‌های نظریهٔ آگاهی',
            album: 'یادداشت‌های نظریهٔ آگاهی'
          });
          navigator.mediaSession.setActionHandler('play', function(){ play(); });
          navigator.mediaSession.setActionHandler('pause', function(){ audio.pause(); });
          navigator.mediaSession.setActionHandler('seekbackward', function(){ seekBy(-15); });
          navigator.mediaSession.setActionHandler('seekforward', function(){ seekBy(15); });
        }catch(e){}
      }
    }
    function seekBy(delta){
      var d = duration();
      audio.currentTime = Math.max(0, Math.min(d || Infinity, (audio.currentTime || 0) + delta));
      paint();
    }

    playBtn.addEventListener('click', function(){
      if(audio.paused || audio.ended) play(); else audio.pause();
    });
    root.querySelector('.pod-back').addEventListener('click', function(){ seekBy(-15); });
    root.querySelector('.pod-fwd').addEventListener('click', function(){ seekBy(15); });
    speedBtn.addEventListener('click', function(){
      rateIdx = (rateIdx + 1) % RATES.length;
      applyRate();
      store('podcast-rate', String(RATES[rateIdx]));
    });
    volInput.addEventListener('input', function(){
      audio.volume = parseFloat(volInput.value);
      store('podcast-volume', String(audio.volume));
    });

    /* جست‌وجو با لمس/ماوس: در چیدمان راست‌به‌چپ، آغاز در سمت راست است */
    var scrubbing = false;
    function ratioFromEvent(e){
      var r = seek.getBoundingClientRect();
      if(!r.width) return 0;
      return Math.max(0, Math.min(1, (r.right - e.clientX) / r.width));
    }
    function scrubTo(e){
      var d = duration();
      if(!d) return;
      audio.currentTime = ratioFromEvent(e) * d;
      paint();
    }
    seek.addEventListener('pointerdown', function(e){
      scrubbing = true;
      try{ seek.setPointerCapture(e.pointerId); }catch(err){}
      scrubTo(e);
      e.preventDefault();
    });
    seek.addEventListener('pointermove', function(e){ if(scrubbing) scrubTo(e); });
    seek.addEventListener('pointerup', function(){ scrubbing = false; savePos(); });
    seek.addEventListener('pointercancel', function(){ scrubbing = false; });
    seek.addEventListener('keydown', function(e){
      var d = duration();
      if(e.key === 'ArrowLeft'){ seekBy(5); e.preventDefault(); }
      else if(e.key === 'ArrowRight'){ seekBy(-5); e.preventDefault(); }
      else if(e.key === 'Home'){ audio.currentTime = 0; paint(); e.preventDefault(); }
      else if(e.key === 'End' && d){ audio.currentTime = Math.max(0, d - 1); paint(); e.preventDefault(); }
      else if(e.key === ' ' || e.key === 'Enter'){
        if(audio.paused) play(); else audio.pause();
        e.preventDefault();
      }
    });

    /* باز و بسته کردن فصل‌ها و اصطلاح‌ها */
    [['.pod-ch-toggle', '.pod-ch-panel'], ['.pod-terms-toggle', '.pod-terms-panel']].forEach(function(pair){
      var btn = root.querySelector(pair[0]), panel = root.querySelector(pair[1]);
      if(!btn || !panel) return;
      btn.addEventListener('click', function(){
        var open = panel.hidden;
        panel.hidden = !open;
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
    });
    chapterBtns.forEach(function(b){
      b.addEventListener('click', function(){
        var ch = chapters[+b.getAttribute('data-i')];
        if(!ch) return;
        audio.currentTime = (ch.start || 0) + 0.01;
        paint();
        play();
      });
    });

    audio.addEventListener('loadedmetadata', function(){
      paintTicks();
      var saved = parseFloat(store(posKey));
      var d = duration();
      if(isFinite(saved) && saved > 5 && (!d || saved < d - 10)){
        audio.currentTime = saved;
        resumeEl.textContent = 'ادامه از ' + fmtTime(saved);
        resumeEl.hidden = false;
      }
      paint();
    });
    audio.addEventListener('timeupdate', function(){
      paint();
      var now = Date.now();
      if(now - lastSave > 5000){ lastSave = now; savePos(); }
    });
    audio.addEventListener('progress', paint);
    audio.addEventListener('play', setPlayUI);
    audio.addEventListener('pause', function(){ setPlayUI(); savePos(); });
    audio.addEventListener('ended', function(){
      store(posKey, null);
      setPlayUI(); paint();
    });
    audio.addEventListener('error', function(){
      resumeEl.textContent = 'فایل صوتی بارگذاری نشد؛ اتصال را بررسی کنید و دوباره تلاش کنید.';
      resumeEl.hidden = false;
    }, true);

    paintTicks();
    paint();
    players.push({ audio: audio, root: root, slug: ep.slug });
    return root;
  }

  /* ---------- نقاط اتصال به قالب سایت ---------- */
  window.PodcastPlayer = {
    /* بخش پادکست صفحهٔ خانه: هر سه قسمت، گونهٔ فشرده */
    mountHome: function(container){
      if(!container) return;
      container.innerHTML = '';
      episodes().forEach(function(ep){ container.appendChild(build(ep, 'compact')); });
    },
    /* پخش‌کنندهٔ داخل صفحهٔ مقاله؛ اگر برای این یادداشت قسمتی نیست، هیچ نمی‌سازد */
    mountArticle: function(slot, slug){
      if(!slot) return;
      var ep = bySlug(slug);
      slot.innerHTML = '';
      if(ep) slot.appendChild(build(ep, 'full'));
    },
    /* هنگام جابه‌جایی نما (خانه ↔ مقاله) هیچ صدایی در پس‌زمینه نمی‌ماند */
    pauseAll: function(){
      players.forEach(function(p){ if(!p.audio.paused) p.audio.pause(); });
    }
  };
})();
