import { useNavigate } from 'react-router-dom';
import { Tag } from 'antd';

export default function HomePage() {
  const navigate = useNavigate();

  return (
    <div
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: 0,
      }}
    >
      <h1 style={{
        fontSize: 24,
        fontWeight: 700,
        marginBottom: 32,
        color: 'var(--text)',
      }}>
        GradeLens 成绩透视
      </h1>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))',
          gap: 24,
          width: '100%',
          maxWidth: 900,
        }}
      >
        <div className="mode-card" onClick={() => navigate('/school')}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>📊</div>
          <div style={{ fontSize: 20, fontWeight: 700, marginBottom: 8 }}>
            校际考试成绩分析
          </div>
          <div style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 12 }}>
            月考·期中·期末·联考<br />
            均分对比·分数段·Z值进退步·偏科预警·教师统计
          </div>
          <Tag color="orange">过程监控</Tag>
        </div>

        <div className="mode-card" onClick={() => navigate('/gaokao')}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>🏫</div>
          <div style={{ fontSize: 20, fontWeight: 700, marginBottom: 8 }}>
            高考考试成绩分析
          </div>
          <div style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 12 }}>
            广东省高考·上线率统计<br />
            上线率·进出口对比·跨年度趋势
          </div>
          <Tag color="blue">结果评价</Tag>
        </div>
      </div>
    </div>
  );
}
