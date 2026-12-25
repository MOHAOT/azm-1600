'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 8765;
const HOST = process.env.HOST || '0.0.0.0';
const ROOT = __dirname;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.bin': 'application/octet-stream',
  '.glb': 'model/gltf-binary',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const rooms = new Map();
const DISTANCES = new Set([1600, 3200, 5000, 20000]);

function makeCode(len = 10) {
  let out = '';
  const bytes = crypto.randomBytes(len);
  for (let i = 0; i < len; i++) out += CODE_CHARS[bytes[i] % CODE_CHARS.length];
  return out;
}

function makeToken() {
  return crypto.randomBytes(12).toString('hex');
}

function cleanMods(m) {
  if (!Array.isArray(m) || m.length < 2) return [0, 0];
  return [
    Math.max(0, Math.min(30, Math.floor(Number(m[0]) || 0))),
    Math.max(0, Math.min(30, Math.floor(Number(m[1]) || 0))),
  ];
}

function cleanCar(c) {
  const n = Math.floor(Number(c));
  return Number.isFinite(n) ? Math.max(0, Math.min(11, n)) : 2;
}

function cleanName(s, fallback = 'سائق') {
  const t = String(s || '').trim().slice(0, 14);
  return t || fallback;
}

function finishRace(room) {
  room.phase = 'done';
  room.results = room.grid
    .map((g) => {
      const live = room.live.get(g.id);
      return {
        id: g.id,
        time: live && live.time ? live.time : 0,
        d: live ? live.d : 0,
        out: !!g.out,
      };
    })
    .sort((a, b) => Number(a.out) - Number(b.out) || (a.time || Infinity) - (b.time || Infinity) || b.d - a.d);
  room.rev++;
}

function serializeRoom(room, meId) {
  const now = Date.now();
  return {
    code: room.code,
    phase: room.phase,
    rev: room.rev,
    round: room.round,
    now,
    start: room.start,
    map: room.map,
    distance: room.distance,
    maxPlayers: room.maxPlayers,
    allowUpgrades: room.allowUpgrades,
    autoApprove: room.autoApprove,
    me: meId,
    waiting: room.waiting.map((w) => ({ id: w.id, name: w.name })),
    grid: room.grid.map((g) => ({
      id: g.id,
      name: g.name,
      car: g.car,
      mods: g.mods,
      ready: g.ready,
      loaded: g.loaded,
      ai: g.ai,
      skill: g.skill,
      out: g.out,
    })),
    live: Array.from(room.live.values()),
    results: room.results || [],
  };
}

function pruneRooms() {
  const cutoff = Date.now() - 1000 * 60 * 30;
  for (const [code, room] of rooms) {
    if (room.updatedAt < cutoff || room.grid.filter((g) => !g.ai).length === 0) {
      rooms.delete(code);
    }
  }
}
setInterval(pruneRooms, 60000).unref();

function json(res, status, data) {
  const payload = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(payload);
}

