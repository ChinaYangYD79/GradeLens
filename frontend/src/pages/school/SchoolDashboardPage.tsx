import { useState, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Card,
  Tabs,
  Table,
  Button,
  Radio,
  Alert,
  Progress,
  Tag,
  Select,
  Row,
  Col,
  Spin,
  Typography,
  Space,
  Divider,
} from 'antd';
import {
  ArrowUpOutlined,
  ArrowDownOutlined,
  DownloadOutlined,
  TrophyOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import {
  fetchExamDetail,
  fetchOverview,
  fetchAvgScores,
  fetchScoreSegments,
  fetchProgress,
  fetchDeviation,
  fetchTeacherStats,
} from '../../api/school';
import type {
  ClassPassRate,
  ClassScoreDist,
  ProgressStudent,
  ClassProgressSummary,
  StudentDeviation,
  TeacherStat,
  SchoolDashboardFilters,
} from '../../types';
import KpiCard from '../../components/KpiCard';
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

const SCORE_MODE_OPTIONS = [
  { label: '赋分', value: 'assigned' },
  { label: '原始分', value: 'raw' },
];

const SUBJECT_OPTIONS = [
  '语文', '数学', '英语', '日语', '物理', '化学', '生物',
  '政治', '历史', '地理',
];

// ─── Shared filter helpers ──────────────────────────────────────────────────

function useFilterParams(filters: SchoolDashboardFilters) {
  return {
    track: filters.track,
    lang: filters.lang,
    score_mode: filters.score_mode,
  };
}

// ─── Tab 1: Overview ────────────────────────────────────────────────────────

function OverviewTab({ examId, filters }: { examId: number; filters: SchoolDashboardFilters }) {
  const params = useFilterParams(filters);

  const { data, isLoading } = useQuery({
    queryKey: ['school-overview', examId, params],
    queryFn: () => fetchOverview(examId, params),
  });

  const { data: progressData, isLoading: progressLoading } = useQuery({
    queryKey: ['school-progress', examId, params],
    queryFn: () => fetchProgress(examId, params),
  });

  const { data: deviationData, isLoading: deviationLoading } = useQuery({
    queryKey: ['school-deviation', examId, params],
    queryFn: () => fetchDeviation(examId, params),
  });

  if (isLoading) {
    return (
      <div style={{ textAlign: 'center', padding: 48 }}>
        <Spin size="large" />
      </div>
    );
  }

  if (!data || data.student_count === 0) {
    return <EmptyState description="暂无数据" />;
  }

  const progressSummary = !progressData?.error ? progressData : null;
  const deviationSummary = deviationData;

  return (
    <div>
      {/* KPI Cards Row */}
      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={24} sm={12} md={4} lg={4}>
          <KpiCard label="考生人数" value={data.student_count} unit="人" />
        </Col>
        <Col xs={24} sm={12} md={5} lg={5}>
          <KpiCard label="总分均分" value={data.total_avg ?? '-'} unit="分" />
        </Col>
        <Col xs={24} sm={12} md={5} lg={5}>
          <KpiCard label="最高分" value={data.max_score ?? '-'} unit="分" />
        </Col>
        <Col xs={24} sm={12} md={5} lg={5}>
          <KpiCard label="最低分" value={data.min_score ?? '-'} unit="分" />
        </Col>
        <Col xs={24} sm={12} md={5} lg={5}>
          <KpiCard label="标准差" value={data.std_dev ?? '-'} />
        </Col>
      </Row>

      {/* TOP3 / Bottom3 Classes */}
      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={24} lg={12}>
          <Card
            title={<><TrophyOutlined style={{ color: '#faad14' }} /> TOP3 班级</>}
            size="small"
          >
            {data.top_classes.length === 0 ? (
              <EmptyState description="暂无数据" />
            ) : (
              <div>
                {data.top_classes.map((c, i) => {
                  const medals = ['🥇', '🥈', '🥉'];
                  return (
                    <div
                      key={c.class_no}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '8px 0',
                        borderBottom: i < data.top_classes.length - 1 ? '1px solid #f0f0f0' : undefined,
                      }}
                    >
                      <Space>
                        <span style={{ fontSize: 20 }}>{medals[i]}</span>
                        <Text strong>{c.class_no} 班</Text>
                      </Space>
                      <Space size={24}>
                        <Text type="secondary">{c.count} 人</Text>
                        <Text strong style={{ fontSize: 16, color: '#1677ff' }}>
                          {c.total_avg} 分
                        </Text>
                      </Space>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card
            title={<><ArrowDownOutlined style={{ color: '#ff4d4f' }} /> 末3 班级</>}
            size="small"
          >
            {data.bottom_classes.length === 0 ? (
              <EmptyState description="暂无数据" />
            ) : (
              <div>
                {data.bottom_classes.map((c, i) => (
                  <div
                    key={c.class_no}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '8px 0',
                      borderBottom: i < data.bottom_classes.length - 1 ? '1px solid #f0f0f0' : undefined,
                    }}
                  >
                    <Text strong>{c.class_no} 班</Text>
                    <Space size={24}>
                      <Text type="secondary">{c.count} 人</Text>
                      <Text strong style={{ fontSize: 16, color: '#ff4d4f' }}>
                        {c.total_avg} 分
                      </Text>
                    </Space>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </Col>
      </Row>

      {/* Progress Summary + Deviation Summary */}
      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={24} lg={12}>
          <Card
            title={<><ArrowUpOutlined style={{ color: '#52c41a' }} /> 进退步汇总</>}
            size="small"
            loading={progressLoading}
          >
            {progressSummary && progressSummary.class_summary ? (
              <div>
                <div style={{ marginBottom: 12 }}>
                  <Text type="secondary">
                    对比基点考试 | 配对人数：{progressSummary.class_summary.reduce((sum, c) => sum + c.total_paired, 0)}
                  </Text>
                </div>
                <Row gutter={16}>
                  <Col span={8} style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: 24, fontWeight: 700, color: '#52c41a' }}>
                      {progressSummary.improved.length}
                    </div>
                    <Text type="secondary">进步 TOP N</Text>
                  </Col>
                  <Col span={8} style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: 24, fontWeight: 700, color: '#ff4d4f' }}>
                      {progressSummary.declined.length}
                    </div>
                    <Text type="secondary">退步 TOP N</Text>
                  </Col>
                  <Col span={8} style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: 24, fontWeight: 700, color: '#1677ff' }}>
                      {progressSummary.class_summary.length}
                    </div>
                    <Text type="secondary">参与班级</Text>
                  </Col>
                </Row>
              </div>
            ) : (
              <EmptyState description={progressData?.error || '未设置基点考试'} />
            )}
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card
            title={<><WarningOutlined style={{ color: '#faad14' }} /> 偏科预警汇总</>}
            size="small"
            loading={deviationLoading}
          >
            {deviationSummary && deviationSummary.students.length > 0 ? (
              <div>
                <Row gutter={16}>
                  <Col span={12} style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: 24, fontWeight: 700, color: '#faad14' }}>
                      {deviationSummary.students.length}
                    </div>
                    <Text type="secondary">偏科学生数</Text>
                  </Col>
                  <Col span={12} style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: 24, fontWeight: 700, color: '#ff7a45' }}>
                      {deviationSummary.students.reduce((sum, s) => sum + s.deviations.length, 0)}
                    </div>
                    <Text type="secondary">偏科科目次</Text>
                  </Col>
                </Row>
              </div>
            ) : deviationSummary ? (
              <EmptyState description="未发现偏科学生" />
            ) : (
              <EmptyState description="暂无数据" />
            )}
          </Card>
        </Col>
      </Row>

      {/* Mock Pass Rate Card */}
      <Card title="模拟上线率" size="small">
        <Row gutter={[16, 16]}>
          <Col xs={24} sm={12}>
            <div style={{ textAlign: 'center', padding: 16 }}>
              <div style={{ fontSize: 14, color: 'rgba(0,0,0,0.45)', marginBottom: 8 }}>一本上线</div>
              <div style={{ fontSize: 28, fontWeight: 700, color: '#1677ff' }}>
                <span style={{ fontSize: 16, fontWeight: 400, color: 'rgba(0,0,0,0.65)', marginRight: 4 }}>
                  N 人
                </span>
                XX%
              </div>
              <Progress percent={0} showInfo={false} strokeColor="#1677ff" style={{ marginTop: 8 }} />
            </div>
          </Col>
          <Col xs={24} sm={12}>
            <div style={{ textAlign: 'center', padding: 16 }}>
              <div style={{ fontSize: 14, color: 'rgba(0,0,0,0.45)', marginBottom: 8 }}>本科上线</div>
              <div style={{ fontSize: 28, fontWeight: 700, color: '#52c41a' }}>
                <span style={{ fontSize: 16, fontWeight: 400, color: 'rgba(0,0,0,0.65)', marginRight: 4 }}>
                  N 人
                </span>
                XX%
              </div>
              <Progress percent={0} showInfo={false} strokeColor="#52c41a" style={{ marginTop: 8 }} />
            </div>
          </Col>
        </Row>
      </Card>
    </div>
  );
}

