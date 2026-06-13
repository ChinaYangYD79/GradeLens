import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Table, Button, Card, Popconfirm, message, Space } from 'antd';
import { PlusOutlined, EyeOutlined, DeleteOutlined, RiseOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { fetchGaokaoExams, deleteGaokaoExam } from '../../api/gaokao';
import type { GaokaoExam } from '../../types';
import EmptyState from '../../components/EmptyState';

export default function GaokaoListPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: exams, isLoading } = useQuery({
    queryKey: ['gaokao-exams'],
    queryFn: fetchGaokaoExams,
  });

  const deleteMutation = useMutation({
    mutationFn: deleteGaokaoExam,
    onSuccess: () => {
      message.success('删除成功');
      queryClient.invalidateQueries({ queryKey: ['gaokao-exams'] });
    },
    onError: () => {
      message.error('删除失败');
    },
  });

  const columns: ColumnsType<GaokaoExam> = [
    {
      title: '届别',
      dataIndex: 'cohort_year',
      key: 'cohort_year',
      render: (text: string, record: GaokaoExam) => (
        <a onClick={() => navigate(`/gaokao/${record.id}/dashboard`)}>{text}届</a>
      ),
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
      render: (_: unknown, record: GaokaoExam) => (
        <Space>
          <Button
            type="link"
            size="small"
            icon={<EyeOutlined />}
            onClick={() => navigate(`/gaokao/${record.id}/dashboard`)}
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
        title="高考考试成绩分析"
        extra={
          <Space>
            <Button
              icon={<RiseOutlined />}
              onClick={() => navigate('/gaokao/trend')}
            >
              跨年度趋势对比
            </Button>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => navigate('/gaokao/import')}
            >
              + 导入新一届
            </Button>
          </Space>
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
            emptyText: <EmptyState description="暂无高考数据，请先导入新一届" />,
          }}
          pagination={exams && exams.length > 10 ? { pageSize: 10 } : false}
          scroll={{ y: 'calc(100vh - 280px)' }}
        />
      </Card>
    </div>
  );
}
