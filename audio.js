/* الاستماع إلى القرآن بصوت القراء: مشغّل دائم، تحميل للسور للاستماع بدون إنترنت،
   تشغيل في الخلفية عبر Media Session، سرعة التشغيل، مؤقّت النوم. */
(function(){
  'use strict';
  var API = 'https://mp3quran.net/api/v3/reciters?language=ar';
  var AUDIO_CACHE = 'noor-audio-v1';
  var FALLBACK = [
    {id:'afs', name:'مشاري راشد العفاسي', moshaf:[{id:'afs', name:'حفص عن عاصم - مرتل', server:'https://server8.mp3quran.net/afs/', list:null}]},
    {id:'basit', name:'عبد الباسط عبد الصمد', moshaf:[{id:'basit', name:'حفص عن عاصم - مرتل', server:'https://server7.mp3quran.net/basit/', list:null}]},
    {id:'maher', name:'ماهر المعيقلي', moshaf:[{id:'maher', name:'حفص عن عاصم - مرتل', server:'https://server12.mp3quran.net/maher/', list:null}]},
    {id:'s_gmd', name:'سعد الغامدي', moshaf:[{id:'s_gmd', name:'حفص عن عاصم - مرتل', server:'https://server7.mp3quran.net/s_gmd/', list:null}]},
    {id:'husr', name:'محمود خليل الحصري', moshaf:[{id:'husr', name:'حفص عن عاصم - مرتل', server:'https://server13.mp3quran.net/husr/', list:null}]},
    {id:'minsh', name:'محمد صديق المنشاوي', moshaf:[{id:'minsh', name:'حفص عن عاصم - مرتل', server:'https://server10.mp3quran.net/minsh/', list:null}]},
    {id:'shatri', name:'أبو بكر الشاطري', moshaf:[{id:'shatri', name:'حفص عن عاصم - مرتل', server:'https://server11.mp3quran.net/shatri/', list:null}]},
    {id:'yasser', name:'ياسر الدوسري', moshaf:[{id:'yasser', name:'حفص عن عاصم - مرتل', server:'https://server11.mp3quran.net/yasser/', list:null}]}
  ];

  var app = null;            /* دوال مساعدة من الصفحة الرئيسية */
  var $ = function(id){return document.getElementById(id)};
  var st = {recs:null, rid:null, mid:null, names:null, cur:null, mode:'next', speedI:0, sleepI:0, sleepTimer:null, sleepEnd:false, token:0, readerN:0};
  var SPEEDS = [1, 1.25, 1.5, 0.75];
  var SLEEPS = [{l:'مؤقّت النوم', m:0}, {l:'١٥ د', m:15}, {l:'٣٠ د', m:30}, {l:'٤٥ د', m:45}, {l:'٦٠ د', m:60}, {l:'نهاية السورة', m:-1}];
  var MODES = [{k:'next', l:'متتابع'}, {k:'one', l:'تكرار السورة'}, {k:'stop', l:'سورة واحدة'}];
  var dl = {};               /* التحميلات الجارية: url -> {pct, ctrl} */
  var audio = new Audio();
  audio.preload = 'metadata';

  function pad3(n){return ('00' + n).slice(-3)}
  function fmt(s){
    if(!isFinite(s) || s < 0) s = 0;
    var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), c = Math.floor(s % 60);
    var t = (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (c < 10 ? '0' : '') + c;
    return t;
  }
  function arS(s){return String(s).replace(/\d/g, function(d){return '٠١٢٣٤٥٦٧٨٩'[d]})}
  function mb(b){return app.AR((b / 1048576).toFixed(b > 10485760 ? 0 : 1))}
  function swReady(){return !!(navigator.serviceWorker && navigator.serviceWorker.controller)}

  /* ---------- القراء ---------- */
  function normalize(json){
    return (json.reciters || []).map(function(r){
      return {id:r.id, name:r.name, moshaf:(r.moshaf || []).map(function(m){
        return {id:m.id, name:m.name, server:m.server, list:m.surah_list ? String(m.surah_list) : null};
      }).filter(function(m){return m.server})};
    }).filter(function(r){return r.moshaf.length});
  }
  function loadReciters(){
    if(st.recs) return Promise.resolve(st.recs);
    if(st.loading) return st.loading;
    st.loading = fetch(API).then(function(r){
      if(!r.ok) throw new Error('api');
      return r.json();
    }).then(function(j){
      var recs = normalize(j);
      if(!recs.length) throw new Error('empty');
      app.store('noor-reciters', {t:Date.now(), recs:recs});
      return recs;
    }).catch(function(){
      var c = app.fetchStore('noor-reciters', null);
      st.fallback = !(c && c.recs && c.recs.length);
      return st.fallback ? FALLBACK : c.recs;
    }).then(function(recs){
      st.recs = recs;
      var saved = app.fetchStore('noor-reciter', null), r = null;
      if(saved) r = findRec(saved.rid);
      if(!r) r = recs.filter(function(x){return x.name.indexOf('مشاري') >= 0 && x.name.indexOf('العفاسي') >= 0})[0] || recs[0];
      st.rid = r.id;
      var m = saved && saved.rid === r.id ? findMos(r, saved.mid) : null;
      st.mid = (m || bestMos(r)).id;
      st.loading = null;
      return recs;
    });
    return st.loading;
  }
  function findRec(id){for(var i = 0; i < st.recs.length; i++) if(String(st.recs[i].id) === String(id)) return st.recs[i]; return null}
  function findMos(r, id){for(var i = 0; i < r.moshaf.length; i++) if(String(r.moshaf[i].id) === String(id)) return r.moshaf[i]; return null}
  function bestMos(r){
    var pick = r.moshaf.filter(function(m){return m.name.indexOf('حفص') >= 0 && m.name.indexOf('مرتل') >= 0})[0];
    return pick || r.moshaf[0];
  }
  function curRec(){return findRec(st.rid)}
  function curMos(){var r = curRec(); return r ? findMos(r, st.mid) : null}
  function hasSurah(mos, n){
    if(!mos.list) return true;
    if(!mos._set){mos._set = {}; mos.list.split(',').forEach(function(x){mos._set[x.trim()] = 1})}
    return !!mos._set[String(n)];
  }
  function urlFor(mos, n){return mos.server.replace(/\/?$/, '/') + pad3(n) + '.mp3'}
  function surahName(n){return st.names ? st.names[n - 1] : 'سورة ' + app.AR(n)}

  /* ---------- التحميلات (Cache API) ---------- */
  function offMeta(){return app.fetchStore('noor-offline', {})}
  function isOff(url){return !!offMeta()[url]}
  function virtualUrl(url){return new URL('offline-audio/' + pad3((offMeta()[url] || {}).n || 0) + '.mp3?u=' + encodeURIComponent(url), location.href).href}

  function download(n, rid, mid){
    return ensure().then(function(){
      var rec = rid != null ? findRec(rid) : curRec(), mos = rec ? (mid != null ? findMos(rec, mid) : curMos()) : null;
      if(!rec || !mos) return;
      var url = urlFor(mos, n);
      if(dl[url] || isOff(url)) return;
      if(!window.caches){status('متصفحك لا يدعم التحميل للاستماع بدون إنترنت.'); return}
      var ctrl = new AbortController();
      dl[url] = {pct:0, ctrl:ctrl};
      refreshUI();
      var cachePromise = caches.open(AUDIO_CACHE);
      return cachePromise.then(function(cache){
        return fetch(url, {mode:'cors', signal:ctrl.signal}).then(function(res){
          if(!res.ok) throw new Error('http ' + res.status);
          var total = parseInt(res.headers.get('Content-Length') || '0', 10), got = 0;
          var headers = new Headers({'Content-Type': res.headers.get('Content-Type') || 'audio/mpeg'});
          if(!res.body || !res.body.tee){
            return res.blob().then(function(b){return cache.put(url, new Response(b, {status:200, headers:headers})).then(function(){return b.size})});
          }
          var parts = res.body.tee(), reader = parts[1].getReader();
          var putting = cache.put(url, new Response(parts[0], {status:200, headers:headers}));
          var last = 0;
          var counting = (function pump(){
            return reader.read().then(function(r){
              if(r.done) return;
              got += r.value.length;
              if(total && Date.now() - last > 250){last = Date.now(); if(dl[url]) dl[url].pct = Math.min(99, Math.round(got / total * 100)); progressUI(url)}
              return pump();
            });
          })();
          return Promise.all([putting, counting]).then(function(){
            if(total && got < total) throw new Error('incomplete');
            return got;
          });
        }).then(function(bytes){
          var meta = offMeta();
          meta[url] = {n:n, rid:rec.id, mid:mos.id, rn:rec.name, bytes:bytes, ts:Date.now()};
          app.store('noor-offline', meta);
          delete dl[url];
          refreshUI();
        }).catch(function(err){
          /* نحذف أي جزء ناقص من الذاكرة حتى لا يُعتبر السورة محمّلة */
          delete dl[url];
          cache.delete(url).catch(function(){});
          refreshUI();
          if(!(err && err.name === 'AbortError')) status('تعذر تحميل السورة. تحقق من الاتصال وأعد المحاولة. وإن تكرر الخطأ فقد يمنع خادم هذا القارئ التحميل من المتصفح.');
        });
      });
    });
  }
  function cancelDownload(url){if(dl[url]) dl[url].ctrl.abort()}
  function removeOff(url){
    var meta = offMeta(); delete meta[url]; app.store('noor-offline', meta);
    return (window.caches ? caches.open(AUDIO_CACHE).then(function(c){return c.delete(url)}) : Promise.resolve()).then(refreshUI);
  }

  /* ---------- المشغّل ---------- */
  function setCurrent(n, rec, mos){
    var url = urlFor(mos, n);
    st.cur = {n:n, rid:rec.id, mid:mos.id, url:url, rn:rec.name};
    return url;
  }
  function playSurah(n, rid, mid){
    var my = ++st.token;
    return ensure().then(function(){
      var rec = rid != null ? findRec(rid) : curRec(), mos = rec ? (mid != null ? findMos(rec, mid) : curMos()) : null;
      if(!rec || !mos) return;
      if(!hasSurah(mos, n)){status('هذه السورة غير متوفرة بصوت هذا القارئ.'); return}
      var url = setCurrent(n, rec, mos);
      var useOff = isOff(url) && swReady();
      st.usedOff = useOff;
      audio.src = useOff ? virtualUrl(url) : url;
      audio.playbackRate = SPEEDS[st.speedI];
      $('player').hidden = false; document.body.classList.add('has-player');
      $('pl-title').textContent = 'سورة ' + surahName(n);
      $('pl-sub').textContent = rec.name + (useOff ? ' · محفوظة على جهازك' : '');
      var p = audio.play();
      if(p && p.catch) p.catch(function(){ if(my === st.token) $('pl-sub').textContent = 'اضغط تشغيل للبدء'; });
      mediaSession();
      refreshUI();
    });
  }
  function nextAvail(n, dir){
    var mos = findMos(findRec(st.cur.rid), st.cur.mid), i = n + dir;
    while(i >= 1 && i <= 114){ if(hasSurah(mos, i)) return i; i += dir }
    return 0;
  }
  function step(dir){
    if(!st.cur) return;
    var k = nextAvail(st.cur.n, dir);
    if(k) playSurah(k, st.cur.rid, st.cur.mid);
  }
  function toggle(){
    if(!st.cur) return;
    if(audio.paused) audio.play().catch(function(){}); else audio.pause();
  }
  function mediaSession(){
    if(!('mediaSession' in navigator) || !st.cur) return;
    try{
      var icon = new URL('icons/icon-512.png', location.href).href;
      navigator.mediaSession.metadata = new MediaMetadata({
        title:'سورة ' + surahName(st.cur.n), artist:st.cur.rn, album:'أذكار نور',
        artwork:[{src:icon, sizes:'512x512', type:'image/png'}]
      });
      var h = function(a, f){try{navigator.mediaSession.setActionHandler(a, f)}catch(e){}};
      h('play', function(){audio.play()}); h('pause', function(){audio.pause()});
      h('previoustrack', function(){step(-1)}); h('nexttrack', function(){step(1)});
      h('seekbackward', function(d){audio.currentTime = Math.max(0, audio.currentTime - ((d && d.seekOffset) || 10))});
      h('seekforward', function(d){audio.currentTime = Math.min(audio.duration || 1e9, audio.currentTime + ((d && d.seekOffset) || 10))});
      h('seekto', function(d){if(d && d.seekTime != null) audio.currentTime = d.seekTime});
    }catch(e){}
  }
  function posState(){
    if(!('mediaSession' in navigator) || !navigator.mediaSession.setPositionState || !isFinite(audio.duration)) return;
    try{navigator.mediaSession.setPositionState({duration:audio.duration, playbackRate:audio.playbackRate || 1, position:Math.min(audio.currentTime, audio.duration)})}catch(e){}
  }
  function setSleep(i){
    st.sleepI = i; st.sleepEnd = SLEEPS[i].m === -1;
    clearTimeout(st.sleepTimer); st.sleepTimer = null;
    if(SLEEPS[i].m > 0) st.sleepTimer = setTimeout(function(){audio.pause(); setSleep(0)}, SLEEPS[i].m * 60000);
    $('pl-sleep').textContent = SLEEPS[i].m ? 'نوم: ' + SLEEPS[i].l : SLEEPS[0].l;
    $('pl-sleep').setAttribute('aria-pressed', String(i > 0));
  }
  function wirePlayer(){
    var seeking = false;
    audio.addEventListener('play', function(){if(window.NoorHifz) NoorHifz.stop()});
    audio.addEventListener('play', function(){$('pl-play').textContent = '❚❚'; $('pl-play').setAttribute('aria-label', 'إيقاف مؤقت'); if('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing'});
    audio.addEventListener('pause', function(){$('pl-play').textContent = '▶'; $('pl-play').setAttribute('aria-label', 'تشغيل'); if('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused'});
    audio.addEventListener('loadedmetadata', function(){audio.playbackRate = SPEEDS[st.speedI]; $('pl-dur').textContent = arS(fmt(audio.duration)); $('pl-seek').max = Math.floor(audio.duration) || 0; posState()});
    audio.addEventListener('timeupdate', function(){
      if(seeking) return;
      $('pl-cur').textContent = arS(fmt(audio.currentTime));
      $('pl-seek').value = Math.floor(audio.currentTime);
    });
    audio.addEventListener('ratechange', posState);
    audio.addEventListener('seeked', posState);
    audio.addEventListener('error', function(){
      if(st.cur && st.usedOff){
        /* الملف المحفوظ غير متاح: نكمل من الإنترنت */
        st.usedOff = false; var t = audio.currentTime;
        audio.src = st.cur.url; audio.currentTime = t; audio.play().catch(function(){});
        return;
      }
      $('pl-sub').textContent = 'تعذر تشغيل الصوت. تأكد من الاتصال بالإنترنت أو حمّل السورة مسبقًا.';
    });
    audio.addEventListener('ended', function(){
      if(st.sleepEnd){setSleep(0); return}
      var m = MODES[st.modeI].k;
      if(m === 'one'){audio.currentTime = 0; audio.play().catch(function(){})}
      else if(m === 'next') step(1);
    });
    $('pl-play').addEventListener('click', toggle);
    $('pl-prev').addEventListener('click', function(){step(-1)});
    $('pl-next').addEventListener('click', function(){step(1)});
    $('pl-seek').addEventListener('input', function(){seeking = true; $('pl-cur').textContent = arS(fmt(+this.value))});
    $('pl-seek').addEventListener('change', function(){audio.currentTime = +this.value; seeking = false});
    $('pl-speed').addEventListener('click', function(){
      st.speedI = (st.speedI + 1) % SPEEDS.length; audio.playbackRate = SPEEDS[st.speedI];
      $('pl-speed').textContent = app.AR(SPEEDS[st.speedI]) + '×';
    });
    $('pl-sleep').addEventListener('click', function(){setSleep((st.sleepI + 1) % SLEEPS.length)});
    st.modeI = app.fetchStore('noor-amode', 0) % MODES.length;
    $('pl-mode').textContent = MODES[st.modeI].l;
    $('pl-mode').addEventListener('click', function(){
      st.modeI = (st.modeI + 1) % MODES.length; app.store('noor-amode', st.modeI); $('pl-mode').textContent = MODES[st.modeI].l;
    });
    $('pl-close').addEventListener('click', function(){
      audio.pause(); audio.removeAttribute('src'); audio.load(); st.cur = null; setSleep(0);
      $('player').hidden = true; document.body.classList.remove('has-player'); refreshUI();
      if('mediaSession' in navigator) navigator.mediaSession.metadata = null;
    });
    $('pl-speed').textContent = app.AR(SPEEDS[0]) + '×';
    setSleep(0);
  }

  /* ---------- واجهة قسم الاستماع ---------- */
  function status(msg){var el = $('astatus'); if(el) el.textContent = msg || ''; var q = $('qaudio'); if(q && st.readerN) q.textContent = msg || ''}
  function ensure(){
    return Promise.all([loadReciters(), app.loadData('quran').then(function(Q){st.names = Q.map(function(s){return s.n})}).catch(function(){})]);
  }
  function drawRecSelect(){
    var f = app.norm($('arec-filter').value), sel = $('arec'), html = '', shown = 0;
    st.recs.forEach(function(r){
      if(f && app.norm(r.name).indexOf(f) < 0 && String(r.id) !== String(st.rid)) return;
      shown++; html += '<option value="' + app.esc(r.id) + '"' + (String(r.id) === String(st.rid) ? ' selected' : '') + '>' + app.esc(r.name) + '</option>';
    });
    sel.innerHTML = html || '<option value="">لا يوجد قارئ بهذا الاسم</option>';
    $('arec-count').textContent = app.AR(st.recs.length) + ' قارئًا';
  }
  function drawMosSelect(){
    var r = curRec(), sel = $('amos');
    sel.innerHTML = r.moshaf.map(function(m){return '<option value="' + app.esc(m.id) + '"' + (String(m.id) === String(st.mid) ? ' selected' : '') + '>' + app.esc(m.name) + '</option>'}).join('');
    $('amos-wrap').hidden = r.moshaf.length < 2;
  }
  function rowHtml(n, mos){
    var url = urlFor(mos, n), has = hasSurah(mos, n), playing = st.cur && st.cur.url === url;
    var off = isOff(url), busy = dl[url];
    var dlLabel = busy ? app.AR(busy.pct) + '٪ ✕' : off ? 'محفوظة ✓' : 'تحميل';
    return '<div class="arow' + (playing ? ' on' : '') + (has ? '' : ' na') + '" data-n="' + n + '">' +
      '<span class="no">' + app.AR(n) + '</span><span class="anm">' + app.esc(surahName(n)) + '</span>' +
      (has ? '<button type="button" class="chip" data-act="play" aria-label="تشغيل سورة ' + app.esc(surahName(n)) + '">' + (playing && !audio.paused ? '❚❚' : '▶') + '</button>' +
      '<button type="button" class="chip dlbtn" data-act="dl" data-u="' + app.esc(url) + '" aria-pressed="' + (off ? 'true' : 'false') + '">' + dlLabel + '</button>' : '<span class="status">غير متوفرة</span>') +
      '</div>';
  }
  function drawRows(){
    var mos = curMos(); if(!mos || !st.names) return;
    var html = '';
    for(var n = 1; n <= 114; n++) html += rowHtml(n, mos);
    $('asurahs').innerHTML = html;
  }
  function progressUI(url){
    var b = document.querySelectorAll('#asurahs .dlbtn');
    for(var i = 0; i < b.length; i++) if(b[i].getAttribute('data-u') === url) b[i].textContent = app.AR(dl[url].pct) + '٪ ✕';
    if(st.readerN) readerRefresh();
  }
  function drawDownloads(){
    var meta = offMeta(), keys = Object.keys(meta), box = $('adown');
    if(!box) return;
    if(!keys.length){box.innerHTML = '<div class="status">لم تحمّل أي سورة بعد. اضغط «تحميل» بجوار أي سورة لتستمع إليها بدون إنترنت.</div>'; $('astorage').textContent = ''; return}
    keys.sort(function(a, b){return meta[b].ts - meta[a].ts});
    var total = 0;
    box.innerHTML = keys.map(function(u){
      var m = meta[u]; total += m.bytes || 0;
      return '<div class="arow" data-u="' + app.esc(u) + '"><span class="no">' + app.AR(m.n) + '</span><span class="anm">' + app.esc(surahName(m.n)) + '<span class="sb"> · ' + app.esc(m.rn) + ' · ' + mb(m.bytes || 0) + ' م.ب</span></span>' +
        '<button type="button" class="chip" data-act="playoff" data-n="' + m.n + '" data-r="' + app.esc(m.rid) + '" data-m="' + app.esc(m.mid) + '">▶</button>' +
        '<button type="button" class="chip" data-act="rm">حذف</button></div>';
    }).join('');
    $('astorage').textContent = 'المساحة المستخدمة: ' + mb(total) + ' ميجابايت';
  }
  function refreshUI(){
    if($('v-listen') && !$('v-listen').hidden && st.recs){drawRows(); drawDownloads()}
    if(st.readerN) readerRefresh();
  }
  function show(){
    if(!st.bound){
      st.bound = true;
      $('arec-filter').addEventListener('input', function(){if(st.recs) drawRecSelect()});
      $('arec').addEventListener('change', function(){
        var r = findRec(this.value); if(!r) return;
        st.rid = r.id; st.mid = bestMos(r).id; app.store('noor-reciter', {rid:st.rid, mid:st.mid});
        drawMosSelect(); drawRows();
      });
      $('amos').addEventListener('change', function(){st.mid = this.value; app.store('noor-reciter', {rid:st.rid, mid:st.mid}); drawRows()});
      $('asurahs').addEventListener('click', function(e){
        var b = e.target.closest('button[data-act]'); if(!b) return;
        var row = b.closest('.arow'), n = +row.getAttribute('data-n'), mos = curMos(), url = urlFor(mos, n);
        if(b.getAttribute('data-act') === 'play'){
          if(st.cur && st.cur.url === url) toggle(); else playSurah(n);
        } else if(b.getAttribute('data-act') === 'dl'){
          if(dl[url]) cancelDownload(url); else if(isOff(url)) removeOff(url); else download(n);
        }
      });
      $('adown').addEventListener('click', function(e){
        var b = e.target.closest('button[data-act]'); if(!b) return;
        var row = b.closest('.arow'), u = row.getAttribute('data-u');
        if(b.getAttribute('data-act') === 'rm') removeOff(u);
        else playSurah(+b.getAttribute('data-n'), b.getAttribute('data-r'), b.getAttribute('data-m'));
      });
      audio.addEventListener('play', refreshUI); audio.addEventListener('pause', refreshUI);
    }
    status('جاري تحميل قائمة القراء...');
    ensure().then(function(){
      status(st.fallback ? 'تعذر الاتصال بقائمة القراء الكاملة، هذه قائمة مختصرة. تأكد من الإنترنت وأعد فتح الصفحة.' : '');
      drawRecSelect(); drawMosSelect(); drawRows(); drawDownloads();
    });
  }

  /* ---------- أزرار صفحة القراءة ---------- */
  function readerInit(n){
    st.readerN = n;
    var q = $('qaudio'); if(q) q.textContent = '';
    $('qlisten').onclick = function(){
      if(st.cur && st.readerCur === n && st.cur.n === n) toggle(); else {st.readerCur = n; playSurah(n)}
    };
    $('qdl').onclick = function(){
      ensure().then(function(){
        var mos = curMos(); if(!mos) return;
        var url = urlFor(mos, n);
        if(dl[url]) cancelDownload(url); else if(isOff(url)) removeOff(url); else download(n);
      });
    };
    ensure().then(readerRefresh);
  }
  function readerRefresh(){
    var n = st.readerN; if(!n || !st.recs) return;
    var mos = curMos(); if(!mos) return;
    var url = urlFor(mos, n), playing = st.cur && st.cur.url === url && !audio.paused;
    $('qlisten').textContent = playing ? '❚❚ إيقاف مؤقت' : '▶ استمع بصوت ' + curRec().name;
    $('qdl').textContent = dl[url] ? 'جاري التحميل ' + app.AR(dl[url].pct) + '٪ (إلغاء)' : isOff(url) ? 'محفوظة للاستماع بدون إنترنت ✓ (حذف)' : 'حمّل للاستماع بدون إنترنت';
    $('qdl').setAttribute('aria-pressed', String(isOff(url)));
    $('qlisten').hidden = !hasSurah(mos, n); $('qdl').hidden = !hasSurah(mos, n);
  }
  audio.addEventListener('play', function(){if(st.readerN) readerRefresh()});
  audio.addEventListener('pause', function(){if(st.readerN) readerRefresh()});

  window.NoorAudio = {
    init: function(a){app = a; wirePlayer()},
    show: show,
    pause: function(){audio.pause()},
    readerInit: readerInit,
    readerLeave: function(){st.readerN = 0}
  };
})();
