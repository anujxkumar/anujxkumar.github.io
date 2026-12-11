/* Flashcards over window.CARDS = [{id,q,a,t}] */
(function(){
  var all = window.CARDS || [], root = document.getElementById("fc");
  if (!root) return;
  var KEY = "ak-flashcards-known", known = {};
  try { known = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch(e){ known = {}; }
  function save(){ try { localStorage.setItem(KEY, JSON.stringify(known)); } catch(e){} }
  var topic = "All", deck = [], pos = 0, flipped = false;
  function shuffle(a){ for (var i=a.length-1;i>0;i--){ var j=Math.floor(Math.random()*(i+1)); var x=a[i]; a[i]=a[j]; a[j]=x; } return a; }
  function pool(){ return all.filter(function(c){ return topic === "All" || c.t === topic; }); }
  function start(){
    deck = shuffle(pool().filter(function(c){ return !known[c.id]; }));
    pos = 0; flipped = false; draw();
  }
  function esc(s){ return String(s).replace(/[&<>"]/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); }
  function draw(){
    var p = pool(), k = p.filter(function(c){ return known[c.id]; }).length;
    var bar = '<div class="fcbar"><span>'+esc(topic)+' · '+k+' of '+p.length+' known</span><button class="chip" id="fcreset">Reset progress</button></div>' +
              '<div class="prog"><i style="width:'+(p.length ? Math.round(100*k/p.length) : 0)+'%"></i></div>';
    if (!deck.length || pos >= deck.length){
      root.innerHTML = bar + '<div class="card done"><div class="q">'+(p.length && k === p.length ? 'You know every card in this set.' : 'Round finished.')+'</div>' +
        '<p class="hint">Cards you marked “Again” come back in the next round.</p></div>' +
        '<div class="fcbtns"><button class="ok" id="fcnext">'+(k === p.length ? 'Start over' : 'Next round')+'</button></div>';
      document.getElementById("fcnext").onclick = function(){ if (k === p.length){ p.forEach(function(c){ delete known[c.id]; }); save(); } start(); };
    } else {
      var c = deck[pos];
      root.innerHTML = bar + '<div class="card" id="fccard" tabindex="0" role="button" aria-label="Flip card">' +
        '<div class="side">'+esc(c.t)+' · '+(flipped ? 'ANSWER' : 'QUESTION')+' · '+(pos+1)+'/'+deck.length+'</div>' +
        (flipped ? '<div class="a">'+esc(c.a)+'</div>' : '<div class="q">'+esc(c.q)+'</div><div class="hint">Click or press Space to see the answer</div>') +
        '</div>' +
        (flipped ? '<div class="fcbtns"><button class="again" id="fcagain">Again <span class="kbd">1</span></button><button class="ok" id="fcok">Got it <span class="kbd">2</span></button></div>' : '');
      document.getElementById("fccard").onclick = flip;
      if (flipped){ document.getElementById("fcagain").onclick = again; document.getElementById("fcok").onclick = ok; }
    }
    document.getElementById("fcreset").onclick = function(){ pool().forEach(function(c){ delete known[c.id]; }); save(); start(); };
  }
  function flip(){ flipped = !flipped; draw(); }
  function ok(){ known[deck[pos].id] = 1; save(); pos++; flipped = false; draw(); }
  function again(){ pos++; flipped = false; draw(); }
  document.addEventListener("keydown", function(ev){
    if (/INPUT|TEXTAREA/.test(ev.target.tagName) || document.querySelector(".sp-back.open")) return;
    if (ev.key === " " && document.getElementById("fccard")){ ev.preventDefault(); flip(); }
    else if (flipped && ev.key === "1") again();
    else if (flipped && ev.key === "2") ok();
  });
  var chips = document.querySelectorAll("[data-fctopic]");
  for (var i=0;i<chips.length;i++){ chips[i].onclick = function(){
    topic = this.getAttribute("data-fctopic");
    for (var j=0;j<chips.length;j++) chips[j].setAttribute("aria-pressed", chips[j] === this ? "true" : "false");
    start();
  }; }
  start();
})();
