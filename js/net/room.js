// A room of up to four browsers talking directly to each other. Peers find one
// another through Trystero's public Nostr relays; after that, data flows
// peer to peer over WebRTC. With `local`, tabs on this computer talk through a
// BroadcastChannel instead, which needs no network (handy for testing).

const APP_ID = "sandbox-battle-coop";
// Relay (TURN) servers for players whose networks block direct connections
// (phones on cellular, school and office Wi-Fi, some routers). Without one,
// those players find the room but can't connect. Entries look like
// { urls: "turn:host:port", username: "...", credential: "..." }.
const TURN_USER = "0c92aaacc31b20e684f1778a";
const TURN_PASS = "zVaCyjeYwic5LRPP";
const TURN_SERVERS = [
  "turn:global.relay.metered.ca:80",
  "turn:global.relay.metered.ca:80?transport=tcp",
  "turn:global.relay.metered.ca:443",
  "turns:global.relay.metered.ca:443?transport=tcp"
].map(function (urls) {
  return { urls: urls, username: TURN_USER, credential: TURN_PASS };
});
// Matchmaking servers both players must reach. Big, long-running public Nostr
// relays; all of them are used at once so one being down or blocked doesn't
// stop players finding each other.
const RELAYS = [
  "wss://relay.damus.io",
  "wss://nos.lol",
  "wss://relay.primal.net",
  "wss://relay.nostr.net",
  "wss://relay.snort.social",
  "wss://nostr.mom",
  "wss://offchain.pub",
  "wss://relay.nostr.band"
];
const CODE_LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const LOCAL_PING = 1000;
const LOCAL_TIMEOUT = 4000;

export function makeCode() {
  let code = "";
  for (let i = 0; i < 5; i++) code += CODE_LETTERS[Math.floor(Math.random() * CODE_LETTERS.length)];
  return code;
}

export function cleanCode(text) {
  return String(text || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);
}

// Resolves to { selfId, send(type, data, target), on(type, fn), onJoin(fn),
// onLeave(fn), leave() }. `target` is a peer id, or omitted for everyone.
export async function openRoom(code, options) {
  const local = options && options.local;
  const raw = local ? joinLocal("room-" + code) : await joinTrystero("room-" + code);
  const handlers = Object.create(null);
  const joins = [];
  const leaves = [];

  raw.onMessage(function (message, peerId) {
    if (!message || typeof message.t !== "string") return;
    const list = handlers[message.t];
    if (list) list.forEach(function (fn) { fn(message.d, peerId); });
  });
  raw.onPeerJoin(function (peerId) { joins.forEach(function (fn) { fn(peerId); }); });
  raw.onPeerLeave(function (peerId) { leaves.forEach(function (fn) { fn(peerId); }); });

  return {
    selfId: raw.selfId,
    // Someone found the room but a direct connection to them failed.
    onBlocked: function (fn) { if (raw.onBlocked) raw.onBlocked(fn); },
    send: function (type, data, target) { raw.send({ t: type, d: data }, target); },
    on: function (type, fn) { (handlers[type] = handlers[type] || []).push(fn); },
    onJoin: function (fn) { joins.push(fn); },
    onLeave: function (fn) { leaves.push(fn); },
    leave: raw.leave
  };
}

async function joinTrystero(roomId) {
  const trystero = await import("trystero");
  const config = {
    appId: APP_ID,
    maxUsers: 4,
    identity: "none",
    relayConfig: { urls: RELAYS, redundancy: RELAYS.length }
  };
  if (TURN_SERVERS.length) config.turnConfig = TURN_SERVERS;
  const room = trystero.joinRoom(config, roomId);
  const action = room.makeAction("m");
  const self = await room.getSelf();
  let onBlocked = function () {};
  if (room.onError) {
    room.onError(function (error) {
      if (error && error.code === "peer-connect-failed") onBlocked(error.peerId);
    });
  }
  return {
    selfId: self.peerId,
    onBlocked: function (fn) { onBlocked = fn; },
    send: function (message, target) {
      action.send(message, target ? { target: target } : undefined).catch(function () {});
    },
    onMessage: function (fn) {
      action.onMessage(function (data, context) { fn(data, context.peerId); });
    },
    onPeerJoin: function (fn) { room.onPeerJoin(function (context) { fn(context.peerId); }); },
    onPeerLeave: function (fn) { room.onPeerLeave(function (context) { fn(context.peerId); }); },
    leave: function () { room.leave(); }
  };
}

// Same shape as the Trystero room above, over a BroadcastChannel. Tabs say
// hello, answer each other, and ping so a closed tab drops out.
function joinLocal(roomId) {
  const selfId = "local-" + Math.random().toString(36).slice(2, 10);
  const channel = new BroadcastChannel("sandbox-battle-" + roomId);
  const peers = new Map();
  let onMessage = function () {};
  let onPeerJoin = function () {};
  let onPeerLeave = function () {};

  function post(kind, extra) {
    channel.postMessage(Object.assign({ k: kind, from: selfId }, extra));
  }

  function seen(id) {
    const fresh = !peers.has(id);
    peers.set(id, performance.now());
    if (fresh) onPeerJoin(id);
    return fresh;
  }

  function drop(id) {
    if (!peers.delete(id)) return;
    onPeerLeave(id);
  }

  channel.onmessage = function (event) {
    const m = event.data;
    if (!m || m.from === selfId || (m.to && m.to !== selfId)) return;
    if (m.k === "bye") return drop(m.from);
    const fresh = seen(m.from);
    if (m.k === "hi" && fresh) post("here", { to: m.from });
    if (m.k === "msg") onMessage(m.data, m.from);
  };

  const pinger = setInterval(function () {
    post("ping");
    const now = performance.now();
    peers.forEach(function (time, id) {
      if (now - time > LOCAL_TIMEOUT) drop(id);
    });
  }, LOCAL_PING);

  function leave() {
    clearInterval(pinger);
    window.removeEventListener("pagehide", leave);
    try {
      post("bye");
      channel.close();
    } catch (err) {
      // Already closed.
    }
  }
  window.addEventListener("pagehide", leave);
  setTimeout(function () { post("hi"); }, 0);

  return {
    selfId: selfId,
    send: function (message, target) { post("msg", { to: target || null, data: message }); },
    onMessage: function (fn) { onMessage = fn; },
    onPeerJoin: function (fn) { onPeerJoin = fn; },
    onPeerLeave: function (fn) { onPeerLeave = fn; },
    leave: leave
  };
}