// ─── Tab 2: Average Scores ──────────────────────────────────────────────────

interface AvgScoreRow {
  key: string;
  rank: number | string;
  class_no: number | string;
  count: number;
  total_avg: number;
  [subject: string]: number | string;
}

function AvgScoresTab({ examId, filters }: { examId: number; filters: SchoolDashboardFilters }) {
  const params = useFilterParams(filters);

  const { data, isLoading } = useQuery({
    queryKey: ['school-avg-scores', examId, params],
    queryFn: () => fetchAvgScores(examId, params),
  });

  const columns: ColumnsType<AvgScoreRow> = useMemo(() => {
    if (!data || data.classes.length === 0) return [];

    // Determine all subject keys from the first class entry (excluding known keys)
    const knownKeys = new Set(['rank', 'class_no', 'count', 'total_avg']);
    const subjectKeys = Object.keys(data.classes[0]).filter((k) => !knownKeys.has(k));

    const cols: ColumnsType<AvgScoreRow> = [
      { title: '排名', dataIndex: 'rank', key: 'rank', width: 60, align: 'center' },
      {
        title: '班级',
        dataIndex: 'class_no',
        key: 'class_no',
        width: 80,
        align: 'center',
        render: (val: number | string) => typeof val === 'number' ? <Text strong>{val} 班</Text> : <Text strong>{val}</Text>,
      },
      { title: '人数', dataIndex: 'count', key: 'count', width: 60, align: 'center' },
      {
        title: '总分均分',
        dataIndex: 'total_avg',
        key: 'total_avg',
        width: 100,
        align: 'center',
        render: (val: number | string) => <Text strong style={{ color: '#1677ff' }}>{val}</Text>,
      },
      ...subjectKeys.map((sk) => ({
        title: sk,
        dataIndex: sk,
        key: sk,
        width: 80,
        align: 'center' as const,
        render: (val: number | string) => (val !== undefined ? val : '-'),
      })),
    ];

    return cols;
  }, [data]);

  if (isLoading) {
    return (
      <div style={{ textAlign: 'center', padding: 48 }}>
        <Spin size="large" />
      </div>
    );
  }

  if (!data || data.classes.length === 0) {
    return <EmptyState description="暂无均分数据" />;
  }

  // Build grade average row
  const gradeAvgRow: AvgScoreRow = {
    key: '__grade_avg__',
    rank: '-',
    class_no: '年级均分',
    count: data.classes.reduce((sum, c) => sum + c.count, 0),
    total_avg: data.grade_avg.total_avg,
  };
  const knownKeys = new Set(['rank', 'class_no', 'count', 'total_avg', 'key']);
  Object.keys(data.grade_avg).forEach((k) => {
    if (!knownKeys.has(k)) {
      gradeAvgRow[k] = data.grade_avg[k];
    }
  });

  const dataSource: AvgScoreRow[] = [
    ...data.classes.map((c) => ({ ...c, key: String(c.class_no), rank: c.rank as number | string })),
    gradeAvgRow,
  ];

  return (
    <div>
      <div style={{ marginBottom: 12, textAlign: 'right' }}>
        <Button icon={<DownloadOutlined />}>导出此表</Button>
      </div>
      <Table
        columns={columns}
        dataSource={dataSource}
        pagination={false}
        size="small"
        bordered
        rowClassName={(record) =>
          record.key === '__grade_avg__' ? 'grade-avg-row' : ''
        }
        onRow={(record) => {
          if (record.key === '__grade_avg__') {
            return {
              style: {
                fontWeight: 700,
                backgroundColor: '#fafafa',
                borderTop: '2px solid #1677ff',
              },
            };
          }
          return {};
        }}
      />
    </div>
  );
}

