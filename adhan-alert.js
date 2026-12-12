/* تنبيه الأذان. الموقع بلا خادم، لذا ينبّه أثناء فتحه (ولو في الخلفية)،
   وللتنبيه والموقع مغلق يُصدّر المواقيت إلى تقويم الجهاز. */
(function(){
  'use strict';
  var app = null;
  var $ = function(id){return document.getElementById(id)};
  var CACHE = 'noor-adhan-v1', CUSTOM = 'custom-adhan';
  var NAMES = {fajr:'الفجر', dhuhr:'الظهر', asr:'العصر', maghrib:'المغرب', isha:'العشاء'};
  var KEYS = ['fajr','dhuhr','asr','maghrib','isha'];
  var LATE = 5 * 60000;      /* المتصفح قد يؤخر المؤقّتات في الخلفية */
  var ctx = null, player = null;

  function cfg(){return app.fetchStore('noor-alert', {on:false})}
  function status(t){$('al-status').textContent = t || ''}
  function customKey(){return new URL(CUSTOM, location.href).href}

  function chime(){
    try{
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      ctx.resume();
      [523.25, 659.25, 783.99, 659.25, 783.99].forEach(function(f, i){
        var o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + i * 0.55;
        o.frequency.value = f; o.connect(g); g.connect(ctx.destination);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.3, t + 0.05); g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
        o.start(t); o.stop(t + 1);
      });
    }catch(e){}
  }
  function custom(){
    if(!window.caches) return Promise.resolve(null);
    return caches.open(CACHE).then(function(c){return c.match(customKey())}).then(function(r){return r ? r.blob() : null}).catch(function(){return null});
  }
  function sound(){
    if(window.NoorAudio) NoorAudio.pause();
    if(window.NoorHifz) NoorHifz.stop();
    custom().then(function(blob){
      if(!blob){chime(); return}
      if(player) player.pause();
      player = new Audio(URL.createObjectURL(blob));
      $('al-stop').hidden = false;
      player.onended = function(){$('al-stop').hidden = true};
      player.play().catch(chime);
    });
  }
  function notify(title, body){
    if(!('Notification' in window) || Notification.permission !== 'granted') return;
    var o = {body:body, icon:'icons/icon-192.png', tag:'noor-adhan', lang:'ar', dir:'rtl'};
    var fallback = function(){try{new Notification(title, o)}catch(e){}};
    if(navigator.serviceWorker && navigator.serviceWorker.controller)
      navigator.serviceWorker.ready.then(function(r){return r.showNotification(title, o)}).catch(fallback);
    else fallback();
  }

  function check(){
    if(!cfg().on || typeof adhan === 'undefined') return;
    var now = new Date(), day = app.prayersFor(now);
    KEYS.forEach(function(k){
      var late = now - day.times[k];
      if(late < 0 || late > LATE) return;
      var id = day.city + '|' + k + '|' + day.times[k].getTime();
      if(app.fetchStore('noor-alert-last', '') === id) return;
      app.store('noor-alert-last', id);
      notify('حان وقت صلاة ' + NAMES[k], 'حسب توقيت ' + day.city);
      sound();
    });
  }

  function draw(){
    var on = cfg().on;
    $('al-toggle').setAttribute('aria-pressed', String(on));
    $('al-toggle').textContent = on ? 'تنبيه الأذان مفعّل ✓' : 'فعّل تنبيه الأذان';
    custom().then(function(b){$('al-reset').hidden = !b});
  }
  function toggle(){
    var on = !cfg().on;
    app.store('noor-alert', {on:on}); draw();
    if(!on){status(''); return}
    chime();                       /* ضغطة المستخدم تسمح بالصوت لاحقًا */
    if(!('Notification' in window)){status('متصفحك لا يدعم الإشعارات، سيعمل الصوت فقط أثناء فتح الموقع.'); return}
    Notification.requestPermission().then(function(p){
      status(p === 'granted' ? 'سيصلك التنبيه ما دام الموقع مفتوحًا.' : 'الإشعارات مرفوضة من المتصفح، سيعمل الصوت فقط أثناء فتح الموقع.');
    });
  }

  function saveSound(f){
    var isAudio = /^audio\//.test(f.type) || /\.(mp3|m4a|aac|ogg|opus|wav|flac|amr)$/i.test(f.name);
    if(!isAudio){status('هذا الملف ليس ملفًا صوتيًا. اختر ملف MP3.'); return}
    if(!window.caches){status('متصفحك لا يدعم حفظ الملف. افتح الموقع في Chrome.'); return}
    status('جاري الحفظ...');
    var type = /^audio\//.test(f.type) ? f.type : 'audio/mpeg';
    /* نقرأ الملف أولًا: ملفات Drive وما شابهها قد لا تكون قابلة للقراءة مباشرة */
    f.arrayBuffer().then(function(buf){
      return caches.open(CACHE).then(function(c){return c.put(customKey(), new Response(buf, {headers:{'Content-Type':type}}))});
    }).then(function(){status('تم حفظ «' + f.name + '». اضغط «جرّب التنبيه» لسماعه.'); draw()})
      .catch(function(){status('تعذر حفظ الملف. انقله إلى ذاكرة الهاتف ثم اختره مرة أخرى.')});
  }

  function stamp(d){return d.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'')}
  function exportIcs(){
    var lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//noor-azkar//adhan//AR','CALSCALE:GREGORIAN'];
    var now = new Date(), city = '';
    for(var i = 0; i < 30; i++){
      var day = app.prayersFor(new Date(now.getTime() + i * 86400000)); city = day.city;
      KEYS.forEach(function(k){
        var t = day.times[k];
        if(t < now) return;
        lines.push('BEGIN:VEVENT', 'UID:' + k + '-' + stamp(t) + '@noor-azkar', 'DTSTAMP:' + stamp(now),
          'DTSTART:' + stamp(t), 'DTEND:' + stamp(new Date(t.getTime() + 10 * 60000)),
          'SUMMARY:صلاة ' + NAMES[k] + ' · ' + day.city,
          'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:حان وقت صلاة ' + NAMES[k],'TRIGGER:PT0M','END:VALARM','END:VEVENT');
      });
    }
    lines.push('END:VCALENDAR');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([lines.join('\r\n') + '\r\n'], {type:'text/calendar;charset=utf-8'}));
    a.download = 'prayer-times.ics';
    document.body.appendChild(a); a.click(); a.remove();
    status('نُزّل ملف مواقيت ' + city + ' لثلاثين يومًا. افتحه لإضافته إلى تقويم هاتفك.');
  }

  window.NoorAlert = {
    init:function(a){
      app = a;
      $('al-toggle').addEventListener('click', toggle);
      $('al-test').addEventListener('click', function(){sound(); notify('تجربة تنبيه الأذان', 'هكذا سيظهر التنبيه')});
      $('al-stop').addEventListener('click', function(){if(player) player.pause(); this.hidden = true});
      $('al-ics').addEventListener('click', exportIcs);
      $('al-file').addEventListener('change', function(){
        var input = this, f = input.files[0];
        if(!f) return;
        saveSound(f);
        input.value = '';        /* ليمكن اختيار الملف نفسه مرة أخرى */
      });
      $('al-reset').addEventListener('click', function(){
        caches.open(CACHE).then(function(c){return c.delete(customKey())}).then(function(){status('عاد التنبيه إلى النغمة الافتراضية.'); draw()});
      });
      draw();
      setInterval(check, 10000);
      document.addEventListener('visibilitychange', check);
      check();
    }
  };
})();
