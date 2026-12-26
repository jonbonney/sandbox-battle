(function (Sandbox) {
  var channel = null;
  var tabId = "tab-" + Math.random().toString(36).slice(2);
  var present = false;
  var prompt = null;

  try {
    channel = new BroadcastChannel("sandbox-battle");
  } catch (err) {
    channel = null;
  }

  function inviteFromUrl() {
    var match = /[?&]room=([A-Za-z0-9]+)/.exec(location.search);
    if (!match) return null;
    return {
      room: match[1].toUpperCase().slice(0, 5),
      local: /[?&]net=local\b/.test(location.search)
    };
  }

  function showHandoff(room) {
    document.body.innerHTML = "";
    var note = document.createElement("div");
    note.className = "invite-ask";
    note.innerHTML = "<div class=\"invite-ask-card\"><h2>Already open</h2><p>Sandbox Battle is open in another tab. Switch to that tab to join room <strong></strong>.</p></div>";
    note.querySelector("strong").textContent = room;
    document.body.appendChild(note);
  }

  function closePrompt() {
    if (prompt && prompt.parentNode) prompt.parentNode.removeChild(prompt);
    prompt = null;
  }

  function askToJoin(room, local) {
    closePrompt();
    try { window.focus(); } catch (err) {}
    prompt = document.createElement("div");
    prompt.className = "invite-ask";
    prompt.innerHTML =
      "<div class=\"invite-ask-card\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"invite-ask-title\">" +
      "<h2 id=\"invite-ask-title\">Join room?</h2>" +
      "<p>Join room <strong></strong>?</p>" +
      "<div class=\"invite-ask-actions\">" +
      "<button type=\"button\" data-invite-yes>Join</button>" +
      "<button type=\"button\" data-invite-no>Not now</button>" +
      "</div></div>";
    prompt.querySelector("strong").textContent = room;
    prompt.querySelector("[data-invite-yes]").addEventListener("click", function () {
      closePrompt();
      Sandbox.pendingRoom = room;
      Sandbox.inviteLocal = !!local;
      if (document.body.dataset.screen === "menu" && Sandbox.joinPendingRoom) Sandbox.joinPendingRoom(room);
      else Sandbox.go("menu");
    });
    prompt.querySelector("[data-invite-no]").addEventListener("click", closePrompt);
    document.body.appendChild(prompt);
    prompt.querySelector("[data-invite-yes]").focus();
  }

  if (channel) {
    channel.onmessage = function (event) {
      var data = event.data || {};
      if (!present || data.from === tabId) return;
      if (data.type === "ping" && data.from) {
        channel.postMessage({ type: "here", from: tabId, to: data.from });
      } else if (data.type === "invite" && data.to === tabId && data.room) {
        askToJoin(String(data.room).toUpperCase().slice(0, 5), !!data.local);
      }
    };
  }

  // Another open game tab takes the invite. This tab then closes if the browser allows it.
  Sandbox.claimInvite = function () {
    var invite = inviteFromUrl();
    if (!invite || !channel) {
      present = true;
      return Promise.resolve(true);
    }
    return new Promise(function (resolve) {
      var peer = null;
      function onPeer(event) {
        var data = event.data || {};
        if (data.type === "here" && data.to === tabId && data.from && !peer) peer = data.from;
      }
      channel.addEventListener("message", onPeer);
      channel.postMessage({ type: "ping", from: tabId });
      setTimeout(function () {
        channel.removeEventListener("message", onPeer);
        if (!peer) {
          present = true;
          resolve(true);
          return;
        }
        channel.postMessage({ type: "invite", from: tabId, to: peer, room: invite.room, local: invite.local });
        window.close();
        showHandoff(invite.room);
        resolve(false);
      }, 400);
    });
  };
})(window.Sandbox = window.Sandbox || {});
