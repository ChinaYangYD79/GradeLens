interface KpiCardProps {
  label: string;
  value: string | number;
  unit?: string;
}

export default function KpiCard({ label, value, unit }: KpiCardProps) {
  return (
    <div className="stat-card">
      <div className="stat-label">{label}</div>
      <div className="stat-value">
        {value}
        {unit && <span className="stat-unit">{unit}</span>}
      </div>
    </div>
  );
}
