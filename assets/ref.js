/* Filter for glossary, errors and cheatsheet pages: [data-item][data-topic][data-text] */
(function(){
  var box = document.getElementById("filter"), items = document.querySelectorAll("[data-item]");
  var chips = document.querySelectorAll("[data-topic-chip]"), count = document.getElementById("count");
  if (!items.length) return;
  var topic = "All";
  function run(){
    var q = (box && box.value || "").toLowerCase().trim().split(/\s+/).filter(Boolean), shown = 0;
    for (var i=0;i<items.length;i++){
      var el = items[i], t = el.getAttribute("data-text");
      var ok = (topic === "All" || el.getAttribute("data-topic") === topic) && q.every(function(w){ return t.indexOf(w) >= 0; });
      el.hidden = !ok; if (ok) shown++;
    }
    if (count) count.textContent = shown + " of " + items.length + " shown";
    var empty = document.getElementById("empty"); if (empty) empty.hidden = shown > 0;
  }
  if (box) box.addEventListener("input", run);
  for (var i=0;i<chips.length;i++){ chips[i].addEventListener("click", function(){
    topic = this.getAttribute("data-topic-chip");
    for (var j=0;j<chips.length;j++) chips[j].setAttribute("aria-pressed", chips[j] === this ? "true" : "false");
    run();
  }); }
  document.addEventListener("click", function(ev){
    var b = ev.target.closest && ev.target.closest(".copy"); if (!b) return;
    var code = b.parentNode.querySelector("code").textContent;
    function done(){ b.textContent = "Copied"; setTimeout(function(){ b.textContent = "Copy"; }, 1200); }
    try { navigator.clipboard.writeText(code).then(done, function(){}); } catch(e){}
  });
  var h = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
  if (h && h.hidden === false) h.scrollIntoView();
  run();
})();
