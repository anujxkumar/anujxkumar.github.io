/* Site-wide search: Ctrl+K / Cmd+K or "/" opens a palette over window.SEARCH (assets/search-index.js). */
(function(){
  var idx = window.SEARCH || [];
  var back, input, list, items = [], sel = 0;
  function norm(s){ return (s||"").toLowerCase(); }
  function score(e, terms){
    var t = norm(e.t), s = norm(e.s), total = 0;
    for (var i=0;i<terms.length;i++){
      var w = terms[i], p = t.indexOf(w);
      if (p === 0) total += 12; else if (p > 0) total += 7;
      else if (s.indexOf(w) >= 0) total += 3;
      else return 0;
    }
    if (t === terms.join(" ")) total += 20;
    return total + (e.w || 0);
  }
  function build(){
    back = document.createElement("div"); back.className = "sp-back";
    back.innerHTML = '<div class="sp" role="dialog" aria-modal="true" aria-label="Search the site">' +
      '<input type="search" placeholder="Search terms, error codes, commands, guides…" aria-label="Search">' +
      '<ul role="listbox"></ul><div class="foot"><span>↑↓ to move</span><span>Enter to open</span><span>Esc to close</span></div></div>';
    document.body.appendChild(back);
    input = back.querySelector("input"); list = back.querySelector("ul");
    back.addEventListener("click", function(ev){ if (ev.target === back) close(); });
    input.addEventListener("input", render);
    input.addEventListener("keydown", function(ev){
      if (ev.key === "ArrowDown"){ sel = Math.min(sel+1, items.length-1); paint(); ev.preventDefault(); }
      else if (ev.key === "ArrowUp"){ sel = Math.max(sel-1, 0); paint(); ev.preventDefault(); }
      else if (ev.key === "Enter"){ if (items[sel]) location.href = items[sel].u; }
      else if (ev.key === "Escape"){ close(); }
    });
  }
  function esc(s){ return String(s).replace(/[&<>"]/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); }
  function render(){
    var q = norm(input.value).trim(), terms = q.split(/\s+/).filter(Boolean);
    if (!terms.length){ items = idx.filter(function(e){ return e.k === "hub"; }).slice(0, 8); }
    else {
      items = idx.map(function(e){ return {e:e, s:score(e, terms)}; })
        .filter(function(x){ return x.s > 0; })
        .sort(function(a,b){ return b.s - a.s; }).slice(0, 30).map(function(x){ return x.e; });
    }
    sel = 0;
    list.innerHTML = items.length ? items.map(function(e,i){
      return '<li><a href="'+esc(e.u)+'" data-i="'+i+'"><span class="k">'+esc(e.k)+'</span>'+esc(e.t)+'<span class="s">'+esc(e.s)+'</span></a></li>';
    }).join("") : '<li class="empty" style="padding:16px 18px">No matches. Try fewer words, or part of an error code.</li>';
    paint();
  }
  function paint(){
    var as = list.querySelectorAll("a");
    for (var i=0;i<as.length;i++){ as[i].classList.toggle("sel", i === sel); if (i === sel) as[i].scrollIntoView({block:"nearest"}); }
  }
  function open(){ if (!back) build(); back.classList.add("open"); input.value = ""; render(); setTimeout(function(){ input.focus(); }, 0); }
  function close(){ if (back) back.classList.remove("open"); }
  document.addEventListener("keydown", function(ev){
    var typing = /INPUT|TEXTAREA|SELECT/.test((ev.target && ev.target.tagName) || "") || (ev.target && ev.target.isContentEditable);
    if ((ev.ctrlKey || ev.metaKey) && (ev.key === "k" || ev.key === "K")){ ev.preventDefault(); open(); }
    else if (ev.key === "/" && !typing){ ev.preventDefault(); open(); }
  });
  document.addEventListener("click", function(ev){
    var b = ev.target.closest && ev.target.closest("[data-search]");
    if (b){ ev.preventDefault(); open(); }
  });
  window.SiteSearch = {open: open};
})();
