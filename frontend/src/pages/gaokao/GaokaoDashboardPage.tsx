import { useState, useCallback } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Tabs,
  Table,
  Button,
  Radio,
  Alert,
  Progress,
  Tag,
  Select,
  Spin,
  Typography,
  Space,
  Divider,
  message,
} from 'antd';
import {
  ArrowUpOutlined,
  ArrowDownOutlined,
  DownloadOutlined,
  EditOutlined,
} from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import api from '../../api/client';
import {
  fetchGaokaoExamDetail,
  fetchGaokaoPassRatesClass,
  fetchGaokaoPassRatesCombo,
  fetchGaokaoPassRatesCategory,
  fetchGaokaoInOut,
  fetchGaokaoTeacherStats,
} from '../../api/gaokao';
import type {
  GaokaoClassPassRate,
  GaokaoComboPassRate,
  GaokaoCategoryPassRate,
  InOutEntry,
  GaokaoTeacherStat,
  GaokaoDashboardFilters,
  GaokaoPassRateLine,
} from '../../types';
import FilterBar from '../../components/FilterBar';
import EmptyState from '../../components/EmptyState';

const { Text, Title } = Typography;

// ─── Constants ──────────────────────────────────────────────────────────────

const TRACK_OPTIONS = [
  { label: '全部', value: '全部' },
  { label: '物理类', value: '物理类' },
  { label: '历史类', value: '历史类' },
];

const LANG_OPTIONS = [
  { label: '英语', value: '英语' },
  { label: '日语', value: '日语' },
];

const GAOKAO_SUBJECT_OPTIONS = [
  '语文', '数学', '外语', '物理', '化学', '生物', '政治', '历史', '地理',
];

// ─── Shared filter helpers ─────────────────────────────────────────────────

function useFilterParams(filters: GaokaoDashboardFilters) {
  return {
    track: filters.track,
    lang: filters.lang,
  };
}

// ─── Render helpers ─────────────────────────────────────────────────────────

function renderPassRateProgress(
  line: GaokaoPassRateLine | undefined,
  label: string,
  color: string,
): React.ReactNode {
  if (!line) return '-';
  return (
    <Space direction="vertical" size={0} style={{ width: '100%' }}>
      <Text>{label}：{line.count} 人</Text>
      <Progress percent={Math.round(line.rate * 100)} size="small" strokeColor={color} />
    </Space>
  );
}

function renderRatePercent(line: GaokaoPassRateLine | undefined): React.ReactNode {
  if (!line) return '-';
  return <Text>{(line.rate * 100).toFixed(1)}%</Text>;
}

// ─── Tab 1: 各班上线率 ──────────────────────────────────────────────────────

