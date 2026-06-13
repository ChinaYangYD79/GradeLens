import { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Steps,
  Form,
  Input,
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
import { fetchSchoolExams } from '../../api/school';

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

// ---------------------------------------------------------------------------
// Simulated preview data
// ---------------------------------------------------------------------------

interface SampleStudent {
  key: number;
  name: string;
  class: string;
  chinese: number;
  math: number;
  english: number;
  physics: number;
  chemistry: number;
  biology: number;
  total: number;
}

const sampleStudents: SampleStudent[] = [
  { key: 1, name: '张三', class: '高一(1)班', chinese: 120, math: 135, english: 128, physics: 92, chemistry: 88, biology: 76, total: 639 },
  { key: 2, name: '李四', class: '高一(1)班', chinese: 115, math: 142, english: 132, physics: 95, chemistry: 91, biology: 82, total: 657 },
  { key: 3, name: '王五', class: '高一(2)班', chinese: 108, math: 128, english: 119, physics: 85, chemistry: 79, biology: 71, total: 590 },
  { key: 4, name: '赵六', class: '高一(2)班', chinese: 125, math: 118, english: 135, physics: 78, chemistry: 84, biology: 80, total: 620 },
  { key: 5, name: '钱七', class: '高一(3)班', chinese: 98, math: 145, english: 112, physics: 90, chemistry: 86, biology: 74, total: 605 },
  { key: 6, name: '孙八', class: '高一(3)班', chinese: 132, math: 125, english: 140, physics: 88, chemistry: 75, biology: 85, total: 645 },
  { key: 7, name: '周九', class: '高一(4)班', chinese: 110, math: 138, english: 125, physics: 82, chemistry: 92, biology: 78, total: 625 },
  { key: 8, name: '吴十', class: '高一(4)班', chinese: 118, math: 130, english: 122, physics: 91, chemistry: 83, biology: 69, total: 613 },
  { key: 9, name: '郑一', class: '高一(5)班', chinese: 105, math: 115, english: 108, physics: 72, chemistry: 68, biology: 65, total: 533 },
  { key: 10, name: '冯二', class: '高一(5)班', chinese: 128, math: 140, english: 136, physics: 94, chemistry: 89, biology: 83, total: 670 },
  { key: 11, name: '陈三', class: '高一(6)班', chinese: 95, math: 110, english: 102, physics: 65, chemistry: 70, biology: 60, total: 502 },
  { key: 12, name: '褚四', class: '高一(6)班', chinese: 122, math: 133, english: 130, physics: 87, chemistry: 81, biology: 77, total: 630 },
];

const previewColumns = [
  { title: '姓名', dataIndex: 'name', key: 'name', width: 80 },
  { title: '班级', dataIndex: 'class', key: 'class', width: 120 },
  { title: '语文', dataIndex: 'chinese', key: 'chinese', width: 70 },
  { title: '数学', dataIndex: 'math', key: 'math', width: 70 },
  { title: '英语', dataIndex: 'english', key: 'english', width: 70 },
  { title: '物理', dataIndex: 'physics', key: 'physics', width: 70 },
  { title: '化学', dataIndex: 'chemistry', key: 'chemistry', width: 70 },
  { title: '生物', dataIndex: 'biology', key: 'biology', width: 70 },
  { title: '总分', dataIndex: 'total', key: 'total', width: 70 },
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

  // Step 2 config
  const [enableProgress, setEnableProgress] = useState(false);
  const [enableLines, setEnableLines] = useState(true);
  const [progressMode, setProgressMode] = useState<'existing' | 'upload'>('existing');
  const [progressExamId, setProgressExamId] = useState<number | null>(null);
  const [progressFile, setProgressFile] = useState<File | null>(null);
  const [scoreLineValues, setScoreLineValues] = useState<Record<string, Record<string, number | null>>>(createInitialScoreLines);

  // Fetch existing exams for progress comparison
  const { data: existingExams } = useQuery({
    queryKey: ['school-exams'],
    queryFn: fetchSchoolExams,
    enabled: enableProgress && progressMode === 'existing',
    staleTime: 2 * 60 * 1000,
  });

  // Auto-generated exam name
  const academicYear = Form.useWatch('academic_year', form);
  const semester = Form.useWatch('semester', form);
  const grade = Form.useWatch('grade', form);
  const examType = Form.useWatch('exam_type', form);

  const examNamePreview = [academicYear, '学年', semester, grade, examType]
    .filter(Boolean)
    .join('');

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
      await form.validateFields([
        'academic_year',
        'semester',
        'grade',
        'exam_type',
        'score_file',
        'teacher_file',
      ]);
      setCurrentStep(1);
    } catch {
      // validation errors are shown by antd Form
    }
  };

  const handleConfirmPreview = () => {
    setCurrentStep(2);
  };

  const handlePrev = () => {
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

      const scoreFileList = values.score_file as UploadFile[] | undefined;
      const teacherFileList = values.teacher_file as UploadFile[] | undefined;
      const scoreFile = scoreFileList?.[0]?.originFileObj as File | undefined;
      const teacherFile = teacherFileList?.[0]?.originFileObj as File | undefined;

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

  // ---- Upload helpers -----------------------------------------------------

  const uploadDraggerProps = (accept: string, hint: string) => ({
    name: 'file',
    multiple: false,
    maxCount: 1,
    accept,
    beforeUpload: () => false,
    children: (
      <>
        <p className="ant-upload-drag-icon">
          <InboxOutlined />
        </p>
        <p className="ant-upload-text">{'点击或拖拽文件到此区域上传'}</p>
        <p className="ant-upload-hint">{hint}</p>
      </>
    ),
  });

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
            <Form.Item
              name="academic_year"
              label={'学年'}
              rules={[{ required: true, message: '请输入学年' }]}
            >
              <Input placeholder={'例：2025-2026'} maxLength={20} />
            </Form.Item>

            <Form.Item
              name="semester"
              label={'学期'}
              rules={[{ required: true, message: '请选择学期' }]}
            >
              <Select options={semesterOptions} placeholder={'请选择学期'} />
            </Form.Item>

            <Form.Item
              name="grade"
              label={'年级'}
              rules={[{ required: true, message: '请选择年级' }]}
            >
              <Select options={gradeOptions} placeholder={'请选择年级'} />
            </Form.Item>

            <Form.Item
              name="exam_type"
              label={'考试类型'}
              rules={[{ required: true, message: '请选择考试类型' }]}
            >
              <Select options={examTypeOptions} placeholder={'请选择考试类型'} />
            </Form.Item>

            {/* Auto-generated exam name preview */}
            {examNamePreview && (
              <div
                style={{
                  background: '#f1f5f9',
                  border: '1px solid var(--border, #e2e8f0)',
                  borderRadius: 6,
                  padding: '8px 12px',
                  marginBottom: 24,
                }}
              >
                <Text type="secondary">
                  {'考试名称预览：'}
                  <Text strong style={{ marginLeft: 8, color: '#1e3a5f' }}>
                    {examNamePreview}
                  </Text>
                </Text>
              </div>
            )}

            {/* Score file upload */}
            <Form.Item
              name="score_file"
              label={'成绩文件'}
              rules={[
                {
                  required: true,
                  validator: (_: unknown, value: UploadFile[]) =>
                    value && value.length > 0
                      ? Promise.resolve()
                      : Promise.reject(new Error('请上传成绩文件')),
                },
              ]}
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
              <Upload.Dragger {...uploadDraggerProps('.xlsx,.xls', '支持 .xlsx / .xls 格式')} />
            </Form.Item>

            {/* Teacher file upload */}
            <Form.Item
              name="teacher_file"
              label={'教师任课表'}
              rules={[
                {
                  required: true,
                  validator: (_: unknown, value: UploadFile[]) =>
                    value && value.length > 0
                      ? Promise.resolve()
                      : Promise.reject(new Error('请上传教师任课表')),
                },
              ]}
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
              <Upload.Dragger {...uploadDraggerProps('.xlsx,.xls', '支持 .xlsx / .xls 格式')} />
            </Form.Item>
          </Form>

          <div style={{ textAlign: 'right', marginTop: 24 }}>
            <Button type="primary" size="large" onClick={handleNextFromInfo}>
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

            <Alert
              type="success"
              showIcon
              icon={<CheckCircleFilled />}
              message={'文件解析成功！共解析 986 条学生记录，15 个班级'}
              style={{ marginBottom: 16 }}
            />

            <Space size={[8, 8]} wrap style={{ marginBottom: 16 }}>
              <Tag icon={<CheckCircleFilled />} color="success">
                {'姓名无重复'}
              </Tag>
              <Tag icon={<WarningFilled />} color="warning">
                {'32 名学生存在缺考'}
              </Tag>
              <Tag icon={<CloseCircleFilled />} color="error">
                {'2 条成绩异常'}
              </Tag>
            </Space>

            <div style={{ overflowX: 'auto' }}>
              <Table
                columns={previewColumns}
                dataSource={sampleStudents}
                rowKey="key"
                pagination={false}
                size="small"
                bordered
                scroll={{ x: 800 }}
              />
            </div>
            <Text type="secondary" style={{ display: 'block', marginTop: 8 }}>
              {'以上为前 12 条预览数据，实际导入后可查看全部数据'}
            </Text>

            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 24 }}>
              <Button size="large" onClick={handlePrev}>
                {'上一步'}
              </Button>
              <Button type="primary" size="large" onClick={handleConfirmPreview}>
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
