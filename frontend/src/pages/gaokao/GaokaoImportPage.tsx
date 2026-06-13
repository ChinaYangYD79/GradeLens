import { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Steps,
  Form,
  Select,
  Upload,
  Button,
  Card,
  Alert,
  Table,
  InputNumber,
  message,
  Space,
  Tag,
  Typography,
} from 'antd';
import {
  InboxOutlined,
  DownloadOutlined,
  CheckCircleFilled,
  WarningFilled,
  CloseCircleFilled,
} from '@ant-design/icons';
import type { UploadFile } from 'antd';
import api from '../../api/client';
import { previewGaokaoExam } from '../../api/gaokao';
import { useImportGuard } from '../../hooks/useImportGuard';
import type { GaokaoPreviewResponse } from '../../types';

const { Text, Title } = Typography;

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const cohortOptions = Array.from({ length: 27 }, (_, i) => {
  const year = 2000 + i;
  return { label: `${year} 届`, value: String(year) };
});

// Preview table columns — maps to GaokaoPreviewSampleRow fields
const previewColumns = [
  { title: '姓名', dataIndex: 'name', key: 'name', width: 70 },
  { title: '班级', dataIndex: 'class_no', key: 'class_no', width: 60 },
  { title: '类别', dataIndex: 'category', key: 'category', width: 80 },
  { title: '首选', dataIndex: 'first_choice', key: 'first_choice', width: 60 },
  { title: '语种', dataIndex: 'language', key: 'language', width: 60 },
  { title: '选科', dataIndex: 'combo', key: 'combo', width: 80 },
  { title: '语文', dataIndex: 'yuwen', key: 'yuwen', width: 60 },
  { title: '数学', dataIndex: 'shuxue', key: 'shuxue', width: 60 },
  { title: '外语', dataIndex: 'waiyu', key: 'waiyu', width: 60 },
  { title: '物理', dataIndex: 'wuli', key: 'wuli', width: 60 },
  { title: '历史', dataIndex: 'lishi', key: 'lishi', width: 60 },
  { title: '化学', dataIndex: 'huaxue', key: 'huaxue', width: 60 },
  { title: '生物', dataIndex: 'shengwu', key: 'shengwu', width: 60 },
  { title: '政治', dataIndex: 'zhengzhi', key: 'zhengzhi', width: 60 },
  { title: '地理', dataIndex: 'dili', key: 'dili', width: 60 },
  { title: '术科', dataIndex: 'yishu', key: 'yishu', width: 60 },
  { title: '中考', dataIndex: 'zhongkao', key: 'zhongkao', width: 60 },
];

// ---------------------------------------------------------------------------
// Score-line table definitions (广东 gaokao, 12 rows)
// ---------------------------------------------------------------------------

interface ScoreLineRowDef {
  key: string;
  label: string;
  rowType: 'normal' | 'art' | 'opera';
}

const scoreLineRowDefs: ScoreLineRowDef[] = [
  { key: 'normal_history', label: '普通历史', rowType: 'normal' },
  { key: 'normal_physics', label: '普通物理', rowType: 'normal' },
  { key: 'art_fine_history', label: '美术历史', rowType: 'art' },
  { key: 'art_fine_physics', label: '美术物理', rowType: 'art' },
  { key: 'art_music_history', label: '音乐历史', rowType: 'art' },
  { key: 'art_music_physics', label: '音乐物理', rowType: 'art' },
  { key: 'art_dance_history', label: '舞蹈历史', rowType: 'art' },
  { key: 'art_dance_physics', label: '舞蹈物理', rowType: 'art' },
  { key: 'art_opera_history', label: '戏曲历史', rowType: 'opera' },
  { key: 'art_opera_physics', label: '戏曲物理', rowType: 'opera' },
  { key: 'art_sport_history', label: '体育历史', rowType: 'art' },
  { key: 'art_sport_physics', label: '体育物理', rowType: 'art' },
];

type ScoreLineColKey = 'special' | 'culture_ug' | 'art_ug' | 'culture_assoc' | 'art_assoc';

