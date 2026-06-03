"use client";

import { useCallback, useState, useEffect } from "react";

const STORAGE_KEY = "a2ui-user-prefs";

interface UserPreferences {
  // 对话历史
  lastPrompt: string | null;
  promptHistory: string[];
  updatedAt: string | null;

  // 用户习惯 — 避免重复询问
  preferredStyle: string | null;       // 用户上次选的风格
  lastLocation: string | null;         // 用户的位置
  frequentTemplates: string[];         // 常用模板 ID
  lastTemplateCategory: string | null; // 上次选的模板分类

  // 用户个人信息（用于简历/个人主页等）
  personalInfo: {
    name: string;
    title: string;
    company: string;
    skills: string;
    bio: string;
  } | null;
}

const DEFAULT_PREFS: UserPreferences = {
  lastPrompt: null,
  promptHistory: [],
  updatedAt: null,
  preferredStyle: null,
  lastLocation: null,
  frequentTemplates: [],
  lastTemplateCategory: null,
  personalInfo: null,
};

function loadPrefs(): UserPreferences {
  if (typeof window === "undefined") return DEFAULT_PREFS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
  } catch {
    // corrupted data
  }
  return DEFAULT_PREFS;
}

function savePrefs(prefs: UserPreferences) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // storage full — silently ignore
  }
}

export function useUserPreferences() {
  const [prefs, setPrefs] = useState<UserPreferences>(loadPrefs);

  useEffect(() => {
    setPrefs(loadPrefs());
  }, []);

  const updateLastPrompt = useCallback((prompt: string) => {
    setPrefs((prev) => {
      const history = [prompt, ...prev.promptHistory.filter((p) => p !== prompt)].slice(0, 20);
      const next: UserPreferences = { ...prev, lastPrompt: prompt, promptHistory: history, updatedAt: new Date().toISOString() };
      savePrefs(next);
      return next;
    });
  }, []);

  // 记录风格偏好
  const setPreferredStyle = useCallback((style: string) => {
    setPrefs((prev) => {
      const next = { ...prev, preferredStyle: style, updatedAt: new Date().toISOString() };
      savePrefs(next);
      return next;
    });
  }, []);

  // 记录位置
  const setLastLocation = useCallback((location: string) => {
    setPrefs((prev) => {
      const next = { ...prev, lastLocation: location, updatedAt: new Date().toISOString() };
      savePrefs(next);
      return next;
    });
  }, []);

  // 记录常用模板
  const trackTemplate = useCallback((templateId: string, category: string) => {
    setPrefs((prev) => {
      const frequent = [templateId, ...prev.frequentTemplates.filter((t) => t !== templateId)].slice(0, 10);
      const next = { ...prev, frequentTemplates: frequent, lastTemplateCategory: category, updatedAt: new Date().toISOString() };
      savePrefs(next);
      return next;
    });
  }, []);

  // 注意：不存储个人敏感信息（姓名/公司/技能），仅保存偏好

  return {
    lastPrompt: prefs.lastPrompt,
    promptHistory: prefs.promptHistory,
    preferredStyle: prefs.preferredStyle,
    lastLocation: prefs.lastLocation,
    frequentTemplates: prefs.frequentTemplates,
    lastTemplateCategory: prefs.lastTemplateCategory,
    updateLastPrompt,
    setPreferredStyle,
    setLastLocation,
    trackTemplate,
  };
}
