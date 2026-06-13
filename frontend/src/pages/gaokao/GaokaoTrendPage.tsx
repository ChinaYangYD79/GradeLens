import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Card,
  Checkbox,
  Table,
  Button,
  Row,
  Col,
  Spin,
  Typography,
  Progress,
} from 'antd';
import { DownloadOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { fetchGaokaoExams, fetchGaokaoTrend } from '../../api/gaokao';
import type { GaokaoTrendEntry } from '../../types';
import EmptyState from '../../components/EmptyState';

const { Text, Title } = Typography;

// ─── Metric options ──────────────────────────────────────────────────────────

const METRIC_OPTIONS = [
  { label: '特控线上线率', value: 'tekong_rate' },
  { label: '本科上线率', value: 'benke_rate' },
];

// ─── Main Component ──────────────────────────────────────────────────────────

export default function GaokaoTrendPage() {
  const navigate = useNavigate();

  const { data: exams, isLoading: examsLoading } = useQuery({
    queryKey: ['gaokao-exams'],
    queryFn: fetchGaokaoExams,
  });

  const [selectedCohorts, setSelectedCohorts] = useState<string[]>([]);
  const [selectedMetrics, setSelectedMetrics] = useState<string[]>(['tekong_rate', 'benke_rate']);

  const cohortOptions = useMemo(() => {
    return (exams ?? []).map((exam) => ({
      label: `${exam.cohort_year} 届 (${exam.student_count} 人)`,
      value: exam.cohort_year,
    }));
  }, [exams]);

  const { data: trendData, isLoading: trendLoading } = useQuery({
    queryKey: [
      'gaokao-trend',
      selectedCohorts.join(','),
      selectedMetrics.join(','),
    ],
    queryFn: () =>
      fetchGaokaoTrend({
        cohort_years: selectedCohorts.join(','),
        metrics: selectedMetrics.join(','),
      }),
    enabled: selectedCohorts.length > 0,
  });

  const isLoading = examsLoading || trendLoading;

  // ─── Columns ───────────────────────────────────────────────────────────────

  const columns: ColumnsType<GaokaoTrendEntry> = [
    {
      title: '届别',
      dataIndex: 'cohort_year',
      key: 'cohort_year',
      width: 100,
      render: (val: string) => (
        <a onClick={() => {
          const exam = exams?.find((e) => e.cohort_year === val);
          if (exam) navigate(`/gaokao/${exam.id}/dashboard`);
        }}>
          {val} 届
        </a>
      ),
    },
    {
      title: '考生数',
      dataIndex: 'student_count',
      key: 'student_count',
      width: 80,
      align: 'center',
    },
    {
      title: '特控上线',
      dataIndex: 'tekong_count',
      key: 'tekong_count',
      width: 100,
      align: 'center',
      render: (val: number) => val ?? '-',
    },
    {
      title: '特控率',
      dataIndex: 'tekong_rate',
      key: 'tekong_rate',
      width: 140,
      align: 'center',
      render: (val: number) => {
        if (val === undefined || val === null) return '-';
        return (
          <div style={{ width: '100%' }}>
            <Text>{(val * 100).toFixed(1)}%</Text>
            <Progress
              percent={Math.round(val * 100)}
              size="small"
              strokeColor="#1e3a5f"
              style={{ marginTop: 2 }}
            />
          </div>
        );
      },
    },
    {
      title: '本科上线',
      dataIndex: 'benke_count',
      key: 'benke_count',
      width: 100,
      align: 'center',
      render: (val: number) => val ?? '-',
    },
    {
      title: '本科率',
      dataIndex: 'benke_rate',
      key: 'benke_rate',
      width: 140,
      align: 'center',
      render: (val: number) => {
        if (val === undefined || val === null) return '-';
        return (
          <div style={{ width: '100%' }}>
            <Text>{(val * 100).toFixed(1)}%</Text>
            <Progress
              percent={Math.round(val * 100)}
              size="small"
              strokeColor="#059669"
              style={{ marginTop: 2 }}
            />
          </div>
        );
      },
    },
    {
      title: '专科上线',
      dataIndex: 'zhuanke_count',
      key: 'zhuanke_count',
      width: 100,
      align: 'center',
      render: (val: number) => val ?? '-',
    },
    {
      title: '专科率',
      dataIndex: 'zhuanke_rate',
      key: 'zhuanke_rate',
      width: 140,
      align: 'center',
      render: (val: number) => {
        if (val === undefined || val === null) return '-';
        return (
          <div style={{ width: '100%' }}>
            <Text>{(val * 100).toFixed(1)}%</Text>
            <Progress
              percent={Math.round(val * 100)}
              size="small"
              strokeColor="#d97706"
              style={{ marginTop: 2 }}
            />
          </div>
        );
      },
    },
  ];

  // ─── Render chart placeholder ──────────────────────────────────────────────

  const renderChartPlaceholder = () => {
    if (selectedCohorts.length === 0) {
      return <EmptyState description="请选择届别和指标后查看趋势图" />;
    }

    const showTekong = selectedMetrics.includes('tekong_rate');
    const showBenke = selectedMetrics.includes('benke_rate');
    const data = trendData ?? [];

    return (
      <div style={{ padding: '16px 0' }}>
        <Title level={5} style={{ marginBottom: 16 }}>{'上线率趋势图'}</Title>
        {data.length === 0 ? (
          <EmptyState description="暂无趋势数据" />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {data.map((entry) => (
              <div key={entry.cohort_year} style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                <Text strong style={{ minWidth: 60 }}>{entry.cohort_year} 届</Text>
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {showTekong && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Text type="secondary" style={{ minWidth: 60, fontSize: 12 }}>特控率</Text>
                      <div
                        style={{
                          flex: 1,
                          height: 16,
                          background: '#f1f5f9',
                          borderRadius: 4,
                          overflow: 'hidden',
                        }}
                      >
                        <div
                          style={{
                            width: `${Math.round((entry.tekong_rate ?? 0) * 100)}%`,
                            height: '100%',
                            background: '#1e3a5f',
                            borderRadius: 4,
                            transition: 'width 0.5s ease',
                          }}
                        />
                      </div>
                      <Text style={{ minWidth: 40, fontSize: 12 }}>
                        {((entry.tekong_rate ?? 0) * 100).toFixed(1)}%
                      </Text>
                    </div>
                  )}
                  {showBenke && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Text type="secondary" style={{ minWidth: 60, fontSize: 12 }}>本科率</Text>
                      <div
                        style={{
                          flex: 1,
                          height: 16,
                          background: '#f1f5f9',
                          borderRadius: 4,
                          overflow: 'hidden',
                        }}
                      >
                        <div
                          style={{
                            width: `${Math.round((entry.benke_rate ?? 0) * 100)}%`,
                            height: '100%',
                            background: '#059669',
                            borderRadius: 4,
                            transition: 'width 0.5s ease',
                          }}
                        />
                      </div>
                      <Text style={{ minWidth: 40, fontSize: 12 }}>
                        {((entry.benke_rate ?? 0) * 100).toFixed(1)}%
                      </Text>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  // =========================================================================
  // Render
  // =========================================================================

  return (
    <div className="page-container" style={{ overflowY: 'auto', paddingRight: 4 }}>
      <div className="dashboard-header" style={{ marginBottom: 16 }}>
        <Title level={4} style={{ margin: 0 }}>{'跨年度趋势对比'}</Title>
      </div>

      {/* Filters */}
      <Card size="small" style={{ marginBottom: 12 }}>
        <Row gutter={[24, 16]}>
          <Col xs={24} md={16}>
            <Text strong style={{ display: 'block', marginBottom: 8 }}>
              {'选择届别（可多选）'}
            </Text>
            {examsLoading ? (
              <Spin size="small" />
            ) : !exams || exams.length === 0 ? (
              <Text type="secondary">{'暂无高考数据'}</Text>
            ) : (
              <Checkbox.Group
                options={cohortOptions}
                value={selectedCohorts}
                onChange={setSelectedCohorts}
              />
            )}
          </Col>
          <Col xs={24} md={8}>
            <Text strong style={{ display: 'block', marginBottom: 8 }}>
              {'选择指标'}
            </Text>
            <Checkbox.Group
              options={METRIC_OPTIONS}
              value={selectedMetrics}
              onChange={setSelectedMetrics}
            />
          </Col>
        </Row>
      </Card>

      {/* Chart */}
      <Card
        title="趋势图表"
        loading={isLoading}
        size="small"
        style={{ marginBottom: 12 }}
        extra={
          <Button icon={<DownloadOutlined />} size="small">
            {'导出图表'}
          </Button>
        }
      >
        {renderChartPlaceholder()}
      </Card>

      {/* Data Table */}
      <Card
        title="数据明细"
        loading={isLoading}
        size="small"
        extra={
          <Button icon={<DownloadOutlined />} size="small">
            {'导出数据'}
          </Button>
        }
      >
        {selectedCohorts.length === 0 ? (
          <EmptyState description="请选择届别查看数据" />
        ) : !trendData || trendData.length === 0 ? (
          <EmptyState description="暂无趋势数据" />
        ) : (
          <Table
            columns={columns}
            dataSource={trendData.map((r) => ({ ...r, key: r.cohort_year }))}
            pagination={false}
            size="small"
            bordered
          />
        )}
      </Card>
    </div>
  );
}
