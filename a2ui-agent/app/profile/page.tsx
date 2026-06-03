"use client";

import React, { useState, useEffect } from "react";
import {
  Layout, Card, Form, Input, Button, Typography, message, Divider,
  Tag, Row, Col, Popconfirm, Space, Alert,
} from "antd";
import {
  UserOutlined, SaveOutlined, RobotOutlined, PlusOutlined,
  DeleteOutlined, ArrowLeftOutlined, HomeOutlined,
} from "@ant-design/icons";
import { AppHeader } from "@/components/common/AppHeader";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";

const { Content } = Layout;
const { Title, Text, Paragraph } = Typography;
const { TextArea } = Input;

const STORAGE_KEY = "a2ui-user-profile";

interface CustomField {
  key: string;
  label: string;
  value: string;
}

interface UserProfile {
  name: string;
  email: string;
  phone: string;
  location: string;
  title: string;
  company: string;
  website: string;
  wechat: string;
  skills: string;
  bio: string;
  education: string;
  experience: string;
  languages: string;
  interests: string;
  customFields: CustomField[];
  updatedAt: string;
}

function loadProfile(): UserProfile | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    return { ...getDefaultProfile(), ...p, customFields: p.customFields ?? [] };
  } catch {
    return null;
  }
}

function getDefaultProfile(): UserProfile {
  return {
    name: "", email: "", phone: "", location: "",
    title: "", company: "", website: "", wechat: "",
    skills: "", bio: "", education: "", experience: "",
    languages: "", interests: "",
    customFields: [],
    updatedAt: "",
  };
}

function saveProfile(profile: UserProfile) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch { /* storage full */ }
}

const FIELD_LIST = [
  { name: "name", label: "姓名", span: 12, placeholder: "你的姓名" },
  { name: "title", label: "职位/头衔", span: 12, placeholder: "产品经理 / 全栈工程师" },
  { name: "email", label: "邮箱", span: 12, placeholder: "your@email.com" },
  { name: "phone", label: "电话", span: 12, placeholder: "手机号码" },
  { name: "location", label: "城市", span: 8, placeholder: "北京" },
  { name: "company", label: "公司", span: 8, placeholder: "公司名称" },
  { name: "website", label: "个人网站", span: 8, placeholder: "https://..." },
  { name: "wechat", label: "微信", span: 8, placeholder: "微信号" },
  { name: "skills", label: "技能标签", span: 16, placeholder: "React, TypeScript, UI设计 (逗号分隔)" },
  { name: "education", label: "教育背景", span: 24, placeholder: "如：清华大学 · 计算机科学 · 2020-2024" },
  { name: "experience", label: "工作经历", span: 24, placeholder: "如：某某科技 · 高级工程师 · 2022-至今\\n负责核心产品研发..." },
  { name: "languages", label: "语言能力", span: 12, placeholder: "中文(母语), English(Fluent)" },
  { name: "interests", label: "兴趣爱好", span: 12, placeholder: "摄影, 徒步, 开源贡献" },
  { name: "bio", label: "个人简介", span: 24, placeholder: "简短的自我介绍，AI 会用它生成个人主页" },
];

