import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ConfigProvider } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import AppHeader from './components/AppHeader';
import HomePage from './pages/HomePage';
import SchoolListPage from './pages/school/SchoolListPage';
import SchoolImportPage from './pages/school/SchoolImportPage';
import SchoolDashboardPage from './pages/school/SchoolDashboardPage';
import GaokaoListPage from './pages/gaokao/GaokaoListPage';
import GaokaoImportPage from './pages/gaokao/GaokaoImportPage';
import GaokaoDashboardPage from './pages/gaokao/GaokaoDashboardPage';
import GaokaoTrendPage from './pages/gaokao/GaokaoTrendPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      retry: 1,
    },
  },
});

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ConfigProvider locale={zhCN}>
        <BrowserRouter>
          <AppHeader />
          <main style={{ maxWidth: 1280, margin: '0 auto', padding: 24 }}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/school" element={<SchoolListPage />} />
              <Route path="/school/import" element={<SchoolImportPage />} />
              <Route path="/school/:id/dashboard" element={<SchoolDashboardPage />} />
              <Route path="/gaokao" element={<GaokaoListPage />} />
              <Route path="/gaokao/import" element={<GaokaoImportPage />} />
              <Route path="/gaokao/:id/dashboard" element={<GaokaoDashboardPage />} />
              <Route path="/gaokao/trend" element={<GaokaoTrendPage />} />
            </Routes>
          </main>
        </BrowserRouter>
      </ConfigProvider>
    </QueryClientProvider>
  );
}

export default App;
