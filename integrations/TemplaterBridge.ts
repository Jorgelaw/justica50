/**
 * TemplaterBridge.ts
 *
 * Integração com o plugin Templater (SilentVoid13), via API pública.
 * NÃO embute nem redistribui código do Templater — apenas o detecta e usa.
 * O Templater continua sendo instalado separadamente pelo usuário.
 *
 * Templater é licenciado sob AGPL-3.0; por não incorporarmos o código dele,
 * o Justiça 5.0 permanece sob a licença MIT.
 *
 * Estratégia de robustez entre versões:
 *  1) tenta a API pública (plugin.templater.*), quando presente;
 *  2) cai para a execução dos próprios comandos do Templater (ids estáveis).
 */

import { Notice, TFile } from "obsidian";
import type Justica50Plugin from "../src/main";
import {
  getPluginInstance,
  isPluginEnabled,
  executeFirstAvailableCommand,
} from "./PluginDetector";

const TEMPLATER_ID = "templater-obsidian";

export class TemplaterBridge {
  constructor(private plugin: Justica50Plugin) {}

  private get app() {
    return this.plugin.app;
  }

  /** Templater está instalado e habilitado? */
  isAvailable(): boolean {
    return this.plugin.settings.templaterIntegration && isPluginEnabled(this.app, TEMPLATER_ID);
  }

  /** Instância do plugin Templater (ou null). */
  private instance(): any | null {
    return getPluginInstance(this.app, TEMPLATER_ID);
  }

  /** Objeto de API do Templater (`plugin.templater`), quando exposto. */
  private api(): any | null {
    return this.instance()?.templater ?? null;
  }

  private notInstalledNotice() {
    new Notice(
      "Templater não está instalado/ativo. Instale-o (via BRAT ou loja da comunidade) para usar os modelos.",
      6000
    );
  }

  /** Lista os arquivos de modelo da pasta configurada no Templater. */
  listTemplateFiles(): TFile[] {
    const inst = this.instance();
    const folder: string | undefined =
      inst?.settings?.templates_folder ?? inst?.settings?.template_folder;
    if (!folder) return [];
    const prefix = folder.endsWith("/") ? folder : folder + "/";
    return this.app.vault
      .getFiles()
      .filter((f) => f.path === folder || f.path.startsWith(prefix))
      .filter((f) => f.extension === "md");
  }

  /**
   * Insere um modelo na nota ativa.
   * Abre o seletor nativo do Templater (comando estável).
   */
  insertTemplateInteractive() {
    if (!this.isAvailable()) return this.notInstalledNotice();
    const ok = executeFirstAvailableCommand(this.app, [
      "templater-obsidian:insert-templater",
      "templater-obsidian:open-insert-template-modal",
    ]);
    if (!ok) {
      new Notice("Não foi possível acionar o seletor de modelos do Templater.", 6000);
    }
  }

  /**
   * Cria uma nova nota a partir de um modelo.
   * Abre o fluxo nativo do Templater (comando estável).
   */
  createFromTemplateInteractive() {
    if (!this.isAvailable()) return this.notInstalledNotice();
    const ok = executeFirstAvailableCommand(this.app, [
      "templater-obsidian:create-new-note-from-template",
    ]);
    if (!ok) {
      new Notice("Não foi possível acionar a criação de nota por modelo do Templater.", 6000);
    }
  }

  /**
   * Cria uma nova nota a partir de um modelo, de forma programática.
   * Usado por outras partes da suíte (ex.: automações jurídicas).
   * Retorna o TFile criado, ou null se indisponível.
   */
  async createFromTemplate(
    template: TFile | string,
    folder?: string,
    filename?: string,
    openNewNote = true
  ): Promise<TFile | null> {
    const api = this.api();
    if (!api || typeof api.create_new_note_from_template !== "function") {
      this.notInstalledNotice();
      return null;
    }
    try {
      const file = await api.create_new_note_from_template(
        template,
        folder,
        filename,
        openNewNote
      );
      return (file as TFile) ?? null;
    } catch (e) {
      this.plugin.log("Templater create_new_note_from_template falhou", e);
      new Notice("Falha ao criar nota pelo Templater. Veja o console (modo debug).", 6000);
      return null;
    }
  }
}