function ClassPassRateTab({ examId, filters }: { examId: number; filters: GaokaoDashboardFilters }) {
  const params = useFilterParams(filters);
  const [exporting, setExporting] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['gaokao-pass-rates-class', examId, params],
    queryFn: () => fetchGaokaoPassRatesClass(examId, params),
  });

  if (isLoading) {
    return (
      <div style={{ textAlign: 'center', padding: 48 }}>
        <Spin size="large" />
      </div>
    );
  }

  if (isError) {
    return (
      <div style={{ textAlign: 'center', padding: 48 }}>
        <Text type="danger">数据加载失败</Text>
        <br />
        <Button onClick={() => refetch()} style={{ marginTop: 12 }}>重试</Button>
      </div>
    );
  }

  if (!data || data.length === 0) {
    return <EmptyState description="暂无各班上线率数据" />;
  }

  const columns: ColumnsType<GaokaoClassPassRate> = [
    {
      title: '班级',
      dataIndex: 'class_no',
      key: 'class_no',
      width: 80,
      align: 'center',
      render: (val: number) => <Text strong>{val} 班</Text>,
    },
    { title: '人数', dataIndex: 'count', key: 'count', width: 60, align: 'center' },
    {
      title: '特控上线',
      key: 'tekong_show',
      width: 150,
      align: 'center',
      render: (_: unknown, r: GaokaoClassPassRate) =>
        renderPassRateProgress(r.tekong, '特控上线', '#1e3a5f'),
    },
    {
      title: '特控率',
      key: 'tekong_rate',
      width: 70,
      align: 'center',
      render: (_: unknown, r: GaokaoClassPassRate) => renderRatePercent(r.tekong),
    },
    {
      title: '本科上线',
      key: 'benke_show',
      width: 150,
      align: 'center',
      render: (_: unknown, r: GaokaoClassPassRate) =>
        renderPassRateProgress(r.benke, '本科上线', '#059669'),
    },
    {
      title: '本科率',
      key: 'benke_rate',
      width: 70,
      align: 'center',
      render: (_: unknown, r: GaokaoClassPassRate) => renderRatePercent(r.benke),
    },
    {
      title: '专科上线',
      key: 'zhuanke_show',
      width: 150,
      align: 'center',
      render: (_: unknown, r: GaokaoClassPassRate) =>
        renderPassRateProgress(r.zhuanke, '专科上线', '#d97706'),
    },
    {
      title: '专科率',
      key: 'zhuanke_rate',
      width: 70,
      align: 'center',
      render: (_: unknown, r: GaokaoClassPassRate) => renderRatePercent(r.zhuanke),
    },
  ];

  const totalCount = data.reduce((sum, r) => sum + r.count, 0);
  const totalTekong = data.reduce((sum, r) => sum + (r.tekong?.count ?? 0), 0);
  const totalBenke = data.reduce((sum, r) => sum + (r.benke?.count ?? 0), 0);
  const totalZhuanke = data.reduce((sum, r) => sum + (r.zhuanke?.count ?? 0), 0);

  return (
    <div className="dashboard-content">
      <div style={{ marginBottom: 12, textAlign: 'right', flexShrink: 0 }}>
        <Button
          icon={<DownloadOutlined />}
          loading={exporting}
          onClick={async () => {
            setExporting(true);
            try {
              const response = await api.get(`/gaokao/exams/${examId}/export`, { params: { ...params, table: 'class-pass-rates' }, responseType: 'blob' });
              const url = window.URL.createObjectURL(new Blob([response.data]));
              const link = document.createElement('a');
              link.href = url;
              link.setAttribute('download', '各班上线率.xlsx');
              document.body.appendChild(link);
              link.click();
              link.remove();
              window.URL.revokeObjectURL(url);
              message.success('导出成功');
            } catch {
              message.error('导出失败，请重试');
            } finally {
              setExporting(false);
            }
          }}
        >
          导出此表
        </Button>
      </div>
      <Table
        columns={columns}
        dataSource={data.map((r) => ({ ...r, key: r.class_no }))}
        pagination={false}
        size="small"
        bordered
        scroll={{ y: 'calc(100vh - 340px)' }}
        summary={() => (
          <Table.Summary.Row>
            <Table.Summary.Cell index={0} align="center">
              <Text strong>合计</Text>
            </Table.Summary.Cell>
            <Table.Summary.Cell index={1} align="center">
              <Text strong>{totalCount}</Text>
            </Table.Summary.Cell>
            <Table.Summary.Cell index={2} align="center">
              <Text strong>{totalTekong}</Text>
            </Table.Summary.Cell>
            <Table.Summary.Cell index={3} align="center">
              <Text strong>{totalCount > 0 ? ((totalTekong / totalCount) * 100).toFixed(1) : 0}%</Text>
            </Table.Summary.Cell>
            <Table.Summary.Cell index={4} align="center">
              <Text strong>{totalBenke}</Text>
            </Table.Summary.Cell>
            <Table.Summary.Cell index={5} align="center">
              <Text strong>{totalCount > 0 ? ((totalBenke / totalCount) * 100).toFixed(1) : 0}%</Text>
            </Table.Summary.Cell>
            <Table.Summary.Cell index={6} align="center">
              <Text strong>{totalZhuanke}</Text>
            </Table.Summary.Cell>
            <Table.Summary.Cell index={7} align="center">
              <Text strong>{totalCount > 0 ? ((totalZhuanke / totalCount) * 100).toFixed(1) : 0}%</Text>
            </Table.Summary.Cell>
          </Table.Summary.Row>
        )}
      />
    </div>
  );
}

