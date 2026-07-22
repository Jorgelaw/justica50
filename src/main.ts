/**
 * Justiça 5.0 — plugin-suíte jurídico para o Obsidian.
 *
 * Reúne num só lugar:
 *  - Ponte MCP (servidor + cliente) para PJe/DataJud e clientes Claude   [núcleo, MIT — baseado no obsidian-mcp-ana]
 *  - Integração com o Templater          (via API pública, sem embutir código de terceiros)
 *  - Integração com o Smart Connections  (via API pública, sem embutir código de terceiros)
 *  - Painel, comandos e configuração unificados
 *
 * NENHUM código do Templater ou do Smart Connections é embutido aqui.
 * O Justiça 5.0 apenas os detecta e chama suas APIs/comandos públicos.
 * Ambos continuam sendo instalados separadamente pelo usuário.
 */

import { Plugin, Notice } from "obsidian";
import { McpServer } from "../server/McpServer";
import { McpClientManager } from "../client/McpClientManager";
import { Justica50SettingTab } from "../settings/SettingTab";
import { TemplaterBridge } from "../integrations/TemplaterBridge";
import { SmartConnectionsBridge } from "../integrations/SmartConnectionsBridge";
import { DASHBOARD_VIEW_TYPE, Justica50DashboardView } from "../ui/DashboardView";

/** Servidor MCP externo (PJe, DataJud, etc.) — mantido do núcleo mcp-ana. */
export interface ExternalServer {
  id: string;
  name: string;
  url: string; // SSE endpoint, ex: https://mcpana.tjma.jus.br/sse/TOKEN
  enabled: boolean;
  authToken?: string;
  description?: string;
}

export interface Justica50Settings {
  // ── Núcleo MCP ──────────────────────────────────────────────
  serverPort: number;
  serverEnabled: boolean;
  serverAuthToken: string;
  allowedOrigins: string;
  externalServers: ExternalServer[];
  injectResultsToVault: boolean;
  injectFolder: string;
  debugMode: boolean;

  // ── Integrações (suíte) ─────────────────────────────────────
  templaterIntegration: boolean;
  smartConnectionsIntegration: boolean;

  // ── Experiência ─────────────────────────────────────────────
  openDashboardOnStart: boolean;
}

/** Mantido como alias para compatibilidade com o núcleo importado. */
export type McpBridgeSettings = Justica50Settings;

const DEFAULT_SETTINGS: Justica50Settings = {
  serverPort: 27123,
  serverEnabled: true,
  serverAuthToken: "",
  allowedOrigins: "http://localhost:*,app://obsidian.md",
  externalServers: [],
  injectResultsToVault: true,
  injectFolder: "_mcp-results",
  debugMode: false,

  templaterIntegration: true,
  smartConnectionsIntegration: true,

  openDashboardOnStart: false,
};

export default class Justica50Plugin extends Plugin {
  settings: Justica50Settings;
  mcpServer: McpServer;
  clientManager: McpClientManager;
  templater: TemplaterBridge;
  smartConnections: SmartConnectionsBridge;

  async onload() {
    await this.loadSettings();

    // ── Núcleo MCP ────────────────────────────────────────────
    this.mcpServer = new McpServer(this);
    this.clientManager = new McpClientManager(this);

    if (this.settings.serverEnabled) {
      await this.mcpServer.start();
    }
    await this.clientManager.connectAll();

    // ── Integrações ───────────────────────────────────────────
    this.templater = new TemplaterBridge(this);
    this.smartConnections = new SmartConnectionsBridge(this);

    // ── UI: aba de configurações unificada ────────────────────
    this.addSettingTab(new Justica50SettingTab(this.app, this));

    // ── UI: painel (dashboard) ────────────────────────────────
    this.registerView(
      DASHBOARD_VIEW_TYPE,
      (leaf) => new Justica50DashboardView(leaf, this)
    );

    // ── UI: ícone na barra lateral ────────────────────────────
    const ribbonIcon = this.addRibbonIcon("scale", "Justiça 5.0", () =>
      this.activateDashboard()
    );
    ribbonIcon.addClass("justica50-ribbon");

    this.registerCommands();

    // Abre o painel no início, se configurado
    if (this.settings.openDashboardOnStart) {
      this.app.workspace.onLayoutReady(() => this.activateDashboard());
    }

    this.log("Justiça 5.0 carregado.");
  }

