export class LoadingOverlay {
  private root: HTMLElement;
  private bar: HTMLElement;
  private label: HTMLElement;

  constructor() {
    this.root = document.createElement("div");
    this.root.id = "loading-overlay";
    this.root.innerHTML = `
      <div class="loading-card">
        <div class="loading-brand">Street Empire</div>
        <div class="loading-label" id="loading-label">Загрузка карты…</div>
        <div class="loading-track"><div class="loading-bar" id="loading-bar"></div></div>
      </div>
    `;
    document.body.appendChild(this.root);
    this.bar = this.root.querySelector("#loading-bar")!;
    this.label = this.root.querySelector("#loading-label")!;
  }

  set(progress01: number, text?: string): void {
    const p = Math.max(0, Math.min(1, progress01));
    this.bar.style.width = `${(p * 100).toFixed(1)}%`;
    if (text) this.label.textContent = text;
  }

  dispose(): void {
    this.root.remove();
  }
}