// ─── Tab 2: 选科组合上线率 ──────────────────────────────────────────────────

function ComboPassRateTab({ examId, filters }: { examId: number; filters: GaokaoDashboardFilters }) {
  const params = useFilterParams(filters);
  const [exporting, setExporting] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['gaokao-pass-rates-combo', examId, params],
    queryFn: () => fetchGaokaoPassRatesCombo(examId, params),
  });

  if (isLoading) {
    return (
      <div style={{ textAlign: 'center', padding: 48 }}>
        <Spin size="large" />
      </div>
    );
  }

  if (isError) {
    return (
      <div style={{ textAlign: 'center', padding: 48 }}>
        <Text type="danger">数据加载失败</Text>
        <br />
        <Button onClick={() => refetch()} style={{ marginTop: 12 }}>重试</Button>
      </div>
    );
  }

  if (!data || data.length === 0) {
    return <EmptyState description="暂无选科组合上线率数据" />;
  }

  const columns: ColumnsType<GaokaoComboPassRate> = [
    {
      title: '选科组合',
      dataIndex: 'combo',
      key: 'combo',
      width: 120,
      render: (val: string) => <Text strong>{val}</Text>,
    },
    { title: '人数', dataIndex: 'count', key: 'count', width: 60, align: 'center' },
    {
      title: '特控上线',
      key: 'tekong_show',
      width: 150,
      align: 'center',
      render: (_: unknown, r: GaokaoComboPassRate) =>
        renderPassRateProgress(r.tekong, '特控上线', '#1e3a5f'),
    },
    {
      title: '特控率',
      key: 'tekong_rate',
      width: 70,
      align: 'center',
      render: (_: unknown, r: GaokaoComboPassRate) => renderRatePercent(r.tekong),
    },
    {
      title: '本科上线',
      key: 'benke_show',
      width: 150,
      align: 'center',
      render: (_: unknown, r: GaokaoComboPassRate) =>
        renderPassRateProgress(r.benke, '本科上线', '#059669'),
    },
    {
      title: '本科率',
      key: 'benke_rate',
      width: 70,
      align: 'center',
      render: (_: unknown, r: GaokaoComboPassRate) => renderRatePercent(r.benke),
    },
  ];

  return (
    <div className="dashboard-content">
      <div style={{ marginBottom: 12, textAlign: 'right', flexShrink: 0 }}>
        <Button
          icon={<DownloadOutlined />}
          loading={exporting}
          onClick={async () => {
            setExporting(true);
            try {
              const response = await api.get(`/gaokao/exams/${examId}/export`, { params: { ...params, table: 'combo-pass-rates' }, responseType: 'blob' });
              const url = window.URL.createObjectURL(new Blob([response.data]));
              const link = document.createElement('a');
              link.href = url;
              link.setAttribute('download', '选科组合上线率.xlsx');
              document.body.appendChild(link);
              link.click();
              link.remove();
              window.URL.revokeObjectURL(url);
              message.success('导出成功');
            } catch {
              message.error('导出失败，请重试');
            } finally {
              setExporting(false);
            }
          }}
        >
          导出此表
        </Button>
      </div>
      <Table
        columns={columns}
        dataSource={data.map((r) => ({ ...r, key: r.combo }))}
        pagination={false}
        size="small"
        bordered
        scroll={{ y: 'calc(100vh - 340px)' }}
      />
    </div>
  );
}

// ─── Tab 3: 考生类别上线率 ──────────────────────────────────────────────────

