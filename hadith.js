/* قسم الحديث: الأربعينيتان، وكتب الحديث الكبيرة مقسّمة على الأبواب (تُحمّل عند الحاجة). */
(function(){
  'use strict';
  var app = null;
  var $ = function(id){return document.getElementById(id)};
  var SHORT = {nawawi:'الأربعون النووية', qudsi:'الأحاديث القدسية'};
  var CACHE = 'noor-hadith-v1';
  var PAGE = 50, token = 0;

  function find(list, id){for(var i = 0; i < list.length; i++) if(list[i].id === id) return list[i]; return null}
  function card(num, text, grade){
    return '<article class="hc"><div class="hn">' + app.AR(num) + '</div><div><div class="ht">' + app.esc(text) + '</div>' +
      (grade ? '<div class="hg">' + app.esc(grade) + '</div>' : '') + '</div></article>';
  }
  /* يعرض القائمة على دفعات حتى لا تتجمد الصفحة في الأبواب الكبيرة */
  function paged(box, rows){
    var shown = 0;
    box.innerHTML = rows.length ? '' : '<div class="err">لا نتائج.</div>';
    function more(){
      var btn = box.querySelector('.hmore'); if(btn) btn.remove();
      box.insertAdjacentHTML('beforeend', rows.slice(shown, shown + PAGE).map(function(r){return card(r[0], r[1], r[2])}).join(''));
      shown += PAGE;
      if(shown < rows.length){
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'chip hmore'; b.textContent = 'عرض المزيد'; b.onclick = more;
        box.appendChild(b);
      }
    }
    if(rows.length) more();
  }
  function fail(){$('hstatus').textContent = ''; $('hlist').innerHTML = '<div class="err">تعذر تحميل البيانات. تأكد من اتصالك ثم أعد المحاولة.</div>'}

  function show(kind, sec){
    var my = ++token, filter = $('hfilter');
    filter.value = ''; filter.oninput = null;
    $('hlist').innerHTML = ''; $('hstatus').textContent = 'جاري التحميل...';
    $('hbook').hidden = true;
    ['nawawi','qudsi'].forEach(function(k){$('hb-' + k).setAttribute('aria-pressed', String(k === kind))});
    app.loadData('hadith/index').then(function(index){
      if(my !== token) return;
      var book = find(index, kind);
      $('hbooks').innerHTML = index.map(function(b){
        return '<button type="button" class="chip" data-go="hadith-' + b.id + '" aria-pressed="' + (b.id === kind) + '">' + b.name + '</button>';
      }).join('');
      if(book) showBook(book, sec, my); else showShort(SHORT[kind] ? kind : 'nawawi', my);
    }).catch(function(){ if(my === token) showShort(SHORT[kind] ? kind : 'nawawi', my) });
  }
  function showShort(kind, my){
    $('hfilter').hidden = false; $('hfilter').placeholder = 'ابحث داخل الأحاديث';
    $('hb-' + kind).setAttribute('aria-pressed', 'true');
    app.loadData(kind).then(function(H){
      if(my !== token) return;
      var draw = function(){
        var f = app.norm($('hfilter').value), rows = [];
        H.forEach(function(t,i){if(!f || app.norm(t).indexOf(f) >= 0) rows.push([i + 1, t, ''])});
        paged($('hlist'), rows);
        $('hstatus').textContent = SHORT[kind] + ': ' + app.AR(rows.length) + ' من ' + app.AR(H.length) + ' حديثًا';
      };
      $('hfilter').oninput = draw; draw();
    }).catch(fail);
  }

  function chapterName(book, c){return 'hadith/' + book.id + '/' + c[0]}
  function showBook(book, sec, my){
    var ch = null;
    book.ch.forEach(function(c){if(String(c[0]) === String(sec)) ch = c});
    var count = book.ch.reduce(function(s,c){return s + c[2]}, 0);
    var box = $('hbook');
    box.hidden = false;
    box.innerHTML = '<div class="panelhead"><div><h2>' + book.name + (ch ? ' · ' + app.esc(ch[1]) : '') + '</h2>' +
      '<div class="sub">' + app.AR(ch ? ch[2] : count) + ' حديثًا' + (ch ? '' : ' في ' + app.AR(book.ch.length) + ' بابًا') + '</div></div></div>' +
      (ch ? '<div class="tools"><button type="button" class="chip" data-go="hadith-' + book.id + '">&rarr; كل الأبواب</button></div>'
          : '<div class="tools"><button type="button" class="chip" id="hsearch">ابحث في الكتاب كله</button><button type="button" class="chip" id="hsave">حمّل الكتاب للقراءة بدون إنترنت</button></div>');
    $('hfilter').hidden = false;
    $('hfilter').placeholder = ch ? 'ابحث داخل الباب' : 'اسم باب، أو كلمة ثم «ابحث في الكتاب كله»';
    if(ch) showChapter(book, ch, my); else showChapters(book, my);
  }
  function showChapters(book, my){
    var draw = function(){
      var f = app.norm($('hfilter').value);
      var list = book.ch.filter(function(c){return !f || app.norm(c[1]).indexOf(f) >= 0});
      $('hlist').innerHTML = '<div class="surahs">' + list.map(function(c, i){
        return '<button type="button" data-go="hadith-' + book.id + '-' + c[0] + '"><span class="no">' + app.AR(book.ch.indexOf(c) + 1) + '</span><span><span class="nm">' + app.esc(c[1]) + '</span><br><span class="sb">' + app.AR(c[2]) + ' حديثًا</span></span></button>';
      }).join('') + '</div>';
      $('hstatus').textContent = list.length ? '' : 'لا يوجد باب بهذا الاسم. اضغط «ابحث في الكتاب كله».';
    };
    $('hfilter').oninput = draw; draw();
    $('hsearch').onclick = function(){searchBook(book, my)};
    $('hsave').onclick = function(){saveBook(book, this)};
    markSaved(book);
  }
  function showChapter(book, ch, my){
    var key = chapterName(book, ch);
    app.loadData(key).then(function(rows){
      if(my !== token) return;
      var draw = function(){
        var f = app.norm($('hfilter').value);
        var hit = f ? rows.filter(function(r){return app.norm(r[1]).indexOf(f) >= 0}) : rows;
        paged($('hlist'), hit);
        $('hstatus').textContent = f ? app.AR(hit.length) + ' نتيجة' : '';
      };
      $('hfilter').oninput = draw; draw();
    }).catch(function(){if(my === token) fail()});
  }
  function searchBook(book, my){
    var q = app.norm($('hfilter').value);
    if(q.length < 3){$('hstatus').textContent = 'اكتب ثلاثة أحرف على الأقل في خانة البحث.'; return}
    var hits = [], total = 0, i = 0;
    $('hfilter').oninput = null;
    (function next(){
      if(my !== token) return;
      if(i >= book.ch.length){
        paged($('hlist'), hits);
        $('hstatus').textContent = app.AR(total) + ' نتيجة' + (total > hits.length ? '، تُعرض أول ' + app.AR(hits.length) : '');
        return;
      }
      $('hstatus').textContent = 'جاري البحث... ' + app.AR(Math.round(i / book.ch.length * 100)) + '٪';
      app.loadData(chapterName(book, book.ch[i])).then(function(rows){
        rows.forEach(function(r){if(app.norm(r[1]).indexOf(q) >= 0){total++; if(hits.length < 200) hits.push(r)}});
        i++; setTimeout(next, 0);
      }).catch(function(){if(my === token) fail()});
    })();
  }

  function bookUrls(book){return book.ch.map(function(c){return new URL('data/' + chapterName(book, c) + '.js', location.href).href})}
  function markSaved(book){
    if(!window.caches) return;
    caches.open(CACHE).then(function(c){return Promise.all(bookUrls(book).map(function(u){return c.match(u)}))}).then(function(hits){
      var b = $('hsave');
      if(b && hits.every(Boolean)){b.textContent = 'محفوظ على جهازك ✓'; b.disabled = true}
    }).catch(function(){});
  }
  function saveBook(book, btn){
    if(!window.caches){btn.textContent = 'متصفحك لا يدعم الحفظ'; return}
    var urls = bookUrls(book), i = 0;
    btn.disabled = true;
    caches.open(CACHE).then(function(cache){
      return (function next(){
        if(i >= urls.length){btn.textContent = 'محفوظ على جهازك ✓'; return}
        btn.textContent = 'جاري الحفظ ' + app.AR(Math.round(i / urls.length * 100)) + '٪';
        return cache.match(urls[i]).then(function(hit){return hit || cache.add(urls[i])}).then(function(){i++; return next()});
      })();
    }).catch(function(){btn.disabled = false; btn.textContent = 'تعذر الحفظ، أعد المحاولة'});
  }

  window.NoorHadith = {init:function(a){app = a}, show:show};
})();
