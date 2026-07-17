/** Stub — ambient / SFX mixer. */
export class AudioSystem {
  private muted = false;

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  get isMuted(): boolean {
    return this.muted;
  }

  play(_id: string): void {
    if (this.muted) return;
  }
}