function CategoryPassRateTab({ examId, filters }: { examId: number; filters: GaokaoDashboardFilters }) {
  const params = useFilterParams(filters);
  const [exporting, setExporting] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['gaokao-pass-rates-category', examId, params],
    queryFn: () => fetchGaokaoPassRatesCategory(examId, params),
  });

  if (isLoading) {
    return (
      <div style={{ textAlign: 'center', padding: 48 }}>
        <Spin size="large" />
      </div>
    );
  }

  if (isError) {
    return (
      <div style={{ textAlign: 'center', padding: 48 }}>
        <Text type="danger">数据加载失败</Text>
        <br />
        <Button onClick={() => refetch()} style={{ marginTop: 12 }}>重试</Button>
      </div>
    );
  }

  if (!data || data.length === 0) {
    return <EmptyState description="暂无考生类别上线率数据" />;
  }

  const normalCategories = data.filter((r) => r.category_type === '普通类');
  const artCategories = data.filter((r) => r.category_type === '术科类');

  const columns: ColumnsType<GaokaoCategoryPassRate> = [
    {
      title: '考生类别',
      dataIndex: 'category',
      key: 'category',
      width: 120,
      render: (val: string) => <Text strong>{val}</Text>,
    },
    { title: '人数', dataIndex: 'count', key: 'count', width: 60, align: 'center' },
    {
      title: '特控上线',
      key: 'tekong_show',
      width: 150,
      align: 'center',
      render: (_: unknown, r: GaokaoCategoryPassRate) => {
        if (r.category_type === '术科类') return <Text type="secondary">/</Text>;
        return renderPassRateProgress(r.tekong, '特控上线', '#1e3a5f');
      },
    },
    {
      title: '特控率',
      key: 'tekong_rate',
      width: 70,
      align: 'center',
      render: (_: unknown, r: GaokaoCategoryPassRate) => {
        if (r.category_type === '术科类') return <Text type="secondary">/</Text>;
        return renderRatePercent(r.tekong);
      },
    },
    {
      title: '本科上线',
      key: 'benke_show',
      width: 150,
      align: 'center',
      render: (_: unknown, r: GaokaoCategoryPassRate) =>
        renderPassRateProgress(r.benke, '本科上线', '#059669'),
    },
    {
      title: '本科率',
      key: 'benke_rate',
      width: 70,
      align: 'center',
      render: (_: unknown, r: GaokaoCategoryPassRate) => renderRatePercent(r.benke),
    },
    {
      title: '专科上线',
      key: 'zhuanke_show',
      width: 150,
      align: 'center',
      render: (_: unknown, r: GaokaoCategoryPassRate) =>
        renderPassRateProgress(r.zhuanke, '专科上线', '#d97706'),
    },
    {
      title: '专科率',
      key: 'zhuanke_rate',
      width: 70,
      align: 'center',
      render: (_: unknown, r: GaokaoCategoryPassRate) => renderRatePercent(r.zhuanke),
    },
  ];

  return (
    <div className="dashboard-content" style={{ overflowY: 'auto', paddingRight: 4 }}>
      <div style={{ marginBottom: 12, textAlign: 'right', flexShrink: 0 }}>
        <Button
          icon={<DownloadOutlined />}
          loading={exporting}
          onClick={async () => {
            setExporting(true);
            try {
              const response = await api.get(`/gaokao/exams/${examId}/export`, { params: { ...params, table: 'category-pass-rates' }, responseType: 'blob' });
              const url = window.URL.createObjectURL(new Blob([response.data]));
              const link = document.createElement('a');
              link.href = url;
              link.setAttribute('download', '考生类别上线率.xlsx');
              document.body.appendChild(link);
              link.click();
              link.remove();
              window.URL.revokeObjectURL(url);
              message.success('导出成功');
            } catch {
              message.error('导出失败，请重试');
            } finally {
              setExporting(false);
            }
          }}
        >
          导出此表
        </Button>
      </div>

      {normalCategories.length > 0 && (
        <div style={{ marginBottom: 24 }}>
          <Title level={5} style={{ marginBottom: 8 }}>{'普通类'}</Title>
          <Table
            columns={columns}
            dataSource={normalCategories.map((r) => ({ ...r, key: r.category }))}
            pagination={false}
            size="small"
            bordered
          />
        </div>
      )}

      {artCategories.length > 0 && (
        <div>
          <Title level={5} style={{ marginBottom: 8 }}>{'术科类'}</Title>
          <Table
            columns={columns}
            dataSource={artCategories.map((r) => ({ ...r, key: r.category }))}
            pagination={false}
            size="small"
            bordered
          />
        </div>
      )}
    </div>
  );
}

