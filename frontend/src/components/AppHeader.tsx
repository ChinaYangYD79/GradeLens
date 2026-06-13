import { useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Layout, Breadcrumb } from 'antd';

const { Header } = Layout;

const routeLabels: Record<string, string> = {
  '/': '首页',
  '/school': '校际考试成绩分析',
  '/school/import': '校际考试成绩分析 / 导入新考试',
  '/school/:id/dashboard': '校际考试成绩分析 / 分析仪表盘',
  '/gaokao': '高考考试成绩分析',
  '/gaokao/import': '高考考试成绩分析 / 导入新一届',
  '/gaokao/:id/dashboard': '高考考试成绩分析 / 分析仪表盘',
  '/gaokao/trend': '高考考试成绩分析 / 跨年度趋势对比',
};

function resolveLabel(path: string): string {
  // Direct match
  if (routeLabels[path]) return routeLabels[path];

  // Try matching dynamic routes
  for (const [pattern, label] of Object.entries(routeLabels)) {
    const regex = pattern.replace(/:\w+/g, '[^/]+');
    if (new RegExp(`^${regex}$`).test(path)) {
      return label;
    }
  }

  return path;
}

export default function AppHeader() {
  const location = useLocation();
  const navigate = useNavigate();

  const breadcrumbItems = useMemo(() => {
    const segments = location.pathname.split('/').filter(Boolean);
    const items: { title: string }[] = [{ title: '首页' }];

    let accumulated = '';
    for (const segment of segments) {
      accumulated += `/${segment}`;
      const label = resolveLabel(accumulated);
      // Use the last segment's Chinese label, or the raw segment
      const title = accumulated === location.pathname
        ? label.split(' / ').pop()!
        : label.split(' / ').pop()!;
      items.push({ title });
    }

    return items;
  }, [location.pathname]);

  return (
    <Header
      style={{
        background: '#fff',
        borderBottom: '1px solid #f0f0f0',
        display: 'flex',
        alignItems: 'center',
        padding: '0 24px',
        height: 56,
        gap: 24,
      }}
    >
      <div
        onClick={() => navigate('/')}
        style={{
          fontSize: 18,
          fontWeight: 700,
          cursor: 'pointer',
          whiteSpace: 'nowrap',
          color: '#1677ff',
          userSelect: 'none',
        }}
      >
        🎓 GradeLens 成绩透视
      </div>
      <Breadcrumb
        items={breadcrumbItems}
        style={{ fontSize: 14 }}
      />
    </Header>
  );
}
