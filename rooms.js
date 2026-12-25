(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const engine = window.raceLink;

  const ICE_CFG = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun.cloudflare.com:3478' }
    ]
  };
  const PEERJS_URL = 'wss://0.peerjs.com/peerjs';
  const WT_TRACKERS = [
    'wss://tracker.openwebtorrent.com',
    'wss://tracker.webtorrent.dev'
  ];
  const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const posLabels = [
    'صف ١ وسط', 'صف ١ يسار', 'صف ١ يمين',
    'صف ٢ وسط', 'صف ٢ يسار', 'صف ٢ يمين',
    'صف ٣ وسط', 'صف ٣ يسار'
  ];

  const names = JSON.parse($('netCar').dataset.names);
  for (const [i, name] of names.entries()) {
    for (const id of ['netCar', 'botCar']) $(id).add(new Option(name, i));
  }
  $('botCar').value = '6';

  function randStr(len, pool = CODE_CHARS) {
    let out = '';
    const bytes = new Uint8Array(len);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < len; i++) out += pool[bytes[i] % pool.length];
    return out;
  }

  let myUid = '';
  try {
    myUid = sessionStorage.getItem('azm.rtcUid') || '';
    if (!myUid) {
      myUid = randStr(10);
      sessionStorage.setItem('azm.rtcUid', myUid);
    }
  } catch {
    myUid = randStr(10);
  }

  const infoHash20 = code => ('AZM1600_P2P_' + code.toUpperCase()).slice(0, 20).padEnd(20, '0');
  const peerHostId = code => 'azm1600-' + code.toLowerCase();
  const invite = () => location.origin + location.pathname + '#room=' + (role === 'host' ? hostState?.code : guestCode);
  const host = () => role === 'host' && !!hostState;
  const mine = () => room?.grid?.find(x => x.id === room.me);
  const note = s => { $('netError').textContent = s || ''; };
  const setP2pBadge = (text, warn = false) => {
    const el = $('p2pNote');
    if (!el) return;
    el.textContent = text;
    el.classList.toggle('warn', !!warn);
  };

  let role = ''; // '' | 'host' | 'guest'
  let generation = 0;
  let room = null;
  let hostState = null;
  let guestCode = '';
  let guestInfo = null; // { name, car, mods }
  let guestPeer = null; // RTCPeerConnection wrapper
  let hostPeers = new Map(); // connKey -> peer wrapper
  let hostLiveMap = new Map(); // seat.id -> sample
  let signalSockets = [];
  let signalTimers = [];
  let raceTimer = null;
  let pingTimer = null;
  let manualHostPending = null;
  let manualGuestPending = null;

  let shown = '';
  let prepared = 0;
  let launch = 0;
  let assetsReady = 0;
  let clock = 0;
  let low = Infinity;

  function button(label, perform) {
    const el = document.createElement('button');
    el.textContent = label;
    el.onclick = () => {
      el.disabled = true;
      Promise.resolve(perform()).finally(() => { el.disabled = false; });
    };
    return el;
  }

  function encodePayload(obj) {
    const json = JSON.stringify(obj);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function decodePayload(str) {
    const clean = str.trim().replace(/^AZM[12]:/i, '');
    const bin = atob(clean);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return JSON.parse(new TextDecoder().decode(bytes));
  }

  function gatherSDP(pc, timeoutMs = 1400) {
    return new Promise(resolve => {
      if (pc.iceGatheringState === 'complete') { resolve(); return; }
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(t);
        pc.removeEventListener('icegatheringstatechange', onChange);
        resolve();
      };
      const onChange = () => {
        if (pc.iceGatheringState === 'complete') finish();
      };
      const t = setTimeout(finish, timeoutMs);
      pc.addEventListener('icegatheringstatechange', onChange);
    });
  }

  function clearSignals() {
    for (const t of signalTimers) clearInterval(t);
    signalTimers = [];
    for (const ws of signalSockets) {
      try { ws.onclose = ws.onerror = ws.onmessage = null; ws.close(); } catch {}
    }
    signalSockets = [];
  }

  function closePeerWrapper(pw) {
    if (!pw) return;
    pw.closed = true;
    try { pw.ctrl?.close(); } catch {}
    try { pw.live?.close(); } catch {}
    try { pw.pc?.close(); } catch {}
  }

  function openRoom() {
    $('network').hidden = false;
    const inRoom = !!(role && room);
    $('joinPane').hidden = inRoom;
    $('lobbyPane').hidden = !inRoom || !mine();
    $('waitPane').hidden = !inRoom || !!mine();
    $('onlineTitle').textContent = 'غرفة أونلاين P2P';
    $('roomExit').textContent = 'رجوع';
    $('onlineStatus').textContent = engine
      ? 'اتصال WebRTC مباشر P2P • بدون سيرفر'
      : 'إدارة الغرفة فقط • تشغيل السباق يتطلب WebGL';
    $('netCar').value = String(engine?.current?.() ?? 2);
    note('');
  }

  function closeRoom(message = '') {
    generation++;
    clearInterval(raceTimer); raceTimer = null;
    clearInterval(pingTimer); pingTimer = null;
    clearSignals();
    if (guestPeer) { closePeerWrapper(guestPeer); guestPeer = null; }
    for (const pw of hostPeers.values()) closePeerWrapper(pw);
    hostPeers.clear();
    hostLiveMap.clear();
    if (manualHostPending) { closePeerWrapper(manualHostPending); manualHostPending = null; }
    if (manualGuestPending) { closePeerWrapper(manualGuestPending); manualGuestPending = null; }

    role = '';
    room = null;
    hostState = null;
    guestCode = '';
    guestInfo = null;
    prepared = launch = assetsReady = 0;
    shown = '';
    low = Infinity;
    clock = 0;

    engine?.clear?.();
    if ($('addBot')) $('addBot').disabled = false;
    if ($('manualHostBox')) $('manualHostBox').hidden = true;
    if ($('hostOfferOut')) { $('hostOfferOut').hidden = true; $('hostOfferOut').value = ''; }
    if ($('hostCopyOffer')) $('hostCopyOffer').hidden = true;
    if ($('hostAnswerIn')) { $('hostAnswerIn').hidden = true; $('hostAnswerIn').value = ''; }
    if ($('hostAcceptAnswer')) $('hostAcceptAnswer').hidden = true;
    if ($('guestAnswerOut')) { $('guestAnswerOut').hidden = true; $('guestAnswerOut').value = ''; }
    if ($('guestCopyAnswer')) $('guestCopyAnswer').hidden = true;

    if (location.hash === '#online' || location.hash.startsWith('#room=')) {
      history.replaceState(null, '', location.pathname);
    }
    $('network').hidden = true;
    if (message) {
      openRoom();
      note(message);
    }
  }

  function paint() {
    const me = mine();
    const admin = host();
    const lobby = room.phase === 'lobby';
    const maxP = room.maxPlayers || 2;
    $('network').hidden = false;
    $('joinPane').hidden = true;
    $('waitPane').hidden = !!me;
    $('lobbyPane').hidden = !me;
    $('roomExit').textContent = admin ? 'إغلاق الغرفة' : 'خروج';
    $('onlineStatus').textContent = admin
      ? 'جهازك هو المستضيف (WebRTC P2P) • حتى ' + maxP + ' لاعبين'
      : me
        ? 'متصل مباشرة بالمستضيف عبر WebRTC'
        : 'طلب انضمام عبر WebRTC';
    $('onlineTitle').textContent = 'غرفة P2P • ' + room.grid.length + ' من ' + maxP;

    const livePeers = admin
      ? Array.from(hostPeers.values()).filter(p => p.ctrl?.readyState === 'open').length
      : (guestPeer?.ctrl?.readyState === 'open' ? 1 : 0);
    if (admin) {
      const relayOk = signalSockets.some(ws => ws.readyState === 1);
      setP2pBadge(
        relayOk
          ? 'WebRTC نشط • أجهزة متصلة مباشرة: ' + livePeers + ' (بدون سيرفر)'
          : 'بانتظار الاتصال المباشر أو استخدم الدعوة اليدوية بالأسفل • متصلون: ' + livePeers,
        !relayOk
      );
    } else {
      setP2pBadge('متصل بجهاز المستضيف مباشرة عبر WebRTC P2P', false);
    }

    if ($('manualHostBox')) $('manualHostBox').hidden = !admin || !lobby;
    if (!me) return;

    $('netCar').value = String(me.car);
    $('netCar').disabled = !lobby;
    $('netMap').selectedIndex = room.map;
    $('netMap').disabled = !lobby || !admin;
    if ($('netDist')) { $('netDist').value = String(room.distance || 1600); $('netDist').disabled = !lobby || !admin; }
    if ($('netMax')) { $('netMax').value = String(maxP); $('netMax').disabled = !lobby || !admin; }
    if ($('netUpgrades')) { $('netUpgrades').checked = !!room.allowUpgrades; $('netUpgrades').disabled = !lobby || !admin; }
    if ($('netAuto')) { $('netAuto').checked = !!room.autoApprove; $('netAuto').disabled = !lobby || !admin; }

    $('inviteCode').textContent = room.code;
    $('shareRoom').hidden = !navigator.share;
    $('requests').replaceChildren();
    for (const x of room.waiting || []) {
      const row = document.createElement('div');
      row.className = 'req';
      row.append(
        x.name,
        button('قبول', () => hostAction('approve', { id: x.id })),
        button('رفض', () => hostAction('deny', { id: x.id }))
      );
      $('requests').append(row);
    }

    $('seats').replaceChildren();
    room.grid.forEach((p, i) => {
      const row = document.createElement('div');
      const title = document.createElement('span');
      const desc = document.createElement('small');
      row.className = 'driver' + (p.id === room.me ? ' mine' : '');
      const pos = document.createElement('b');
      pos.textContent = posLabels[i] || ('مقعد ' + (i + 1));
      title.textContent = p.name + (p.id === me.id ? ' • أنت' : '') + (!i ? ' ♛' : '');
      desc.textContent = names[p.car] + (p.ai ? ' • ' + ['خفيف', 'متوسط', 'صعب', 'ذكي'][p.skill || 0] : '');
      title.append(desc);
      const ok = lobby ? (p.ready || !i) : p.loaded;
      const state = document.createElement('em');
      state.className = ok ? 'ok' : '';
      state.textContent = ok ? 'جاهز' : lobby ? 'ينتظر' : 'تحميل…';
      row.append(pos, title, state);
      if (i && admin && lobby) row.append(button('إزالة', () => hostAction('remove', { id: p.id })));
      $('seats').append(row);
    });

    $('botPanel').hidden = !admin || room.grid.length >= maxP || !lobby;
    $('cancelRound').hidden = lobby || !admin;
    const distLabel = room.distance === 20000 ? 'الألب ٢٠ كم' : room.distance >= 5000 ? '٥ كم' : room.distance + ' م';
    const loadDesc = maxP <= 2
      ? 'مناسب جداً للدراق'
      : maxP <= 4
        ? 'أداء جيد حسب الاتصال'
        : 'ممكن مع زيادة الضغط على الشبكة';
    $('gridHint').textContent = 'WebRTC (' + maxP + ' لاعبين: ' + loadDesc + ') • المسافة: ' + distLabel + ' • ' + (room.allowUpgrades ? 'التطويرات مفعّلة' : 'متكافئ بدون تطويرات');
    $('launchRoom').disabled = !lobby || (admin && (room.grid.length < 2 || room.grid.slice(1).some(p => !p.ready)));
    $('launchRoom').textContent = !lobby
      ? 'تجهيز السيارات والمضمار…'
      : admin
        ? 'ابدأ السباق'
        : me.ready
          ? 'إلغاء الجاهزية'
          : 'أنا جاهز';
  }

  function applyRoom(nextRoom) {
    room = nextRoom;
    engine?.connect?.(true);
    const current = room;
    const view = current.phase + '-' + current.rev + '-' + current.me;

    if (current.phase === 'lobby' || current.phase === 'loading') {
      if (!prepared && current.phase === 'loading') {
        prepared = current.round;
        const stamp = generation;
        if (!engine) {
          note('يتطلب السباق متصفحًا يدعم WebGL');
          sendOp('fail', { round: prepared });
          return;
        }
        engine.prepare(current).then(() => {
          if (stamp === generation && room?.round === current.round && room.phase === 'loading') {
            assetsReady = prepared;
            sendOp('loaded', { round: prepared });
          }
        }).catch(() => {
          if (stamp === generation && room?.round === current.round) {
            note('تعذر تحميل إحدى السيارات أو المضمار، أعد المحاولة');
            sendOp('fail', { round: current.round });
          }
        });
      }
      if (current.phase === 'lobby' && prepared) {
        prepared = launch = assetsReady = 0;
        engine?.clear?.();
        shown = '';
      }
      if (current.phase === 'loading' && assetsReady === current.round && !mine()?.loaded) {
        sendOp('loaded', { round: current.round });
      }
      if (shown !== view) {
        shown = view;
        paint();
      }
    } else if (current.phase === 'race') {
      if (launch !== current.round) {
        launch = current.round;
        engine.begin(current, host() ? 0 : clock);
        $('network').hidden = true;
      }
      engine.receive(current);
    } else if (current.phase === 'done' && shown !== view) {
      shown = view;
      engine?.result?.(current);
    }
  }

  // ---- Host Authority Logic ----
  function makeViewFor(peerSeatId) {
    return {
      code: hostState.code,
      rev: hostState.rev,
      phase: hostState.phase,
      round: hostState.round,
      map: hostState.map,
      distance: hostState.distance,
      maxPlayers: hostState.maxPlayers,
      allowUpgrades: hostState.allowUpgrades,
      autoApprove: hostState.autoApprove,
      start: hostState.start,
      me: peerSeatId,
      grid: hostState.grid.map(s => ({
        id: s.id, name: s.name, car: s.car, mods: s.mods,
        ready: !!s.ready, loaded: !!s.loaded, ai: !!s.ai, skill: s.skill || 0, out: !!s.out
      })),
      waiting: peerSeatId === 'host' ? hostState.waiting.map(w => ({ id: w.id, name: w.name })) : [],
      live: hostState.live,
      results: hostState.results
    };
  }

  function broadcastState() {
    if (!hostState) return;
    hostState.rev++;
    for (const pw of hostPeers.values()) {
      if (pw.seatId && pw.ctrl?.readyState === 'open') {
        try { pw.ctrl.send(JSON.stringify({ type: 'state', room: makeViewFor(pw.seatId) })); } catch {}
      }
    }
    applyRoom(makeViewFor('host'));
  }

  function sendToPeer(pw, obj, preferLive = false) {
    const ch = (preferLive && pw.live?.readyState === 'open') ? pw.live : pw.ctrl;
    if (ch?.readyState === 'open') {
      try { ch.send(JSON.stringify(obj)); } catch {}
    }
  }

  function hostCheckLoaded() {
    if (!hostState || hostState.phase !== 'loading') return;
    const humans = hostState.grid.filter(s => !s.ai && !s.out);
    if (!humans.length || hostState.grid.filter(s => !s.out).length < 2) {
      hostAction('reset');
      return;
    }
    if (humans.every(s => s.loaded)) {
      hostState.phase = 'race';
      hostState.start = Date.now() + 3400;
      hostState.firstFinishAt = 0;
      hostState.live = [];
      hostLiveMap.clear();
      broadcastState();
      startHostRaceLoop();
    }
  }

  function finishHostRace() {
    if (!hostState || hostState.phase !== 'race') return;
    clearInterval(raceTimer); raceTimer = null;
    hostState.results = hostState.grid.map(s => {
      const v = hostLiveMap.get(s.id);
      return {
        id: s.id,
        time: v?.time || 0,
        d: v?.d || 0,
        out: !!s.out
      };
    }).sort((a, b) =>
      Number(!!a.out) - Number(!!b.out) ||
      (a.time || Infinity) - (b.time || Infinity) ||
      b.d - a.d
    );
    hostState.phase = 'done';
    broadcastState();
  }

  function startHostRaceLoop() {
    clearInterval(raceTimer);
    raceTimer = setInterval(() => {
      if (!hostState || hostState.phase !== 'race') {
        clearInterval(raceTimer); raceTimer = null;
        return;
      }
      const samples = engine?.sample?.() || [];
      for (const s of samples) hostLiveMap.set(s.id, s);
      const allLive = Array.from(hostLiveMap.values());
      hostState.live = allLive;
      if (room && room.phase === 'race') {
        room.live = allLive;
        engine?.receive?.(room);
      }
      const pkt = { type: 'live', round: hostState.round, live: allLive };
      for (const pw of hostPeers.values()) {
        if (pw.inGrid) sendToPeer(pw, pkt, true);
      }
      const active = hostState.grid.filter(s => !s.out);
      const anyFinished = allLive.some(v => v.time > 0);
      if (anyFinished && !hostState.firstFinishAt) hostState.firstFinishAt = Date.now();
      const allDone = active.length > 0 && active.every(s => (hostLiveMap.get(s.id)?.time || 0) > 0);
      if (allDone || (hostState.firstFinishAt && Date.now() - hostState.firstFinishAt >= 5000)) {
        finishHostRace();
      }
    }, 55);
  }

  function hostAction(op, opts = {}, actorId = 'host') {
    if (!hostState) return;
    const isAdmin = actorId === 'host';
    const seat = hostState.grid.find(s => s.id === actorId);

    if (op === 'choose' && seat && hostState.phase === 'lobby') {
      seat.car = Math.max(0, Math.min(names.length - 1, Number(opts.car) || 0));
      seat.mods = Array.isArray(opts.mods) ? opts.mods.slice(0, 2) : [0, 0];
      if (!isAdmin) seat.ready = false;
      broadcastState();
    } else if (op === 'ready' && seat && !isAdmin && hostState.phase === 'lobby') {
      seat.ready = !!opts.ready;
      broadcastState();
    } else if (op === 'map' && isAdmin && hostState.phase === 'lobby') {
      const m = Math.max(0, Math.min(3, Number(opts.map) || 0));
      hostState.map = m;
      if (m === 3) hostState.distance = 20000;
      else if (hostState.distance === 20000) hostState.distance = 1600;
      broadcastState();
    } else if (op === 'settings' && isAdmin && hostState.phase === 'lobby') {
      if (opts.distance !== undefined && [1600, 3200, 5000, 20000].includes(+opts.distance)) {
        hostState.distance = +opts.distance;
        if (hostState.distance === 20000) hostState.map = 3;
      }
      if (opts.maxPlayers !== undefined) {
        const nextMax = Math.max(hostState.grid.length, Math.min(8, +opts.maxPlayers || 2));
        hostState.maxPlayers = nextMax;
      }
      if (opts.allowUpgrades !== undefined) hostState.allowUpgrades = !!opts.allowUpgrades;
      if (opts.autoApprove !== undefined) hostState.autoApprove = !!opts.autoApprove;
      broadcastState();
    } else if (op === 'bot' && isAdmin && hostState.phase === 'lobby') {
      if (hostState.grid.length >= hostState.maxPlayers) {
        note('الغرفة ممتلئة بالحد الأقصى المحدد (' + hostState.maxPlayers + ')');
        return;
      }
      const n = hostState.grid.filter(s => s.ai).length + 1;
      hostState.grid.push({
        id: 'bot_' + randStr(5),
        name: 'بوت ' + n,
        car: Math.max(0, Math.min(names.length - 1, Number(opts.car) || 0)),
        mods: [0, 0],
        ready: true,
        loaded: false,
        ai: true,
        skill: Math.max(0, Math.min(3, Number(opts.skill) || 0)),
        out: false
      });
      broadcastState();
    } else if (op === 'approve' && isAdmin && hostState.phase === 'lobby') {
      const idx = hostState.waiting.findIndex(w => w.id === opts.id);
      if (idx < 0) return;
      if (hostState.grid.length >= hostState.maxPlayers) {
        note('لا توجد مقاعد فارغة، ارفع عدد اللاعبين أو أزل متسابقاً');
        return;
      }
      const w = hostState.waiting.splice(idx, 1)[0];
      const pw = hostPeers.get(w.peerKey);
      hostState.grid.push({
        id: w.id,
        uid: w.uid,
        name: w.name,
        car: w.car,
        mods: w.mods || [0, 0],
        ready: false,
        loaded: false,
        ai: false,
        skill: 1,
        out: false
      });
      if (pw) pw.inGrid = true;
      broadcastState();
    } else if ((op === 'deny' || op === 'remove') && isAdmin) {
      const targetId = opts.id;
      if (targetId === 'host') return;
      hostState.waiting = hostState.waiting.filter(w => w.id !== targetId);
      hostState.grid = hostState.grid.filter(s => s.id !== targetId);
      for (const [k, pw] of hostPeers.entries()) {
        if (pw.seatId === targetId) {
          sendToPeer(pw, { type: 'kicked', reason: op === 'deny' ? 'اعتذر صاحب الغرفة عن قبول الطلب' : 'تمت إزالتك من الغرفة' });
          setTimeout(() => closePeerWrapper(pw), 80);
          hostPeers.delete(k);
        }
      }
      broadcastState();
    } else if (op === 'start' && isAdmin && hostState.phase === 'lobby') {
      if (hostState.grid.length < 2) {
        note('أضف لاعباً أو بوتاً واحدًا على الأقل');
        return;
      }
      if (hostState.grid.slice(1).some(s => !s.ready)) {
        note('بانتظار جاهزية جميع اللاعبين');
        return;
      }
      hostState.phase = 'loading';
      hostState.round++;
      hostState.results = [];
      hostState.live = [];
      for (const s of hostState.grid) s.loaded = !!s.ai;
      broadcastState();
      hostCheckLoaded();
    } else if (op === 'loaded' && seat && hostState.phase === 'loading' && opts.round === hostState.round) {
      seat.loaded = true;
      broadcastState();
      hostCheckLoaded();
    } else if (op === 'fail' && seat && hostState.phase === 'loading' && opts.round === hostState.round) {
      if (isAdmin) hostAction('reset');
      else {
        seat.out = true;
        broadcastState();
        hostCheckLoaded();
      }
    } else if (op === 'reset' && isAdmin) {
      clearInterval(raceTimer); raceTimer = null;
      hostState.phase = 'lobby';
      hostState.start = 0;
      hostState.firstFinishAt = 0;
      hostState.live = [];
      hostState.results = [];
      hostState.grid = hostState.grid.filter(s => !s.out);
      for (const s of hostState.grid) {
        s.ready = s.id === 'host' || !!s.ai;
        s.loaded = false;
      }
      broadcastState();
    }
  }

  function handleHostPeerMessage(pw, msg) {
    if (!hostState) return;
    if (msg.type === 'ping') {
      sendToPeer(pw, { type: 'pong', t0: msg.t0, now: Date.now() });
      return;
    }
    if (msg.type === 'hello') {
      const uid = String(msg.uid || pw.key).slice(0, 20);
      // Deduplicate same player connecting over multiple relays
      for (const [k, other] of hostPeers.entries()) {
        if (other !== pw && other.uid === uid) {
          if (other.ctrl?.readyState === 'open') {
            closePeerWrapper(pw);
            hostPeers.delete(pw.key);
            return;
          }
          closePeerWrapper(other);
          hostPeers.delete(k);
        }
      }
      pw.uid = uid;
      const existing = hostState.grid.find(s => s.uid === uid);
      if (existing) {
        pw.seatId = existing.id;
        pw.inGrid = true;
        if (hostState.phase === 'lobby') existing.out = false;
        broadcastState();
        return;
      }
      const existingWait = hostState.waiting.find(w => w.uid === uid);
      if (existingWait) {
        pw.seatId = existingWait.id;
        existingWait.peerKey = pw.key;
        sendToPeer(pw, { type: 'state', room: makeViewFor(pw.seatId) });
        return;
      }
      if (hostState.phase !== 'lobby') {
        sendToPeer(pw, { type: 'kicked', reason: 'السباق بدأ بالفعل داخل هذه الغرفة' });
        setTimeout(() => closePeerWrapper(pw), 80);
        hostPeers.delete(pw.key);
        return;
      }
      if (hostState.grid.length >= hostState.maxPlayers) {
        sendToPeer(pw, { type: 'kicked', reason: 'الغرفة ممتلئة حالياً' });
        setTimeout(() => closePeerWrapper(pw), 80);
        hostPeers.delete(pw.key);
        return;
      }
      const seatId = 'p_' + randStr(6);
      pw.seatId = seatId;
      const name = String(msg.name || 'سائق').trim().slice(0, 14) || 'سائق';
      const car = Math.max(0, Math.min(names.length - 1, Number(msg.car) || 0));
      const mods = Array.isArray(msg.mods) ? msg.mods.slice(0, 2) : [0, 0];
      if (hostState.autoApprove) {
        pw.inGrid = true;
        hostState.grid.push({ id: seatId, uid, name, car, mods, ready: false, loaded: false, ai: false, skill: 1, out: false });
      } else {
        pw.inGrid = false;
        hostState.waiting.push({ id: seatId, uid, peerKey: pw.key, name, car, mods });
        sendToPeer(pw, { type: 'state', room: makeViewFor(seatId) });
      }
      broadcastState();
      return;
    }
    if (!pw.seatId) return;
    if (msg.type === 'cmd') {
      hostAction(msg.op, msg.opts || {}, pw.seatId);
    } else if (msg.type === 'sample' && hostState.phase === 'race' && msg.round === hostState.round) {
      const s = Array.isArray(msg.live) ? msg.live.find(x => x.id === pw.seatId) : null;
      if (s) hostLiveMap.set(pw.seatId, s);
    } else if (msg.type === 'bye') {
      onHostPeerDisconnect(pw);
    }
  }

  function onHostPeerDisconnect(pw) {
    if (!pw || pw.disconnected) return;
    pw.disconnected = true;
    hostPeers.delete(pw.key);
    closePeerWrapper(pw);
    if (!hostState || !pw.seatId) return;
    const stillConnected = Array.from(hostPeers.values()).some(other => other.seatId === pw.seatId);
    if (stillConnected) return;
    hostState.waiting = hostState.waiting.filter(w => w.id !== pw.seatId);
    if (hostState.phase === 'lobby') {
      hostState.grid = hostState.grid.filter(s => s.id !== pw.seatId);
    } else {
      const s = hostState.grid.find(x => x.id === pw.seatId);
      if (s) s.out = true;
      if (hostState.phase === 'loading') hostCheckLoaded();
    }
    broadcastState();
  }

  function attachHostPeerChannels(pw) {
    pw.pc.ondatachannel = ev => {
      const ch = ev.channel;
      if (ch.label === 'ctrl') {
        pw.ctrl = ch;
        ch.onmessage = e => {
          try { handleHostPeerMessage(pw, JSON.parse(e.data)); } catch {}
        };
        ch.onclose = () => onHostPeerDisconnect(pw);
      } else if (ch.label === 'live') {
        pw.live = ch;
        ch.onmessage = e => {
          try { handleHostPeerMessage(pw, JSON.parse(e.data)); } catch {}
        };
      }
    };
    pw.pc.onconnectionstatechange = () => {
      if (['failed', 'closed'].includes(pw.pc.connectionState)) onHostPeerDisconnect(pw);
    };
  }

  // ---- Guest Peer Logic ----
  function startGuestRaceLoop() {
    clearInterval(raceTimer);
    raceTimer = setInterval(() => {
      if (role !== 'guest' || !room || room.phase !== 'race' || !guestPeer) {
        if (!room || room.phase !== 'race') { clearInterval(raceTimer); raceTimer = null; }
        return;
      }
      const samples = (engine?.sample?.() || []).filter(s => s.id === room.me);
      if (samples.length) sendToPeer(guestPeer, { type: 'sample', round: room.round, live: samples }, true);
    }, 55);
  }

  function handleGuestMessage(msg) {
    if (msg.type === 'pong') {
      const rtt = Date.now() - msg.t0;
      const offset = msg.now - Date.now() + rtt / 2;
      if (rtt < low || low === Infinity) { clock = offset; low = rtt; }
      else if (rtt < low * 1.6) clock = 0.85 * clock + 0.15 * offset;
      return;
    }
    if (msg.type === 'kicked') {
      closeRoom(msg.reason || 'أنهى المستضيف الاتصال');
      return;
    }
    if (msg.type === 'state') {
      const prevPhase = room?.phase;
      applyRoom(msg.room);
      if (msg.room.phase === 'race' && prevPhase !== 'race') startGuestRaceLoop();
      if (msg.room.phase !== 'race' && raceTimer) { clearInterval(raceTimer); raceTimer = null; }
    } else if (msg.type === 'live') {
      if (room && room.phase === 'race' && msg.round === room.round) {
        room.live = msg.live;
        engine?.receive?.(room);
      }
    }
  }

  function wireGuestPeer(pw, stamp) {
    const ctrl = pw.pc.createDataChannel('ctrl', { ordered: true });
    const live = pw.pc.createDataChannel('live', { ordered: false, maxRetransmits: 0 });
    pw.ctrl = ctrl;
    pw.live = live;

    const sendHello = () => {
      if (generation !== stamp || pw.closed) return;
      if (guestPeer && guestPeer !== pw) {
        if (guestPeer.ctrl?.readyState === 'open') {
          closePeerWrapper(pw);
          return;
        }
        closePeerWrapper(guestPeer);
      }
      guestPeer = pw;
      clearSignals();
      try {
        ctrl.send(JSON.stringify({ type: 'hello', uid: myUid, ...guestInfo }));
        ctrl.send(JSON.stringify({ type: 'ping', t0: Date.now() }));
      } catch {}
      clearInterval(pingTimer);
      pingTimer = setInterval(() => {
        if (guestPeer?.ctrl?.readyState === 'open') {
          try { guestPeer.ctrl.send(JSON.stringify({ type: 'ping', t0: Date.now() })); } catch {}
        }
      }, 1500);
    };

    ctrl.onopen = sendHello;
    ctrl.onmessage = e => {
      if (generation !== stamp) return;
      try { handleGuestMessage(JSON.parse(e.data)); } catch {}
    };
    live.onmessage = e => {
      if (generation !== stamp) return;
      try { handleGuestMessage(JSON.parse(e.data)); } catch {}
    };
    ctrl.onclose = () => {
      if (generation === stamp && guestPeer === pw) {
        engine?.connect?.(false);
        note('انقطع الاتصال بالمستضيف');
      }
    };
    pw.pc.onconnectionstatechange = () => {
      if (generation === stamp && guestPeer === pw && pw.pc.connectionState === 'failed') {
        engine?.connect?.(false);
        note('تعذر الاتصال المباشر بالجهاز (تحقق من الشبكة أو استخدم الاتصال اليدوي)');
      }
    };
  }

  // ---- Auto-Signaling Over Public WebSockets (PeerJS + WebTorrent Trackers) ----
  function startHostSignaling(code, stamp) {
    clearSignals();
    // 1) PeerJS Cloud WS
    try {
      const ws = new WebSocket(`${PEERJS_URL}?key=peerjs&id=${encodeURIComponent(peerHostId(code))}&token=${randStr(10).toLowerCase()}&version=1.5.4`);
      signalSockets.push(ws);
      ws.onmessage = async e => {
        if (generation !== stamp || !hostState) return;
        let msg;
        try { msg = JSON.parse(e.data); } catch { return; }
        if (msg.type === 'OPEN') {
          paint();
        } else if (msg.type === 'OFFER' && msg.payload?.sdp) {
          const key = 'pjs_' + msg.src + '_' + (msg.payload.connectionId || '');
          let pw = hostPeers.get(key);
          if (!pw) {
            pw = { key, pc: new RTCPeerConnection(ICE_CFG), ctrl: null, live: null, seatId: null, inGrid: false };
            attachHostPeerChannels(pw);
            hostPeers.set(key, pw);
          }
          try {
            await pw.pc.setRemoteDescription(new RTCSessionDescription(msg.payload.sdp));
            const ans = await pw.pc.createAnswer();
            await pw.pc.setLocalDescription(ans);
            await gatherSDP(pw.pc, 1300);
            if (ws.readyState === 1 && generation === stamp) {
              ws.send(JSON.stringify({
                type: 'ANSWER',
                dst: msg.src,
                payload: {
                  sdp: pw.pc.localDescription,
                  type: 'data',
                  connectionId: msg.payload.connectionId,
                  browser: 'web'
                }
              }));
            }
          } catch {}
        } else if (msg.type === 'CANDIDATE' && msg.payload?.candidate) {
          const key = 'pjs_' + msg.src + '_' + (msg.payload.connectionId || '');
          const pw = hostPeers.get(key);
          if (pw) { try { await pw.pc.addIceCandidate(new RTCIceCandidate(msg.payload.candidate)); } catch {} }
        }
      };
      const hb = setInterval(() => {
        if (ws.readyState === 1) { try { ws.send(JSON.stringify({ type: 'HEARTBEAT' })); } catch {} }
      }, 20000);
      signalTimers.push(hb);
    } catch {}

    // 2) WebTorrent Public WSS Trackers
    const hash = infoHash20(code);
    const myTrackerPeer = 'AZMH' + randStr(16);
    for (const url of WT_TRACKERS) {
      try {
        const ws = new WebSocket(url);
        signalSockets.push(ws);
        const announce = () => {
          if (ws.readyState === 1 && generation === stamp && hostState?.phase === 'lobby') {
            try {
              ws.send(JSON.stringify({
                action: 'announce',
                event: 'started',
                info_hash: hash,
                peer_id: myTrackerPeer,
                numwant: 8,
                uploaded: 0,
                downloaded: 0,
                left: 0
              }));
            } catch {}
          }
        };
        ws.onopen = () => { announce(); paint(); };
        ws.onmessage = async e => {
          if (generation !== stamp || !hostState) return;
          let msg;
          try { msg = JSON.parse(e.data); } catch { return; }
          if (msg.offer?.sdp && msg.peer_id && msg.offer_id) {
            const key = 'wt_' + msg.peer_id + '_' + msg.offer_id;
            if (hostPeers.has(key)) return;
            const pw = { key, pc: new RTCPeerConnection(ICE_CFG), ctrl: null, live: null, seatId: null, inGrid: false };
            attachHostPeerChannels(pw);
            hostPeers.set(key, pw);
            try {
              await pw.pc.setRemoteDescription(new RTCSessionDescription(msg.offer));
              const ans = await pw.pc.createAnswer();
              await pw.pc.setLocalDescription(ans);
              await gatherSDP(pw.pc, 1300);
              if (ws.readyState === 1 && generation === stamp) {
                ws.send(JSON.stringify({
                  action: 'announce',
                  info_hash: hash,
                  peer_id: myTrackerPeer,
                  to_peer_id: msg.peer_id,
                  offer_id: msg.offer_id,
                  answer: pw.pc.localDescription
                }));
              }
            } catch {
              hostPeers.delete(key);
              closePeerWrapper(pw);
            }
          }
        };
        signalTimers.push(setInterval(announce, 18000));
      } catch {}
    }
  }

  async function startGuestSignaling(code, stamp) {
    clearSignals();
    note('جارٍ البحث عن المستضيف عبر WebRTC…');

    // Prepare PeerJS offer connection
    const pjsPc = new RTCPeerConnection(ICE_CFG);
    const pjsPw = { key: 'pjs_guest', pc: pjsPc, ctrl: null, live: null };
    wireGuestPeer(pjsPw, stamp);
    let pjsOfferSdp = null;
    try {
      const offer = await pjsPc.createOffer();
      await pjsPc.setLocalDescription(offer);
      await gatherSDP(pjsPc, 1300);
      pjsOfferSdp = pjsPc.localDescription;
    } catch {}
    if (generation !== stamp) { closePeerWrapper(pjsPw); return; }

    // 1) PeerJS Cloud WS
    if (pjsOfferSdp) {
      try {
        const guestPjsId = ('azm1600g-' + myUid + '-' + randStr(4)).toLowerCase();
        const connId = 'dc_' + randStr(8).toLowerCase();
        const ws = new WebSocket(`${PEERJS_URL}?key=peerjs&id=${encodeURIComponent(guestPjsId)}&token=${randStr(10).toLowerCase()}&version=1.5.4`);
        signalSockets.push(ws);
        const sendOffer = () => {
          if (ws.readyState === 1 && generation === stamp && !guestPeer) {
            ws.send(JSON.stringify({
              type: 'OFFER',
              dst: peerHostId(code),
              payload: { sdp: pjsOfferSdp, type: 'data', connectionId: connId, serialization: 'json', metadata: { uid: myUid } }
            }));
          }
        };
        ws.onmessage = async e => {
          if (generation !== stamp) return;
          let msg;
          try { msg = JSON.parse(e.data); } catch { return; }
          if (msg.type === 'OPEN') sendOffer();
          else if (msg.type === 'ANSWER' && msg.payload?.sdp) {
            try { await pjsPc.setRemoteDescription(new RTCSessionDescription(msg.payload.sdp)); } catch {}
          } else if (msg.type === 'CANDIDATE' && msg.payload?.candidate) {
            try { await pjsPc.addIceCandidate(new RTCIceCandidate(msg.payload.candidate)); } catch {}
          } else if (msg.type === 'ERROR') {
            // Peer might not be on PeerJS, WebTorrent or manual fallback handles it
          }
        };
        signalTimers.push(setInterval(sendOffer, 4500));
      } catch {}
    }

    // 2) WebTorrent Trackers (parallel)
    const hash = infoHash20(code);
    const myTrackerPeer = 'AZMG' + randStr(16);
    const wtOffers = new Map();
    for (const url of WT_TRACKERS) {
      try {
        const offerId = randStr(12);
        const pc = new RTCPeerConnection(ICE_CFG);
        const pw = { key: 'wt_' + offerId, pc, ctrl: null, live: null };
        wireGuestPeer(pw, stamp);
        wtOffers.set(offerId, pw);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await gatherSDP(pc, 1300);
        if (generation !== stamp) { closePeerWrapper(pw); return; }

        const ws = new WebSocket(url);
        signalSockets.push(ws);
        const sendWt = () => {
          if (ws.readyState === 1 && generation === stamp && !guestPeer) {
            ws.send(JSON.stringify({
              action: 'announce',
              event: 'started',
              info_hash: hash,
              peer_id: myTrackerPeer,
              numwant: 4,
              uploaded: 0,
              downloaded: 0,
              left: 1,
              offers: [{ offer_id: offerId, offer: pc.localDescription }]
            }));
          }
        };
        ws.onopen = sendWt;
        ws.onmessage = async e => {
          if (generation !== stamp) return;
          let msg;
          try { msg = JSON.parse(e.data); } catch { return; }
          if (msg.answer?.sdp && msg.offer_id) {
            const target = wtOffers.get(msg.offer_id);
            if (target && !target.answered) {
              target.answered = true;
              try { await target.pc.setRemoteDescription(new RTCSessionDescription(msg.answer)); } catch {}
            }
          }
        };
        signalTimers.push(setInterval(sendWt, 4500));
      } catch {}
    }

    // Timeout notice if no connection after 11s
    const failCheck = setTimeout(() => {
      if (generation === stamp && !guestPeer) {
        note('لم نصل للمستضيف تلقائياً بعد. تأكد من الرمز أو استخدم "اتصال يدوي مباشر" بالأسفل.');
      }
    }, 11000);
    signalTimers.push(failCheck);
  }

  // ---- Unified Command Dispatch ----
  function sendOp(op, opts = {}) {
    if (role === 'host') {
      hostAction(op, opts, 'host');
    } else if (role === 'guest' && guestPeer?.ctrl?.readyState === 'open') {
      try { guestPeer.ctrl.send(JSON.stringify({ type: 'cmd', op, opts })); } catch {}
    }
  }

  function enter(op) {
    engine?.audio?.();
    const name = $('nick').value.trim() || ('سائق ' + Math.floor(100 + Math.random() * 900));
    const car = +$('netCar').value || 2;
    const mods = engine?.mods?.(car) || [0, 0];

    if (op === 'create') {
      closeRoom();
      const stamp = ++generation;
      const code = randStr(8);
      role = 'host';
      hostState = {
        code,
        rev: 0,
        phase: 'lobby',
        round: 0,
        map: 0,
        distance: 1600,
        maxPlayers: +($('netMax')?.value || 2),
        allowUpgrades: !!$('netUpgrades')?.checked,
        autoApprove: !!$('netAuto')?.checked,
        start: 0,
        firstFinishAt: 0,
        grid: [{
          id: 'host',
          uid: myUid,
          name,
          car,
          mods,
          ready: true,
          loaded: false,
          ai: false,
          skill: 1,
          out: false
        }],
        waiting: [],
        live: [],
        results: []
      };
      $('roomCode').value = code;
      startHostSignaling(code, stamp);
      broadcastState();
      return;
    }

    const code = $('roomCode').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length < 6) {
      note('أدخل رمز الغرفة الصحيح (٨ أحرف/أرقام)');
      return;
    }
    closeRoom();
    const stamp = ++generation;
    role = 'guest';
    guestCode = code;
    guestInfo = { name, car, mods };
    $('network').hidden = false;
    $('joinPane').hidden = true;
    $('lobbyPane').hidden = true;
    $('waitPane').hidden = false;
    $('roomExit').textContent = 'إلغاء';
    startGuestSignaling(code, stamp);
  }

  function leave() {
    if (role === 'host' && hostState) {
      for (const pw of hostPeers.values()) {
        sendToPeer(pw, { type: 'kicked', reason: 'أغلق صاحب الغرفة الغرفة' });
      }
    } else if (role === 'guest' && guestPeer) {
      sendToPeer(guestPeer, { type: 'bye' });
    }
    closeRoom();
  }

  // ---- Manual Zero-Relay Direct P2P Fallback ----
  if ($('hostGenOffer')) {
    $('hostGenOffer').onclick = async () => {
      if (!hostState) return;
      if (manualHostPending) closePeerWrapper(manualHostPending);
      const stamp = generation;
      const key = 'man_' + randStr(6);
      const pw = { key, pc: new RTCPeerConnection(ICE_CFG), ctrl: null, live: null, seatId: null, inGrid: false };
      manualHostPending = pw;
      const ctrl = pw.pc.createDataChannel('ctrl', { ordered: true });
      const live = pw.pc.createDataChannel('live', { ordered: false, maxRetransmits: 0 });
      pw.ctrl = ctrl;
      pw.live = live;
      ctrl.onmessage = e => { try { handleHostPeerMessage(pw, JSON.parse(e.data)); } catch {} };
      live.onmessage = e => { try { handleHostPeerMessage(pw, JSON.parse(e.data)); } catch {} };
      ctrl.onclose = () => onHostPeerDisconnect(pw);
      pw.pc.onconnectionstatechange = () => {
        if (['failed', 'closed'].includes(pw.pc.connectionState)) onHostPeerDisconnect(pw);
      };
      try {
        const offer = await pw.pc.createOffer();
        await pw.pc.setLocalDescription(offer);
        await gatherSDP(pw.pc, 1300);
        if (generation !== stamp) return;
        const codeStr = 'AZM1:' + encodePayload({ c: hostState.code, s: pw.pc.localDescription.sdp });
        $('hostOfferOut').value = codeStr;
        $('hostOfferOut').hidden = false;
        $('hostCopyOffer').hidden = false;
        $('hostAnswerIn').hidden = false;
        $('hostAcceptAnswer').hidden = false;
        note('انسخ كود الدعوة (AZM1) وأرسله لصاحبك، ثم الصق رده (AZM2) بالأسفل.');
      } catch {
        note('تعذر توليد كود الدعوة المباشر');
      }
    };
  }
  if ($('hostCopyOffer')) {
    $('hostCopyOffer').onclick = async () => {
      try { await navigator.clipboard.writeText($('hostOfferOut').value); note('تم نسخ كود الدعوة المباشر'); } catch {}
    };
  }
  if ($('hostAcceptAnswer')) {
    $('hostAcceptAnswer').onclick = async () => {
      if (!manualHostPending || !hostState) return;
      try {
        const data = decodePayload($('hostAnswerIn').value);
        if (!data?.s) throw Error('bad answer');
        const pw = manualHostPending;
        manualHostPending = null;
        hostPeers.set(pw.key, pw);
        await pw.pc.setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp: data.s }));
        $('hostOfferOut').hidden = true;
        $('hostCopyOffer').hidden = true;
        $('hostAnswerIn').hidden = true;
        $('hostAcceptAnswer').hidden = true;
        $('hostAnswerIn').value = '';
        note('جارٍ إتمام الربط المباشر عبر WebRTC…');
      } catch {
        note('كود الرد غير صالح، تأكد من نسخه كاملاً');
      }
    };
  }
  if ($('guestGenAnswer')) {
    $('guestGenAnswer').onclick = async () => {
      try {
        const data = decodePayload($('guestOfferIn').value);
        if (!data?.s) throw Error('bad offer');
        closeRoom();
        const stamp = ++generation;
        const name = $('nick').value.trim() || ('سائق ' + Math.floor(100 + Math.random() * 900));
        const car = +$('netCar').value || 2;
        const mods = engine?.mods?.(car) || [0, 0];
        role = 'guest';
        guestCode = data.c || 'DIRECT';
        guestInfo = { name, car, mods };

        const pc = new RTCPeerConnection(ICE_CFG);
        const pw = { key: 'man_guest', pc, ctrl: null, live: null };
        manualGuestPending = pw;
        pc.ondatachannel = ev => {
          const ch = ev.channel;
          if (ch.label === 'ctrl') {
            pw.ctrl = ch;
            ch.onopen = () => {
              if (generation !== stamp) return;
              guestPeer = pw;
              manualGuestPending = null;
              try {
                ch.send(JSON.stringify({ type: 'hello', uid: myUid, ...guestInfo }));
                ch.send(JSON.stringify({ type: 'ping', t0: Date.now() }));
              } catch {}
              clearInterval(pingTimer);
              pingTimer = setInterval(() => {
                if (guestPeer?.ctrl?.readyState === 'open') {
                  try { guestPeer.ctrl.send(JSON.stringify({ type: 'ping', t0: Date.now() })); } catch {}
                }
              }, 1500);
            };
            ch.onmessage = e => { if (generation === stamp) try { handleGuestMessage(JSON.parse(e.data)); } catch {} };
          } else if (ch.label === 'live') {
            pw.live = ch;
            ch.onmessage = e => { if (generation === stamp) try { handleGuestMessage(JSON.parse(e.data)); } catch {} };
          }
        };
        await pc.setRemoteDescription(new RTCSessionDescription({ type: 'offer', sdp: data.s }));
        const ans = await pc.createAnswer();
        await pc.setLocalDescription(ans);
        await gatherSDP(pc, 1300);
        if (generation !== stamp) return;
        const ansCode = 'AZM2:' + encodePayload({ u: myUid, s: pc.localDescription.sdp });
        $('guestAnswerOut').value = ansCode;
        $('guestAnswerOut').hidden = false;
        $('guestCopyAnswer').hidden = false;
        note('انسخ كود الرد (AZM2) وأرسله للمستضيف ليفتح اللوبي فوراً.');
      } catch {
        note('كود الدعوة غير صالح، تأكد من نسخه كاملاً');
      }
    };
  }
  if ($('guestCopyAnswer')) {
    $('guestCopyAnswer').onclick = async () => {
      try { await navigator.clipboard.writeText($('guestAnswerOut').value); note('تم نسخ كود الرد — أرسله للمستضيف'); } catch {}
    };
  }

  // ---- DOM Events ----
  $('online').onclick = openRoom;
  if ($('noWebLobby')) $('noWebLobby').onclick = openRoom;
  $('hostRoom').onclick = () => enter('create');
  $('joinRoom').onclick = () => enter('join');
  $('roomExit').onclick = leave;
  $('netMap').onchange = e => sendOp('map', { map: e.target.selectedIndex });
  $('netCar').onchange = e => {
    const car = +e.target.value;
    sendOp('choose', { car, mods: engine?.mods?.(car) || [0, 0] });
  };
  if ($('netDist')) $('netDist').onchange = e => sendOp('settings', { distance: +e.target.value });
  if ($('netMax')) $('netMax').onchange = e => sendOp('settings', { maxPlayers: +e.target.value });
  if ($('netUpgrades')) $('netUpgrades').onchange = e => sendOp('settings', { allowUpgrades: e.target.checked });
  if ($('netAuto')) $('netAuto').onchange = e => sendOp('settings', { autoApprove: e.target.checked });
  $('addBot').onclick = () => sendOp('bot', { car: +$('botCar').value, skill: $('botLevel').selectedIndex });
  $('launchRoom').onclick = () => {
    if (!engine) { note('اللعب يحتاج متصفحًا يدعم WebGL'); return; }
    engine.audio();
    $('launchRoom').disabled = true;
    if (host()) sendOp('start');
    else sendOp('ready', { ready: !mine()?.ready });
  };
  $('cancelRound').onclick = () => sendOp('reset');
  $('copyRoom').onclick = async () => {
    try { await navigator.clipboard.writeText(invite()); note('نُسخ رابط الدعوة المباشر'); }
    catch { note('شارك الرمز الظاهر مع أصحابك'); }
  };
  $('shareRoom').onclick = () => navigator.share({ title: 'عزم', text: 'انضم لغرفة السباق عبر WebRTC', url: invite() }).catch(() => {});

  window.roomActions = {
    leave,
    back: () => {
      if (host()) sendOp('reset');
      else if (room?.phase !== 'done') leave();
    },
    isHost: host
  };
  window.addEventListener('pagehide', e => {
    if (!e.persisted && role) leave();
  });

  function parseInvite() {
    if (location.hash === '#online' && !role) { openRoom(); return; }
    const found = /^#room=([a-z0-9]{6,12})$/i.exec(location.hash);
    if (found && !role) {
      openRoom();
      $('roomCode').value = found[1].toUpperCase();
    }
  }
  window.addEventListener('hashchange', parseInvite);
  parseInvite();
})();
