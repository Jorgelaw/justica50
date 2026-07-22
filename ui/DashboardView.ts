/**
 * DashboardView.ts
 *
 * Painel lateral do Justiça 5.0 — ponto único de entrada da suíte.
 * Mostra o status dos três componentes (Ponte MCP, Templater,
 * Smart Connections) e oferece ações rápidas unificadas.
 */

import { ItemView, WorkspaceLeaf, Notice, setIcon } from "obsidian";
import type Justica50Plugin from "../src/main";

export const DASHBOARD_VIEW_TYPE = "justica50-dashboard";

export class Justica50DashboardView extends ItemView {
  constructor(leaf: WorkspaceLeaf, private plugin: Justica50Plugin) {
    super(leaf);
  }

  getViewType(): string {
    return DASHBOARD_VIEW_TYPE;
  }

  getDisplayText(): string {
    return "Justiça 5.0";
  }

  getIcon(): string {
    return "scale";
  }

  async onOpen() {
    this.render();
  }

  async onClose() {
    this.contentEl.empty();
  }

  /** Redesenha o painel (chamado ao abrir e após ações). */
  render() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("justica50-dashboard");

    const header = contentEl.createDiv({ cls: "justica50-header" });
    header.createEl("h2", { text: "Justiça 5.0" });
    header.createEl("p", {
      text: "Suíte jurídica — MCP + Templater + Smart Connections num só lugar.",
      cls: "justica50-subtitle",
    });

    // ── Ponte MCP ─────────────────────────────────────────────
    const mcpRunning = this.plugin.mcpServer?.isRunning();
    const connected = this.plugin.clientManager?.getConnectedCount() ?? 0;
    const total = this.plugin.settings.externalServers.filter((s) => s.enabled).length;
    const mcp = this.card(contentEl, "Ponte MCP (PJe / DataJud)", mcpRunning ? "ok" : "off");
    mcp.body.createEl("div", {
      text: mcpRunning
        ? `Servidor local ativo na porta ${this.plugin.settings.serverPort}.`
        : "Servidor local inativo.",
    });
    mcp.body.createEl("div", { text: `Servidores externos conectados: ${connected}/${total}.` });
    this.action(mcp.actions, "Reiniciar servidor", async () => {
      await this.plugin.mcpServer.stop();
      await this.plugin.mcpServer.start();
      new Notice("Servidor MCP reiniciado.");
      this.render();
    });
    this.action(mcp.actions, "Reconectar externos", async () => {
      await this.plugin.clientManager.disconnectAll();
      await this.plugin.clientManager.connectAll();
      new Notice("Reconectando servidores externos…");
      setTimeout(() => this.render(), 1500);
    });

    // ── Templater ─────────────────────────────────────────────
    const tplOk = this.plugin.templater.isAvailable();
    const tpl = this.card(contentEl, "Templater", tplOk ? "ok" : "missing");
    tpl.body.createEl("div", {
      text: tplOk
        ? "Instalado e ativo. Modelos disponíveis pela suíte."
        : "Não instalado/ativo. Instale para usar modelos.",
    });
    if (tplOk) {
      this.action(tpl.actions, "Inserir modelo", () =>
        this.plugin.templater.insertTemplateInteractive()
      );
      this.action(tpl.actions, "Nova nota por modelo", () =>
        this.plugin.templater.createFromTemplateInteractive()
      );
    } else {
      this.bratHint(tpl.actions, "SilentVoid13/Templater");
    }

    // ── Smart Connections ─────────────────────────────────────
    const scOk = this.plugin.smartConnections.isAvailable();
    const sc = this.card(contentEl, "Smart Connections", scOk ? "ok" : "missing");
    sc.body.createEl("div", {
      text: scOk
        ? "Instalado e ativo. Busca semântica disponível pela suíte."
        : "Não instalado/ativo. Instale para ver notas relacionadas.",
    });
    if (scOk) {
      this.action(sc.actions, "Notas relacionadas", () =>
        this.plugin.smartConnections.openRelated()
      );
    } else {
      this.bratHint(sc.actions, "brianpetro/obsidian-smart-connections");
    }

    // ── Rodapé ────────────────────────────────────────────────
    const footer = contentEl.createDiv({ cls: "justica50-footer" });
    const cfg = footer.createEl("a", { text: "Abrir configurações da suíte" });
    cfg.onclick = (e) => {
      e.preventDefault();
      // @ts-ignore — API interna estável para abrir a aba de configurações
      this.app.setting?.open?.();
      // @ts-ignore
      this.app.setting?.openTabById?.("justica50");
    };
  }

  // ── helpers de UI ───────────────────────────────────────────
  private card(parent: HTMLElement, title: string, status: "ok" | "off" | "missing") {
    const card = parent.createDiv({ cls: "justica50-card" });
    const head = card.createDiv({ cls: "justica50-card-head" });
    const dot = head.createSpan({ cls: `justica50-dot justica50-dot-${status}` });
    setIcon(dot, status === "ok" ? "check" : status === "off" ? "power" : "download");
    head.createEl("h3", { text: title });
    const body = card.createDiv({ cls: "justica50-card-body" });
    const actions = card.createDiv({ cls: "justica50-card-actions" });
    return { card, body, actions };
  }

  private action(parent: HTMLElement, label: string, cb: () => void | Promise<void>) {
    const btn = parent.createEl("button", { text: label, cls: "justica50-btn" });
    btn.onclick = () => cb();
  }

  private bratHint(parent: HTMLElement, repo: string) {
    const hint = parent.createEl("div", { cls: "justica50-brat-hint" });
    hint.createSpan({ text: "Instalar via BRAT: " });
    hint.createEl("code", { text: repo });
  }
}
