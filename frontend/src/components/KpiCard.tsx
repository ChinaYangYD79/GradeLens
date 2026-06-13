import { Card } from 'antd';

interface KpiCardProps {
  label: string;
  value: string | number;
  unit?: string;
}

export default function KpiCard({ label, value, unit }: KpiCardProps) {
  return (
    <Card
      style={{ textAlign: 'center' }}
      styles={{ body: { padding: 24 } }}
    >
      <div style={{ fontSize: 13, color: 'rgba(0, 0, 0, 0.45)', marginBottom: 8 }}>
        {label}
      </div>
      <div style={{ fontSize: 32, fontWeight: 700, color: 'rgba(0, 0, 0, 0.88)', lineHeight: 1.2 }}>
        {value}
        {unit && (
          <span style={{ fontSize: 16, fontWeight: 400, marginLeft: 4, color: 'rgba(0, 0, 0, 0.65)' }}>
            {unit}
          </span>
        )}
      </div>
    </Card>
  );
}
