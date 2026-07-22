/**
 * SettingTab.ts
 *
 * Configuração unificada do Justiça 5.0. Reúne, em seções:
 *  - Componentes da suíte (detecção de Templater e Smart Connections)
 *  - Servidor MCP local (para clientes Claude)
 *  - Servidores MCP externos (PJe, DataJud, etc.)
 *  - Injeção de resultados no vault
 *  - Avançado
 */

import { App, PluginSettingTab, Setting, Notice, Modal } from "obsidian";
import type Justica50Plugin from "../src/main";
import { ExternalServer } from "../src/main";

export class Justica50SettingTab extends PluginSettingTab {
  constructor(app: App, private plugin: Justica50Plugin) {
    super(app, plugin);
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    containerEl.createEl("h1", { text: "Justiça 5.0" });
    containerEl.createEl("p", {
      text:
        "Suíte jurídica para o Obsidian: ponte MCP (PJe/DataJud) com integração ao Templater e ao Smart Connections, num só lugar.",
      cls: "setting-item-description",
    });

    this.renderComponents(containerEl);
    this.renderLocalServer(containerEl);
    this.renderExternalServers(containerEl);
    this.renderInjection(containerEl);
    this.renderAdvanced(containerEl);
  }

  // ── Componentes da suíte ──────────────────────────────────────
  private renderComponents(containerEl: HTMLElement) {
    containerEl.createEl("h2", { text: "🧩 Componentes da suíte" });
    containerEl.createEl("p", {
      text:
        "O Justiça 5.0 usa o Templater e o Smart Connections pelas APIs públicas deles — sem embutir código. Instale cada um separadamente (via BRAT ou loja da comunidade).",
      cls: "setting-item-description",
    });

    const tplOk = this.plugin.templater.isAvailable();
    new Setting(containerEl)
      .setName(`${tplOk ? "🟢" : "🔴"} Templater`)
      .setDesc(
        tplOk
          ? "Detectado e ativo. A integração de modelos está disponível."
          : "Não detectado. Instale SilentVoid13/Templater para habilitar os modelos."
      )
      .addToggle((t) =>
        t
          .setValue(this.plugin.settings.templaterIntegration)
          .onChange(async (v) => {
            this.plugin.settings.templaterIntegration = v;
            await this.plugin.saveSettings();
            this.display();
          })
      );

    const scOk = this.plugin.smartConnections.isAvailable();
    new Setting(containerEl)
      .setName(`${scOk ? "🟢" : "🔴"} Smart Connections`)
      .setDesc(
        scOk
          ? "Detectado e ativo. A busca semântica está disponível."
          : "Não detectado. Instale brianpetro/obsidian-smart-connections para habilitar as notas relacionadas."
      )
      .addToggle((t) =>
        t
          .setValue(this.plugin.settings.smartConnectionsIntegration)
          .onChange(async (v) => {
            this.plugin.settings.smartConnectionsIntegration = v;
            await this.plugin.saveSettings();
            this.display();
          })
      );

    new Setting(containerEl)
      .setName("Abrir o painel ao iniciar")
      .setDesc("Mostra o painel do Justiça 5.0 automaticamente quando o Obsidian abre.")
      .addToggle((t) =>
        t.setValue(this.plugin.settings.openDashboardOnStart).onChange(async (v) => {
          this.plugin.settings.openDashboardOnStart = v;
          await this.plugin.saveSettings();
        })
      );
  }