// ─── Tab 4: 进出口对比 ──────────────────────────────────────────────────────

function InOutTab({ examId, filters }: { examId: number; filters: GaokaoDashboardFilters }) {
  const params = useFilterParams(filters);
  const [trackMode, setTrackMode] = useState<string>('split');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['gaokao-in-out', examId, { ...params, track_mode: trackMode }],
    queryFn: () => fetchGaokaoInOut(examId, { ...params, track_mode: trackMode }),
  });

  if (isLoading) {
    return (
      <div style={{ textAlign: 'center', padding: 48 }}>
        <Spin size="large" />
      </div>
    );
  }

  if (isError) {
    return (
      <div style={{ textAlign: 'center', padding: 48 }}>
        <Text type="danger">数据加载失败</Text>
        <br />
        <Button onClick={() => refetch()} style={{ marginTop: 12 }}>重试</Button>
      </div>
    );
  }

  const inOutColumns: ColumnsType<InOutEntry> = [
    {
      title: '班级',
      dataIndex: 'class_no',
      key: 'class_no',
      width: 80,
      align: 'center',
      render: (val: number) => <Text strong>{val} 班</Text>,
    },
    { title: '人数', dataIndex: 'count', key: 'count', width: 60, align: 'center' },
    {
      title: '入口均排名',
      dataIndex: 'baseline_rank_avg',
      key: 'baseline_rank_avg',
      width: 100,
      align: 'center',
      render: (val: number) => val.toFixed(1),
    },
    {
      title: '出口均排名',
      dataIndex: 'current_rank_avg',
      key: 'current_rank_avg',
      width: 100,
      align: 'center',
      render: (val: number) => val.toFixed(1),
    },
    {
      title: '排名变化',
      dataIndex: 'rank_change',
      key: 'rank_change',
      width: 100,
      align: 'center',
      render: (val: number) => {
        if (val === 0) return <Text>0</Text>;
        const isUp = val > 0;
        return (
          <Text style={{ color: isUp ? '#059669' : '#dc2626', fontWeight: 600 }}>
            {isUp ? <ArrowUpOutlined /> : <ArrowDownOutlined />}
            {' '}{isUp ? '+' : ''}{val.toFixed(1)}
          </Text>
        );
      },
    },
    {
      title: '进步人数',
      dataIndex: 'improved_count',
      key: 'improved_count',
      width: 80,
      align: 'center',
      render: (val: number) => <Text style={{ color: '#059669' }}>{val}</Text>,
    },
    {
      title: '退步人数',
      dataIndex: 'declined_count',
      key: 'declined_count',
      width: 80,
      align: 'center',
      render: (val: number) => <Text style={{ color: '#dc2626' }}>{val}</Text>,
    },
  ];

  const renderTable = (title: string, entries: InOutEntry[]) => {
    if (!entries || entries.length === 0) return null;
    return (
      <div style={{ marginBottom: 16 }}>
        <Title level={5} style={{ marginBottom: 8 }}>{title}</Title>
        <Table
          columns={inOutColumns}
          dataSource={entries.map((r) => ({ ...r, key: r.class_no }))}
          pagination={false}
          size="small"
          bordered
        />
      </div>
    );
  };

  return (
    <div className="dashboard-content" style={{ overflowY: 'auto', paddingRight: 4 }}>
      <Alert
        message="进出口对比说明"
        description="以学生入学（或上一阶段）年级排名作为入口排名，以本次高考总分排名作为出口排名，衡量各班级学生的排名变化。正数表示排名进步，负数表示排名退步。"
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
      />

      <div style={{ marginBottom: 16 }}>
        <Text strong style={{ marginRight: 8 }}>{'赛道模式：'}</Text>
        <Radio.Group
          value={trackMode}
          onChange={(e) => setTrackMode(e.target.value)}
          optionType="button"
          buttonStyle="solid"
          size="small"
          options={[
            { label: '分科对比', value: 'split' },
            { label: '统一对比', value: 'unified' },
          ]}
        />
      </div>

      {!data ? (
        <EmptyState description="暂无进出口对比数据" />
      ) : trackMode === 'split' ? (
        <>
          {renderTable('物理类', data.physics)}
          {renderTable('历史类', data.history)}
        </>
      ) : (
        renderTable('全年级', [...(data.physics ?? []), ...(data.history ?? [])])
      )}
    </div>
  );
}

