import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Table, Button, Card, Popconfirm, message, Space, Tag } from 'antd';
import { PlusOutlined, EyeOutlined, DeleteOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { fetchSchoolExams, deleteSchoolExam } from '../../api/school';
import type { SchoolExam } from '../../types';
import EmptyState from '../../components/EmptyState';

export default function SchoolListPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: exams, isLoading } = useQuery({
    queryKey: ['school-exams'],
    queryFn: fetchSchoolExams,
  });

  const deleteMutation = useMutation({
    mutationFn: deleteSchoolExam,
    onSuccess: () => {
      message.success('删除成功');
      queryClient.invalidateQueries({ queryKey: ['school-exams'] });
    },
    onError: () => {
      message.error('删除失败');
    },
  });

  const columns: ColumnsType<SchoolExam> = [
    {
      title: '考试名称',
      dataIndex: 'exam_name',
      key: 'exam_name',
      render: (text: string, record: SchoolExam) => (
        <a onClick={() => navigate(`/school/${record.id}/dashboard`)}>{text}</a>
      ),
    },
    {
      title: '年级',
      dataIndex: 'grade',
      key: 'grade',
    },
    {
      title: '考试类型',
      dataIndex: 'exam_type',
      key: 'exam_type',
      render: (val: string) => <Tag>{val}</Tag>,
    },
    {
      title: '考生数',
      dataIndex: 'student_count',
      key: 'student_count',
    },
    {
      title: '导入时间',
      dataIndex: 'import_time',
      key: 'import_time',
    },
    {
      title: '操作',
      key: 'actions',
      width: 160,
      render: (_: unknown, record: SchoolExam) => (
        <Space>
          <Button
            type="link"
            size="small"
            icon={<EyeOutlined />}
            onClick={() => navigate(`/school/${record.id}/dashboard`)}
          >
            查看
          </Button>
          <Popconfirm
            title="确认删除"
            description="删除后数据不可恢复，确定要删除吗？"
            onConfirm={() => deleteMutation.mutate(record.id)}
            okText="确定"
            cancelText="取消"
          >
            <Button type="link" size="small" danger icon={<DeleteOutlined />} loading={deleteMutation.isPending} disabled={deleteMutation.isPending}>
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div className="page-container">
      <Card
        title="校际考试成绩分析"
        extra={
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => navigate('/school/import')}
          >
            + 导入新考试
          </Button>
        }
        style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}
        styles={{ body: { flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' } }}
      >
        <Table
          columns={columns}
          dataSource={exams}
          rowKey="id"
          loading={isLoading}
          locale={{
            emptyText: <EmptyState description="暂无考试数据，请先导入新考试" />,
          }}
          pagination={exams && exams.length > 10 ? { pageSize: 10 } : false}
          scroll={{ y: 'calc(100vh - 280px)' }}
        />
      </Card>
    </div>
  );
}