const scoreLineColDefs: { key: ScoreLineColKey; title: string }[] = [
  { key: 'special', title: '特控线' },
  { key: 'culture_ug', title: '本科线(文化)' },
  { key: 'art_ug', title: '本科线(术科)' },
  { key: 'culture_assoc', title: '专科线(文化)' },
  { key: 'art_assoc', title: '专科线(术科)' },
];

function isScoreCellDisabled(rowDef: ScoreLineRowDef, colKey: ScoreLineColKey): boolean {
  if (rowDef.rowType === 'normal') {
    return colKey === 'art_ug' || colKey === 'art_assoc';
  }
  if (rowDef.rowType === 'art' || rowDef.rowType === 'opera') {
    return colKey === 'special';
  }
  return false;
}

function createInitialScoreLines(): Record<string, Record<string, number | null>> {
  const result: Record<string, Record<string, number | null>> = {};
  for (const rowDef of scoreLineRowDefs) {
    const row: Record<string, number | null> = {};
    for (const colDef of scoreLineColDefs) {
      row[colDef.key] = isScoreCellDisabled(rowDef, colDef.key) ? null : null;
    }
    result[rowDef.key] = row;
  }
  return result;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function GaokaoImportPage() {
  const navigate = useNavigate();
  const [form] = Form.useForm();

  // Wizard state
  const [currentStep, setCurrentStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  // Navigation guard: warn on browser refresh/close when form is dirty
  useImportGuard(currentStep > 0);

  // Step 2 config
  const [scoreLineValues, setScoreLineValues] = useState<Record<string, Record<string, number | null>>>(createInitialScoreLines);

  // Controlled file lists for upload fields
  const [scoreFileList, setScoreFileList] = useState<UploadFile[]>([]);
  const [teacherFileList, setTeacherFileList] = useState<UploadFile[]>([]);

  // Preview state
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewData, setPreviewData] = useState<GaokaoPreviewResponse | null>(null);

  // ---- Score line helpers -------------------------------------------------

  const handleScoreLineChange = useCallback(
    (rowKey: string, colKey: string, value: number | null) => {
      setScoreLineValues((prev) => ({
        ...prev,
        [rowKey]: {
          ...prev[rowKey],
          [colKey]: value,
        },
      }));
    },
    [],
  );

  // ---- Step navigation ----------------------------------------------------

  const handleNextFromInfo = async () => {
    try {
      await form.validateFields(['cohort_year', 'score_file', 'teacher_file']);

      const scoreFile = scoreFileList[0]?.originFileObj as File | undefined;
      const teacherFile = teacherFileList[0]?.originFileObj as File | undefined;
      if (!scoreFile || !teacherFile) return;

      setPreviewLoading(true);
      try {
        const preview = await previewGaokaoExam(scoreFile, teacherFile);
        setPreviewData(preview);
        setCurrentStep(1);
      } catch (err: unknown) {
        const detail =
          err && typeof err === 'object' && 'response' in err
            ? (err as { response?: { data?: { detail?: string } } }).response?.data?.detail
            : undefined;
        message.error(detail || '文件预览失败');
      } finally {
        setPreviewLoading(false);
      }
    } catch {
      // validation errors are shown by antd Form
    }
  };

  const handleConfirmPreview = () => {
    setCurrentStep(2);
  };

  const handlePrev = () => {
    if (currentStep === 1) setPreviewData(null);
    setCurrentStep((prev) => prev - 1);
  };

  // ---- Final submit -------------------------------------------------------

  const handleFinish = async () => {
    setSubmitting(true);
    try {
      const values = await form.validateFields();

      const formData = new FormData();
      formData.append('cohort_year', values.cohort_year);

      const scoreFile = scoreFileList[0]?.originFileObj as File | undefined;
      const teacherFile = teacherFileList[0]?.originFileObj as File | undefined;

      if (scoreFile) formData.append('score_file', scoreFile);
      if (teacherFile) formData.append('teacher_file', teacherFile);

      formData.append('score_lines', JSON.stringify(scoreLineValues));

      const { data } = await api.post<{ exam_id: number }>('/gaokao/exams', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      message.success('导入成功');
      navigate(`/gaokao/${data.exam_id}/dashboard`);
    } catch (err: unknown) {
      const detail =
        err && typeof err === 'object' && 'response' in err
          ? (err as { response?: { data?: { detail?: string } } }).response?.data?.detail
          : undefined;
      message.error(detail || '导入失败，请检查文件格式');
    } finally {
      setSubmitting(false);
    }
  };

  // ---- Score line table renderer ------------------------------------------

  const renderScoreLineTable = () => {
    const columns = [
      {
        title: '类别',
        dataIndex: 'label',
        key: 'label',
        width: 120,
        render: (label: string) => <strong>{label}</strong>,
      },
      ...scoreLineColDefs.map((colDef) => ({
        title: colDef.title,
        key: colDef.key,
        width: 120,
        render: (_: unknown, record: ScoreLineRowDef) => {
          if (record.rowType === 'opera' && (colDef.key === 'art_ug' || colDef.key === 'art_assoc')) {
            return <Tag color="green">{'合格'}</Tag>;
          }
          const disabled = isScoreCellDisabled(record, colDef.key);
          if (disabled) {
            return <Text type="secondary">/</Text>;
          }
          return (
            <InputNumber
              size="small"
              style={{ width: '100%' }}
              placeholder="0"
              min={0}
              max={750}
              value={scoreLineValues[record.key]?.[colDef.key]}
              onChange={(val) => handleScoreLineChange(record.key, colDef.key, val)}
            />
          );
        },
      })),
    ];

    return (
      <Table
        columns={columns}
        dataSource={scoreLineRowDefs}
        rowKey="key"
        pagination={false}
        size="small"
        bordered
        style={{ marginTop: 12 }}
      />
    );
  };

  // =========================================================================
  // Render
  // =========================================================================

  return (
    <div className="page-container">
      <Steps
        current={currentStep}
        style={{ marginBottom: 16, flexShrink: 0 }}
        items={[
          { title: '届别信息' },
          { title: '上传预览' },
          { title: '分数线配置' },
        ]}
      />

      <Card style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
        styles={{ body: { flex: 1, overflow: 'auto' } }}>
        {/* ---- Step 0: Cohort Info ---- */}
        <div style={{ display: currentStep === 0 ? undefined : 'none' }}>
          <Title level={5} style={{ marginBottom: 24 }}>
            {'届别信息'}
          </Title>
          <Form form={form} layout="vertical" preserve>
            <Form.Item
              name="cohort_year"
              label={'届别'}
              rules={[{ required: true, message: '请选择届别' }]}
            >
              <Select
                options={cohortOptions}
                placeholder={'请选择届别（如 2025 届）'}
                showSearch
                filterOption={(input, option) =>
                  (option?.label as string)?.includes(input)
                }
              />
            </Form.Item>

            {/* Gaokao score file upload */}
            <Form.Item
              name="score_file"
              label={'高考成绩文件'}
              rules={[{ required: true, message: '请上传高考成绩文件' }]}
              extra={
                <Button
                  type="link"
                  size="small"
                  icon={<DownloadOutlined />}
                  style={{ padding: 0, marginTop: 4 }}
                  onClick={() => window.open('/api/templates/gaokao-scores')}
                >
                  {'下载高考成绩模板'}
                </Button>
              }
            >
              <Upload.Dragger
                fileList={scoreFileList}
                onChange={(info) => {
                  const latest = info.fileList.slice(-1);
                  setScoreFileList(latest);
                  form.setFieldsValue({ score_file: latest });
                }}
                beforeUpload={() => false}
                accept=".xlsx,.xls"
                maxCount={1}
              >
                <p className="ant-upload-drag-icon">
                  <InboxOutlined />
                </p>
                <p className="ant-upload-text">{'点击或拖拽文件到此区域上传'}</p>
                <p className="ant-upload-hint">{'支持 .xlsx / .xls 格式'}</p>
              </Upload.Dragger>
            </Form.Item>

            {/* Teacher file upload */}
            <Form.Item
              name="teacher_file"
              label={'教师任课表'}
              rules={[{ required: true, message: '请上传教师任课表' }]}
              extra={
                <Button
                  type="link"
                  size="small"
                  icon={<DownloadOutlined />}
                  style={{ padding: 0, marginTop: 4 }}
                  onClick={() => window.open('/api/templates/teacher')}
                >
                  {'下载教师任课模板'}
                </Button>
              }
            >
              <Upload.Dragger
                fileList={teacherFileList}
                onChange={(info) => {
                  const latest = info.fileList.slice(-1);
                  setTeacherFileList(latest);
                  form.setFieldsValue({ teacher_file: latest });
                }}
                beforeUpload={() => false}
                accept=".xlsx,.xls"
                maxCount={1}
              >
                <p className="ant-upload-drag-icon">
                  <InboxOutlined />
                </p>
                <p className="ant-upload-text">{'点击或拖拽文件到此区域上传'}</p>
                <p className="ant-upload-hint">{'支持 .xlsx / .xls 格式'}</p>
              </Upload.Dragger>
            </Form.Item>
          </Form>

          <div style={{ textAlign: 'right', marginTop: 24 }}>
            <Button type="primary" size="large" onClick={handleNextFromInfo} loading={previewLoading}>
              {'下一步'}
            </Button>
          </div>
        </div>

        {/* ---- Step 1: Upload Preview ---- */}
        {currentStep === 1 && (
          <div>
            <Title level={5} style={{ marginBottom: 24 }}>
              {'上传预览'}
            </Title>

            {previewLoading && (
              <Alert type="info" showIcon message={'正在解析文件…'} style={{ marginBottom: 16 }} />
            )}

            {previewData && !previewLoading && (
              <>
                <Alert
                  type={previewData.abnormals.length > 0 ? 'error' : 'success'}
                  showIcon
                  icon={previewData.abnormals.length > 0 ? <CloseCircleFilled /> : <CheckCircleFilled />}
                  message={`文件解析成功！共解析 ${previewData.student_count} 条学生记录，${previewData.class_count} 个班级`}
                  style={{ marginBottom: 16 }}
                />

                <Space size={[8, 8]} wrap style={{ marginBottom: 16 }}>
                  <Tag icon={<CheckCircleFilled />} color="success">
                    {`${previewData.student_count} 名学生`}
                  </Tag>
                  {previewData.warnings.length > 0 && (
                    <Tag icon={<WarningFilled />} color="warning">
                      {`${previewData.warnings.length} 条提醒`}
                    </Tag>
                  )}
                  {previewData.abnormals.length > 0 && (
                    <Tag icon={<CloseCircleFilled />} color="error">
                      {`${previewData.abnormals.length} 条异常`}
                    </Tag>
                  )}
                </Space>

                {previewData.abnormals.length > 0 && (
                  <Alert
                    type="error"
                    showIcon
                    message="数据异常"
                    description={previewData.abnormals.slice(0, 5).join('；')}
                    style={{ marginBottom: 16 }}
                  />
                )}

                <div style={{ overflowX: 'auto' }}>
                  <Table
                    columns={previewColumns}
                    dataSource={previewData.sample_rows}
                    rowKey="key"
                    pagination={false}
                    size="small"
                    bordered
                    scroll={{ x: 1000 }}
                  />
                </div>
                <Text type="secondary" style={{ display: 'block', marginTop: 8 }}>
                  {`以上为前 ${previewData.sample_rows.length} 条预览数据`}
                </Text>
              </>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 24 }}>
              <Button size="large" onClick={handlePrev}>
                {'上一步'}
              </Button>
              <Button
                type="primary"
                size="large"
                onClick={handleConfirmPreview}
                disabled={previewLoading || (previewData?.abnormals.length ?? 0) > 0}
              >
                {'确认'}
              </Button>
            </div>
          </div>
        )}

        {/* ---- Step 2: Score Line Config ---- */}
        {currentStep === 2 && (
          <div>
            <Title level={5} style={{ marginBottom: 24 }}>
              {'分数线配置'}
            </Title>
            <Text type="secondary" style={{ marginBottom: 8, display: 'block' }}>
              {'广东省高考分数线（留空则不进行该类别分析）'}
            </Text>

            {renderScoreLineTable()}

            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 24 }}>
              <Button size="large" onClick={handlePrev}>
                {'上一步'}
              </Button>
              <Button
                type="primary"
                size="large"
                loading={submitting}
                onClick={handleFinish}
              >
                {'完成导入'}
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
