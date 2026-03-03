import { NavLink, Outlet } from "react-router-dom";

const navItems = [
  { path: "/dashboard", label: "Übersicht" },
  { path: "/fahrten", label: "Fahrten" },
  { path: "/dokumente", label: "Dokumente" },
  { path: "/statistik", label: "Statistik" },
  { path: "/stammdaten/kunden", label: "Kunden" }
];

export function AppShell({ onLogout }: { onLogout: () => void }) {
  return (
    <div className="shell">
      <header className="topbar">
        <div>
          <h1>Buchhaltung für Selbstständige</h1>
          <p>Monatliche Buchhaltung, OCR und Steuerberater-Export</p>
        </div>
        <button type="button" className="secondary" onClick={onLogout}>
          Abmelden
        </button>
      </header>
      <nav className="tabs">
        {navItems.map((item) => (
          <NavLink key={item.path} to={item.path} className={({ isActive }) => (isActive ? "tab active" : "tab")}>
            {item.label}
          </NavLink>
        ))}
      </nav>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