// ─── Tab 5: 教师统计 ────────────────────────────────────────────────────────

function TeacherStatsTab({ examId, filters }: { examId: number; filters: GaokaoDashboardFilters }) {
  const [subject, setSubject] = useState('数学');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['gaokao-teacher-stats', examId, subject, filters],
    queryFn: () => fetchGaokaoTeacherStats(examId, { subject, track: filters.track, lang: filters.lang }),
  });

  const columns: ColumnsType<GaokaoTeacherStat> = [
    { title: '排名', dataIndex: 'rank', key: 'rank', width: 60, align: 'center' },
    { title: '教师', dataIndex: 'name', key: 'name', width: 100 },
    {
      title: '任教班级',
      dataIndex: 'classes',
      key: 'classes',
      width: 180,
      render: (val: number[]) => (
        <Space size={[0, 4]} wrap>
          {val.map((c) => (
            <Tag key={c}>{c} 班</Tag>
          ))}
        </Space>
      ),
    },
    {
      title: '各班均分',
      dataIndex: 'avg_per_class',
      key: 'avg_per_class',
      width: 180,
      render: (val: number[]) => val.map((v) => v.toFixed(1)).join(' / '),
    },
    {
      title: '加权总均分',
      dataIndex: 'weighted_avg',
      key: 'weighted_avg',
      width: 100,
      align: 'center',
      render: (val: number) => <Text strong style={{ color: '#1e3a5f' }}>{val.toFixed(1)}</Text>,
    },
    { title: '总学生数', dataIndex: 'total_students', key: 'total_students', width: 80, align: 'center' },
  ];

  return (
    <div className="dashboard-content">
      <div style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0 }}>
        <Text strong>{'选择科目：'}</Text>
        <Select
          value={subject}
          onChange={setSubject}
          style={{ width: 120 }}
          options={GAOKAO_SUBJECT_OPTIONS.map((s) => ({ label: s, value: s }))}
        />
      </div>

      {isLoading ? (
        <div style={{ textAlign: 'center', padding: 48 }}>
          <Spin size="large" />
        </div>
      ) : isError ? (
        <div style={{ textAlign: 'center', padding: 48 }}>
          <Text type="danger">数据加载失败</Text>
          <br />
          <Button onClick={() => refetch()} style={{ marginTop: 12 }}>重试</Button>
        </div>
      ) : !data || data.teachers.length === 0 ? (
        <EmptyState description="暂无教师统计数据" />
      ) : (
        <Table
          columns={columns}
          dataSource={data.teachers.map((t) => ({ ...t, key: t.rank }))}
          pagination={false}
          size="small"
          bordered
          scroll={{ y: 'calc(100vh - 380px)' }}
        />
      )}
    </div>
  );
}

// ─── Main Page Component ────────────────────────────────────────────────────

