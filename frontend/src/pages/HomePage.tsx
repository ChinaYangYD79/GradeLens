import { useNavigate } from 'react-router-dom';
import { Card, Tag } from 'antd';

export default function HomePage() {
  const navigate = useNavigate();

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 24 }}>
        GradeLens 成绩透视
      </h1>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))',
          gap: 24,
        }}
      >
        <Card
          hoverable
          onClick={() => navigate('/school')}
          style={{ borderRadius: 12 }}
          styles={{ body: { padding: 32 } }}
        >
          <div style={{ fontSize: 48, marginBottom: 16 }}>📊</div>
          <div style={{ fontSize: 20, fontWeight: 700, marginBottom: 8 }}>
            校际考试成绩分析
          </div>
          <div style={{ fontSize: 14, color: 'rgba(0, 0, 0, 0.45)', marginBottom: 12 }}>
            月考·期中·期末·联考<br />
            均分对比·分数段·Z值进退步·偏科预警·教师统计
          </div>
          <Tag color="orange">过程监控</Tag>
        </Card>

        <Card
          hoverable
          onClick={() => navigate('/gaokao')}
          style={{ borderRadius: 12 }}
          styles={{ body: { padding: 32 } }}
        >
          <div style={{ fontSize: 48, marginBottom: 16 }}>🏫</div>
          <div style={{ fontSize: 20, fontWeight: 700, marginBottom: 8 }}>
            高考考试成绩分析
          </div>
          <div style={{ fontSize: 14, color: 'rgba(0, 0, 0, 0.45)', marginBottom: 12 }}>
            广东省高考·上线率统计<br />
            上线率·进出口对比·跨年度趋势
          </div>
          <Tag color="blue">结果评价</Tag>
        </Card>
      </div>
    </div>
  );
}
