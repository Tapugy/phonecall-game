// Room-code networking over Supabase Realtime, with a solo/practice fallback.
// The code is the only address; no IP is ever handled.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "../config.js";

const HOST_KEY = "bc_host_code";

export class Net {
  constructor() {
    this.id = "p_" + Math.random().toString(36).slice(2, 10);
    this.handlers = {};
    this.code = null;
    this.isHost = false;
    this.channel = null;
    this.supabase = null;
    this.roster = [];
    this.mode = "solo";
  }

  on(type, cb) {
    (this.handlers[type] ||= []).push(cb);
  }
  fire(type, payload) {
    (this.handlers[type] || []).forEach((cb) => cb(payload));
  }

  async init() {
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
      this.mode = "solo";
      return;
    }
    try {
      const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2");
      this.supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
      this.mode = "realtime";
    } catch (e) {
      console.warn("Supabase unavailable, using solo mode", e);
      this.mode = "solo";
    }
  }

  makeCode() {
    const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let s = "";
    for (let i = 0; i < 4; i++) s += letters[Math.floor(Math.random() * letters.length)];
    return `MAP-${s}`;
  }

  async createRoom(nickname) {
    await this.init();
    this.code = this.makeCode();
    this.isHost = true;
    try {
      localStorage.setItem(HOST_KEY, this.code);
    } catch {}
    await this.connect(nickname);
    return this.code;
  }

  async joinRoom(code, nickname) {
    await this.init();
    this.code = code.trim().toUpperCase();
    let storedHost = null;
    try {
      storedHost = localStorage.getItem(HOST_KEY);
    } catch {}
    this.isHost = storedHost === this.code;
    await this.connect(nickname);
    return this.code;
  }

  async connect(nickname) {
    this.self = { id: this.id, nickname, isHost: this.isHost };
    if (this.mode === "realtime" && this.supabase) {
      const ch = this.supabase.channel(`room:${this.code}`, {
        config: { presence: { key: this.id } },
      });
      this.channel = ch;

      ch.on("broadcast", { event: "game" }, (msg) => {
        const { type, payload } = msg.payload || {};
        if (payload && payload.from === this.id) return; // ignore own echo
        this.fire(type, payload);
      });

      ch.on("presence", { event: "sync" }, () => {
        const state = ch.presenceState();
        const list = [];
        for (const key of Object.keys(state)) {
          const info = state[key][0];
          if (info) list.push({ id: info.id, nickname: info.nickname, isHost: info.isHost });
        }
        // Host reclaim: if no host present and I was the host, assert it.
        if (!list.some((p) => p.isHost) && this.isHost) {
          this.self.isHost = true;
          ch.track(this.self);
        }
        this.roster = list;
        this.fire("roster", list);
      });

      await ch.subscribe((status) => {
        if (status === "SUBSCRIBED") ch.track(this.self);
      });

      // Reconnect hardening: re-assert presence and request a resync when
      // the browser comes back online or the tab is foregrounded.
      window.addEventListener("online", () => {
        if (this.channel) this.channel.track(this.self);
        this.fire("needSync");
      });
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible" && this.channel) {
          this.channel.track(this.self);
          this.fire("needSync");
        }
      });
    } else {
      // Solo: roster is just me.
      this.roster = [this.self];
      this.fire("roster", this.roster);
    }
  }

  send(type, payload = {}) {
    const msg = { type, payload: { ...payload, from: this.id } };
    if (this.mode === "realtime" && this.channel) {
      this.channel.send({ type: "broadcast", event: "game", payload: msg });
    }
    // Solo mode: the local game already processes its own events; nothing to echo.
  }

  async leave() {
    if (this.channel && this.supabase) {
      await this.supabase.removeChannel(this.channel);
    }
    this.channel = null;
    this.roster = [];
  }
}