  async onunload() {
    await this.mcpServer?.stop();
    await this.clientManager?.disconnectAll();
    this.log("Justiça 5.0 descarregado.");
  }

  private registerCommands() {
    // ── Painel / status ───────────────────────────────────────
    this.addCommand({
      id: "abrir-painel",
      name: "Abrir painel",
      callback: () => this.activateDashboard(),
    });

    this.addCommand({
      id: "mostrar-status",
      name: "Mostrar status da suíte",
      callback: () => this.showStatus(),
    });

    // ── Núcleo MCP ────────────────────────────────────────────
    this.addCommand({
      id: "reiniciar-servidor-mcp",
      name: "MCP: reiniciar servidor local",
      callback: async () => {
        await this.mcpServer.stop();
        await this.mcpServer.start();
        new Notice("Servidor MCP reiniciado na porta " + this.settings.serverPort);
      },
    });

    this.addCommand({
      id: "reconectar-mcp-externos",
      name: "MCP: reconectar servidores externos (PJe/DataJud)",
      callback: async () => {
        await this.clientManager.disconnectAll();
        await this.clientManager.connectAll();
        new Notice("Reconectando servidores externos…");
      },
    });

    // ── Templater ─────────────────────────────────────────────
    this.addCommand({
      id: "templater-inserir",
      name: "Templater: inserir modelo na nota atual",
      callback: () => this.templater.insertTemplateInteractive(),
    });

    this.addCommand({
      id: "templater-novo-do-modelo",
      name: "Templater: criar nova nota a partir de um modelo",
      callback: () => this.templater.createFromTemplateInteractive(),
    });

    // ── Smart Connections ─────────────────────────────────────
    this.addCommand({
      id: "smart-connections-relacionadas",
      name: "Smart Connections: notas relacionadas à nota atual",
      callback: () => this.smartConnections.openRelated(),
    });
  }

  /** Abre (ou foca) o painel do Justiça 5.0 no painel lateral direito. */
  async activateDashboard() {
    const { workspace } = this.app;
    const existing = workspace.getLeavesOfType(DASHBOARD_VIEW_TYPE);
    if (existing.length > 0) {
      workspace.revealLeaf(existing[0]);
      return;
    }
    const leaf = workspace.getRightLeaf(false);
    if (leaf) {
      await leaf.setViewState({ type: DASHBOARD_VIEW_TYPE, active: true });
      workspace.revealLeaf(leaf);
    }
  }

  showStatus() {
    const serverStatus = this.mcpServer?.isRunning()
      ? `✅ Servidor MCP ativo (porta ${this.settings.serverPort})`
      : "❌ Servidor MCP inativo";
    const connected = this.clientManager?.getConnectedCount() ?? 0;
    const total = this.settings.externalServers.filter((s) => s.enabled).length;
    const tpl = this.templater.isAvailable() ? "✅ Templater" : "⬜ Templater (não instalado)";
    const sc = this.smartConnections.isAvailable()
      ? "✅ Smart Connections"
      : "⬜ Smart Connections (não instalado)";

    new Notice(
      `Justiça 5.0\n${serverStatus}\n🔌 MCP externos: ${connected}/${total}\n${tpl}\n${sc}`,
      9000
    );
  }

  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }

  log(msg: string, ...args: unknown[]) {
    if (this.settings.debugMode) {
      console.log(`[Justiça 5.0] ${msg}`, ...args);
    }
  }
}