// ─── Tab 3: Score Segments ─────────────────────────────────────────────────

function ScoreSegmentsTab({ examId, filters }: { examId: number; filters: SchoolDashboardFilters }) {
  const params = useFilterParams(filters);

  const { data, isLoading } = useQuery({
    queryKey: ['school-score-segments', examId, params],
    queryFn: () => fetchScoreSegments(examId, params),
  });

  if (isLoading) {
    return (
      <div style={{ textAlign: 'center', padding: 48 }}>
        <Spin size="large" />
      </div>
    );
  }

  if (!data || (!data.pass_rates?.classes?.length && !data.score_distribution?.classes?.length)) {
    return <EmptyState description="暂无分数段数据" />;
  }

  const passRateColumns: ColumnsType<ClassPassRate> = [
    { title: '班级', dataIndex: 'class_no', key: 'class_no', width: 80, align: 'center',
      render: (val: number) => <Text strong>{val} 班</Text> },
    { title: '人数', dataIndex: 'count', key: 'count', width: 60, align: 'center' },
    {
      title: '一本上线',
      key: 'tekong',
      width: 140,
      align: 'center',
      render: (_: unknown, r: ClassPassRate) => {
        const t = r.tekong;
        if (!t) return '-';
        return (
          <Space direction="vertical" size={0} style={{ width: '100%' }}>
            <Text>{t.count} 人</Text>
            <Progress percent={Math.round(t.rate * 100)} size="small" strokeColor="#1677ff" />
          </Space>
        );
      },
    },
    {
      title: '一本率',
      key: 'tekong_rate',
      width: 60,
      align: 'center',
      render: (_: unknown, r: ClassPassRate) => {
        const t = r.tekong;
        return t ? <Text>{(t.rate * 100).toFixed(1)}%</Text> : '-';
      },
    },
    {
      title: '本科上线',
      key: 'benke',
      width: 140,
      align: 'center',
      render: (_: unknown, r: ClassPassRate) => {
        const b = r.benke;
        if (!b) return '-';
        return (
          <Space direction="vertical" size={0} style={{ width: '100%' }}>
            <Text>{b.count} 人</Text>
            <Progress percent={Math.round(b.rate * 100)} size="small" strokeColor="#52c41a" />
          </Space>
        );
      },
    },
    {
      title: '本科率',
      key: 'benke_rate',
      width: 60,
      align: 'center',
      render: (_: unknown, r: ClassPassRate) => {
        const b = r.benke;
        return b ? <Text>{(b.rate * 100).toFixed(1)}%</Text> : '-';
      },
    },
  ];

  const bucketLabels = ['600+', '550-599', '500-549', '450-499', '<450'];

  const distColumns: ColumnsType<ClassScoreDist> = [
    { title: '班级', dataIndex: 'class_no', key: 'class_no', width: 80, align: 'center',
      render: (val: number) => <Text strong>{val} 班</Text> },
    { title: '人数', dataIndex: 'count', key: 'count', width: 60, align: 'center' },
    ...bucketLabels.map((label) => ({
      title: label,
      key: label,
      width: 80,
      align: 'center' as const,
      render: (_: unknown, r: ClassScoreDist) => r.buckets?.[label] ?? '-',
    })),
  ];

  return (
    <div>
      <Alert
        message="当前分数线"
        description="分数线数据将在此处显示"
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
      />

      <Card title="上线率统计" size="small" style={{ marginBottom: 16 }}>
        <div style={{ marginBottom: 12, textAlign: 'right' }}>
          <Button icon={<DownloadOutlined />}>导出</Button>
        </div>
        <Table
          columns={passRateColumns}
          dataSource={data.pass_rates.classes.map((c) => ({ ...c, key: c.class_no }))}
          pagination={false}
          size="small"
          bordered
        />
      </Card>

      <Card title="总分分数段分布" size="small">
        <div style={{ marginBottom: 12, textAlign: 'right' }}>
          <Button icon={<DownloadOutlined />}>导出</Button>
        </div>
        <Table
          columns={distColumns}
          dataSource={data.score_distribution.classes.map((c) => ({ ...c, key: c.class_no }))}
          pagination={false}
          size="small"
          bordered
        />
      </Card>
    </div>
  );
}

