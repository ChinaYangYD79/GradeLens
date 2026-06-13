import { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Steps,
  Form,
  Select,
  Upload,
  Button,
  Card,
  Alert,
  Table,
  Checkbox,
  Radio,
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
import { fetchSchoolExams, previewSchoolExam } from '../../api/school';
import { useImportGuard } from '../../hooks/useImportGuard';
import type { PreviewResponse } from '../../types';

const { Text, Title } = Typography;

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const semesterOptions = [
  { label: '第一学期', value: '第一学期' },
  { label: '第二学期', value: '第二学期' },
];

const gradeOptions = [
  { label: '高一', value: '高一' },
  { label: '高二', value: '高二' },
  { label: '高三', value: '高三' },
];

const examTypeOptions = [
  { label: '月考', value: '月考' },
  { label: '期中考试', value: '期中考试' },
  { label: '期末考试', value: '期末考试' },
  { label: '联考', value: '联考' },
];

function generateAcademicYearOptions() {
  const currentYear = new Date().getFullYear();
  const options = [];
  for (let y = 1990; y <= currentYear + 3; y++) {
    const label = `${y}-${y + 1}`;
    options.push({ label, value: label });
  }
  return options;
}

// Preview table columns — maps to PreviewSampleRow fields
const previewColumns = [
  { title: '姓名', dataIndex: 'name', key: 'name', width: 70 },
  { title: '班级', dataIndex: 'class_no', key: 'class_no', width: 70 },
  { title: '类别', dataIndex: 'category', key: 'category', width: 80 },
  { title: '语种', dataIndex: 'language', key: 'language', width: 60 },
  { title: '选科', dataIndex: 'combo', key: 'combo', width: 80 },
  { title: '语文', dataIndex: 'yuwen', key: 'yuwen', width: 60 },
  { title: '数学', dataIndex: 'shuxue', key: 'shuxue', width: 60 },
  { title: '英语', dataIndex: 'yingyu', key: 'yingyu', width: 60 },
  { title: '日语', dataIndex: 'riyu', key: 'riyu', width: 60 },
  { title: '物理', dataIndex: 'wuli', key: 'wuli', width: 60 },
  { title: '历史', dataIndex: 'lishi', key: 'lishi', width: 60 },
  { title: '化学', dataIndex: 'huaxue', key: 'huaxue', width: 60 },
  { title: '生物', dataIndex: 'shengwu', key: 'shengwu', width: 60 },
  { title: '政治', dataIndex: 'zhengzhi', key: 'zhengzhi', width: 60 },
  { title: '地理', dataIndex: 'dili', key: 'dili', width: 60 },
];

// ---------------------------------------------------------------------------
// Score-line table definitions
// ---------------------------------------------------------------------------

interface ScoreLineRowDef {
  key: string;
  label: string;
}

const scoreLineRowDefs: ScoreLineRowDef[] = [
  { key: 'normal_history', label: '普通历史' },
  { key: 'normal_physics', label: '普通物理' },
  { key: 'art_history', label: '术科历史' },
  { key: 'art_physics', label: '术科物理' },
  { key: 'gangaotai', label: '港澳台' },
];

type ScoreLineColKey = 'special' | 'culture_ug' | 'art_ug' | 'culture_assoc' | 'art_assoc';

const scoreLineColDefs: { key: ScoreLineColKey; title: string }[] = [
  { key: 'special', title: '特控线' },
  { key: 'culture_ug', title: '本科线(文化)' },
  { key: 'art_ug', title: '本科线(术科)' },
  { key: 'culture_assoc', title: '专科线(文化)' },
  { key: 'art_assoc', title: '专科线(术科)' },
];

function isScoreCellDisabled(rowKey: string, colKey: ScoreLineColKey): boolean {
  if (rowKey === 'normal_history' || rowKey === 'normal_physics') {
    return colKey === 'art_ug' || colKey === 'art_assoc';
  }
  if (rowKey === 'art_history' || rowKey === 'art_physics') {
    return colKey === 'culture_ug' || colKey === 'culture_assoc';
  }
  if (rowKey === 'gangaotai') {
    return colKey === 'art_ug' || colKey === 'art_assoc';
  }
  return false;
}

function createInitialScoreLines(): Record<string, Record<string, number | null>> {
  const result: Record<string, Record<string, number | null>> = {};
  for (const rowDef of scoreLineRowDefs) {
    const row: Record<string, number | null> = {};
    for (const colDef of scoreLineColDefs) {
      row[colDef.key] = isScoreCellDisabled(rowDef.key, colDef.key) ? null : null;
    }
    result[rowDef.key] = row;
  }
  return result;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function SchoolImportPage() {
  const navigate = useNavigate();
  const [form] = Form.useForm();

  // Wizard state
  const [currentStep, setCurrentStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  // Navigation guard: warn on browser refresh/close when form is dirty
  useImportGuard(currentStep > 0);

  // Step 2 config
  const [enableProgress, setEnableProgress] = useState(false);
  const [enableLines, setEnableLines] = useState(true);
  const [progressMode, setProgressMode] = useState<'existing' | 'upload'>('existing');
  const [progressExamId, setProgressExamId] = useState<number | null>(null);
  const [progressFile, setProgressFile] = useState<File | null>(null);
  const [scoreLineValues, setScoreLineValues] = useState<Record<string, Record<string, number | null>>>(createInitialScoreLines);

  // Controlled file lists for upload fields
  const [scoreFileList, setScoreFileList] = useState<UploadFile[]>([]);
  const [teacherFileList, setTeacherFileList] = useState<UploadFile[]>([]);

  // Preview state
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewData, setPreviewData] = useState<PreviewResponse | null>(null);

  // Fetch existing exams for progress comparison
  const { data: existingExams } = useQuery({
    queryKey: ['school-exams'],
    queryFn: fetchSchoolExams,
    enabled: enableProgress && progressMode === 'existing',
    staleTime: 2 * 60 * 1000,
  });

  // ---- Step navigation ----------------------------------------------------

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
      await form.validateFields([
        'academic_year',
        'semester',
        'grade',
        'exam_type',
        'score_file',
        'teacher_file',
      ]);

      // Send files to preview API
      const scoreFile = scoreFileList[0]?.originFileObj as File | undefined;
      const teacherFile = teacherFileList[0]?.originFileObj as File | undefined;
      if (!scoreFile || !teacherFile) return;

      setPreviewLoading(true);
      try {
        const preview = await previewSchoolExam(scoreFile, teacherFile);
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
      formData.append('academic_year', values.academic_year);
      formData.append('semester', values.semester);
      formData.append('grade', values.grade);
      formData.append('exam_type', values.exam_type);

      const scoreFile = scoreFileList[0]?.originFileObj as File | undefined;
      const teacherFile = teacherFileList[0]?.originFileObj as File | undefined;

      if (scoreFile) formData.append('score_file', scoreFile);
      if (teacherFile) formData.append('teacher_file', teacherFile);

      formData.append('enable_progress', String(enableProgress));
      formData.append('enable_lines', String(enableLines));

      if (enableProgress && progressMode === 'existing' && progressExamId) {
        formData.append('progress_base_exam_id', String(progressExamId));
      }
      if (enableProgress && progressMode === 'upload' && progressFile) {
        formData.append('progress_base_file', progressFile);
      }

      if (enableLines) {
        formData.append('score_lines', JSON.stringify(scoreLineValues));
      }

      const { data } = await api.post<{ exam_id: number }>('/school/exams', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      message.success('导入成功');
      navigate(`/school/${data.exam_id}/dashboard`);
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
        width: 100,
        render: (label: string) => <strong>{label}</strong>,
      },
      ...scoreLineColDefs.map((colDef) => ({
        title: colDef.title,
        key: colDef.key,
        width: 130,
        render: (_: unknown, record: ScoreLineRowDef) => {
          const disabled = isScoreCellDisabled(record.key, colDef.key);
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
          { title: '考试信息' },
          { title: '上传预览' },
          { title: '分析配置' },
        ]}
      />

      <Card style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
        styles={{ body: { flex: 1, overflow: 'auto' } }}>
        {/* ---- Step 0: Exam Info ---- */}
        <div style={{ display: currentStep === 0 ? undefined : 'none' }}>
          <Title level={5} style={{ marginBottom: 24 }}>
            {'考试信息'}
          </Title>
          <Form form={form} layout="vertical" preserve>
            {/* 学年 | 学期 | 年级 | 考试类型 — inline row */}
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 0,
                marginBottom: 24,
              }}
            >
              <Form.Item
                name="academic_year"
                label={'学年'}
                rules={[{ required: true, message: '请选择学年' }]}
                style={{ flex: 1, marginBottom: 0 }}
              >
                <Select
                  options={generateAcademicYearOptions()}
                  placeholder={'请选择'}
                  showSearch
                  filterOption={(input, option) =>
                    (option?.label as string)?.includes(input)
                  }
                />
              </Form.Item>

              <Text
                type="secondary"
                style={{ padding: '30px 12px 0', fontSize: 18, lineHeight: '32px' }}
              >
                |
              </Text>

              <Form.Item
                name="semester"
                label={'学期'}
                rules={[{ required: true, message: '请选择学期' }]}
                style={{ flex: 1, marginBottom: 0 }}
              >
                <Select options={semesterOptions} placeholder={'请选择'} />
              </Form.Item>

              <Text
                type="secondary"
                style={{ padding: '30px 12px 0', fontSize: 18, lineHeight: '32px' }}
              >
                |
              </Text>

              <Form.Item
                name="grade"
                label={'年级'}
                rules={[{ required: true, message: '请选择年级' }]}
                style={{ flex: 1, marginBottom: 0 }}
              >
                <Select options={gradeOptions} placeholder={'请选择'} />
              </Form.Item>

              <Text
                type="secondary"
                style={{ padding: '30px 12px 0', fontSize: 18, lineHeight: '32px' }}
              >
                |
              </Text>

              <Form.Item
                name="exam_type"
                label={'考试类型'}
                rules={[{ required: true, message: '请选择考试类型' }]}
                style={{ flex: 1, marginBottom: 0 }}
              >
                <Select options={examTypeOptions} placeholder={'请选择'} />
              </Form.Item>
            </div>

            {/* Score file upload */}
            <Form.Item
              name="score_file"
              label={'成绩文件'}
              rules={[{ required: true, message: '请上传成绩文件' }]}
              extra={
                <Button
                  type="link"
                  size="small"
                  icon={<DownloadOutlined />}
                  style={{ padding: 0, marginTop: 4 }}
                  onClick={() => window.open('/api/templates/school-scores')}
                >
                  {'下载成绩模板'}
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
                    scroll={{ x: 900 }}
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

        {/* ---- Step 2: Analysis Config ---- */}
        {currentStep === 2 && (
          <div>
            <Title level={5} style={{ marginBottom: 24 }}>
              {'分析配置'}
            </Title>

            {/* Progress comparison */}
            <div style={{ marginBottom: 24 }}>
              <Checkbox
                checked={enableProgress}
                onChange={(e) => setEnableProgress(e.target.checked)}
              >
                {'需要进行进退步对比分析'}
              </Checkbox>

              {enableProgress && (
                <div style={{ marginTop: 12, marginLeft: 24, padding: 16, background: '#f8f9fb', borderRadius: 6 }}>
                  <Radio.Group
                    value={progressMode}
                    onChange={(e) => setProgressMode(e.target.value)}
                    style={{ marginBottom: 12, display: 'block' }}
                  >
                    <Radio value="existing">{'从已导入考试中选择'}</Radio>
                    <Radio value="upload">{'上传基点成绩文件'}</Radio>
                  </Radio.Group>

                  {progressMode === 'existing' && (
                    <Select
                      placeholder={'请选择基点考试'}
                      style={{ width: '100%', maxWidth: 400 }}
                      value={progressExamId}
                      onChange={(val) => setProgressExamId(val)}
                      options={(existingExams ?? []).map((exam) => ({
                        label: exam.exam_name,
                        value: exam.id,
                      }))}
                      allowClear
                    />
                  )}

                  {progressMode === 'upload' && (
                    <Upload.Dragger
                      maxCount={1}
                      accept=".xlsx,.xls"
                      beforeUpload={(file) => {
                        setProgressFile(file);
                        return false;
                      }}
                      onRemove={() => setProgressFile(null)}
                    >
                      <p className="ant-upload-drag-icon">
                        <InboxOutlined />
                      </p>
                      <p className="ant-upload-text">
                        {'点击或拖拽文件到此区域上传'}
                      </p>
                      <p className="ant-upload-hint">{'支持 .xlsx / .xls 格式'}</p>
                    </Upload.Dragger>
                  )}
                </div>
              )}
            </div>

            {/* Score lines */}
            <div style={{ marginBottom: 24 }}>
              <Checkbox
                checked={enableLines}
                onChange={(e) => setEnableLines(e.target.checked)}
              >
                {'需要进行模拟上线分析'}
              </Checkbox>

              {enableLines && (
                <div style={{ marginTop: 12 }}>
                  <Text type="secondary">
                    {'请输入各类别的分数线（留空则不进行该类别的上线分析）'}
                  </Text>
                  {renderScoreLineTable()}
                </div>
              )}
            </div>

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