export default function GaokaoDashboardPage() {
  const { id } = useParams<{ id: string }>();
  const examId = Number(id);

  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'class-pass-rates';

  const [filters, setFilters] = useState<GaokaoDashboardFilters>({
    track: '全部',
    lang: '英语',
  });

  const { data: exam } = useQuery({
    queryKey: ['gaokao-exam', examId],
    queryFn: () => fetchGaokaoExamDetail(examId),
    enabled: !isNaN(examId),
  });

  // Export loading state
  const [exportingAll, setExportingAll] = useState(false);
  const handleExportAll = useCallback(async () => {
    setExportingAll(true);
    try {
      const response = await api.get(`/gaokao/exams/${examId}/export`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', '高考分析报表.xlsx');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      message.success('导出成功');
    } catch {
      message.error('导出失败，请重试');
    } finally {
      setExportingAll(false);
    }
  }, [examId]);

  const tabItems = [
    {
      key: 'class-pass-rates',
      label: '各班上线率',
      children: <ClassPassRateTab examId={examId} filters={filters} />,
    },
    {
      key: 'combo-pass-rates',
      label: '选科组合上线率',
      children: <ComboPassRateTab examId={examId} filters={filters} />,
    },
    {
      key: 'category-pass-rates',
      label: '考生类别上线率',
      children: <CategoryPassRateTab examId={examId} filters={filters} />,
    },
    {
      key: 'in-out',
      label: '进出口对比',
      children: <InOutTab examId={examId} filters={filters} />,
    },
    {
      key: 'teacher-stats',
      label: '教师统计',
      children: <TeacherStatsTab examId={examId} filters={filters} />,
    },
  ];

  return (
    <div className="page-container">
      {/* Header Card */}
      <div className="dashboard-header">
        {exam ? (
          <>
            <div>
              <Title level={4} style={{ margin: 0 }}>{exam.cohort_year} 届高考成绩分析</Title>
              <Space size={16} style={{ marginTop: 8 }}>
                <Text type="secondary">总人数：{exam.student_count}</Text>
                <Text type="secondary">班级数：{exam.class_count}</Text>
                {(exam.track_counts ?? []).map((tc) => (
                  <Tag key={tc.track} color="blue">{tc.track} {tc.count} 人</Tag>
                ))}
                {filters.track !== '全部' && (
                  <Tag color="green">当前筛选：{filters.track}</Tag>
                )}
                {filters.lang !== '英语' && (
                  <Tag color="orange">语种：{filters.lang}</Tag>
                )}
              </Space>
            </div>
            <Space>
              <Button icon={<DownloadOutlined />} loading={exportingAll} onClick={handleExportAll}>导出全部报表</Button>
              <Button icon={<EditOutlined />}>{'编辑分数线'}</Button>
            </Space>
          </>
        ) : (
          <div style={{ textAlign: 'center', padding: 24 }}>
            <Spin />
          </div>
        )}
      </div>

      {/* Filter Bar */}
      <FilterBar>
        <Space size={4}>
          <Text strong className="filter-label">{'赛道：'}</Text>
          <Radio.Group
            value={filters.track}
            onChange={(e) => setFilters((prev) => ({ ...prev, track: e.target.value }))}
            optionType="button"
            buttonStyle="solid"
            size="small"
            options={TRACK_OPTIONS}
          />
        </Space>
        <Divider type="vertical" />
        <Space size={4}>
          <Text strong className="filter-label">{'语种：'}</Text>
          <Radio.Group
            value={filters.lang}
            onChange={(e) => setFilters((prev) => ({ ...prev, lang: e.target.value }))}
            optionType="button"
            buttonStyle="solid"
            size="small"
            options={LANG_OPTIONS}
          />
        </Space>
      </FilterBar>

      {/* Tabs with flex-fill content */}
      <div className="dashboard-content">
        <Tabs
          activeKey={activeTab}
          onChange={(key) => setSearchParams({ tab: key })}
          items={tabItems}
          destroyInactiveTabPane={false}
          style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}
        />
      </div>
    </div>
  );
}