// ─── Tab 4: Progress ────────────────────────────────────────────────────────

function ProgressTab({ examId, filters }: { examId: number; filters: SchoolDashboardFilters }) {
  const params = useFilterParams(filters);
  const [topN] = useState(10);

  const { data, isLoading } = useQuery({
    queryKey: ['school-progress', examId, { ...params, top_n: topN }],
    queryFn: () => fetchProgress(examId, { ...params, top_n: topN }),
  });

  if (isLoading) {
    return (
      <div style={{ textAlign: 'center', padding: 48 }}>
        <Spin size="large" />
      </div>
    );
  }

  if (!data || data.error) {
    return <EmptyState description={data?.error || '未设置基点考试'} />;
  }

  const improvedColumns: ColumnsType<ProgressStudent> = [
    { title: '排名', key: 'rank', width: 50, align: 'center',
      render: (_: unknown, __: ProgressStudent, idx: number) => idx + 1 },
    { title: '姓名', dataIndex: 'name', key: 'name', width: 80 },
    { title: '班级', dataIndex: 'class_no', key: 'class_no', width: 60, align: 'center',
      render: (val: number) => `${val} 班` },
    { title: '本次Z值', dataIndex: 'current_score', key: 'current_score', width: 90, align: 'center',
      render: (val: number) => val?.toFixed(2) },
    { title: '基点Z值', dataIndex: 'baseline_score', key: 'baseline_score', width: 90, align: 'center',
      render: (val: number) => val?.toFixed(2) },
    {
      title: 'Z值变化',
      dataIndex: 'z_diff',
      key: 'z_diff',
      width: 90,
      align: 'center',
      render: (val: number) => (
        <Text style={{ color: val > 0 ? '#52c41a' : '#ff4d4f', fontWeight: 600 }}>
          {val > 0 ? '+' : ''}{val.toFixed(4)}
        </Text>
      ),
    },
  ];

  const declinedColumns: ColumnsType<ProgressStudent> = [
    { title: '排名', key: 'rank', width: 50, align: 'center',
      render: (_: unknown, __: ProgressStudent, idx: number) => idx + 1 },
    { title: '姓名', dataIndex: 'name', key: 'name', width: 80 },
    { title: '班级', dataIndex: 'class_no', key: 'class_no', width: 60, align: 'center',
      render: (val: number) => `${val} 班` },
    { title: '本次Z值', dataIndex: 'current_score', key: 'current_score', width: 90, align: 'center',
      render: (val: number) => val?.toFixed(2) },
    { title: '基点Z值', dataIndex: 'baseline_score', key: 'baseline_score', width: 90, align: 'center',
      render: (val: number) => val?.toFixed(2) },
    {
      title: 'Z值变化',
      dataIndex: 'z_diff',
      key: 'z_diff',
      width: 90,
      align: 'center',
      render: (val: number) => (
        <Text style={{ color: val < 0 ? '#ff4d4f' : '#52c41a', fontWeight: 600 }}>
          {val.toFixed(4)}
        </Text>
      ),
    },
  ];

  const classSummaryColumns: ColumnsType<ClassProgressSummary> = [
    { title: '班级', dataIndex: 'class_no', key: 'class_no', width: 80, align: 'center',
      render: (val: number) => <Text strong>{val} 班</Text> },
    { title: '人数', dataIndex: 'total_paired', key: 'total_paired', width: 60, align: 'center' },
    {
      title: '平均Z变化',
      dataIndex: 'avg_z_diff',
      key: 'avg_z_diff',
      width: 100,
      align: 'center',
      render: (val: number) => (
        <Text style={{ color: val >= 0 ? '#52c41a' : '#ff4d4f', fontWeight: 600 }}>
          {val >= 0 ? '+' : ''}{val.toFixed(4)}
        </Text>
      ),
    },
    {
      title: '进步人数',
      dataIndex: 'improved_count',
      key: 'improved_count',
      width: 80,
      align: 'center',
      render: (val: number) => <Text style={{ color: '#52c41a' }}>{val}</Text>,
    },
    {
      title: '退步人数',
      dataIndex: 'declined_count',
      key: 'declined_count',
      width: 80,
      align: 'center',
      render: (val: number) => <Text style={{ color: '#ff4d4f' }}>{val}</Text>,
    },
  ];

  return (
    <div>
      <Alert
        message="进退步分析"
        description={`本次考试 vs 基点考试 | 配对人数：${data.class_summary.reduce((sum, c) => sum + c.total_paired, 0)}`}
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
      />

      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={24} lg={12}>
          <Card title={<><ArrowUpOutlined style={{ color: '#52c41a' }} /> 进步 TOP {topN}</>} size="small">
            <Table
              columns={improvedColumns}
              dataSource={data.improved.map((s, i) => ({ ...s, key: i }))}
              pagination={false}
              size="small"
              bordered
              locale={{ emptyText: '暂无进步数据' }}
            />
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card title={<><ArrowDownOutlined style={{ color: '#ff4d4f' }} /> 退步 TOP {topN}</>} size="small">
            <Table
              columns={declinedColumns}
              dataSource={data.declined.map((s, i) => ({ ...s, key: i }))}
              pagination={false}
              size="small"
              bordered
              locale={{ emptyText: '暂无退步数据' }}
            />
          </Card>
        </Col>
      </Row>

      <Card title="按班级汇总" size="small">
        <Table
          columns={classSummaryColumns}
          dataSource={data.class_summary.map((c) => ({ ...c, key: c.class_no }))}
          pagination={false}
          size="small"
          bordered
        />
      </Card>
    </div>
  );
}

