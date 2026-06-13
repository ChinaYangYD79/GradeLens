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

const { Text, Title } = Typography;

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const cohortOptions = Array.from({ length: 27 }, (_, i) => {
  const year = 2000 + i;
  return { label: `${year} 届`, value: String(year) };
});

// ---------------------------------------------------------------------------
// Simulated preview data (gaokao columns)
// ---------------------------------------------------------------------------

interface SampleGaokaoStudent {
  key: number;
  name: string;
  class_no: number;
  category: string;
  combo: string;
  language: string;
  chinese: number;
  math: number;
  foreign_lang: number;
  total: number;
}

const sampleGaokaoStudents: SampleGaokaoStudent[] = [
  { key: 1, name: '张三', class_no: 1, category: '普通类', combo: '物化生', language: '英语', chinese: 120, math: 135, foreign_lang: 128, total: 639 },
  { key: 2, name: '李四', class_no: 1, category: '普通类', combo: '物化生', language: '英语', chinese: 115, math: 142, foreign_lang: 132, total: 657 },
  { key: 3, name: '王五', class_no: 2, category: '普通类', combo: '历政地', language: '日语', chinese: 108, math: 128, foreign_lang: 119, total: 590 },
  { key: 4, name: '赵六', class_no: 2, category: '普通类', combo: '物化地', language: '英语', chinese: 125, math: 118, foreign_lang: 135, total: 620 },
  { key: 5, name: '钱七', class_no: 3, category: '普通类', combo: '历政生', language: '英语', chinese: 98, math: 145, foreign_lang: 112, total: 605 },
  { key: 6, name: '孙八', class_no: 3, category: '术科类', combo: '美术', language: '英语', chinese: 132, math: 125, foreign_lang: 140, total: 645 },
  { key: 7, name: '周九', class_no: 4, category: '术科类', combo: '体育', language: '日语', chinese: 110, math: 138, foreign_lang: 125, total: 625 },
  { key: 8, name: '吴十', class_no: 4, category: '普通类', combo: '物化生', language: '英语', chinese: 118, math: 130, foreign_lang: 122, total: 613 },
  { key: 9, name: '郑一', class_no: 5, category: '术科类', combo: '音乐', language: '英语', chinese: 105, math: 115, foreign_lang: 108, total: 533 },
  { key: 10, name: '冯二', class_no: 5, category: '普通类', combo: '物化政', language: '英语', chinese: 128, math: 140, foreign_lang: 136, total: 670 },
  { key: 11, name: '陈三', class_no: 6, category: '术科类', combo: '舞蹈', language: '日语', chinese: 95, math: 110, foreign_lang: 102, total: 502 },
  { key: 12, name: '褚四', class_no: 6, category: '普通类', combo: '历政地', language: '英语', chinese: 122, math: 133, foreign_lang: 130, total: 630 },
];

const previewColumns = [
  { title: '姓名', dataIndex: 'name', key: 'name', width: 70 },
  { title: '班级', dataIndex: 'class_no', key: 'class_no', width: 70, render: (v: number) => `${v} 班` },
  { title: '考生类别', dataIndex: 'category', key: 'category', width: 90 },
  { title: '选科组合', dataIndex: 'combo', key: 'combo', width: 100 },
  { title: '语种', dataIndex: 'language', key: 'language', width: 70 },
  { title: '语文', dataIndex: 'chinese', key: 'chinese', width: 70 },
  { title: '数学', dataIndex: 'math', key: 'math', width: 70 },
  { title: '外语', dataIndex: 'foreign_lang', key: 'foreign_lang', width: 70 },
  { title: '总分', dataIndex: 'total', key: 'total', width: 70 },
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

  // Step 2 config
  const [scoreLineValues, setScoreLineValues] = useState<Record<string, Record<string, number | null>>>(createInitialScoreLines);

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
      formData.append('cohort_year', values.cohort_year);

      const scoreFileList = values.score_file as UploadFile[] | undefined;
      const teacherFileList = values.teacher_file as UploadFile[] | undefined;
      const scoreFile = scoreFileList?.[0]?.originFileObj as File | undefined;
      const teacherFile = teacherFileList?.[0]?.originFileObj as File | undefined;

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
              rules={[
                {
                  required: true,
                  validator: (_: unknown, value: UploadFile[]) =>
                    value && value.length > 0
                      ? Promise.resolve()
                      : Promise.reject(new Error('请上传高考成绩文件')),
                },
              ]}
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
                dataSource={sampleGaokaoStudents}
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
