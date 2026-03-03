import { useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";

import { api } from "./api/client";
import { AppShell } from "./components/AppShell";
import { AuthPage } from "./pages/AuthPage";
import { CustomersPage } from "./pages/CustomersPage";
import { DashboardPage } from "./pages/DashboardPage";
import { DocumentsPage } from "./pages/DocumentsPage";
import { StatisticsPage } from "./pages/StatisticsPage";
import { TripsPage } from "./pages/TripsPage";

const TOKEN_KEY = "buchhaltung.token";

export default function App() {
  const [token, setToken] = useState<string | undefined>(() => localStorage.getItem(TOKEN_KEY) ?? undefined);

  useEffect(() => {
    api.setToken(token);
  }, [token]);

  function onAuthenticated(nextToken: string) {
    localStorage.setItem(TOKEN_KEY, nextToken);
    setToken(nextToken);
  }

  function onLogout() {
    localStorage.removeItem(TOKEN_KEY);
    setToken(undefined);
    void api.logout();
  }

  if (!token) {
    return <AuthPage onAuthenticated={onAuthenticated} />;
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell onLogout={onLogout} />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/fahrten" element={<TripsPage />} />
          <Route path="/dokumente" element={<DocumentsPage />} />
          <Route path="/statistik" element={<StatisticsPage />} />
          <Route path="/stammdaten/kunden" element={<CustomersPage />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