// ─── Tab 5: Deviation ───────────────────────────────────────────────────────

function DeviationTab({ examId, filters }: { examId: number; filters: SchoolDashboardFilters }) {
  const params = useFilterParams(filters);

  const { data, isLoading } = useQuery({
    queryKey: ['school-deviation', examId, params],
    queryFn: () => fetchDeviation(examId, params),
  });

  if (isLoading) {
    return (
      <div style={{ textAlign: 'center', padding: 48 }}>
        <Spin size="large" />
      </div>
    );
  }

  if (!data || data.students.length === 0) {
    return <EmptyState description="未发现偏科学生" />;
  }

  const studentColumns: ColumnsType<StudentDeviation> = [
    { title: '班级', dataIndex: 'class_no', key: 'class_no', width: 60, align: 'center',
      render: (val: number) => `${val} 班` },
    { title: '姓名', dataIndex: 'name', key: 'name', width: 80 },
    {
      title: '偏科科目',
      key: 'subjects',
      width: 180,
      render: (_: unknown, r: StudentDeviation) => (
        <Space size={[0, 4]} wrap>
          {r.deviations.map((d, i) => (
            <Tag color="orange" key={i}>{d.subject}</Tag>
          ))}
        </Space>
      ),
    },
    {
      title: '该科Z值',
      key: 'z_scores',
      width: 100,
      align: 'center',
      render: (_: unknown, r: StudentDeviation) => (
        <Space direction="vertical" size={0}>
          {r.deviations.map((d, i) => (
            <Text key={i} style={{ color: '#ff4d4f' }}>{d.z_score.toFixed(4)}</Text>
          ))}
        </Space>
      ),
    },
    {
      title: '与均值差值',
      key: 'diffs',
      width: 100,
      align: 'center',
      render: (_: unknown, r: StudentDeviation) => (
        <Space direction="vertical" size={0}>
          {r.deviations.map((d, i) => (
            <Text key={i} style={{ color: '#faad14' }}>{d.diff.toFixed(4)}</Text>
          ))}
        </Space>
      ),
    },
  ];

  // Build class summary with extended data
  const classStudentMap = new Map<number, StudentDeviation[]>();
  data.students.forEach((s) => {
    const list = classStudentMap.get(s.class_no) || [];
    list.push(s);
    classStudentMap.set(s.class_no, list);
  });

  // Calculate how many students have >=1, >=2 deviations per class
  // We need total students per class for rate calculation - use the student list from the overview
  const classSummaryData = data.class_summary.map((cs) => {
    const students = classStudentMap.get(cs.class_no) || [];
    const ge1 = students.filter((s) => s.deviations.length >= 1).length;
    const ge2 = students.filter((s) => s.deviations.length >= 2).length;
    const totalInClass = students.length;
    return {
      key: cs.class_no,
      class_no: cs.class_no,
      total: totalInClass,
      ge1,
      ge2,
    };
  });

  const classSummaryColumns: ColumnsType<typeof classSummaryData[0]> = [
    { title: '班级', dataIndex: 'class_no', key: 'class_no', width: 80, align: 'center',
      render: (val: number) => <Text strong>{val} 班</Text> },
    { title: '人数', dataIndex: 'total', key: 'total', width: 60, align: 'center' },
    { title: '偏科≥1科', dataIndex: 'ge1', key: 'ge1', width: 80, align: 'center',
      render: (val: number) => <Text style={{ color: val > 0 ? '#faad14' : undefined }}>{val}</Text> },
    { title: '偏科≥2科', dataIndex: 'ge2', key: 'ge2', width: 80, align: 'center',
      render: (val: number) => <Text style={{ color: val > 0 ? '#ff4d4f' : undefined }}>{val}</Text> },
    {
      title: '偏科率',
      key: 'rate',
      width: 120,
      align: 'center',
      render: (_: unknown, r: typeof classSummaryData[0]) => {
        const rate = r.total > 0 ? (r.ge1 / r.total) * 100 : 0;
        return (
          <div style={{ width: '100%' }}>
            <Progress percent={Math.round(rate)} size="small" strokeColor="#faad14" />
          </div>
        );
      },
    },
  ];

  return (
    <div>
      <Alert
        message="偏科判定规则"
        description="某科Z值低于该生各科Z值均值超过 1.0 → 偏科"
        type="warning"
        showIcon
        style={{ marginBottom: 16 }}
      />

      <Card title="偏科学生列表" size="small" style={{ marginBottom: 16 }}>
        <Table
          columns={studentColumns}
          dataSource={data.students.map((s, i) => ({ ...s, key: i }))}
          pagination={{ pageSize: 20, showSizeChanger: true, showTotal: (total: number) => `共 ${total} 名学生` }}
          size="small"
          bordered
        />
      </Card>

      <Card title="各班偏科汇总" size="small">
        <Table
          columns={classSummaryColumns}
          dataSource={classSummaryData}
          pagination={false}
          size="small"
          bordered
        />
      </Card>
    </div>
  );
}

