interface FilterBarProps {
  children: React.ReactNode;
}

export default function FilterBar({ children }: FilterBarProps) {
  return (
    <div
      style={{
        background: '#fff',
        borderRadius: 8,
        padding: '12px 16px',
        boxShadow: '0 1px 2px rgba(0, 0, 0, 0.06)',
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        flexWrap: 'wrap',
        marginBottom: 16,
      }}
    >
      {children}
    </div>
  );
}