function handleApi(req, res) {
  let raw = '';
  req.on('data', (chunk) => {
    raw += chunk;
    if (raw.length > 65536) req.destroy();
  });
  req.on('end', () => {
    let body;
    try {
      body = JSON.parse(raw || '{}');
    } catch {
      return json(res, 400, { error: 'طلب غير صالح' });
    }

    const op = body.op;
    const now = Date.now();

    if (op === 'create') {
      let code = makeCode(10);
      while (rooms.has(code)) code = makeCode(10);
      const id = makeToken();
      const token = makeToken();
      const maxPlayers = Math.max(2, Math.min(8, Math.floor(Number(body.maxPlayers) || 8)));
      const distance = DISTANCES.has(Number(body.distance)) ? Number(body.distance) : 1600;
      const allowUpgrades = !!body.allowUpgrades;
      const autoApprove = !!body.autoApprove;
      const map = distance === 20000 ? 3 : Math.max(0, Math.min(2, Math.floor(Number(body.map) || 0)));

      const room = {
        code,
        phase: 'lobby',
        rev: 1,
        round: 1,
        start: 0,
        firstFinishAt: 0,
        map,
        distance,
        maxPlayers,
        allowUpgrades,
        autoApprove,
        updatedAt: now,
        waiting: [],
        live: new Map(),
        results: [],
        grid: [
          {
            id,
            token,
            name: cleanName(body.name, 'المضيف'),
            car: cleanCar(body.car),
            mods: cleanMods(body.mods),
            ready: true,
            loaded: false,
            ai: false,
            skill: 1,
            out: false,
          },
        ],
      };
      rooms.set(code, room);
      return json(res, 200, { ...serializeRoom(room, id), token });
    }

    const code = String(body.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const room = rooms.get(code);
    if (!room) return json(res, 410, { error: 'الغرفة غير موجودة أو انتهت' });
    room.updatedAt = now;

    if (op === 'join') {
      if (room.phase !== 'lobby') return json(res, 409, { error: 'السباق بدأ بالفعل' });
      if (room.grid.length >= room.maxPlayers) return json(res, 409, { error: 'الغرفة ممتلئة' });
      const id = makeToken();
      const token = makeToken();
      const member = {
        id,
        token,
        name: cleanName(body.name),
        car: cleanCar(body.car),
        mods: cleanMods(body.mods),
        ready: false,
        loaded: false,
        ai: false,
        skill: 1,
        out: false,
      };
      if (room.autoApprove) {
        room.grid.push(member);
      } else {
        room.waiting.push(member);
      }
      room.rev++;
      return json(res, 200, { ...serializeRoom(room, id), token });
    }

    const me =
      room.grid.find((g) => g.token === body.token) ||
      room.waiting.find((w) => w.token === body.token);
    if (!me) return json(res, 410, { error: 'انتهت جلستك أو تم إخراجك من الغرفة' });
    const isHost = room.grid[0] && room.grid[0].id === me.id;

    if (op === 'leave') {
      if (isHost) {
        rooms.delete(code);
        return json(res, 200, { ok: true });
      }
      room.waiting = room.waiting.filter((w) => w.id !== me.id);
      const seat = room.grid.find((g) => g.id === me.id);
      if (seat) {
        if (room.phase === 'lobby') {
          room.grid = room.grid.filter((g) => g.id !== me.id);
        } else {
          seat.out = true;
        }
        room.rev++;
      }
      return json(res, 200, { ok: true });
    }

    if (op === 'approve' && isHost && room.phase === 'lobby') {
      const idx = room.waiting.findIndex((w) => w.id === body.id);
      if (idx !== -1 && room.grid.length < room.maxPlayers) {
        const [w] = room.waiting.splice(idx, 1);
        room.grid.push(w);
        room.rev++;
      }
    } else if (op === 'deny' && isHost) {
      room.waiting = room.waiting.filter((w) => w.id !== body.id);
      room.rev++;
    } else if (op === 'remove' && isHost && room.phase === 'lobby') {
      if (body.id !== me.id) {
        room.grid = room.grid.filter((g) => g.id !== body.id);
        room.rev++;
      }
    } else if (op === 'choose' && room.phase === 'lobby') {
      me.car = cleanCar(body.car);
      if (body.mods) me.mods = cleanMods(body.mods);
      room.rev++;
    } else if (op === 'map' && isHost && room.phase === 'lobby') {
      const m = Math.max(0, Math.min(3, Math.floor(Number(body.map) || 0)));
      room.map = m;
      if (m === 3) room.distance = 20000;
      else if (room.distance === 20000) room.distance = 1600;
      room.rev++;
    } else if (op === 'settings' && isHost && room.phase === 'lobby') {
      if (body.maxPlayers != null) {
        const mp = Math.max(Math.max(2, room.grid.length), Math.min(8, Math.floor(Number(body.maxPlayers) || 8)));
        room.maxPlayers = mp;
      }
      if (body.distance != null && DISTANCES.has(Number(body.distance))) {
        room.distance = Number(body.distance);
        if (room.distance === 20000) room.map = 3;
        else if (room.map === 3) room.map = 0;
      }
      if (body.allowUpgrades != null) room.allowUpgrades = !!body.allowUpgrades;
      if (body.autoApprove != null) {
        room.autoApprove = !!body.autoApprove;
        if (room.autoApprove && room.waiting.length) {
          while (room.waiting.length && room.grid.length < room.maxPlayers) {
            room.grid.push(room.waiting.shift());
          }
        }
      }
      room.rev++;
    } else if (op === 'bot' && isHost && room.phase === 'lobby') {
      if (room.grid.length < room.maxPlayers) {
        const botNum = room.grid.filter((g) => g.ai).length + 1;
        room.grid.push({
          id: makeToken(),
          token: '',
          name: 'بوت ' + botNum,
          car: cleanCar(body.car),
          mods: cleanMods(body.mods || [0, 0]),
          ready: true,
          loaded: true,
          ai: true,
          skill: Math.max(0, Math.min(3, Math.floor(Number(body.skill) || 1))),
          out: false,
        });
        room.rev++;
      }
    } else if (op === 'ready' && room.phase === 'lobby' && !isHost) {
      me.ready = !!body.ready;
      room.rev++;
    } else if (op === 'start' && isHost && room.phase === 'lobby') {
      if (room.grid.length >= 2 && room.grid.slice(1).every((g) => g.ready)) {
        room.phase = 'loading';
        room.round++;
        room.firstFinishAt = 0;
        room.live.clear();
        room.results = [];
        for (const g of room.grid) {
          g.loaded = !!g.ai;
          g.out = false;
        }
        room.rev++;
      }
    } else if (op === 'loaded' && room.phase === 'loading' && body.round === room.round) {
      me.loaded = true;
      if (room.grid.every((g) => g.loaded || g.out)) {
        room.phase = 'race';
        room.start = now + 2600;
      }
      room.rev++;
    } else if (op === 'fail' && room.phase === 'loading' && body.round === room.round) {
      room.phase = 'lobby';
      for (const g of room.grid) g.loaded = false;
      room.rev++;
    } else if (op === 'reset' && isHost) {
      room.phase = 'lobby';
      room.live.clear();
      room.results = [];
      room.firstFinishAt = 0;
      for (const g of room.grid) {
        g.loaded = false;
        g.out = false;
        if (g.id !== room.grid[0].id && !g.ai) g.ready = false;
      }
      room.rev++;
    } else if (op === 'sync' && room.phase === 'race' && body.round === room.round) {
      if (Array.isArray(body.live)) {
        for (const s of body.live) {
          if (!s || typeof s.id !== 'string') continue;
          const seat = room.grid.find((g) => g.id === s.id);
          if (!seat) continue;
          if (seat.id !== me.id && !(isHost && seat.ai)) continue;
          room.live.set(seat.id, {
            id: seat.id,
            d: Number(s.d) || 0,
            s: Number(s.s) || 0,
            x: Number(s.x) || 0,
            boost: Number(s.boost) || 0,
            hit: Number(s.hit) || 0,
            time: Number(s.time) || 0,
            t: Number(s.t) || 0,
          });
          if (s.time > 0 && !room.firstFinishAt) room.firstFinishAt = now;
        }
      }
      const activeSeats = room.grid.filter((g) => !g.out);
      const allFinished = activeSeats.length > 0 && activeSeats.every((g) => {
        const lv = room.live.get(g.id);
        return lv && lv.time > 0;
      });
      if (allFinished || (room.firstFinishAt && now - room.firstFinishAt >= 5200)) {
        finishRace(room);
      }
    }

    return json(res, 200, serializeRoom(room, me.id));
  });
}

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  if (urlPath === '/api/grid' && req.method === 'POST') {
    return handleApi(req, res);
  }
  const rel = urlPath === '/' ? 'index.html' : decodeURIComponent(urlPath).replace(/^\/+/, '');
  const filePath = path.resolve(ROOT, rel);
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  fs.stat(filePath, (err, st) => {
    if (err || !st.isFile()) {
      res.writeHead(404);
      return res.end('Not found');
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.bin' || ext === '.glb' || ext === '.jpg' || ext === '.webp' ? 'public, max-age=86400' : 'no-store, no-cache, must-revalidate, max-age=0',
    });
    fs.createReadStream(filePath).pipe(res);
  });
});

server.listen(PORT, HOST, () => {
  console.log(`Azm server listening on http://${HOST}:${PORT}`);
});