// ─── Tab 6: Teacher Stats ───────────────────────────────────────────────────

function TeacherStatsTab({ examId, filters }: { examId: number; filters: SchoolDashboardFilters }) {
  const [subject, setSubject] = useState('数学');

  const { data, isLoading } = useQuery({
    queryKey: ['school-teacher-stats', examId, subject, filters.score_mode],
    queryFn: () => fetchTeacherStats(examId, { subject, score_mode: filters.score_mode }),
  });

  const columns: ColumnsType<TeacherStat> = [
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
      render: (val: number) => <Text strong style={{ color: '#1677ff' }}>{val.toFixed(1)}</Text>,
    },
    { title: '总学生数', dataIndex: 'total_students', key: 'total_students', width: 80, align: 'center' },
  ];

  return (
    <div>
      <div style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 12 }}>
        <Text strong>选择科目：</Text>
        <Select
          value={subject}
          onChange={setSubject}
          style={{ width: 120 }}
          options={SUBJECT_OPTIONS.map((s) => ({ label: s, value: s }))}
        />
      </div>

      {isLoading ? (
        <div style={{ textAlign: 'center', padding: 48 }}>
          <Spin size="large" />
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
        />
      )}
    </div>
  );
}

// ─── Main Page Component ────────────────────────────────────────────────────

