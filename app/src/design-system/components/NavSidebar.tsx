import { cn } from "@/lib/cn";
import { Icon, type IconName } from "./Icon";

export interface NavItem {
  label: string;
  icon?: IconName;
  active?: boolean;
  /** Ponto pequeno de "novidade". */
  badge?: boolean;
  onClick?: () => void;
}

export interface NavSidebarProps {
  /** Nome do produto ou logo no topo. */
  brand?: React.ReactNode;
  sections: Array<{ title?: string; items: NavItem[] }>;
  /** Fixo no rodapé, ex.: um Card. */
  footer?: React.ReactNode;
  /** "auto": completo a partir de 1200 px, trilho de ícones de 80 px de 720 a 1199 px, escondido abaixo de 720 px. */
  collapse?: "auto";
  label?: string;
  className?: string;
}

export function NavSidebar({ brand, sections, footer, collapse, label, className }: NavSidebarProps) {
  return (
    <nav className={cn("cs-nav", collapse === "auto" && "cs-nav-auto", className)} aria-label={label || "Principal"}>
      {brand ? <div className="cs-nav-brand">{brand}</div> : null}
      {(sections || []).map((secao, i) => (
        <div key={i} className="cs-nav-section">
          {secao.title ? <div className="cs-nav-title">{secao.title}</div> : null}
          {secao.items.map((item) => (
            <button
              key={item.label}
              type="button"
              className="cs-nav-item"
              title={item.label}
              aria-current={item.active ? "page" : undefined}
              onClick={item.onClick}
            >
              {item.icon ? <Icon name={item.icon} /> : null}
              <span className="cs-nav-label">{item.label}</span>
              {item.badge ? <span className="cs-nav-dot" aria-label="new" /> : null}
            </button>
          ))}
        </div>
      ))}
      {footer ? <div className="cs-nav-foot">{footer}</div> : null}
    </nav>
  );
}