export default function ProfilePage() {
  const { data: session } = useSession();
  const [form] = Form.useForm();
  const [saved, setSaved] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [customFields, setCustomFields] = useState<CustomField[]>([]);
  const router = useRouter();

  useEffect(() => {
    const existing = loadProfile();
    const defaults: Record<string, string> = {};
    if (existing) {
      setProfile(existing);
      setCustomFields(existing.customFields ?? []);
      Object.assign(defaults, existing);
    } else if (session?.user) {
      defaults.name = session.user.name ?? "";
      defaults.email = session.user.email ?? "";
    }
    form.setFieldsValue(defaults);
  }, [form, session]);

  const handleSave = (values: Record<string, string>) => {
    const updated: UserProfile = {
      ...getDefaultProfile(),
      ...values,
      customFields,
      updatedAt: new Date().toISOString(),
    };
    saveProfile(updated);
    setProfile(updated);
    setSaved(true);
    message.success("已保存，AI 助手现在可以读取这些信息了");
    setTimeout(() => setSaved(false), 2000);
  };

  const addCustomField = () => {
    const field: CustomField = { key: `custom_${Date.now()}`, label: "", value: "" };
    setCustomFields([...customFields, field]);
  };

  const updateCustomField = (key: string, field: Partial<CustomField>) => {
    setCustomFields(customFields.map((f) => (f.key === key ? { ...f, ...field } : f)));
  };

  const removeCustomField = (key: string) => {
    setCustomFields(customFields.filter((f) => f.key !== key));
  };

  const hasData = profile && (
    profile.name || profile.title || profile.company || profile.skills ||
    profile.bio || customFields.some((f) => f.label && f.value)
  );

  // 构建所有标签
  const allTags: string[] = [];
  if (profile?.name) allTags.push(profile.name);
  if (profile?.title) allTags.push(profile.title);
  if (profile?.company) allTags.push(profile.company);
  if (profile?.location) allTags.push(profile.location);
  if (profile?.skills) profile.skills.split(",").forEach((s: string) => allTags.push(s.trim()));
  customFields.forEach((f) => {
    if (f.label && f.value) allTags.push(`${f.label}: ${f.value}`);
  });

  return (
    <Layout style={{ minHeight: "100vh", background: "#f5f5f5" }}>
      <AppHeader user={session?.user ?? {}} />
      <Content style={{ padding: "24px 32px", maxWidth: 840, margin: "0 auto", width: "100%" }}>
        {/* 返回主页 */}
        <Button
          type="text"
          icon={<ArrowLeftOutlined />}
          onClick={() => router.push("/")}
          style={{ marginBottom: 16, color: "#6b7280" }}
        >
          返回主页
        </Button>

        <Title level={3} style={{ margin: "0 0 4px" }}>
          <UserOutlined style={{ marginRight: 8 }} />
          个人中心
        </Title>
        <Text type="secondary" style={{ display: "block", marginBottom: 24 }}>
          在这里填写你的个人信息。当你让 AI 生成简历、主页、名片等页面时，它会自动从这里读取数据。
          你也可以添加任意自定义字段。
        </Text>

        {/* 数据使用说明 */}
        {hasData && (
          <Card
            size="small"
            style={{ marginBottom: 16, borderRadius: 10, background: "#f0f9ff", border: "1px solid #bae6fd" }}
          >
            <Text strong style={{ color: "#0369a1" }}>
              <RobotOutlined /> AI 可读取的数据
            </Text>
            <div style={{ marginTop: 8, display: "flex", gap: 6, flexWrap: "wrap" }}>
              {allTags.map((t, i) => (
                <Tag key={i} color={i === 0 ? "blue" : "default"}>{t}</Tag>
              ))}
              {allTags.length === 0 && <Text type="secondary">保存后这里会显示你的信息预览</Text>}
            </div>
            {profile?.updatedAt && (
              <Text type="secondary" style={{ fontSize: 11, display: "block", marginTop: 8 }}>
                最后更新：{new Date(profile.updatedAt).toLocaleString("zh-CN")}
              </Text>
            )}
          </Card>
        )}

        <Card style={{ borderRadius: 10 }}>
          <Form form={form} layout="vertical" onFinish={handleSave}>
            {/* 基本信息 */}
            <Text strong style={{ fontSize: 14, display: "block", marginBottom: 12 }}>基本信息</Text>
            <Row gutter={16}>
              {FIELD_LIST.map(({ name, label, span, placeholder }) => (
                <Col span={span} key={name}>
                  <Form.Item name={name} label={label} style={{ marginBottom: 12 }}>
                    {name === "bio" || name === "experience" || name === "education" ? (
                      <TextArea rows={name === "bio" ? 4 : 3} placeholder={placeholder} />
                    ) : (
                      <Input placeholder={placeholder} />
                    )}
                  </Form.Item>
                </Col>
              ))}
            </Row>

            <Divider />

            {/* 自定义字段 */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
              <Text strong style={{ fontSize: 14 }}>自定义字段</Text>
              <Button size="small" icon={<PlusOutlined />} onClick={addCustomField}>
                添加字段
              </Button>
            </div>
            <Text type="secondary" style={{ display: "block", marginBottom: 12, fontSize: 12 }}>
              你可以添加任意信息：如"GitHub"、"豆瓣"、"获奖记录"、"证书"等。AI 也会读取这些字段。
            </Text>

            {customFields.length === 0 && (
              <Alert
                type="info"
                message="还没有自定义字段。点击「添加字段」创建，例如：GitHub → github.com/xxx、获奖 → 2024 年度最佳员工"
                style={{ marginBottom: 16, borderRadius: 8 }}
              />
            )}

            {customFields.map((field) => (
              <Row gutter={8} key={field.key} style={{ marginBottom: 8 }}>
                <Col span={6}>
                  <Input
                    placeholder="字段名"
                    value={field.label}
                    onChange={(e) => updateCustomField(field.key, { label: e.target.value })}
                    size="small"
                  />
                </Col>
                <Col span={16}>
                  <Input
                    placeholder="值"
                    value={field.value}
                    onChange={(e) => updateCustomField(field.key, { value: e.target.value })}
                    size="small"
                  />
                </Col>
                <Col span={2}>
                  <Popconfirm title="删除此字段？" onConfirm={() => removeCustomField(field.key)}>
                    <Button size="small" danger icon={<DeleteOutlined />} />
                  </Popconfirm>
                </Col>
              </Row>
            ))}

            <Divider />

            <Space>
              <Button
                type="primary"
                htmlType="submit"
                icon={<SaveOutlined />}
                size="large"
                style={{
                  background: saved ? "#10b981" : "#3b82f6",
                  borderColor: saved ? "#10b981" : "#3b82f6",
                }}
              >
                {saved ? "已保存 ✓" : "保存全部信息"}
              </Button>
              <Button icon={<HomeOutlined />} onClick={() => router.push("/")}>
                返回主页
              </Button>
            </Space>
          </Form>
        </Card>
      </Content>
    </Layout>
  );
}
