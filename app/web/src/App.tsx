import { QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, HashRouter, Route, Routes } from "react-router";
import { queryClient } from "./query-client";
import { lazy } from "react";
import { it } from "date-fns/locale";
import { setDefaultOptions } from "date-fns";
import Layout from "./components/Layout";
import Logout from "./pages/Logout";

const Router =
  window.location.protocol === "file:" ? HashRouter : BrowserRouter;

const Dashboard = lazy(() => import("./pages/Dashboard"));
const ReportDetail = lazy(() => import("./pages/ReportDetail"));
const VisitRecording = lazy(() => import("./pages/VisitRecording"));
const Settings = lazy(() => import("./pages/Settings"));
const NotFound = lazy(() => import("./pages/NotFound"));

setDefaultOptions({ locale: it });

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <Router>
        <Layout>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/reports/:reportId" element={<ReportDetail />} />
            <Route path="/visits/:visitId" element={<VisitRecording />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/logout" element={<Logout />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Layout>
      </Router>
    </QueryClientProvider>
  );
}

export default App;
