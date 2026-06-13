import type { ThemeConfig } from 'antd';

const theme: ThemeConfig = {
  token: {
    colorPrimary: '#1e3a5f',
    colorSuccess: '#059669',
    colorWarning: '#d97706',
    colorError: '#dc2626',
    colorInfo: '#1e3a5f',
    colorBgContainer: '#ffffff',
    colorBgLayout: '#f8f9fb',
    colorText: '#1e293b',
    colorTextSecondary: '#64748b',
    colorBorder: '#e2e8f0',
    colorBorderSecondary: '#f1f5f9',
    borderRadius: 6,
    fontSize: 14,
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif",
    lineHeight: 1.5,
    controlHeight: 32,
    paddingContentHorizontal: 16,
    paddingContentVertical: 12,
  },
  components: {
    Table: {
      cellPaddingBlock: 8,
      cellPaddingInline: 12,
      headerBg: '#f8fafc',
      headerColor: '#475569',
      headerSplitColor: 'transparent',
      rowHoverBg: '#f1f5f9',
      fontSize: 13,
    },
    Card: {
      paddingLG: 20,
      padding: 16,
    },
    Tabs: {
      horizontalMargin: '0',
      horizontalItemPadding: '12px 16px',
    },
    Button: {
      controlHeight: 32,
      paddingContentHorizontal: 16,
    },
    Tag: {
      defaultBg: '#f1f5f9',
    },
    Progress: {
      defaultColor: '#1e3a5f',
    },
  },
};

export default theme;
