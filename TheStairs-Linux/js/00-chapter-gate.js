/* The Escape Series — hard gate for locked chapters.
 * Loaded in <head> before any game scripts so direct links to a locked chapter
 * return to the series hub with the locked-chapter notice instead of starting
 * the game. A chapter stays playable if the previous chapter (or this chapter)
 * has been cleared. */
(function(){
  'use strict';
  var el = document.currentScript;
  var self = el && el.getAttribute('data-chapter');
  var prev = el && el.getAttribute('data-prev');
  if(!self) return;

  var KEY = 'tne_series_progress_v1';
  function cleared(p, id){
    return !!(id && p && p[id] && p[id].completedAt);
  }
  function readProgress(){
    var p = {};
    function add(src){
      if(!src || typeof src !== 'object') return;
      for(var k in src){
        var e = src[k], cur = p[k];
        if(e && e.completedAt && !(cur && cur.completedAt)) p[k] = { completedAt: e.completedAt };
        else if(e && !cur) p[k] = e;
      }
    }
    try{
      var raw = localStorage.getItem(KEY);
      if(raw) add(JSON.parse(raw) || {});
    }catch(e){}
    try{
      var m = document.cookie.match(/(?:^|;\s*)tne_series_progress_v1=([^;]*)/);
      if(m) add(JSON.parse(decodeURIComponent(m[1])) || {});
    }catch(e){}
    return p;
  }

  var p = readProgress();
  if(cleared(p, self) || !prev || cleared(p, prev)) return;

  try{ document.documentElement.style.visibility = 'hidden'; }catch(e){}
  try{ location.replace('../The Escape Series/Start.html?locked=' + encodeURIComponent(self)); }catch(e){}
})();
