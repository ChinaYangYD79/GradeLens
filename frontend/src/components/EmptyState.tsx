interface EmptyStateProps {
  icon?: string;
  description: string;
}

export default function EmptyState({ icon = '📭', description }: EmptyStateProps) {
  return (
    <div
      style={{
        textAlign: 'center',
        padding: '64px 24px',
        color: 'rgba(0, 0, 0, 0.45)',
      }}
    >
      <div style={{ fontSize: 48, marginBottom: 16 }}>{icon}</div>
      <div style={{ fontSize: 14 }}>{description}</div>
    </div>
  );
}