  // ── Servidor MCP local ────────────────────────────────────────
  private renderLocalServer(containerEl: HTMLElement) {
    containerEl.createEl("h2", { text: "🖥️ Servidor MCP local" });

    new Setting(containerEl)
      .setName("Servidor ativo")
      .setDesc("Expõe o vault como servidor MCP para clientes Claude. Reinicie após alterar.")
      .addToggle((t) =>
        t.setValue(this.plugin.settings.serverEnabled).onChange(async (v) => {
          this.plugin.settings.serverEnabled = v;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName("Porta")
      .setDesc("Porta HTTP do servidor MCP local. Padrão: 27123.")
      .addText((text) =>
        text
          .setPlaceholder("27123")
          .setValue(String(this.plugin.settings.serverPort))
          .onChange(async (v) => {
            const port = parseInt(v);
            if (port > 1024 && port < 65535) {
              this.plugin.settings.serverPort = port;
              await this.plugin.saveSettings();
            }
          })
      );

    new Setting(containerEl)
      .setName("Token de autenticação")
      .setDesc("Token Bearer para proteger o servidor. Vazio = acesso local sem autenticação.")
      .addText((text) =>
        text
          .setPlaceholder("Vazio para sem autenticação")
          .setValue(this.plugin.settings.serverAuthToken)
          .onChange(async (v) => {
            this.plugin.settings.serverAuthToken = v;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Status do servidor")
      .setDesc("Verifique se o servidor local está respondendo.")
      .addButton((btn) =>
        btn
          .setButtonText("Testar")
          .setCta()
          .onClick(async () => {
            try {
              const port = this.plugin.settings.serverPort;
              const resp = await fetch(`http://localhost:${port}/health`);
              const data = await resp.json();
              new Notice(`✅ Servidor OK\nVault: ${data.vault}\nTools: ${data.tools}`, 5000);
            } catch {
              new Notice("❌ Servidor não está respondendo.", 5000);
            }
          })
      );

    new Setting(containerEl)
      .setName("Configuração para Claude Desktop")
      .setDesc("Copia o JSON de conexão MCP para colar no Claude Desktop.")
      .addButton((btn) =>
        btn.setButtonText("Copiar JSON").onClick(async () => {
          const port = this.plugin.settings.serverPort;
          const token = this.plugin.settings.serverAuthToken;
          const simpleConfig = {
            mcpServers: {
              "obsidian-vault": {
                url: `http://localhost:${port}/sse${token ? `?token=${token}` : ""}`,
              },
            },
          };
          await navigator.clipboard.writeText(JSON.stringify(simpleConfig, null, 2));
          new Notice("✅ Configuração copiada! Cole em claude_desktop_config.json", 4000);
        })
      );
  }

  // ── Servidores MCP externos ───────────────────────────────────
  private renderExternalServers(containerEl: HTMLElement) {
    containerEl.createEl("h2", { text: "🔌 Servidores MCP externos" });
    containerEl.createEl("p", {
      text: "Conecte o Obsidian a servidores MCP externos (PJe, DataJud). Resultados podem virar notas no vault.",
      cls: "setting-item-description",
    });

    for (const server of this.plugin.settings.externalServers) {
      this.renderExternalServer(containerEl, server);
    }

    new Setting(containerEl).setName("Adicionar servidor").addButton((btn) =>
      btn
        .setButtonText("+ Adicionar")
        .setCta()
        .onClick(() => new AddServerModal(this.app, this.plugin, () => this.display()).open())
    );

    new Setting(containerEl)
      .setName("Servidores predefinidos")
      .setDesc("Adicione rapidamente servidores do ecossistema ANA/TJMA.")
      .addButton((btn) =>
        btn.setButtonText("MCP ANA PJe").onClick(async () => {
          await this.addPreset({
            id: "mcp-ana-pje",
            name: "MCP ANA PJe",
            url: "https://mcpana.tjma.jus.br/sse/",
            enabled: false,
            description: "Servidor MCP do Projeto ANA — acesso ao PJe TJMA",
          });
        })
      )
      .addButton((btn) =>
        btn.setButtonText("MCP Nacional").onClick(async () => {
          await this.addPreset({
            id: "mcp-nacional",
            name: "MCP Nacional",
            url: "https://srv1630577.hstgr.cloud/sse",
            enabled: false,
            description: "Servidor MCP Nacional — DataJud/CNJ",
          });
        })
      );
  }

  private renderExternalServer(containerEl: HTMLElement, server: ExternalServer): void {
    const conn = this.plugin.clientManager.getConnections().find((c) => c.server.id === server.id);
    const statusIcon =
      conn?.status === "connected" ? "🟢" : conn?.status === "connecting" ? "🟡" : "🔴";
    const toolCount = conn?.tools?.length ?? 0;

    new Setting(containerEl)
      .setName(`${statusIcon} ${server.name}`)
      .setDesc(`${server.url}${toolCount > 0 ? ` • ${toolCount} tools` : ""}`)
      .addToggle((toggle) =>
        toggle.setValue(server.enabled).onChange(async (v) => {
          server.enabled = v;
          await this.plugin.saveSettings();
          if (v) {
            await this.plugin.clientManager.connect(server);
          } else {
            this.plugin.clientManager.disconnect(server.id);
          }
          this.display();
        })
      )
      .addButton((btn) =>
        btn.setIcon("pencil").setTooltip("Editar").onClick(() => {
          new AddServerModal(this.app, this.plugin, () => this.display(), server).open();
        })
      )
      .addButton((btn) =>
        btn.setIcon("trash").setTooltip("Remover").onClick(async () => {
          this.plugin.settings.externalServers = this.plugin.settings.externalServers.filter(
            (s) => s.id !== server.id
          );
          this.plugin.clientManager.disconnect(server.id);
          await this.plugin.saveSettings();
          this.display();
        })
      );
  }

  private async addPreset(preset: ExternalServer): Promise<void> {
    const exists = this.plugin.settings.externalServers.find((s) => s.id === preset.id);
    if (exists) {
      new Notice(`Servidor "${preset.name}" já adicionado.`);
      return;
    }
    this.plugin.settings.externalServers.push(preset);
    await this.plugin.saveSettings();
    new Notice(`✅ "${preset.name}" adicionado. Insira o token e ative-o.`);
    this.display();
  }

  // ── Injeção no vault ──────────────────────────────────────────
  private renderInjection(containerEl: HTMLElement) {
    containerEl.createEl("h2", { text: "📥 Injeção de resultados no vault" });

    new Setting(containerEl)
      .setName("Injetar resultados no vault")
      .setDesc("Salva o resultado de tools externas como nota Markdown.")
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.injectResultsToVault).onChange(async (v) => {
          this.plugin.settings.injectResultsToVault = v;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName("Pasta de injeção")
      .setDesc("Pasta onde os resultados externos serão salvos. Ex: _mcp-results")
      .addText((text) =>
        text
          .setPlaceholder("_mcp-results")
          .setValue(this.plugin.settings.injectFolder)
          .onChange(async (v) => {
            this.plugin.settings.injectFolder = v;
            await this.plugin.saveSettings();
          })
      );
  }

  // ── Avançado ──────────────────────────────────────────────────
  private renderAdvanced(containerEl: HTMLElement) {
    containerEl.createEl("h2", { text: "⚙️ Avançado" });

    new Setting(containerEl)
      .setName("Modo debug")
      .setDesc("Exibe logs detalhados no console do desenvolvedor.")
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.debugMode).onChange(async (v) => {
          this.plugin.settings.debugMode = v;
          await this.plugin.saveSettings();
        })
      );
  }
}

class AddServerModal extends Modal {
  editing?: ExternalServer;

  constructor(
    app: App,
    private plugin: Justica50Plugin,
    private onSuccess: () => void,
    editing?: ExternalServer
  ) {
    super(app);
    this.editing = editing;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.createEl("h2", {
      text: this.editing ? "Editar servidor MCP" : "Adicionar servidor MCP",
    });

    const draft: Partial<ExternalServer> = this.editing ? { ...this.editing } : { enabled: true };

    new Setting(contentEl).setName("Nome").addText((t) =>
      t.setPlaceholder("Ex: MCP ANA PJe").setValue(draft.name ?? "").onChange((v) => (draft.name = v))
    );

    new Setting(contentEl).setName("URL SSE").setDesc("Endpoint SSE do servidor.").addText((t) =>
      t
        .setPlaceholder("https://mcpana.tjma.jus.br/sse/TOKEN")
        .setValue(draft.url ?? "")
        .onChange((v) => (draft.url = v))
    );

    new Setting(contentEl)
      .setName("Token de autenticação")
      .setDesc("Bearer token, se necessário. Opcional.")
      .addText((t) =>
        t.setPlaceholder("Opcional").setValue(draft.authToken ?? "").onChange((v) => (draft.authToken = v))
      );

    new Setting(contentEl).setName("Descrição").addText((t) =>
      t.setValue(draft.description ?? "").onChange((v) => (draft.description = v))
    );

    new Setting(contentEl)
      .addButton((btn) =>
        btn
          .setButtonText(this.editing ? "Salvar" : "Adicionar")
          .setCta()
          .onClick(async () => {
            if (!draft.name || !draft.url) {
              new Notice("Nome e URL são obrigatórios.");
              return;
            }
            if (this.editing) {
              Object.assign(this.editing, draft);
            } else {
              draft.id = Date.now().toString();
              this.plugin.settings.externalServers.push(draft as ExternalServer);
            }
            await this.plugin.saveSettings();
            this.close();
            this.onSuccess();
          })
      )
      .addButton((btn) => btn.setButtonText("Cancelar").onClick(() => this.close()));
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
