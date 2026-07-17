import { io, Socket } from "socket.io-client";

export type NetPlayerState = {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
};

export type ChatLine = {
  id: string;
  name: string;
  text: string;
  at: number;
};

export type NetworkHandlers = {
  onStatus?: (connected: boolean, detail: string) => void;
  onSnapshot?: (selfId: string, selfName: string, players: NetPlayerState[]) => void;
  onJoin?: (player: NetPlayerState) => void;
  onLeave?: (id: string) => void;
  onMove?: (player: NetPlayerState) => void;
  onChat?: (line: ChatLine) => void;
};

/**
 * Stage 7 — Socket.IO client (namespace /game).
 */
export class NetworkClient {
  private socket: Socket | null = null;
  private handlers: NetworkHandlers = {};
  private connected = false;
  private selfId: string | null = null;
  private selfName = "Player";
  private moveAcc = 0;
  private lastSent = { x: 0, y: 0, z: 0, yaw: 0 };
  peerCount = 0;

  get isConnected(): boolean {
    return this.connected;
  }

  get localId(): string | null {
    return this.selfId;
  }

  get displayName(): string {
    return this.selfName;
  }

  setHandlers(handlers: NetworkHandlers): void {
    this.handlers = handlers;
  }

  /**
   * @param httpBase e.g. http://localhost:3000 (not /api)
   */
  async connect(
    httpBase: string,
    opts: { name?: string; token?: string } = {},
  ): Promise<void> {
    this.disconnect();
    const base = httpBase.replace(/\/$/, "");
    let token = opts.token;

    if (!token) {
      try {
        const res = await fetch(`${base}/api/auth/guest`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ displayName: opts.name }),
        });
        if (res.ok) {
          const json = (await res.json()) as {
            token: string;
            user: { displayName: string };
          };
          token = json.token;
          this.selfName = json.user.displayName;
        }
      } catch {
        // fall through — connect with name only
      }
    }

    this.handlers.onStatus?.(false, "connecting…");

    await new Promise<void>((resolve) => {
      const socket = io(`${base}/game`, {
        transports: ["websocket", "polling"],
        auth: { token, name: opts.name ?? this.selfName },
        reconnection: true,
        reconnectionAttempts: 8,
        timeout: 8000,
      });
      this.socket = socket;

      const done = (): void => resolve();

      socket.on("connect", () => {
        this.connected = true;
        this.handlers.onStatus?.(true, "online");
        done();
      });

      socket.on("connect_error", (err) => {
        this.connected = false;
        this.handlers.onStatus?.(false, err.message || "offline");
        done();
      });

      socket.on("disconnect", () => {
        this.connected = false;
        this.peerCount = 0;
        this.handlers.onStatus?.(false, "offline");
      });

      socket.on(
        "world:snapshot",
        (data: {
          selfId: string;
          selfName: string;
          players: NetPlayerState[];
        }) => {
          this.selfId = data.selfId;
          this.selfName = data.selfName;
          this.peerCount = data.players.length;
          this.handlers.onSnapshot?.(data.selfId, data.selfName, data.players);
        },
      );

      socket.on("player:join", (p: NetPlayerState) => {
        this.peerCount += 1;
        this.handlers.onJoin?.(p);
      });

      socket.on("player:leave", (data: { id: string }) => {
        this.peerCount = Math.max(0, this.peerCount - 1);
        this.handlers.onLeave?.(data.id);
      });

      socket.on("player:move", (p: NetPlayerState) => {
        this.handlers.onMove?.(p);
      });

      socket.on("chat:message", (line: ChatLine) => {
        this.handlers.onChat?.(line);
      });

      // Resolve after timeout even if still connecting (UI stays offline)
      window.setTimeout(done, 8500);
    });
  }

  /** Throttled position sync (~10 Hz when moving). */
  tickMove(
    delta: number,
    pose: { x: number; y: number; z: number; yaw: number },
  ): void {
    if (!this.connected || !this.socket) return;
    this.moveAcc += delta;
    const dx = pose.x - this.lastSent.x;
    const dy = pose.y - this.lastSent.y;
    const dz = pose.z - this.lastSent.z;
    const dyaw = Math.abs(pose.yaw - this.lastSent.yaw);
    const moved =
      dx * dx + dy * dy + dz * dz > 0.0025 || dyaw > 0.04;
    if (!moved || this.moveAcc < 0.1) return;
    this.moveAcc = 0;
    this.lastSent = { ...pose };
    this.socket.emit("player:move", pose);
  }

  sendChat(text: string): void {
    if (!this.connected || !this.socket) return;
    const t = text.trim().slice(0, 140);
    if (!t) return;
    this.socket.emit("chat:message", { text: t });
  }

  disconnect(): void {
    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
    }
    this.connected = false;
    this.selfId = null;
  }
}
