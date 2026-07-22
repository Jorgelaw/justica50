/**
 * SmartConnectionsBridge.ts
 *
 * Integração com o plugin Smart Connections (Brian Petro / Jobsi, Inc.),
 * via API pública apenas. NÃO embute nem redistribui código do Smart
 * Connections — o código dele é licenciado sob uma licença proprietária
 * própria ("Smart Plugins License Agreement") que não permite incorporá-lo
 * como componente de outro produto. Por isso, aqui só o detectamos e
 * chamamos suas APIs/comandos públicos em tempo de execução. O Smart
 * Connections continua sendo instalado separadamente pelo usuário.
 *
 * Estratégia de robustez entre versões:
 *  1) tenta a API pública de busca semântica, quando exposta;
 *  2) cai para a execução dos comandos do próprio Smart Connections.
 */

import { Notice } from "obsidian";
import type Justica50Plugin from "../src/main";
import {
  getPluginInstance,
  isPluginEnabled,
  executeFirstAvailableCommand,
} from "./PluginDetector";

const SC_ID = "smart-connections";

export interface RelatedNote {
  path: string;
  score?: number;
}

export class SmartConnectionsBridge {
  constructor(private plugin: Justica50Plugin) {}

  private get app() {
    return this.plugin.app;
  }

  /** Smart Connections está instalado e habilitado? */
  isAvailable(): boolean {
    return (
      this.plugin.settings.smartConnectionsIntegration && isPluginEnabled(this.app, SC_ID)
    );
  }

  private instance(): any | null {
    return getPluginInstance(this.app, SC_ID);
  }

  private notInstalledNotice() {
    new Notice(
      "Smart Connections não está instalado/ativo. Instale-o (via BRAT ou loja da comunidade) para ver notas relacionadas.",
      6000
    );
  }

  /** Abre a visão de notas relacionadas do Smart Connections (comando estável). */
  openRelated() {
    if (!this.isAvailable()) return this.notInstalledNotice();
    const ok = executeFirstAvailableCommand(this.app, [
      "smart-connections:open-smart-connections-view",
      "smart-connections:open-view",
      "smart-connections:open",
      "smart-connections:make-connections",
    ]);
    if (!ok) {
      new Notice(
        "Não foi possível abrir a visão do Smart Connections. Abra-a pela barra lateral.",
        6000
      );
    }
  }

  /**
   * Busca semântica programática (melhor esforço).
   * Tenta múltiplos pontos de entrada conhecidos entre versões do SC.
   * Retorna [] se nenhuma API estiver disponível.
   */
  async findRelated(query: string, limit = 10): Promise<RelatedNote[]> {
    const inst = this.instance();
    if (!inst) {
      this.notInstalledNotice();
      return [];
    }
    // 1) API pública clássica: plugin.api.search(query)
    try {
      if (inst.api && typeof inst.api.search === "function") {
        const raw = await inst.api.search(query);
        return this.normalize(raw, limit);
      }
    } catch (e) {
      this.plugin.log("SC inst.api.search falhou", e);
    }
    // 2) window.SmartSearch.search (versões antigas)
    try {
      const smartSearch = (window as any).SmartSearch;
      if (smartSearch && typeof smartSearch.search === "function") {
        const raw = await smartSearch.search(query);
        return this.normalize(raw, limit);
      }
    } catch (e) {
      this.plugin.log("window.SmartSearch.search falhou", e);
    }
    // 3) env.smart_sources.lookup (SC 3.x)
    try {
      const lookup = inst.env?.smart_sources?.lookup;
      if (typeof lookup === "function") {
        const raw = await lookup.call(inst.env.smart_sources, {
          hypotheticals: [query],
        });
        return this.normalize(raw, limit);
      }
    } catch (e) {
      this.plugin.log("SC env.smart_sources.lookup falhou", e);
    }
    return [];
  }

  private normalize(raw: any, limit: number): RelatedNote[] {
    if (!Array.isArray(raw)) return [];
    return raw
      .map((r: any): RelatedNote => {
        const path =
          r?.path ??
          r?.item?.path ??
          r?.key ??
          (typeof r?.item?.get_key === "function" ? r.item.get_key() : undefined) ??
          "";
        const score = r?.score ?? r?.sim ?? r?.similarity;
        return { path: String(path), score };
      })
      .filter((r) => r.path)
      .slice(0, limit);
  }
}
