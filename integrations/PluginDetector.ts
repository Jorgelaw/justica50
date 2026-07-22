/**
 * PluginDetector.ts
 *
 * Utilitários para detectar e conversar com OUTROS plugins da comunidade
 * (Templater, Smart Connections) usando apenas as APIs públicas expostas
 * pelo Obsidian em tempo de execução. Nenhum código de terceiros é embutido.
 */

import { App } from "obsidian";

/** Acesso tipado-frouxo ao registro interno de plugins do Obsidian. */
interface AppWithPlugins extends App {
  plugins?: {
    enabledPlugins?: Set<string>;
    plugins?: Record<string, any>;
    getPlugin?: (id: string) => any;
  };
  commands?: {
    commands?: Record<string, unknown>;
    executeCommandById?: (id: string) => boolean;
  };
}

/** Retorna a instância de um plugin instalado E habilitado, ou null. */
export function getPluginInstance(app: App, id: string): any | null {
  const a = app as AppWithPlugins;
  const enabled = a.plugins?.enabledPlugins;
  if (enabled && !enabled.has(id)) return null;
  return a.plugins?.plugins?.[id] ?? null;
}

/** Verdadeiro se o plugin estiver instalado e habilitado. */
export function isPluginEnabled(app: App, id: string): boolean {
  return getPluginInstance(app, id) != null;
}

/**
 * Executa o primeiro comando disponível de uma lista de candidatos.
 * Serve como caminho robusto de integração: comandos raramente mudam de id,
 * então delegar ao próprio plugin funciona entre versões.
 */
export function executeFirstAvailableCommand(app: App, candidateIds: string[]): boolean {
  const a = app as AppWithPlugins;
  const registry = a.commands?.commands ?? {};
  for (const id of candidateIds) {
    if (registry[id]) {
      a.commands?.executeCommandById?.(id);
      return true;
    }
  }
  return false;
}
