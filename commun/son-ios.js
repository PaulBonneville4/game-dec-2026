/* SON SUR IPHONE — commun à Beat, Dés et Constellation (chargé aussi dans les iframes du fil).
   1. iOS ne débloque Web Audio que dans un vrai geste utilisateur : touchend, click, keydown.
      pointerdown et touchstart ne comptent PAS : un AudioContext créé ou relancé là reste « suspended ».
      On relance donc resume() + un buffer muet sur ces événements, en phase de capture (avant le jeu).
      Dans le fil, chaque iframe a son propre contexte : c'est le premier tap DANS le jeu qui le débloque.
   2. Le commutateur silencieux coupe Web Audio : on passe la session audio en « playback »
      (navigator.audioSession, Safari 16.4+), sinon on joue une fois un <audio> muet dans le geste.
   3. Si le contexte reste suspendu (ou est « interrupted » après un appel), une pastille
      « Activer le son » apparaît ; un tap dessus le relance.
   Usage : SonIOS.attach(() => contexteAudio ou null)   (la fonction peut créer le contexte) */
(function () {
  'use strict';
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}

  let getCtx = null, last = null, tagged = !!navigator.audioSession, wanted = false, timer = 0, pill = null;

  // WAV muet de 0,1 s (8 kHz, 8 bits) pour le contournement du commutateur silencieux
  function silentUrl() {
    const n = 800, b = new ArrayBuffer(44 + n), v = new DataView(b);
    const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    str(0, 'RIFF'); v.setUint32(4, 36 + n, true); str(8, 'WAVE'); str(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
    str(36, 'data'); v.setUint32(40, n, true);
    for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
    return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
  }
  function silentTag() {
    if (tagged) return; tagged = true;
    try {
      const a = document.createElement('audio');
      a.setAttribute('playsinline', ''); a.setAttribute('x-webkit-airplay', 'deny'); a.preload = 'auto';
      a.src = silentUrl();
      const p = a.play(); if (p && p.catch) p.catch(() => { tagged = false; });
    } catch (e) { tagged = false; }
  }

  const live = ac => ac && ac.state === 'running';
  function watch(ac) {
    if (!ac || ac === last) return;
    last = ac;
    try { ac.addEventListener('statechange', () => { if (live(ac)) showPill(false); else if (wanted && ac.state !== 'closed') check(1200); }); } catch (e) {}
  }
  function check(delay) {
    clearTimeout(timer);
    timer = setTimeout(() => { showPill(!!last && wanted && !live(last) && last.state !== 'closed' && !document.hidden); }, delay);
  }

  // à appeler uniquement depuis un geste (touchend / click / keydown)
  function kick() {
    let ac = null;
    try { ac = getCtx && getCtx(); } catch (e) {}
    if (!ac) return;
    watch(ac); wanted = true;
    if (live(ac) && tagged) { showPill(false); return; }
    if (ac.state !== 'running' && ac.state !== 'closed') { try { const p = ac.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
    try { const s = ac.createBufferSource(); s.buffer = ac.createBuffer(1, 1, 22050); s.connect(ac.destination); s.start(0); } catch (e) {}
    silentTag();
    check(600);
  }

  function showPill(on) {
    if (!on) { if (pill) pill.style.display = 'none'; return; }
    if (!pill) {
      pill = document.createElement('button');
      pill.id = 'son-ios';
      pill.type = 'button';
      pill.setAttribute('aria-label', 'Activer le son');
      pill.style.cssText = 'position:fixed;left:50%;top:calc(env(safe-area-inset-top) + 64px);transform:translateX(-50%);' +
        'z-index:2147483000;display:none;flex-direction:column;align-items:center;gap:2px;padding:10px 18px;border-radius:999px;' +
        'border:1.5px solid rgba(255,255,255,.22);background:rgba(18,14,38,.94);color:#fff;cursor:pointer;touch-action:manipulation;' +
        'font:800 15px/1.15 ui-rounded,-apple-system,system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.5);-webkit-tap-highlight-color:transparent';
      pill.innerHTML = '<span>🔇 Activer le son</span>' +
        (navigator.audioSession ? '' : '<small style="font-size:11px;font-weight:700;opacity:.7">rien ? coupe le mode silencieux</small>');
      const stop = e => e.stopPropagation();
      pill.addEventListener('pointerdown', stop); pill.addEventListener('pointerup', stop); pill.addEventListener('touchstart', stop, { passive: true });
      pill.addEventListener('click', e => { e.stopPropagation(); kick(); });
      document.body.appendChild(pill);
    }
    pill.style.display = 'flex';
  }

  for (const t of ['touchend', 'click', 'keydown', 'pointerup']) document.addEventListener(t, kick, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && wanted) check(1200); else showPill(false); });
  // fil : l'iframe d'un niveau passé est retirée → on libère son contexte (iOS en limite le nombre)
  addEventListener('pagehide', e => { if (!e.persisted && last && last.state !== 'closed') { try { last.close(); } catch (err) {} } });

  window.SonIOS = {
    attach(fn) { getCtx = fn; },
    kick,
    state: () => (last ? last.state : 'none'),
    _ctx: () => last,   // crochet de QA
    pillShown: () => !!pill && pill.style.display !== 'none',
  };
})();
