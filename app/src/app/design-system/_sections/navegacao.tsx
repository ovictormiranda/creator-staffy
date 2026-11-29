import { Menu, NavSidebar, SearchField, SegmentedControl, TabBar } from "@/design-system";
import { Exemplo, Secao } from "./exemplo";

export function SecaoNavegacao() {
  return (
    <Secao titulo="Navegação">
      <Exemplo nome="NavSidebar">
        <div style={{ height: 320, display: "flex" }}>
          <NavSidebar
            brand={<b>Creator Staffy</b>}
            sections={[
              { items: [{ label: "Hoje", icon: "home", active: true }, { label: "Agenda", icon: "calendar" }, { label: "Revisão", icon: "video", badge: true }] },
              { title: "Referências", items: [{ label: "Produtos", icon: "bag" }, { label: "Insights", icon: "chart" }] },
            ]}
          />
        </div>
      </Exemplo>
      <Exemplo nome="TabBar">
        <TabBar items={[{ value: "hoje", label: "Hoje", icon: "home" }, { value: "agenda", label: "Agenda", icon: "calendar" }, { value: "revisao", label: "Revisão", icon: "video" }]} />
      </Exemplo>
      <Exemplo nome="SegmentedControl">
        <SegmentedControl label="Tamanho do corpo" options={["1–2 módulos", "2–3 módulos", "3–4 módulos"]} />
      </Exemplo>
      <Exemplo nome="SearchField">
        <SearchField placeholder="Buscar produto ou vídeo" shortcut="⌘K" />
      </Exemplo>
      <Exemplo nome="Menu">
        <Menu items={[{ label: "Duplicar", icon: "copy" }, { label: "Marcar como teste", icon: "edit" }, { label: "Mover para a lixeira", icon: "trash", note: "Pede confirmação" }]} />
      </Exemplo>
    </Secao>
  );
}
