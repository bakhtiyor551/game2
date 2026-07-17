import type { DialogueState } from "../NPC/NpcSystem";
import type { InventoryStack } from "../Economy/Inventory";
import { ITEM_CATALOG } from "../Economy/Inventory";
import type { MissionHudState } from "../Missions/MissionSystem";

export class Hud {
  private moneyEl: HTMLElement;
  private fpsEl: HTMLElement;
  private toastEl: HTMLElement;
  private clockEl: HTMLElement;
  private districtEl: HTMLElement;
  private chunkEl: HTMLElement;
  private hintEl: HTMLElement;
  private speedEl: HTMLElement;
  private promptEl: HTMLElement;
  private dialogueEl: HTMLElement;
  private dialogueSpeaker: HTMLElement;
  private dialogueLine: HTMLElement;
  private invEl: HTMLElement;
  private invList: HTMLElement;
  private shopEl: HTMLElement;
  private shopTitle: HTMLElement;
  private shopList: HTMLElement;
  private missionEl: HTMLElement;
  private missionTitle: HTMLElement;
  private missionObj: HTMLElement;
  private missionMeta: HTMLElement;
  private missionLogEl: HTMLElement;
  private missionLogList: HTMLElement;
  private onlineEl: HTMLElement;
  private chatLogEl: HTMLElement;
  private chatBoxEl: HTMLElement;
  private chatInput: HTMLInputElement;
  private toastTimer = 0;
  private invOpen = false;
  private missionLogOpen = false;
  private chatOpen = false;
  private onChatSend: ((text: string) => void) | null = null;

