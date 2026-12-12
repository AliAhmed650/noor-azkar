/* Service worker لموقع أذكار نور
   - يخزّن واجهة الموقع والبيانات للعمل بدون إنترنت.
   - يقدّم الملفات الصوتية المحمّلة من ذاكرة الجهاز مع دعم التقديم والتأخير (Range). */
'use strict';
var VER = 'v2';
var SHELL = 'noor-shell-' + VER;
var FONTS = 'noor-fonts-v1';
var HADITH = 'noor-hadith-v1';
var ADHAN = 'noor-adhan-v1';
var AUDIO = 'noor-audio-v1'; /* لا يُحذف عند تحديث الإصدار كي لا تضيع التحميلات */
var PRECACHE = [
  './', 'index.html', 'audio.js', 'hifz.js', 'hadith.js', 'adhan-alert.js', 'data/hadith/index.js', 'adhan.umd.min.js', 'azkar-data.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png',
  'data/quran.js', 'data/nawawi.js', 'data/qudsi.js'
];

self.addEventListener('install', function(e){
  e.waitUntil(caches.open(SHELL).then(function(c){return c.addAll(PRECACHE)}).then(function(){return self.skipWaiting()}));
});

self.addEventListener('activate', function(e){
  e.waitUntil(
    caches.keys().then(function(keys){
      return Promise.all(keys.filter(function(k){return [SHELL, FONTS, AUDIO, HADITH, ADHAN].indexOf(k) < 0}).map(function(k){return caches.delete(k)}));
    }).then(function(){return self.clients.claim()})
  );
});

self.addEventListener('notificationclick', function(e){
  e.notification.close();
  e.waitUntil(self.clients.matchAll({type:'window'}).then(function(list){
    return list.length ? list[0].focus() : self.clients.openWindow('./#prayer');
  }));
});

self.addEventListener('message', function(e){
  if(e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

function swr(cacheName, req, e){
  return caches.open(cacheName).then(function(cache){
    return cache.match(req).then(function(hit){
      var net = fetch(req).then(function(res){
        if(res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
        return res;
      });
      if(hit){ if(e) e.waitUntil(net.catch(function(){})); return hit; }
      return net;
    });
  });
}

function serveAudio(req, url){
  var src = url.searchParams.get('u');
  if(!src) return Promise.resolve(new Response('', {status: 400}));
  return caches.open(AUDIO).then(function(cache){return cache.match(src)}).then(function(hit){
    if(!hit) return new Response('', {status: 404});
    return hit.blob().then(function(blob){
      var size = blob.size, type = hit.headers.get('Content-Type') || 'audio/mpeg';
      var range = req.headers.get('Range');
      var base = {'Content-Type': type, 'Accept-Ranges': 'bytes'};
      if(!range){
        base['Content-Length'] = String(size);
        return new Response(blob, {status: 200, headers: base});
      }
      var m = /bytes=(\d*)-(\d*)/.exec(range);
      var start = m && m[1] !== '' ? parseInt(m[1], 10) : 0;
      var end = m && m[2] !== '' ? parseInt(m[2], 10) : size - 1;
      if(m && m[1] === '' && m[2] !== ''){ start = Math.max(0, size - parseInt(m[2], 10)); end = size - 1; }
      if(isNaN(start) || start >= size) return new Response('', {status: 416, headers: {'Content-Range': 'bytes */' + size}});
      end = Math.min(isNaN(end) ? size - 1 : end, size - 1);
      base['Content-Range'] = 'bytes ' + start + '-' + end + '/' + size;
      base['Content-Length'] = String(end - start + 1);
      return new Response(blob.slice(start, end + 1), {status: 206, headers: base});
    });
  });
}

self.addEventListener('fetch', function(e){
  var req = e.request;
  if(req.method !== 'GET') return;
  var url = new URL(req.url);
  if(url.origin === self.location.origin){
    if(url.pathname.indexOf('/offline-audio/') >= 0){ e.respondWith(serveAudio(req, url)); return; }
    if(req.mode === 'navigate'){
      e.respondWith(swr(SHELL, new Request(new URL('index.html', self.registration.scope).href), e));
      return;
    }
    var big = url.pathname.indexOf('/data/hadith/') >= 0 && !/index\.js$/.test(url.pathname);
    e.respondWith(swr(big ? HADITH : SHELL, req, e));
    return;
  }
  if(url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com'){
    e.respondWith(swr(FONTS, req, e));
  }
});