export default function SchoolDashboardPage() {
  const { id } = useParams<{ id: string }>();
  const examId = Number(id);

  const [filters, setFilters] = useState<SchoolDashboardFilters>({
    track: '全部',
    lang: '英语',
    score_mode: 'assigned',
  });

  const { data: exam } = useQuery({
    queryKey: ['school-exam', examId],
    queryFn: () => fetchExamDetail(examId),
    enabled: !isNaN(examId),
  });

  const tabItems = [
    {
      key: 'overview',
      label: '总览',
      children: <OverviewTab examId={examId} filters={filters} />,
    },
    {
      key: 'avg-scores',
      label: '均分对比',
      children: <AvgScoresTab examId={examId} filters={filters} />,
    },
    {
      key: 'score-segments',
      label: '分数段',
      children: <ScoreSegmentsTab examId={examId} filters={filters} />,
    },
    {
      key: 'progress',
      label: '进退步',
      children: <ProgressTab examId={examId} filters={filters} />,
    },
    {
      key: 'deviation',
      label: '偏科预警',
      children: <DeviationTab examId={examId} filters={filters} />,
    },
    {
      key: 'teacher-stats',
      label: '教师统计',
      children: <TeacherStatsTab examId={examId} filters={filters} />,
    },
  ];

  return (
    <div>
      {/* Header Card */}
      <Card style={{ marginBottom: 16 }}>
        {exam ? (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <Title level={4} style={{ margin: 0 }}>{exam.exam_name}</Title>
              <Space size={16} style={{ marginTop: 8 }}>
                <Text type="secondary">学年：{exam.academic_year}</Text>
                <Text type="secondary">学期：{exam.semester}</Text>
                <Text type="secondary">年级：{exam.grade}</Text>
                <Tag color="blue">{exam.exam_type}</Tag>
                <Text type="secondary">班级数：{exam.class_count}</Text>
                <Text type="secondary">学生数：{exam.student_count}</Text>
              </Space>
            </div>
          </div>
        ) : (
          <div style={{ textAlign: 'center', padding: 24 }}>
            <Spin />
          </div>
        )}
      </Card>

      {/* Filter Bar */}
      <FilterBar>
        <Space size={4}>
          <Text strong style={{ marginRight: 4 }}>赛道：</Text>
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
          <Text strong style={{ marginRight: 4 }}>语种：</Text>
          <Radio.Group
            value={filters.lang}
            onChange={(e) => setFilters((prev) => ({ ...prev, lang: e.target.value }))}
            optionType="button"
            buttonStyle="solid"
            size="small"
            options={LANG_OPTIONS}
          />
        </Space>
        <Divider type="vertical" />
        <Space size={4}>
          <Text strong style={{ marginRight: 4 }}>用分：</Text>
          <Radio.Group
            value={filters.score_mode}
            onChange={(e) => setFilters((prev) => ({ ...prev, score_mode: e.target.value }))}
            optionType="button"
            buttonStyle="solid"
            size="small"
            options={SCORE_MODE_OPTIONS}
          />
        </Space>
      </FilterBar>

      {/* Tabs */}
      <Card>
        <Tabs
          defaultActiveKey="overview"
          items={tabItems}
          destroyInactiveTabPane={false}
        />
      </Card>
    </div>
  );
}
