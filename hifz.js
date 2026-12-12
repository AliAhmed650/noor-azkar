/* وضع الحفظ: تكرار كل آية ثم المقطع كله، مع مهلة للترديد وإخفاء النص للتسميع.
   صوت الآيات منفردة من everyayah.com */
(function(){
  'use strict';
  var app = null;
  var $ = function(id){return document.getElementById(id)};
  var BASE = 'https://everyayah.com/data/';
  var RECITERS = [
    ['Husary_Muallim_128kbps','الحصري (المعلّم)'],
    ['Husary_128kbps','محمود خليل الحصري'],
    ['Minshawy_Murattal_128kbps','محمد صديق المنشاوي'],
    ['Alafasy_128kbps','مشاري العفاسي'],
    ['Abdul_Basit_Murattal_192kbps','عبد الباسط عبد الصمد']
  ];
  var TIMES = [1,2,3,5,7,10,15,20];
  var LOOPS = [1,2,3,5,10,0];                 /* 0 = بلا توقف */
  var GAPS = [['0','بدون مهلة'],['1','بقدر الآية'],['2','ضعف الآية'],['3s','٣ ثوانٍ']];
  var audio = new Audio(); audio.preload = 'auto';
  var surah = 0, total = 0, run = null, timer = null;

  function pad3(n){return ('00' + n).slice(-3)}
  function opts(list, sel){
    return list.map(function(o){return '<option value="' + o[0] + '"' + (String(o[0]) === String(sel) ? ' selected' : '') + '>' + o[1] + '</option>'}).join('');
  }
  function settings(){return app.fetchStore('noor-hifz', {r:RECITERS[0][0], each:3, loops:1, gap:'1', hide:false})}
  function msg(t){$('hz-status').textContent = t || ''}

  function build(){
    var s = settings(), ayat = [];
    for(var i = 1; i <= total; i++) ayat.push([i, app.AR(i)]);
    $('hifz').innerHTML =
      '<div class="hzrow"><label>من الآية <select id="hz-from">' + opts(ayat, 1) + '</select></label>' +
      '<label>إلى الآية <select id="hz-to">' + opts(ayat, Math.min(total, 5)) + '</select></label>' +
      '<label>القارئ <select id="hz-r">' + opts(RECITERS, s.r) + '</select></label></div>' +
      '<div class="hzrow"><label>تكرار كل آية <select id="hz-each">' + opts(TIMES.map(function(n){return [n, app.AR(n)]}), s.each) + '</select></label>' +
      '<label>تكرار المقطع <select id="hz-loops">' + opts(LOOPS.map(function(n){return [n, n ? app.AR(n) : 'بلا توقف']}), s.loops) + '</select></label>' +
      '<label>مهلة للترديد <select id="hz-gap">' + opts(GAPS, s.gap) + '</select></label></div>' +
      '<div class="hzrow"><button type="button" class="chip" id="hz-play">▶ ابدأ</button>' +
      '<button type="button" class="chip" id="hz-pause" hidden>إيقاف مؤقت</button>' +
      '<button type="button" class="chip" id="hz-hide" aria-pressed="' + !!s.hide + '">إخفاء النص للتسميع</button>' +
      '<span class="status" id="hz-status" aria-live="polite"></span></div>';
    $('hz-from').onchange = function(){if(+$('hz-to').value < +this.value) $('hz-to').value = this.value; stop(); applyHide()};
    $('hz-to').onchange = function(){if(+$('hz-from').value > +this.value) $('hz-from').value = this.value; stop(); applyHide()};
    ['hz-r','hz-each','hz-loops','hz-gap'].forEach(function(id){$(id).onchange = function(){save(); stop()}});
    $('hz-play').onclick = function(){run ? stop() : start()};
    $('hz-pause').onclick = togglePause;
    $('hz-hide').onclick = function(){
      this.setAttribute('aria-pressed', String(this.getAttribute('aria-pressed') !== 'true'));
      save(); applyHide();
    };
    applyHide();
  }
  function save(){
    app.store('noor-hifz', {r:$('hz-r').value, each:+$('hz-each').value, loops:+$('hz-loops').value, gap:$('hz-gap').value, hide:$('hz-hide').getAttribute('aria-pressed') === 'true'});
  }
  /* يُخفي آيات المقطع المختار فقط، والضغط على الآية يكشفها */
  function applyHide(){
    var on = !$('hifz').hidden && $('hz-hide') && $('hz-hide').getAttribute('aria-pressed') === 'true';
    var from = on ? +$('hz-from').value : 0, to = on ? +$('hz-to').value : -1;
    Array.prototype.forEach.call(document.querySelectorAll('#qbody [data-a]'), function(el){
      var a = +el.getAttribute('data-a');
      el.classList.toggle('hz-hidden', a >= from && a <= to);
    });
  }
  function mark(a){
    Array.prototype.forEach.call(document.querySelectorAll('#qbody .hz-now'), function(x){x.classList.remove('hz-now')});
    var el = a && $('ay-' + a);
    if(el){el.classList.add('hz-now'); el.scrollIntoView({block:'nearest'})}
  }

  function start(){
    var s = settings();
    save(); s = settings();
    if(window.NoorAudio) NoorAudio.pause();
    run = {from:+$('hz-from').value, to:+$('hz-to').value, each:s.each, loops:s.loops, gap:s.gap, r:s.r, a:+$('hz-from').value, rep:1, loop:1, paused:false, waiting:false};
    $('hz-play').textContent = '■ إنهاء'; $('hz-pause').hidden = false; $('hz-pause').textContent = 'إيقاف مؤقت';
    play();
  }
  function play(){
    if(!run) return;
    run.waiting = false;
    audio.src = BASE + run.r + '/' + pad3(surah) + pad3(run.a) + '.mp3';
    mark(run.a);
    msg('الآية ' + app.AR(run.a) + ' · التكرار ' + app.AR(run.rep) + ' من ' + app.AR(run.each) +
        ' · المقطع ' + app.AR(run.loop) + (run.loops ? ' من ' + app.AR(run.loops) : ''));
    var p = audio.play();
    if(p && p.catch) p.catch(function(e){if(e && e.name === 'NotAllowedError' && run){run.paused = true; $('hz-pause').textContent = 'استئناف'}});
  }
  function advance(){
    if(!run) return;
    if(run.rep < run.each) run.rep++;
    else if(run.a < run.to){run.a++; run.rep = 1}
    else if(!run.loops || run.loop < run.loops){run.loop++; run.a = run.from; run.rep = 1}
    else { stop(); msg('أتممت المقطع، بارك الله فيك.'); return }
    play();
  }
  function ended(){
    if(!run) return;
    var ms = run.gap === '3s' ? 3000 : +run.gap * (audio.duration || 0) * 1000;
    if(!ms){advance(); return}
    run.waiting = true; msg('دورك: ردّد الآية ' + app.AR(run.a));
    timer = setTimeout(advance, ms);
  }
  function togglePause(){
    if(!run) return;
    run.paused = !run.paused;
    $('hz-pause').textContent = run.paused ? 'استئناف' : 'إيقاف مؤقت';
    if(run.paused){clearTimeout(timer); audio.pause()}
    else if(run.waiting) advance();
    else audio.play().catch(function(){});
  }
  function stop(){
    clearTimeout(timer); run = null; audio.pause(); mark(0);
    if($('hz-play')){$('hz-play').textContent = '▶ ابدأ'; $('hz-pause').hidden = true; msg('')}
  }
  audio.addEventListener('ended', ended);
  audio.addEventListener('error', function(){
    if(!run) return;
    stop(); msg('تعذر تشغيل صوت الآية. تأكد من الاتصال أو جرّب قارئًا آخر.');
  });

  window.NoorHifz = {
    init:function(a){
      app = a;
      $('qhifz').addEventListener('click', function(){
        var open = $('hifz').hidden;
        $('hifz').hidden = !open; this.setAttribute('aria-pressed', String(open));
        if(open) build(); else {stop(); applyHide()}
      });
    },
    /* تُستدعى بعد رسم السورة */
    surah:function(n, count){
      var changed = n !== surah;
      stop(); surah = n; total = count;
      if($('hifz').hidden) return;
      if(changed) build(); else applyHide();
    },
    stop:stop
  };
})();
