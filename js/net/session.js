import { openRoom, makeCode } from "./room.js?v=mp31";
import { loadLook, cleanLook } from "../look.js?v=look9";

// Bump when the messages below change, so mismatched copies refuse each other.
export const NET_VERSION = "mp9";
export const MAX_PLAYERS = 4;
export const PLAYER_COLORS = ["#3f7de0", "#e5483b", "#3fae4f", "#f2b631"];
const JOIN_TIMEOUT = 20000;

// A co-op session. The host keeps the roster and the castle; guests say hello,
// get a welcome, and follow the host's lead. Events:
//   "players" (list)          roster changed
//   "start" (castle)          the match began (or was already running)
//   "pose" (peerId, pose)     a teammate moved
//   "act" (peerId, act)       a teammate fired, swung or set off a blast
//   "joined" (peerId)         host only: a guest was let in
//   "blocked"                 host only: someone found the room but couldn't connect
//   "closed" (reason)         the session ended: "host-left", "not-found",
//                             "blocked", "full", "version" or "left"
export async function hostGame(options) {
  const code = makeCode();
  const room = await openRoom(code, options);
  return createSession(room, code, true, options);
}

export async function joinGame(code, options) {
  const room = await openRoom(code, options);
  return createSession(room, code, false, options);
}

function createSession(room, code, isHost, options) {
  const name = (options && options.name) || "Soldier";
  const look = cleanLook((options && options.look) || loadLook());
  const listeners = Object.create(null);
  const players = new Map();
  let hostId = isHost ? room.selfId : null;
  let castle = null;
  let started = false;
  let closed = false;
  let joinTimer = 0;

  function emit(type) {
    const args = Array.prototype.slice.call(arguments, 1);
    (listeners[type] || []).forEach(function (fn) { fn.apply(null, args); });
  }

  function list() {
    return Array.from(players.values()).sort(function (a, b) { return a.slot - b.slot; });
  }

  function close(reason) {
    if (closed) return;
    closed = true;
    clearTimeout(joinTimer);
    room.leave();
    emit("closed", reason);
  }

  if (isHost) {
    players.set(room.selfId, { id: room.selfId, name: name, slot: 0, color: PLAYER_COLORS[0], look: look, host: true });

    room.on("hello", function (data, peerId) {
      if (players.has(peerId)) return;
      if (!data || data.version !== NET_VERSION) {
        room.send("reject", { reason: "version" }, peerId);
        return;
      }
      if (players.size >= MAX_PLAYERS) {
        room.send("reject", { reason: "full" }, peerId);
        return;
      }
      let slot = 1;
      const taken = list().map(function (p) { return p.slot; });
      while (taken.indexOf(slot) >= 0) slot++;
      players.set(peerId, {
        id: peerId,
        name: String(data.name || "Soldier").slice(0, 16),
        slot: slot,
        color: PLAYER_COLORS[slot],
        look: data.look ? cleanLook(data.look) : null,
        host: false
      });
      room.send("welcome", { players: list(), started: started, castle: started ? castle : null }, peerId);
      room.send("players", list());
      emit("players", list());
      emit("joined", peerId);
    });

    room.onLeave(function (peerId) {
      if (!players.delete(peerId)) return;
      room.send("players", list());
      emit("players", list());
    });
  } else {
    // Say hello to everyone who shows up; only the host answers.
    room.onJoin(function (peerId) {
      if (!hostId) room.send("hello", { name: name, look: look, version: NET_VERSION }, peerId);
    });
    room.on("welcome", function (data, peerId) {
      if (hostId) return;
      hostId = peerId;
      clearTimeout(joinTimer);
      setRoster(data.players);
      if (data.started) begin(data.castle);
    });
    room.on("reject", function (data) {
      if (!hostId) close(data && data.reason === "full" ? "full" : "version");
    });
    room.on("players", function (data, peerId) {
      if (peerId === hostId) setRoster(data);
    });
    room.on("start", function (data, peerId) {
      if (peerId === hostId) begin(data);
    });
    room.onLeave(function (peerId) {
      if (peerId === hostId) close("host-left");
    });
    // Someone answered but the connection failed: if the host never gets
    // through, that's the reason, not a missing room.
    let blocked = false;
    room.onBlocked(function () { blocked = true; });
    joinTimer = setTimeout(function () {
      if (!hostId) close(blocked ? "blocked" : "not-found");
    }, JOIN_TIMEOUT);
  }
  if (isHost) room.onBlocked(function () { emit("blocked"); });

  function setRoster(roster) {
    players.clear();
    (roster || []).forEach(function (p) { players.set(p.id, p); });
    emit("players", list());
  }

  function begin(next) {
    castle = next;
    started = true;
    emit("start", castle);
  }

  room.on("pose", function (data, peerId) {
    if (players.has(peerId) && Array.isArray(data)) emit("pose", peerId, data);
  });
  room.on("act", function (data, peerId) {
    if (players.has(peerId) && data) emit("act", peerId, data);
  });

  // Match traffic. Guests only listen to the host; the host listens to its players.
  const handlers = Object.create(null);
  room.on("g", function (data, peerId) {
    if (!data || typeof data.k !== "string") return;
    if (isHost ? !players.has(peerId) : peerId !== hostId) return;
    (handlers[data.k] || []).slice().forEach(function (fn) { fn(data.d, peerId); });
  });

  return {
    code: code,
    isHost: isHost,
    selfId: room.selfId,
    players: list,
    castle: function () { return castle; },
    started: function () { return started; },
    on: function (type, fn) {
      (listeners[type] = listeners[type] || []).push(fn);
      return function () {
        const at = (listeners[type] || []).indexOf(fn);
        if (at >= 0) listeners[type].splice(at, 1);
      };
    },
    // Host only: send everyone into the match on this castle, in this mode
    // ("survival" or "ctf", with each player's team for capture the flag).
    start: function (next) {
      if (!isHost || closed) return;
      begin({ id: next.id || null, name: next.name, pieces: next.pieces, sand: next.sand || null, mode: next.mode || "survival", teams: next.teams || null });
      room.send("start", castle);
    },
    // [x, y, z, yaw, pitch, crouch]
    sendPose: function (pose) {
      if (!closed) room.send("pose", pose);
    },
    // A shot, swing or blast, straight to everyone so they can draw it.
    sendAct: function (act) {
      if (!closed) room.send("act", act);
    },
    hostId: function () { return hostId; },
    // A match message to everyone, or to one peer. Guests send theirs to the host.
    send: function (kind, data, target) {
      if (closed) return;
      room.send("g", { k: kind, d: data }, isHost ? target : target || hostId);
    },
    onMessage: function (kind, fn) {
      (handlers[kind] = handlers[kind] || []).push(fn);
      return function () {
        const at = (handlers[kind] || []).indexOf(fn);
        if (at >= 0) handlers[kind].splice(at, 1);
      };
    },
    leave: function () { close("left"); }
  };
}