  constructor(container: HTMLElement) {
    container.innerHTML = `
      <div class="top-left">
        <div class="brand">Street Empire</div>
        <div class="money" id="hud-money">$500</div>
        <div class="world-meta">
          <span id="hud-clock">10:30</span>
          <span id="hud-district">Центр</span>
          <span id="hud-chunk">chunk_000_000</span>
        </div>
        <div class="speed hidden" id="hud-speed">0 км/ч</div>
        <div class="mission-tracker hidden" id="hud-mission">
          <div class="mission-type" id="hud-mission-type">MAIN</div>
          <div class="mission-title" id="hud-mission-title"></div>
          <div class="mission-obj" id="hud-mission-obj"></div>
          <div class="mission-meta" id="hud-mission-meta"></div>
        </div>
      </div>
      <div class="top-right">
        <div class="online" id="hud-online">offline</div>
        <div class="fps" id="hud-fps">-- FPS</div>
      </div>
      <div class="chat">
        <div class="chat-log" id="hud-chat-log"></div>
        <div class="chat-box hidden" id="hud-chat-box">
          <input id="hud-chat-input" type="text" maxlength="140" placeholder="Сообщение… Enter отправить · Esc закрыть" autocomplete="off" />
        </div>
      </div>
      <div class="prompt hidden" id="hud-prompt"></div>
      <div class="dialogue hidden" id="hud-dialogue">
        <div class="dialogue-speaker" id="hud-dialogue-speaker"></div>
        <div class="dialogue-line" id="hud-dialogue-line"></div>
      </div>
      <div class="panel hidden" id="hud-inventory">
        <div class="panel-title">Инвентарь <span class="panel-key">I</span></div>
        <ul class="panel-list" id="hud-inventory-list"></ul>
      </div>
      <div class="panel hidden" id="hud-mission-log">
        <div class="panel-title">Миссии <span class="panel-key">J</span></div>
        <ul class="panel-list" id="hud-mission-log-list"></ul>
      </div>
      <div class="panel hidden" id="hud-shop">
        <div class="panel-title" id="hud-shop-title">Магазин</div>
        <ul class="panel-list" id="hud-shop-list"></ul>
        <div class="panel-hint">E купить · W/S выбор · F закрыть</div>
      </div>
      <div class="hint" id="hud-hint">WASD · F авто · E магазин/NPC · I инвентарь · J миссии · T чат</div>
      <div class="toast" id="hud-toast"></div>
    `;
    this.moneyEl = container.querySelector("#hud-money")!;
    this.fpsEl = container.querySelector("#hud-fps")!;
    this.toastEl = container.querySelector("#hud-toast")!;
    this.clockEl = container.querySelector("#hud-clock")!;
    this.districtEl = container.querySelector("#hud-district")!;
    this.chunkEl = container.querySelector("#hud-chunk")!;
    this.hintEl = container.querySelector("#hud-hint")!;
    this.speedEl = container.querySelector("#hud-speed")!;
    this.promptEl = container.querySelector("#hud-prompt")!;
    this.dialogueEl = container.querySelector("#hud-dialogue")!;
    this.dialogueSpeaker = container.querySelector("#hud-dialogue-speaker")!;
    this.dialogueLine = container.querySelector("#hud-dialogue-line")!;
    this.invEl = container.querySelector("#hud-inventory")!;
    this.invList = container.querySelector("#hud-inventory-list")!;
    this.shopEl = container.querySelector("#hud-shop")!;
    this.shopTitle = container.querySelector("#hud-shop-title")!;
    this.shopList = container.querySelector("#hud-shop-list")!;
    this.missionEl = container.querySelector("#hud-mission")!;
    this.missionTitle = container.querySelector("#hud-mission-title")!;
    this.missionObj = container.querySelector("#hud-mission-obj")!;
    this.missionMeta = container.querySelector("#hud-mission-meta")!;
    this.missionLogEl = container.querySelector("#hud-mission-log")!;
    this.missionLogList = container.querySelector("#hud-mission-log-list")!;
    this.onlineEl = container.querySelector("#hud-online")!;
    this.chatLogEl = container.querySelector("#hud-chat-log")!;
    this.chatBoxEl = container.querySelector("#hud-chat-box")!;
    this.chatInput = container.querySelector("#hud-chat-input")!;

    this.chatInput.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.code === "Enter") {
        e.preventDefault();
        const text = this.chatInput.value;
        this.chatInput.value = "";
        this.closeChat();
        if (text.trim()) this.onChatSend?.(text);
      } else if (e.code === "Escape") {
        e.preventDefault();
        this.closeChat();
      }
    });
  }

  setChatHandler(handler: (text: string) => void): void {
    this.onChatSend = handler;
  }

  isChatOpen(): boolean {
    return this.chatOpen;
  }

  openChat(): void {
    this.chatOpen = true;
    this.chatBoxEl.classList.remove("hidden");
    if (document.pointerLockElement) document.exitPointerLock();
    window.setTimeout(() => this.chatInput.focus(), 0);
  }

  closeChat(): void {
    this.chatOpen = false;
    this.chatBoxEl.classList.add("hidden");
    this.chatInput.blur();
  }

  setOnlineStatus(connected: boolean, detail: string, peers = 0): void {
    this.onlineEl.textContent = connected
      ? `online · ${peers} рядом`
      : detail;
    this.onlineEl.classList.toggle("on", connected);
  }

  pushChat(name: string, text: string): void {
    const line = document.createElement("div");
    line.className = "chat-line";
    line.innerHTML = `<span class="chat-name">${escapeHtml(name)}</span> ${escapeHtml(text)}`;
    this.chatLogEl.appendChild(line);
    while (this.chatLogEl.children.length > 8) {
      this.chatLogEl.firstElementChild?.remove();
    }
    this.chatLogEl.scrollTop = this.chatLogEl.scrollHeight;
  }

  setMoney(amount: number): void {
    this.moneyEl.textContent = `$${Math.floor(amount).toLocaleString("ru-RU")}`;
  }

  setFps(fps: number): void {
    this.fpsEl.textContent = `${Math.round(fps)} FPS`;
  }

  setWorldInfo(
    clock: string,
    district: string,
    chunkId: string,
    loadedChunks: number,
  ): void {
    this.clockEl.textContent = clock;
    this.districtEl.textContent = district;
    this.chunkEl.textContent = `${chunkId} · ${loadedChunks} loaded`;
  }

  setDriving(driving: boolean, speedKmh = 0): void {
    if (driving) {
      this.speedEl.classList.remove("hidden");
      this.speedEl.textContent = `${Math.round(speedKmh)} км/ч`;
      this.hintEl.textContent =
        "WASD руль · Space тормоз · Shift газ · F выйти";
    } else {
      this.speedEl.classList.add("hidden");
      this.hintEl.textContent =
        "WASD · F авто · E магазин/NPC · I/J · T чат · F5 сейв";
    }
  }

  setPrompt(text: string | null): void {
    if (!text) {
      this.promptEl.classList.add("hidden");
      this.promptEl.textContent = "";
      return;
    }
    this.promptEl.classList.remove("hidden");
    this.promptEl.textContent = text;
  }

  setDialogue(state: DialogueState): void {
    if (!state?.open) {
      this.dialogueEl.classList.add("hidden");
      return;
    }
    this.dialogueEl.classList.remove("hidden");
    this.dialogueSpeaker.textContent = state.speaker;
    this.dialogueLine.textContent = state.line;
  }

  setMissionTracker(state: MissionHudState): void {
    const typeEl = this.missionEl.querySelector("#hud-mission-type")!;
    if (!state) {
      this.missionEl.classList.add("hidden");
      return;
    }
    this.missionEl.classList.remove("hidden");
    typeEl.textContent = state.type === "main" ? "СЮЖЕТ" : "ПОБОЧКА";
    this.missionTitle.textContent = state.title;
    this.missionObj.textContent = state.objective;
    this.missionMeta.textContent = `${state.progress} · ${state.rewardHint}`;
  }

  toggleInventory(stacks: InventoryStack[]): boolean {
    this.invOpen = !this.invOpen;
    this.setInventoryOpen(this.invOpen, stacks);
    return this.invOpen;
  }

  setInventoryOpen(open: boolean, stacks: InventoryStack[]): void {
    this.invOpen = open;
    if (!open) {
      this.invEl.classList.add("hidden");
      return;
    }
    this.invEl.classList.remove("hidden");
    this.invList.innerHTML = "";
    if (!stacks.length) {
      const li = document.createElement("li");
      li.textContent = "Пусто";
      this.invList.appendChild(li);
      return;
    }
    for (const s of stacks) {
      const def = ITEM_CATALOG[s.code];
      const li = document.createElement("li");
      li.textContent = `${def?.name ?? s.code} × ${s.qty}`;
      this.invList.appendChild(li);
    }
  }

  toggleMissionLog(lines: string[]): boolean {
    this.missionLogOpen = !this.missionLogOpen;
    this.setMissionLogOpen(this.missionLogOpen, lines);
    return this.missionLogOpen;
  }

  setMissionLogOpen(open: boolean, lines: string[]): void {
    this.missionLogOpen = open;
    if (!open) {
      this.missionLogEl.classList.add("hidden");
      return;
    }
    this.missionLogEl.classList.remove("hidden");
    this.missionLogList.innerHTML = "";
    for (const line of lines) {
      const li = document.createElement("li");
      li.textContent = line;
      if (line.startsWith("›")) li.classList.add("selected");
      if (line.startsWith("✓")) li.classList.add("done");
      this.missionLogList.appendChild(li);
    }
  }

  setShopPanel(
    panel: { title: string; lines: string[]; selected: number } | null,
  ): void {
    if (!panel) {
      this.shopEl.classList.add("hidden");
      return;
    }
    this.shopEl.classList.remove("hidden");
    this.shopTitle.textContent = panel.title;
    this.shopList.innerHTML = "";
    for (const [i, line] of panel.lines.entries()) {
      const li = document.createElement("li");
      li.textContent = line;
      if (i === panel.selected) li.classList.add("selected");
      this.shopList.appendChild(li);
    }
  }

  showToast(message: string, durationMs = 2200): void {
    this.toastEl.textContent = message;
    this.toastEl.classList.add("visible");
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.remove("visible");
    }, durationMs);
  }
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
