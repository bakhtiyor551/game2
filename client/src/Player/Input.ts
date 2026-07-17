export type InputState = {
  forward: boolean;
  back: boolean;
  left: boolean;
  right: boolean;
  run: boolean;
  jump: boolean;
  crouch: boolean;
  lookX: number;
  lookY: number;
  save: boolean;
  /** Edge: F — vehicles */
  interact: boolean;
  /** Edge: E — talk / dialogue / shop */
  talk: boolean;
  /** Edge: I — inventory */
  inventory: boolean;
  /** Edge: J — mission log */
  missions: boolean;
  /** Edge: T — chat */
  chat: boolean;
};

const EMPTY: InputState = {
  forward: false,
  back: false,
  left: false,
  right: false,
  run: false,
  jump: false,
  crouch: false,
  lookX: 0,
  lookY: 0,
  save: false,
  interact: false,
  talk: false,
  inventory: false,
  missions: false,
  chat: false,
};

export class InputManager {
  private keys = new Set<string>();
  private lookX = 0;
  private lookY = 0;
  private savePressed = false;
  private interactPressed = false;
  private talkPressed = false;
  private inventoryPressed = false;
  private missionsPressed = false;
  private chatPressed = false;
  private blocked = false;
  private pointerLocked = false;
  private canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    canvas.addEventListener("click", this.requestLock);
    document.addEventListener("pointerlockchange", this.onLockChange);
    document.addEventListener("mousemove", this.onMouseMove);
  }

  /** When true (chat focused), ignore gameplay keys. */
  setBlocked(blocked: boolean): void {
    this.blocked = blocked;
    if (blocked) this.keys.clear();
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (this.blocked) return;
    if (!this.keys.has(e.code)) {
      if (e.code === "KeyF") this.interactPressed = true;
      if (e.code === "KeyE") this.talkPressed = true;
      if (e.code === "KeyI") this.inventoryPressed = true;
      if (e.code === "KeyJ") this.missionsPressed = true;
      if (e.code === "KeyT") this.chatPressed = true;
    }
    this.keys.add(e.code);
    if (e.code === "KeyF5" || (e.code === "KeyS" && (e.ctrlKey || e.metaKey))) {
      e.preventDefault();
      this.savePressed = true;
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private requestLock = (): void => {
    if (!this.pointerLocked) void this.canvas.requestPointerLock();
  };

  private onLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.canvas;
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (!this.pointerLocked) return;
    this.lookX += e.movementX;
    this.lookY += e.movementY;
  };

  consume(): InputState {
    const state: InputState = {
      ...EMPTY,
      forward: this.keys.has("KeyW") || this.keys.has("ArrowUp"),
      back: this.keys.has("KeyS") || this.keys.has("ArrowDown"),
      left: this.keys.has("KeyA") || this.keys.has("ArrowLeft"),
      right: this.keys.has("KeyD") || this.keys.has("ArrowRight"),
      run: this.keys.has("ShiftLeft") || this.keys.has("ShiftRight"),
      jump: this.keys.has("Space"),
      crouch:
        this.keys.has("ControlLeft") ||
        this.keys.has("ControlRight") ||
        this.keys.has("KeyC"),
      lookX: this.lookX,
      lookY: this.lookY,
      save: this.savePressed,
      interact: this.interactPressed,
      talk: this.talkPressed,
      inventory: this.inventoryPressed,
      missions: this.missionsPressed,
      chat: this.chatPressed,
    };
    this.lookX = 0;
    this.lookY = 0;
    this.savePressed = false;
    this.interactPressed = false;
    this.talkPressed = false;
    this.inventoryPressed = false;
    this.missionsPressed = false;
    this.chatPressed = false;
    return state;
  }

  dispose(): void {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    this.canvas.removeEventListener("click", this.requestLock);
    document.removeEventListener("pointerlockchange", this.onLockChange);
    document.removeEventListener("mousemove", this.onMouseMove);
  }
}
