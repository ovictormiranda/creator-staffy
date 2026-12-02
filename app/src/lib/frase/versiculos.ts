// Versículos da Bíblia Portuguesa Mundial (BPM, ebible.org/porbrbsl), declarada em domínio público pela eBible.org.
// Extraídos em 02/12/2026 das páginas de cada capítulo, sem notas de rodapé. O texto nunca vem da IA.
import lista from "./lista-versiculos.json";

export const FONTE_VERSICULOS = "Bíblia Portuguesa Mundial (domínio público)";
export const VERSICULOS: readonly { ref: string; texto: string }[] = lista;
