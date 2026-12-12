import React, { useEffect, useState } from 'react';
import type {
  BotCapabilityItem,
  BotDeepLinkItem,
  CustomerOrder,
  StoreProduct,
  WorkshopStoreSettings,
} from '../types/storefront';
import { getAdminAuthHeaders, saveStoreSettings } from '../utils/storeStorage';
import { parseJsonResponseSafe } from '../utils/safeFetchJson';
import { resolveApiUrl, resolveAssetOrApiUrl, applyImageFallback, normalizeBaseUrl, buildGithubPagesUrl } from '../utils/apiBase';
import { DEFAULT_BOT_CAPABILITIES, buildDefaultBotDeepLinks } from '../utils/botConfigDefaults';
import { buildProductDrawerWebAppUrl, buildTelegramStartAppUrl } from '../utils/telegramWebApp';
import { FieldHelpTooltip } from './FieldHelpTooltip';

const BUILTIN_CAP_IDS = new Set(DEFAULT_BOT_CAPABILITIES.map((d) => d.id));

function mergeCapabilitiesWithDefaults(saved?: BotCapabilityItem[]): BotCapabilityItem[] {
  if (!Array.isArray(saved) || saved.length === 0) return DEFAULT_BOT_CAPABILITIES;
  const defMap = new Map<string, BotCapabilityItem>(DEFAULT_BOT_CAPABILITIES.map((d) => [d.id, d]));
  const seen = new Set<string>();
  const ordered: BotCapabilityItem[] = [];
  for (const item of saved) {
    if (!item || !item.id || seen.has(item.id)) continue;
    seen.add(item.id);
    const def = defMap.get(item.id);
    ordered.push(def ? { ...def, ...item } : item);
  }
  for (const def of DEFAULT_BOT_CAPABILITIES) {
    if (!seen.has(def.id)) ordered.push(def);
  }
  return ordered;
}

function mergeDeepLinksWithDefaults(
  saved: BotDeepLinkItem[] | undefined,
  botUsername?: string,
  baseUrl?: string
): BotDeepLinkItem[] {
  const defaults = buildDefaultBotDeepLinks(botUsername, baseUrl);
  if (!Array.isArray(saved) || saved.length === 0) return defaults;
  const savedMap = new Map<string, BotDeepLinkItem>();
  for (const item of saved) {
    if (item && item.id) savedMap.set(item.id, item);
  }
  const merged = defaults.map((def) => {
    const ov = savedMap.get(def.id);
    return ov ? { ...def, ...ov, customUrl: ov.customUrl || def.customUrl } : def;
  });
  for (const item of saved) {
    if (item && item.id && !defaults.some((d) => d.id === item.id)) {
      merged.push(item);
    }
  }
  return merged;
}

export interface TelegramBotStatusPayload {
  hasToken: boolean;
  tokenMasked: string;
  enabled: boolean;
  isRunning: boolean;
  botVerified?: boolean;
  conflictActive?: boolean;
  conflictMessage?: string | null;
  effectiveMode?: 'polling' | 'webhook' | 'standby';
  mode: 'polling' | 'webhook';
  botId?: number;
  botUsername?: string;
  botFirstName?: string;
  botLink?: string;
  miniAppUrl?: string;
  menuOpenUrl?: string;
  webAppUrl: string;
  isWebAppUrlHttps: boolean;
  adminChatId: string;
  storageChatId?: string;
  syncedProductsCount: number;
  syncedOrdersCount: number;
  knownUsersCount: number;
  lastError: string | null;
  lastUpdateAt: string | null;
}

interface TelegramBotManagerPanelProps {
  settings: WorkshopStoreSettings;
  productOverrides: Record<string, Partial<StoreProduct>>;
  orders: CustomerOrder[];
  activeProductsCount: number;
  products?: StoreProduct[];
  onBotSettingsUpdated?: (patch: Partial<WorkshopStoreSettings>) => void;
}

export function TelegramBotManagerPanel({
  settings,
  productOverrides,
  orders,
  activeProductsCount,
  products = [],
  onBotSettingsUpdated,
}: TelegramBotManagerPanelProps) {
  const [status, setStatus] = useState<TelegramBotStatusPayload | null>(null);
  const [botTokenInput, setBotTokenInput] = useState('');
  const [menuOpenUrlInput, setMenuOpenUrlInput] = useState('');
  const [webAppUrlInput, setWebAppUrlInput] = useState('');
  const [shareBaseUrlInput, setShareBaseUrlInput] = useState('');
  const [adminChatIdInput, setAdminChatIdInput] = useState('');
  const [storageChatIdInput, setStorageChatIdInput] = useState('');
  const [modeInput, setModeInput] = useState<'polling' | 'webhook'>('polling');
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSavingMenuOpenUrl, setIsSavingMenuOpenUrl] = useState(false);
  const [isSavingWebAppUrl, setIsSavingWebAppUrl] = useState(false);
  const [isSavingShareBaseUrl, setIsSavingShareBaseUrl] = useState(false);
  const [isTestingAdmin, setIsTestingAdmin] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [capabilitiesDraft, setCapabilitiesDraft] = useState<BotCapabilityItem[]>(() =>
    mergeCapabilitiesWithDefaults(settings.botCapabilities)
  );
  const [deepLinksDraft, setDeepLinksDraft] = useState<BotDeepLinkItem[]>(() =>
    mergeDeepLinksWithDefaults(
      settings.botDeepLinks,
      undefined,
      settings.telegramShareBaseUrl || settings.telegramWebAppUrl
    )
  );
  const [isSavingBotContent, setIsSavingBotContent] = useState(false);

  // Add new custom bot key form state
  const [newCapIcon, setNewCapIcon] = useState('✨');
  const [newCapTitle, setNewCapTitle] = useState('');
  const [newCapDesc, setNewCapDesc] = useState('');
  const [newCapActionType, setNewCapActionType] = useState<'webapp_tab' | 'custom_url' | 'text_reply'>('webapp_tab');
  const [newCapTargetTab, setNewCapTargetTab] = useState<NonNullable<BotCapabilityItem['targetTab']>>('catalog');
  const [newCapActionValue, setNewCapActionValue] = useState('');

  // Add new custom direct link form state
  const [newLinkLabel, setNewLinkLabel] = useState('');
  const [newLinkTab, setNewLinkTab] = useState<BotDeepLinkItem['tab']>('catalog');
  const [newLinkCustomUrl, setNewLinkCustomUrl] = useState('');

  // Product direct link builder state
  const [selectedProdIdForLink, setSelectedProdIdForLink] = useState<string>(
    () => products.find((p) => !p.isDisabled)?.id || products[0]?.id || ''
  );

  // Interactive visual Telegram preview selection state
  type BotPreviewSelection =
    | { kind: 'menu_open' }
    | { kind: 'cap'; id: string }
    | { kind: 'deeplink'; id: string }
    | { kind: 'new_cap' }
    | { kind: 'new_link' };
  const [selectedBotItem, setSelectedBotItem] = useState<BotPreviewSelection>({
    kind: 'cap',
    id: 'cap-menu-btn',
  });
  const [showDisabledInPreview, setShowDisabledInPreview] = useState(true);

  const [verifiedPhones, setVerifiedPhones] = useState<
    Array<{ telegramUserId: string; phoneNumber: string; fullName?: string; username?: string; updatedAt?: string }>
  >([]);

  const defaultOrigin =
    typeof window !== 'undefined' &&
    window.location.origin.startsWith('https://') &&
    !window.location.hostname.endsWith('.github.io')
      ? normalizeBaseUrl(window.location.origin)
      : '';

  const configuredGithubUrl = settings.githubPagesEnabled
    ? buildGithubPagesUrl({
        owner: settings.githubOwner,
        repo: settings.githubRepo,
        customDomain: settings.githubCustomDomain,
      })
    : '';

  const normalizeMenuOpenUrl = (raw?: string | null): string => {
    const trimmed = String(raw || '').trim();
    if (!trimmed) return '';
    if (/^https?:\/\/ali136640\.github\.io\/(?:fertilierstore|rostar)\/?$/i.test(trimmed)) {
      return 'https://ali136640.github.io/Rostar/';
    }
    if (!/^https?:\/\//i.test(trimmed)) return '';
    try {
      const parsed = new URL(trimmed);
      if (parsed.hostname.endsWith('.github.io')) {
        const cleanPath = parsed.pathname.replace(/\/+$/, '');
        if (cleanPath && !cleanPath.includes('.')) {
          parsed.pathname = `${cleanPath}/`;
          return parsed.toString();
        }
      }
      return trimmed;
    } catch {
      return '';
    }
  };

  const savedMenuOpenUrl = normalizeMenuOpenUrl(settings.telegramMenuOpenUrl);
  const savedWebAppUrl = normalizeBaseUrl(settings.telegramWebAppUrl);
  const savedShareBaseUrl = normalizeBaseUrl(settings.telegramShareBaseUrl);

  const fetchVerifiedPhones = async () => {
    try {
      const resp = await fetch(resolveApiUrl('/api/telegram/verified-phones'), {
        headers: getAdminAuthHeaders(),
        cache: 'no-store',
      });
      const data = await resp.json().catch(() => null);
      if (data?.ok && Array.isArray(data.phones)) {
        setVerifiedPhones(data.phones);
      }
    } catch {
      // ignore non-fatal
    }
  };

  const fetchStatus = async () => {
    try {
      const resp = await fetch(resolveApiUrl('/api/telegram/status'), { cache: 'no-store' });
      const parsed = await parseJsonResponseSafe<{ status?: TelegramBotStatusPayload }>(
        resp,
        'خطا در دریافت وضعیت ربات تلگرام'
      );
      if (parsed.ok && parsed.data?.status) {
        const st = parsed.data.status;
        setStatus(st);
        setMenuOpenUrlInput(
          (prev) =>
            prev ||
            savedMenuOpenUrl ||
            normalizeMenuOpenUrl(st.menuOpenUrl)
        );
        setWebAppUrlInput(
          (prev) =>
            prev ||
            savedWebAppUrl ||
            normalizeBaseUrl(st.webAppUrl)
        );
        setShareBaseUrlInput(
          (prev) =>
            prev ||
            savedShareBaseUrl ||
            savedWebAppUrl ||
            normalizeBaseUrl(st.webAppUrl)
        );
        setAdminChatIdInput((prev) => prev || st.adminChatId || '');
        setStorageChatIdInput((prev) => prev || st.storageChatId || '');
        setModeInput(st.mode || 'polling');
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void fetchStatus();
    void fetchVerifiedPhones();
  }, []);

  useEffect(() => {
    if (savedMenuOpenUrl) {
      setMenuOpenUrlInput((prev) => (prev === savedMenuOpenUrl ? prev : savedMenuOpenUrl));
    }
  }, [savedMenuOpenUrl]);

  useEffect(() => {
    if (savedWebAppUrl) {
      setWebAppUrlInput((prev) => (prev === savedWebAppUrl ? prev : savedWebAppUrl));
    }
  }, [savedWebAppUrl]);

  useEffect(() => {
    if (savedShareBaseUrl) {
      setShareBaseUrlInput((prev) => (prev === savedShareBaseUrl ? prev : savedShareBaseUrl));
    }
  }, [savedShareBaseUrl]);

  useEffect(() => {
    if (!selectedProdIdForLink && products.length > 0) {
      setSelectedProdIdForLink(products.find((p) => !p.isDisabled)?.id || products[0].id);
    }
  }, [products, selectedProdIdForLink]);

  useEffect(() => {
    setCapabilitiesDraft(mergeCapabilitiesWithDefaults(settings.botCapabilities));
    setDeepLinksDraft(
      mergeDeepLinksWithDefaults(
        settings.botDeepLinks,
        status?.botUsername,
        shareBaseUrlInput || savedShareBaseUrl || webAppUrlInput || status?.webAppUrl
      )
    );
  }, [
    settings.botCapabilities,
    settings.botDeepLinks,
    savedShareBaseUrl,
    shareBaseUrlInput,
    status?.botUsername,
    status?.webAppUrl,
    webAppUrlInput,
  ]);

  const handleSaveMenuOpenUrlOnly = async (explicitEmpty = false) => {
    const rawTrimmed = explicitEmpty ? '' : menuOpenUrlInput.trim();
    const cleanUrl = rawTrimmed ? normalizeMenuOpenUrl(rawTrimmed) : '';
    if (rawTrimmed && (!cleanUrl || !cleanUrl.startsWith('https://'))) {
      setErrorMsg('لینک بخش Open تلگرام باید حتماً با https:// شروع شود.');
      return;
    }
    if (explicitEmpty) {
      setMenuOpenUrlInput('');
    }
    setErrorMsg(null);
    setFeedbackMsg(null);
    setIsSavingMenuOpenUrl(true);
    try {
      const res = await saveStoreSettings({ telegramMenuOpenUrl: cleanUrl }, { syncNow: true });
      if (!res.ok) {
        setErrorMsg(res.error || 'خطا در ذخیره لینک بخش Open');
        return;
      }
      onBotSettingsUpdated?.({ telegramMenuOpenUrl: cleanUrl });
      if (status?.hasToken) {
        const cfgResp = await fetch(resolveApiUrl('/api/telegram/configure'), {
          method: 'POST',
          headers: getAdminAuthHeaders(),
          body: JSON.stringify({
            menuOpenUrl: cleanUrl,
            mode: modeInput,
            adminChatId: adminChatIdInput.trim(),
            storageChatId: storageChatIdInput.trim(),
            enabled: status.enabled,
          }),
        }).catch(() => null);
        const cfgJson = cfgResp ? await cfgResp.json().catch(() => null) : null;
        if (cfgJson?.status) setStatus(cfgJson.status);
      }
      setFeedbackMsg(
        cleanUrl
          ? 'لینک اختصاصی دکمه Open (تمام‌صفحه) در تلگرام ذخیره و اعمال شد ✓'
          : 'لینک اختصاصی دکمه Open پاک شد ✓'
      );
    } finally {
      setIsSavingMenuOpenUrl(false);
    }
  };

  const handleSaveWebAppUrlOnly = async (explicitEmpty = false) => {
    const rawTrimmed = explicitEmpty ? '' : webAppUrlInput.trim();
    const cleanUrl = rawTrimmed ? normalizeBaseUrl(rawTrimmed) : '';
    if (rawTrimmed && (!cleanUrl || !cleanUrl.startsWith('https://'))) {
      setErrorMsg('آدرس دکمه‌های وب‌اپ داخل ربات باید حتماً با https:// شروع شود.');
      return;
    }
    if (explicitEmpty) {
      setWebAppUrlInput('');
    }
    setErrorMsg(null);
    setFeedbackMsg(null);
    setIsSavingWebAppUrl(true);
    try {
      const res = await saveStoreSettings({ telegramWebAppUrl: cleanUrl }, { syncNow: true });
      if (!res.ok) {
        setErrorMsg(res.error || 'خطا در ثبت لینک وب‌اپ پیام‌های ربات');
        return;
      }
      onBotSettingsUpdated?.({ telegramWebAppUrl: cleanUrl });
      if (status?.hasToken) {
        const cfgResp = await fetch(resolveApiUrl('/api/telegram/configure'), {
          method: 'POST',
          headers: getAdminAuthHeaders(),
          body: JSON.stringify({
            webAppUrl: cleanUrl,
            mode: modeInput,
            adminChatId: adminChatIdInput.trim(),
            storageChatId: storageChatIdInput.trim(),
            enabled: status.enabled,
          }),
        }).catch(() => null);
        const cfgJson = cfgResp ? await cfgResp.json().catch(() => null) : null;
        if (cfgJson?.status) setStatus(cfgJson.status);
      }
      setFeedbackMsg(
        cleanUrl
          ? 'لینک دکمه‌های ورود درون بخش ربات (صفحه کوچک موبایل) ثبت شد ✓'
          : 'لینک ورود درون پیام‌های ربات پاک شد ✓'
      );
    } finally {
      setIsSavingWebAppUrl(false);
    }
  };

  const handleSaveShareBaseUrlOnly = async (explicitEmpty = false) => {
    const rawTrimmed = explicitEmpty ? '' : shareBaseUrlInput.trim();
    const cleanUrl = rawTrimmed ? normalizeBaseUrl(rawTrimmed) : '';
    if (rawTrimmed && (!cleanUrl || !cleanUrl.startsWith('https://'))) {
      setErrorMsg('آدرس پایه لینک‌های کانال و استوری باید حتماً با https:// شروع شود.');
      return;
    }
    if (explicitEmpty) {
      setShareBaseUrlInput('');
    }
    setErrorMsg(null);
    setFeedbackMsg(null);
    setIsSavingShareBaseUrl(true);
    try {
      const res = await saveStoreSettings({ telegramShareBaseUrl: cleanUrl }, { syncNow: true });
      if (!res.ok) {
        setErrorMsg(res.error || 'خطا در ثبت آدرس پایه کانال و استوری');
        return;
      }
      onBotSettingsUpdated?.({ telegramShareBaseUrl: cleanUrl });
      setFeedbackMsg(
        cleanUrl
          ? 'آدرس پایه اشتراک‌گذاری کانال و استوری به‌صورت مستقل ذخیره شد ✓'
          : 'آدرس پایه اشتراک‌گذاری پاک شد ✓'
      );
    } finally {
      setIsSavingShareBaseUrl(false);
    }
  };

  const handleSaveBotCapabilitiesAndLinks = async (
    overrideCaps?: BotCapabilityItem[],
    overrideLinks?: BotDeepLinkItem[]
  ) => {
    setErrorMsg(null);
    setFeedbackMsg(null);
    setIsSavingBotContent(true);
    try {
      const sourceCaps = overrideCaps ?? capabilitiesDraft;
      const sourceLinks = overrideLinks ?? deepLinksDraft;
      const cleanedCaps = sourceCaps
        .map((c, idx) => ({
          ...c,
          title: c.title.trim(),
          description: c.description.trim(),
          icon: (c.icon || '✨').trim(),
          customUrl: (c.customUrl || '').trim() || undefined,
          tgChannelUrl: (c.tgChannelUrl || '').trim() || undefined,
          rowOrder: idx,
        }))
        .filter((c) => c.title.length > 0);
      const cleanedLinks = sourceLinks
        .map((d) => ({
          ...d,
          label: d.label.trim(),
          customUrl: (d.customUrl || '').trim() || undefined,
          tgChannelUrl: (d.tgChannelUrl || '').trim() || undefined,
        }))
        .filter((d) => d.label.length > 0);

      const res = await saveStoreSettings(
        {
          botCapabilities: cleanedCaps,
          botDeepLinks: cleanedLinks,
        },
        { syncNow: true }
      );
      setCapabilitiesDraft(cleanedCaps);
      setDeepLinksDraft(cleanedLinks);
      onBotSettingsUpdated?.({
        botCapabilities: cleanedCaps,
        botDeepLinks: cleanedLinks,
      });
      if (res.ok) {
        const metaResp = await fetch(resolveApiUrl('/api/telegram/refresh-metadata'), {
          method: 'POST',
          headers: getAdminAuthHeaders(),
        }).catch(() => null);
        const metaData = metaResp ? await metaResp.json().catch(() => null) : null;
        if (metaData?.status) setStatus(metaData.status);
        setFeedbackMsg(
          metaData?.ok
            ? 'کلیدها، ترتیب دکمه‌ها و لینک‌های مستقیم ذخیره و در منوی ربات زنده تلگرام اعمال شدند ✓'
            : 'کلیدها و لینک‌های مستقیم ذخیره و در دیتابیس تلگرام منتشر شد ✓'
        );
      } else {
        setErrorMsg(res.error || 'خطا در ذخیره کلیدها و لینک‌های ربات');
      }
    } finally {
      setIsSavingBotContent(false);
    }
  };

  const handleAddCapability = async () => {
    const title = newCapTitle.trim();
    if (!title) {
      setErrorMsg('عنوان کلید جدید ربات الزامی است.');
      return;
    }
    if (newCapActionType === 'custom_url' && !newCapActionValue.trim().startsWith('https://')) {
      setErrorMsg('برای کلید از نوع لینک خارجی، آدرس معتبر با https:// وارد کنید.');
      return;
    }
    const newItem: BotCapabilityItem = {
      id: `cap-${Date.now()}`,
      icon: newCapIcon.trim() || '✨',
      title,
      description:
        newCapDesc.trim() ||
        (newCapActionType === 'webapp_tab'
          ? `باز کردن مستقیم بخش ${newCapTargetTab} در مینی‌اپ`
          : newCapActionType === 'custom_url'
          ? `باز کردن لینک ${newCapActionValue.trim()}`
          : 'نمایش پیام متنی اختصاصی در چت ربات'),
      enabled: true,
      actionType: newCapActionType,
      targetTab: newCapActionType === 'webapp_tab' ? newCapTargetTab : undefined,
      actionValue: newCapActionType !== 'webapp_tab' ? newCapActionValue.trim() : undefined,
    };
    const next = [...capabilitiesDraft, newItem];
    setCapabilitiesDraft(next);
    setSelectedBotItem({ kind: 'cap', id: newItem.id });
    setNewCapTitle('');
    setNewCapDesc('');
    setNewCapActionValue('');
    await handleSaveBotCapabilitiesAndLinks(next, deepLinksDraft);
  };

  const handleMoveCap = (idx: number, dir: -1 | 1) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= capabilitiesDraft.length) return;
    const copy = [...capabilitiesDraft];
    const [item] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, item);
    setCapabilitiesDraft(copy);
  };

  const handleAddDeepLink = async () => {
    const label = newLinkLabel.trim();
    if (!label) {
      setErrorMsg('عنوان لینک مستقیم جدید الزامی است.');
      return;
    }
    const base = normalizeBaseUrl(shareBaseUrlInput || webAppUrlInput || status?.webAppUrl);
    const resolvedTab = newLinkTab === 'workshop_info' ? 'profile' : newLinkTab;
    const customUrl =
      newLinkCustomUrl.trim() ||
      (base ? `${base}?tab=${resolvedTab}&view=mini` : `?tab=${resolvedTab}&view=mini`);
    const nextItem: BotDeepLinkItem = {
      id: `dl-${Date.now()}`,
      label,
      tab: newLinkTab,
      customUrl,
      enabled: true,
    };
    const next = [...deepLinksDraft, nextItem];
    setDeepLinksDraft(next);
    setSelectedBotItem({ kind: 'deeplink', id: nextItem.id });
    setNewLinkLabel('');
    setNewLinkCustomUrl('');
    await handleSaveBotCapabilitiesAndLinks(capabilitiesDraft, next);
  };

  const handleCopy = (key: string, text: string) => {
    try {
      navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleConfigureAndStart = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFeedbackMsg(null);
    setIsSubmitting(true);

    try {
      const botWebUrl = normalizeBaseUrl(webAppUrlInput);
      const menuOpenTargetUrl = normalizeMenuOpenUrl(menuOpenUrlInput);
      const { adminPassword: _pw, ...safeSettings } = settings;
      const mergedSettings = {
        ...safeSettings,
        telegramWebAppUrl: botWebUrl,
        telegramMenuOpenUrl: menuOpenTargetUrl,
      };

      const settingsPatch: Partial<WorkshopStoreSettings> = {
        telegramWebAppUrl: botWebUrl,
        telegramMenuOpenUrl: menuOpenTargetUrl,
      };
      await saveStoreSettings(settingsPatch, { syncNow: false });
      onBotSettingsUpdated?.(settingsPatch);

      await fetch(resolveApiUrl('/api/telegram/sync-state'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({
          settings: mergedSettings,
          productOverrides,
          orders,
        }),
      }).catch(() => null);

      const resp = await fetch(resolveApiUrl('/api/telegram/configure'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({
          botToken: botTokenInput.trim() || undefined,
          webAppUrl: botWebUrl,
          menuOpenUrl: menuOpenTargetUrl,
          mode: modeInput,
          adminChatId: adminChatIdInput.trim(),
          storageChatId: storageChatIdInput.trim(),
          enabled: true,
        }),
      });
      const parsed = await parseJsonResponseSafe<{
        ok?: boolean;
        status?: TelegramBotStatusPayload;
        message?: string;
      }>(resp, 'خطا در اتصال به سرویس ربات تلگرام');

      if (parsed.data?.status) {
        setStatus(parsed.data.status);
      }

      if (!parsed.ok || !parsed.data?.ok) {
        setErrorMsg(parsed.data?.message || parsed.errorMessage || 'اتصال ربات ناموفق بود.');
      } else {
        setFeedbackMsg(parsed.data.message || 'ربات تلگرام و مینی‌اپ با موفقیت متصل شد ✓');
        setBotTokenInput('');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'خطا در ارتباط با سرور');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTestAdminMessage = async () => {
    setErrorMsg(null);
    setFeedbackMsg(null);
    setIsTestingAdmin(true);
    try {
      if (status?.hasToken && adminChatIdInput.trim() !== status.adminChatId) {
        await fetch(resolveApiUrl('/api/telegram/configure'), {
          method: 'POST',
          headers: getAdminAuthHeaders(),
          body: JSON.stringify({
            adminChatId: adminChatIdInput.trim(),
            webAppUrl: normalizeBaseUrl(webAppUrlInput),
            mode: modeInput,
            enabled: true,
          }),
        });
      }
      const resp = await fetch(resolveApiUrl('/api/telegram/test-admin-message'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
      });
      const parsed = await parseJsonResponseSafe<{ ok?: boolean; message?: string }>(
        resp,
        'خطا در ارسال پیام تست به تلگرام مدیر'
      );
      if (parsed.ok && parsed.data?.ok) {
        setFeedbackMsg(parsed.data.message || 'پیام تست به تلگرام مدیر ارسال شد ✓');
      } else {
        setErrorMsg(parsed.data?.message || parsed.errorMessage || 'ارسال پیام تست ناموفق بود.');
      }
    } finally {
      setIsTestingAdmin(false);
    }
  };

  const handleStopBot = async () => {
    setErrorMsg(null);
    setFeedbackMsg(null);
    setIsSubmitting(true);
    try {
      const resp = await fetch(resolveApiUrl('/api/telegram/stop'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
      });
      const parsed = await parseJsonResponseSafe<{
        ok?: boolean;
        status?: TelegramBotStatusPayload;
        message?: string;
      }>(resp, 'خطا در توقف ربات');
      if (parsed.data?.status) setStatus(parsed.data.status);
      if (parsed.ok) {
        setFeedbackMsg(parsed.data?.message || 'ربات متوقف شد.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClaimPolling = async () => {
    setErrorMsg(null);
    setFeedbackMsg(null);
    setIsSubmitting(true);
    try {
      const resp = await fetch(resolveApiUrl('/api/telegram/claim-polling'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
      });
      const parsed = await parseJsonResponseSafe<{
        ok?: boolean;
        status?: TelegramBotStatusPayload;
        message?: string;
      }>(resp, 'خطا در فعال‌سازی دریافت پیام‌ها در همین محیط');
      if (parsed.data?.status) setStatus(parsed.data.status);
      if (parsed.ok && parsed.data?.ok) {
        setFeedbackMsg(parsed.data.message || 'دریافت پیام‌های ورودی در همین محیط فعال شد ✓');
      } else {
        setErrorMsg(parsed.data?.message || parsed.errorMessage || 'انتقال دریافت پیام‌ها ناموفق بود.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const workshopDisplayName = settings.storeName || settings.workshopName || 'فروشگاه روستار';
  const effectiveBotWebAppBase = normalizeBaseUrl(
    webAppUrlInput || savedWebAppUrl || status?.webAppUrl
  );
  const effectiveMenuOpenBase = normalizeMenuOpenUrl(
    menuOpenUrlInput || savedMenuOpenUrl || status?.menuOpenUrl || effectiveBotWebAppBase
  );
  const effectiveShareBaseUrl = normalizeBaseUrl(
    shareBaseUrlInput || savedShareBaseUrl || effectiveBotWebAppBase
  );
  const effectiveDeepLinks: BotDeepLinkItem[] =
    deepLinksDraft.length > 0
      ? deepLinksDraft
      : buildDefaultBotDeepLinks(status?.botUsername, effectiveShareBaseUrl);

  const activeProductsForBuilder = products.filter((p) => !p.isDisabled);
  const selectedProd =
    activeProductsForBuilder.find((p) => p.id === selectedProdIdForLink) ||
    activeProductsForBuilder[0];

  const resolveDeepLinkTargets = (
    lnk: BotDeepLinkItem
  ): {
    webUrl: string;
    tgChannelUrl: string;
    defaultWebUrl: string;
    defaultTgChannelUrl: string;
  } => {
    const queryTab = lnk.tab === 'workshop_info' ? 'profile' : lnk.tab;
    const defaultWebUrl = effectiveShareBaseUrl
      ? lnk.id === 'dl-bot-home'
        ? `${effectiveShareBaseUrl}?view=mini`
        : `${effectiveShareBaseUrl}?tab=${queryTab}&view=mini`
      : '';
    const rawCustomWeb = (lnk.customUrl || '').trim();
    const webUrl = /^https?:\/\//i.test(rawCustomWeb) ? rawCustomWeb : defaultWebUrl;

    const startParam = lnk.id === 'dl-bot-home' ? '' : `tab_${lnk.tab}`;
    const defaultTgChannelUrl = status?.botUsername
      ? buildTelegramStartAppUrl(status.botUsername, startParam)
      : '';
    const rawCustomTg = (lnk.tgChannelUrl || '').trim();
    const tgChannelUrl = /^https?:\/\//i.test(rawCustomTg) ? rawCustomTg : defaultTgChannelUrl;

    return { webUrl, tgChannelUrl, defaultWebUrl, defaultTgChannelUrl };
  };

  const getCapabilitySectionLinks = (
    cap: BotCapabilityItem
  ): {
    webUrl: string;
    tgChannelUrl: string;
    defaultWebUrl: string;
    defaultTgChannelUrl: string;
  } => {
    const builtInTabMap: Record<string, BotDeepLinkItem['tab'] | 'home'> = {
      'cap-menu-btn': 'home',
      'cap-live-catalog': 'catalog',
      'cap-cart-checkout': 'cart',
      'cap-search': 'catalog',
      'cap-calculator': 'calculator',
      'cap-tips': 'tips',
      'cap-weather': 'weather',
      'cap-consultant': 'tips',
      'cap-tracking': 'orders',
      'cap-card-receipt': 'orders',
      'cap-contact': 'profile',
      'cap-phone-sync': 'profile',
    };
    const mapped =
      builtInTabMap[cap.id] ||
      cap.targetTab ||
      'catalog';
    const queryTab = mapped === 'workshop_info' ? 'profile' : mapped;
    const defaultWebUrl = effectiveShareBaseUrl
      ? mapped === 'home'
        ? `${effectiveShareBaseUrl}?view=mini`
        : `${effectiveShareBaseUrl}?tab=${queryTab}&view=mini`
      : '';
    const startParam = mapped === 'home' ? '' : `tab_${mapped}`;
    const defaultTgChannelUrl = status?.botUsername
      ? buildTelegramStartAppUrl(status.botUsername, startParam)
      : '';

    const rawCustomWeb = (cap.customUrl || '').trim();
    const rawCustomTg = (cap.tgChannelUrl || '').trim();
    const webUrl = /^https?:\/\//i.test(rawCustomWeb) ? rawCustomWeb : defaultWebUrl;
    const tgChannelUrl = /^https?:\/\//i.test(rawCustomTg) ? rawCustomTg : defaultTgChannelUrl;

    return { webUrl, tgChannelUrl, defaultWebUrl, defaultTgChannelUrl };
  };

  const previewCaps = capabilitiesDraft.filter((c) => showDisabledInPreview || c.enabled !== false);
  const previewLinks = effectiveDeepLinks.filter((l) => showDisabledInPreview || l.enabled !== false);
  const selectedCapIdx =
    selectedBotItem.kind === 'cap'
      ? capabilitiesDraft.findIndex((c) => c.id === selectedBotItem.id)
      : -1;
  const selectedCap =
    selectedCapIdx >= 0
      ? capabilitiesDraft[selectedCapIdx]
      : selectedBotItem.kind === 'cap'
      ? capabilitiesDraft[0]
      : undefined;
  const activeCapIdx = selectedCap ? capabilitiesDraft.findIndex((c) => c.id === selectedCap.id) : -1;

  const selectedDeepLinkIdx =
    selectedBotItem.kind === 'deeplink'
      ? effectiveDeepLinks.findIndex((l, i) => (l.id || `dl-${i}`) === selectedBotItem.id)
      : -1;
  const selectedDeepLink =
    selectedDeepLinkIdx >= 0
      ? effectiveDeepLinks[selectedDeepLinkIdx]
      : selectedBotItem.kind === 'deeplink'
      ? effectiveDeepLinks[0]
      : undefined;
  const activeDeepLinkIdx = selectedDeepLink
    ? effectiveDeepLinks.findIndex((l) => l.id === selectedDeepLink.id)
    : -1;

  return (
    <div className="space-y-6">
      {/* Header Status Banner */}
      <div className="bg-gradient-to-l from-sky-900 via-sky-800 to-emerald-900 text-white rounded-3xl p-5 shadow-lg border border-sky-700/50">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-3 flex-wrap">
              <h3 className="text-base font-extrabold">
                مرکز جامع ربات تلگرام، کلیدها، دکمه Open و لینک‌های مجزای کانال/استوری
              </h3>
              <span className="text-sky-200/80 text-xs font-medium">
                {isLoading
                  ? '· در حال بررسی وضعیت اتصال...'
                  : status?.conflictActive
                  ? '· متصل (هم‌زیستی با محیط هم‌زمان)'
                  : status?.isRunning
                  ? `· متصل و فعال (${status.mode === 'webhook' ? 'Webhook' : 'Polling زنده'})`
                  : '· در انتظار تنظیم توکن BotFather'}
              </span>
            </div>
            <p className="text-xs text-sky-100/90 leading-relaxed max-w-3xl">
              تنظیم لینک دکمه <b>Open</b> در چت، آدرس دکمه‌های وب‌اپ داخل پیام‌های ربات و لینک‌های کانال/استوری همگی به‌صورت <b>مجزا و غیرمشترک</b> برای هر بخش قابل ویرایش هستند. معرفی صوتی محصولات نیز مستقیماً در چت تلگرام پخش می‌شود.
            </p>
          </div>

          {status?.botUsername && (
            <div className="bg-white/10 backdrop-blur-xs rounded-2xl p-3 border border-white/20 shrink-0 text-xs space-y-1.5">
              <div className="text-[10px] text-sky-200">شناسه ربات فعال در تلگرام:</div>
              <div className="font-mono font-extrabold text-sm text-amber-300" dir="ltr">
                @{status.botUsername}
              </div>
              <div className="flex items-center gap-1.5">
                <a
                  href={`https://t.me/${status.botUsername}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1 bg-amber-400 hover:bg-amber-300 text-stone-950 font-bold rounded-lg text-[10px] transition-colors"
                >
                  باز کردن ربات ↗
                </a>
                <button
                  type="button"
                  onClick={() => handleCopy('botlink', `https://t.me/${status.botUsername}`)}
                  className="px-2.5 py-1 bg-white/15 hover:bg-white/25 text-white font-bold rounded-lg text-[10px]"
                >
                  {copiedKey === 'botlink' ? 'کپی شد ✓' : 'کپی لینک ربات'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Live Metrics Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-4 pt-3.5 border-t border-white/15 text-xs">
          <div className="bg-white/10 rounded-xl px-3 py-2">
            <div className="text-[10px] text-sky-200">محصولات همگام‌شده با ربات</div>
            <div className="font-mono font-extrabold text-sm mt-0.5 tabular-nums">
              {(status?.syncedProductsCount ?? activeProductsCount).toLocaleString('fa-IR')} محصول
            </div>
          </div>
          <div className="bg-white/10 rounded-xl px-3 py-2">
            <div className="text-[10px] text-sky-200">سفارش‌های قابل پیگیری</div>
            <div className="font-mono font-extrabold text-sm mt-0.5 tabular-nums">
              {(status?.syncedOrdersCount ?? orders.length).toLocaleString('fa-IR')} سفارش
            </div>
          </div>
          <div className="bg-white/10 rounded-xl px-3 py-2">
            <div className="text-[10px] text-sky-200">کاربران متصل در تلگرام</div>
            <div className="font-mono font-extrabold text-sm mt-0.5 tabular-nums">
              {(status?.knownUsersCount ?? 0).toLocaleString('fa-IR')} کاربر
            </div>
          </div>
          <div className="bg-white/10 rounded-xl px-3 py-2">
            <div className="text-[10px] text-sky-200">لینک تکی دکمه Open تلگرام</div>
            <div className="font-bold text-[11px] mt-0.5">
              {effectiveMenuOpenBase.startsWith('https://') ? '✅ آدرس مجزای Open فعال' : '⚠️ نیازمند آدرس HTTPS'}
            </div>
          </div>
        </div>
      </div>

      {/* Feedback / Coexistence Notice / Fatal Errors */}
      {feedbackMsg && (
        <div className="p-3.5 rounded-2xl bg-emerald-600 text-white text-xs font-bold shadow-sm">
          {feedbackMsg}
        </div>
      )}
      {status?.conflictActive && status?.conflictMessage && (
        <div className="p-3.5 rounded-2xl bg-sky-50 dark:bg-sky-950/40 border border-sky-300 dark:border-sky-800 text-sky-900 dark:text-sky-100 text-xs font-semibold flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <span>ℹ️ {status.conflictMessage}</span>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleClaimPolling}
            className="px-3.5 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white font-bold text-[11px] shrink-0 whitespace-nowrap"
          >
            🎯 دریافت پیام‌های ورودی در همین محیط
          </button>
        </div>
      )}
      {(errorMsg || (!status?.botVerified && status?.lastError)) && (
        <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-semibold">
          ⚠️ {errorMsg || status?.lastError}
        </div>
      )}

      {/* 1. Connection & Single Unified URL Configuration Form */}
      <form
        onSubmit={handleConfigureAndStart}
        className="bg-white dark:bg-stone-900 rounded-2xl p-5 border border-stone-200 dark:border-stone-800 space-y-5 text-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 dark:border-stone-800 pb-3">
          <h4 className="text-sm font-extrabold text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <span>🔑</span>
            <span>۱. اتصال ربات و تنظیم لینک‌های مجزا (دکمه Open / وب‌اپ ربات)</span>
          </h4>
          <div className="flex flex-wrap gap-1.5 items-center text-[11px]">
            <button
              type="button"
              onClick={() => handleCopy('bf_cmd', '/newbot')}
              className="px-2 py-1 bg-stone-100 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg font-mono hover:bg-stone-200"
            >
              {copiedKey === 'bf_cmd' ? 'کپی شد ✓' : '@BotFather: /newbot'}
            </button>
            <button
              type="button"
              onClick={() => handleCopy('bf_name', workshopDisplayName)}
              className="px-2 py-1 bg-stone-100 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg hover:bg-stone-200"
            >
              {copiedKey === 'bf_name' ? 'نام کپی شد ✓' : 'کپی نام فروشگاه'}
            </button>
          </div>
        </div>

        {/* Dedicated Standalone Box 1: Telegram Chat Menu "Open" Button URL ONLY */}
        <div className="p-4 rounded-2xl bg-indigo-50/75 dark:bg-indigo-950/25 border border-indigo-200 dark:border-indigo-800/70 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="font-extrabold text-indigo-950 dark:text-indigo-100 text-xs flex items-center gap-1">
              <span>🔵 لینک دکمه Open کنار کادر چت (فقط دکمه Open تمام‌صفحه باز می‌شود)</span>
              <FieldHelpTooltip text="این آدرس فقط از همین پنل مدیر تنظیم می‌شود و منحصراً برای دکمه آبی Open است که در تلگرام به‌صورت تمام‌صفحه (Fullscreen) باز می‌شود." />
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              {defaultOrigin && (
                <button
                  type="button"
                  onClick={() => setMenuOpenUrlInput(defaultOrigin)}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-stone-900 border border-indigo-300 dark:border-indigo-700 text-indigo-800 dark:text-indigo-200 font-bold text-[10.5px] hover:bg-indigo-100"
                >
                  ⚡ آدرس همین سرور
                </button>
              )}
              {configuredGithubUrl && (
                <button
                  type="button"
                  onClick={() => setMenuOpenUrlInput(configuredGithubUrl)}
                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10.5px]"
                >
                  🐙 آدرس GitHub Pages
                </button>
              )}
              {(menuOpenUrlInput || savedMenuOpenUrl) && (
                <button
                  type="button"
                  disabled={isSavingMenuOpenUrl}
                  onClick={() => void handleSaveMenuOpenUrlOnly(true)}
                  className="px-2.5 py-1 rounded-lg bg-stone-200 dark:bg-stone-800 hover:bg-stone-300 text-stone-700 dark:text-stone-200 font-bold text-[10.5px]"
                >
                  🧹 پاک کردن
                </button>
              )}
              <button
                type="button"
                disabled={isSavingMenuOpenUrl}
                onClick={() => void handleSaveMenuOpenUrlOnly(false)}
                className="px-3 py-1 rounded-lg bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 text-white font-bold text-[10.5px]"
              >
                {isSavingMenuOpenUrl ? 'در حال ثبت...' : '💾 ثبت تکی لینک Open'}
              </button>
            </div>
          </div>

          <textarea
            rows={2}
            dir="ltr"
            value={menuOpenUrlInput}
            onChange={(e) => setMenuOpenUrlInput(e.target.value)}
            placeholder="https://ali136640.github.io/Rostar/ — فقط برای دکمه Open (تمام‌صفحه)"
            className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-stone-900 border border-indigo-300 dark:border-indigo-700 font-mono text-xs text-left leading-relaxed break-all resize-y"
          />
          <p className="text-[11px] text-indigo-900/80 dark:text-indigo-300/80 leading-relaxed">
            تنها ورود تمام‌صفحه (Fullscreen) از طریق دکمه <b>Open / فروشگاه</b> پایین چت است و این لینک فقط از همین بخش پنل مدیر قابل تنظیم می‌باشد (هر دو آدرس <code>/Rostar/</code> و <code>/rostar/</code> پشتیبانی می‌شوند).
          </p>
        </div>

        {/* Dedicated Standalone Box 2: In-Bot WebApp Buttons URL ONLY */}
        <div className="p-4 rounded-2xl bg-sky-50/70 dark:bg-sky-950/25 border border-sky-200 dark:border-sky-800/70 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="font-extrabold text-sky-950 dark:text-sky-100 text-xs flex items-center gap-1">
              <span>📱 لینک دکمه‌های ورود درون بخش ربات (همیشه در صفحه کوچک موبایل باز می‌شود)</span>
              <FieldHelpTooltip text="دکمه‌های شیشه‌ای باز کردن فروشگاه یا بخش‌ها داخل پیام‌های ربات فقط در نمای صفحه کوچک موبایل (Compact Sheet) باز می‌شوند و آدرس آن منحصراً از همین پنل مدیر تنظیم می‌شود." />
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              {defaultOrigin && (
                <button
                  type="button"
                  onClick={() => setWebAppUrlInput(defaultOrigin)}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-stone-900 border border-sky-300 dark:border-sky-700 text-sky-800 dark:text-sky-200 font-bold text-[10.5px] hover:bg-sky-100"
                >
                  ⚡ آدرس همین سرور
                </button>
              )}
              {configuredGithubUrl && (
                <button
                  type="button"
                  onClick={() => setWebAppUrlInput(configuredGithubUrl)}
                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10.5px]"
                >
                  🐙 آدرس GitHub Pages
                </button>
              )}
              {(webAppUrlInput || savedWebAppUrl) && (
                <button
                  type="button"
                  disabled={isSavingWebAppUrl}
                  onClick={() => void handleSaveWebAppUrlOnly(true)}
                  className="px-2.5 py-1 rounded-lg bg-stone-200 dark:bg-stone-800 hover:bg-stone-300 text-stone-700 dark:text-stone-200 font-bold text-[10.5px]"
                >
                  🧹 پاک کردن
                </button>
              )}
              <button
                type="button"
                disabled={isSavingWebAppUrl}
                onClick={() => void handleSaveWebAppUrlOnly(false)}
                className="px-3 py-1 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-60 text-white font-bold text-[10.5px]"
              >
                {isSavingWebAppUrl ? 'در حال ثبت...' : '💾 ثبت لینک وب‌اپ پیام‌ها'}
              </button>
            </div>
          </div>

          <textarea
            rows={2}
            dir="ltr"
            value={webAppUrlInput}
            onChange={(e) => setWebAppUrlInput(e.target.value)}
            placeholder="https://ali136640.github.io/Rostar — فقط برای دکمه‌های داخل بخش ربات (صفحه کوچک موبایل)"
            className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-stone-900 border border-sky-300 dark:border-sky-700 font-mono text-xs text-left leading-relaxed break-all resize-y"
          />
          <p className="text-[11px] text-sky-900/80 dark:text-sky-300/80 leading-relaxed">
            همه دکمه‌های شیشه‌ای داخل چت ربات فقط در <b>صفحه کوچک موبایل</b> باز می‌شوند و هیچ لینک خودکاری بدون ثبت مدیر جایگزین نمی‌شود.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Bot Token */}
          <div className="space-y-1.5">
            <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-200">
              <span>توکن ربات تلگرام (HTTP API Token از @BotFather)</span>
              <FieldHelpTooltip text="توکن دریافتی از @BotFather در تلگرام برای روشن کردن ربات و دیتابیس ابری." />
            </label>
            <input
              type="password"
              dir="ltr"
              value={botTokenInput}
              onChange={(e) => setBotTokenInput(e.target.value)}
              placeholder={
                status?.hasToken
                  ? `توکن فعلی ثبت‌شده (${status.tokenMasked}) · برای تغییر، توکن جدید بزنید`
                  : 'مثال: 7512345678:AAHxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
              }
              className="w-full px-3.5 py-2.5 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono text-xs"
            />
          </div>

          {/* Transport Mode */}
          <div className="space-y-1.5">
            <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-200">
              <span>حالت ارتباط سرور ربات با تلگرام</span>
              <FieldHelpTooltip text="حالت Long-Polling بدون نیاز به تنظیم دستی وب‌هوک روی هر سرور کار می‌کند." />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setModeInput('polling')}
                className={`py-2.5 px-3 rounded-xl border font-bold text-[11px] transition-all ${
                  modeInput === 'polling'
                    ? 'bg-sky-700 border-sky-700 text-white'
                    : 'bg-stone-50 dark:bg-stone-800 border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300'
                }`}
              >
                🔄 Long-Polling زنده (پیشنهادی)
              </button>
              <button
                type="button"
                onClick={() => setModeInput('webhook')}
                className={`py-2.5 px-3 rounded-xl border font-bold text-[11px] transition-all ${
                  modeInput === 'webhook'
                    ? 'bg-sky-700 border-sky-700 text-white'
                    : 'bg-stone-50 dark:bg-stone-800 border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300'
                }`}
              >
                ⚡ Webhook فوری (HTTPS)
              </button>
            </div>
          </div>

          {/* Admin Chat ID */}
          <div className="space-y-1.5">
            <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-200">
              <span>شناسه عددی تلگرام مدیر (Admin Chat ID)</span>
              <FieldHelpTooltip text="آی‌دی عددی تلگرام مدیر جهت دریافت فوری فاکتورهای جدید و ارسال پیام‌های تست." />
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                dir="ltr"
                value={adminChatIdInput}
                onChange={(e) => setAdminChatIdInput(e.target.value)}
                placeholder="مثال: 123456789"
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono text-xs"
              />
              <button
                type="button"
                disabled={isTestingAdmin || !status?.hasToken}
                onClick={handleTestAdminMessage}
                className="px-3.5 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 disabled:opacity-50 text-white font-bold text-[11px] shrink-0"
              >
                {isTestingAdmin ? 'در حال ارسال...' : '🧪 تست پیام مدیر'}
              </button>
            </div>
          </div>

          {/* Optional Archive Channel / Group ID for Telegram DB */}
          <div className="space-y-1.5">
            <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-200">
              <span>شناسه کانال آرشیو دیتابیس تلگرام (اختیاری)</span>
              <FieldHelpTooltip text="در صورت وارد کردن شناسه کانال خصوصی (-100...)، فایل‌های بک‌آپ دیتابیس به جای چت شخصی مدیر در آن کانال ذخیره و پین می‌شوند." />
            </label>
            <input
              type="text"
              dir="ltr"
              value={storageChatIdInput}
              onChange={(e) => setStorageChatIdInput(e.target.value)}
              placeholder="پیش‌فرض: همان چت مدیر (یا شناسه -100...)"
              className="w-full px-3.5 py-2.5 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono text-xs"
            />
          </div>
        </div>

        {/* Action Buttons */}
        <div className="pt-3 border-t border-stone-100 dark:border-stone-800 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2.5 bg-sky-700 hover:bg-sky-600 disabled:opacity-60 text-white font-extrabold rounded-xl transition-all flex items-center gap-2"
            >
              <span>🚀</span>
              <span>{isSubmitting ? 'در حال اتصال و تنظیم در تلگرام...' : 'اتصال و راه‌اندازی خودکار ربات + مینی‌اپ'}</span>
            </button>

            {status?.isRunning && (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleStopBot}
                className="px-4 py-2.5 bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-bold rounded-xl hover:bg-rose-100 transition-all"
              >
                ⏹ توقف موقت ربات
              </button>
            )}
          </div>

          <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
            ⚡ همگام‌سازی کامل با کل برنامه، مینی‌اپ و GitHub Pages ✓
          </span>
        </div>
      </form>

      {/* 2. Interactive Visual Telegram Bot Preview & Adjacent Key/Link Editor */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl p-5 border border-stone-200 dark:border-stone-800 space-y-5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 dark:border-stone-800 pb-3.5">
          <div>
            <h4 className="text-sm font-extrabold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <span>📱</span>
              <span>۲. پیش‌نمایش زنده ربات تلگرام، ویرایش دکمه‌ها و لینک‌های مجزای کانال و استوری</span>
              <FieldHelpTooltip text="در گوشی شبیه‌سازی‌شده سمت راست/بالا روی آیکون مداد (✏️) کنار هر دکمه، لینک بخش یا کلید آبی فروشگاه کلیک کنید تا تمام تنظیمات همان دکمه در پنل ویرایشگر نمایش داده شود." />
            </h4>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
              روی آیکون <span className="font-bold text-sky-700 dark:text-sky-400">✏️</span> کنار هر کلید ربات، میانبر کانال/استوری یا دکمه آبی «فروشگاه» کلیک کنید تا تمام تنظیمات آن دکمه بدون شلوغی باز شود.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-[11px] font-bold text-stone-700 dark:text-stone-300 cursor-pointer">
              <input
                type="checkbox"
                checked={showDisabledInPreview}
                onChange={(e) => setShowDisabledInPreview(e.target.checked)}
                className="w-3.5 h-3.5 accent-sky-700"
              />
              <span>نمایش کلیدهای غیرفعال</span>
            </label>
            <button
              type="button"
              onClick={() => {
                setCapabilitiesDraft(DEFAULT_BOT_CAPABILITIES);
                setDeepLinksDraft(buildDefaultBotDeepLinks(status?.botUsername, effectiveShareBaseUrl));
                setSelectedBotItem({ kind: 'cap', id: 'cap-menu-btn' });
              }}
              className="px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 font-bold text-[11px]"
            >
              بازنشانی پیش‌فرض
            </button>
            <button
              type="button"
              disabled={isSavingBotContent}
              onClick={() => void handleSaveBotCapabilitiesAndLinks()}
              className="px-4 py-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-[11px]"
            >
              {isSavingBotContent ? 'در حال ذخیره...' : '💾 ذخیره و اعمال زنده همه کلیدها و لینک‌ها در ربات'}
            </button>
          </div>
        </div>

        {/* 2-Column Visual Telegram Preview + Adjacent Full Editor */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Simulated Telegram Bot Phone Preview */}
          <div className="xl:col-span-5 space-y-2.5">
            <div className="rounded-[26px] border-2 border-stone-800 dark:border-stone-700 bg-[#0e1621] text-white overflow-hidden shadow-lg">
              {/* Simulated Telegram Chat Top Header */}
              <div className="bg-[#17212b] px-3.5 py-2.5 flex items-center justify-between border-b border-white/10">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-emerald-700/90 border border-white/20 flex items-center justify-center shrink-0 overflow-hidden text-base font-bold">
                    <img
                      src={resolveAssetOrApiUrl(settings.appLogoDataUrl, 'pwa-192x192.png')}
                      alt={workshopDisplayName}
                      onError={(e) => applyImageFallback(e, 'pwa-192x192.png')}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="font-extrabold text-[12px] text-white truncate">
                      {workshopDisplayName}
                    </div>
                    <div className="text-[10px] text-sky-300/90 font-mono truncate" dir="ltr">
                      @{status?.botUsername || 'rostarbot'} · {status?.isRunning ? 'bot آنلاین' : 'bot پیش‌نمایش'}
                    </div>
                  </div>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded-lg bg-white/10 text-sky-200 font-bold shrink-0">
                  پیش‌نمایش زنده
                </span>
              </div>

              {/* Simulated Chat Canvas */}
              <div className="p-3 space-y-3 bg-[#0e1621]">
                {/* Bot Greeting + Inline Main Keyboard */}
                <div className="bg-[#182533] rounded-2xl rounded-tr-sm p-3 border border-white/10 space-y-2.5">
                  <div className="text-[11px] text-stone-100 leading-relaxed">
                    <div className="font-extrabold text-emerald-300 mb-0.5">
                      👋 به ربات هوشمند {workshopDisplayName} خوش آمدید
                    </div>
                    <div className="text-[10.5px] text-stone-300">
                      برای ویرایش هر کلید، روی آیکون <span className="text-amber-300 font-bold">✏️</span> کنار آن بزنید ({capabilitiesDraft.filter((c) => c.enabled !== false).length.toLocaleString('fa-IR')} کلید فعال):
                    </div>
                  </div>

                  {/* Simulated Telegram Inline Keyboard matching server layout */}
                  <div className="grid grid-cols-2 gap-1.5 pt-1">
                    {previewCaps.map((cap) => {
                      const isSelected =
                        selectedBotItem.kind === 'cap' && activeCapIdx >= 0 && capabilitiesDraft[activeCapIdx]?.id === cap.id;
                      const isFullWidth = cap.id === 'cap-menu-btn';
                      const isOn = cap.enabled !== false;
                      return (
                        <div
                          key={cap.id}
                          onClick={() => setSelectedBotItem({ kind: 'cap', id: cap.id })}
                          className={`group flex items-center justify-between gap-1 px-2 py-2 rounded-xl cursor-pointer transition-all border ${
                            isFullWidth ? 'col-span-2' : ''
                          } ${
                            isSelected
                              ? 'bg-[#2b5278] border-sky-400 ring-2 ring-sky-400/70'
                              : isOn
                              ? 'bg-[#2b5278]/70 hover:bg-[#2b5278] border-white/10'
                              : 'bg-stone-900/60 border-dashed border-white/20 opacity-50'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 min-w-0 text-[10.5px] font-bold text-white">
                            <span className="shrink-0">{cap.icon || '✨'}</span>
                            <span className="truncate">{cap.title}</span>
                            {(cap.customUrl || cap.tgChannelUrl) && (
                              <span
                                title="دارای لینک اختصاصی ویرایش‌شده"
                                className="shrink-0 text-[9px] text-amber-300"
                              >
                                🔗
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedBotItem({ kind: 'cap', id: cap.id });
                            }}
                            title="ویرایش تنظیمات این کلید"
                            className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 text-[11px] transition-colors ${
                              isSelected
                                ? 'bg-amber-400 text-stone-950 font-bold'
                                : 'bg-white/10 hover:bg-amber-400 hover:text-stone-950 text-amber-200'
                            }`}
                          >
                            ✏️
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Compact Channel & Story Deep-Links Card Inside Bot Preview */}
                <div className="bg-[#182533] rounded-2xl rounded-tr-sm p-3 border border-white/10 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold text-sky-300">
                      📢 لینک‌های مستقیم بخش‌ها (کانال و استوری)
                    </span>
                    <span className="text-[10px] text-stone-400 tabular-nums">
                      {previewLinks.length.toLocaleString('fa-IR')} مورد
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {previewLinks.map((lnk, idx) => {
                      const lnkId = lnk.id || `dl-${idx}`;
                      const isSelected =
                        selectedBotItem.kind === 'deeplink' &&
                        selectedDeepLink &&
                        (selectedDeepLink.id || `dl-${activeDeepLinkIdx}`) === lnkId;
                      const isOn = lnk.enabled !== false;
                      return (
                        <div
                          key={lnkId}
                          onClick={() => setSelectedBotItem({ kind: 'deeplink', id: lnkId })}
                          className={`flex items-center justify-between gap-1 px-2 py-1.5 rounded-xl cursor-pointer transition-all border ${
                            isSelected
                              ? 'bg-emerald-800/80 border-emerald-400 ring-2 ring-emerald-400/60'
                              : isOn
                              ? 'bg-[#202e3e] hover:bg-[#2a3b4e] border-white/10'
                              : 'bg-stone-900/60 border-dashed border-white/20 opacity-50'
                          }`}
                        >
                          <span className="text-[10px] font-bold text-stone-100 truncate">
                            {lnk.label}
                            {(lnk.tgChannelUrl || lnk.customUrl) && (
                              <span className="mr-1 text-[9px] text-sky-300" title="لینک قابل ویرایش">
                                🔗
                              </span>
                            )}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedBotItem({ kind: 'deeplink', id: lnkId });
                            }}
                            title="ویرایش و کپی لینک این بخش"
                            className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 text-[10px] ${
                              isSelected
                                ? 'bg-amber-400 text-stone-950 font-bold'
                                : 'bg-white/10 hover:bg-amber-400 hover:text-stone-950 text-amber-200'
                            }`}
                          >
                            ✏️
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Simulated Telegram Mobile Composer with Blue "فروشگاه" Menu Button */}
              <div className="bg-[#17212b] px-2.5 py-2 border-t border-white/10">
                <div className="flex items-center gap-1.5 bg-[#0e1621] border border-white/15 rounded-full px-1.5 py-1">
                  {/* Blue Open Button with Text Inside + Edit Icon */}
                  <div
                    onClick={() => setSelectedBotItem({ kind: 'menu_open' })}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full cursor-pointer transition-all shrink-0 ${
                      selectedBotItem.kind === 'menu_open'
                        ? 'bg-[#3390ec] ring-2 ring-amber-300'
                        : 'bg-[#2b87e3] hover:bg-[#3390ec]'
                    }`}
                  >
                    <span className="text-[11px]">▫️</span>
                    <span className="text-[11px] font-extrabold text-white whitespace-nowrap">
                      فروشگاه
                    </span>
                    <span
                      title="ویرایش لینک اختصاصی دکمه آبی فروشگاه (Open)"
                      className="w-5 h-5 rounded-full bg-black/25 hover:bg-amber-400 hover:text-stone-950 text-[10px] flex items-center justify-center"
                    >
                      ✏️
                    </span>
                  </div>

                  <div className="flex-1 text-center text-[11px] text-stone-400 font-mono truncate px-2">
                    Message
                  </div>
                  <span className="text-stone-400 text-xs px-1">📎</span>
                  <div className="w-7 h-7 rounded-full bg-[#2b87e3] flex items-center justify-center text-xs shrink-0">
                    🎙️
                  </div>
                </div>
              </div>
            </div>

            {/* Quick Add Buttons under Phone Preview */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSelectedBotItem({ kind: 'new_cap' })}
                className={`py-2 px-3 rounded-xl border font-bold text-[11px] transition-all ${
                  selectedBotItem.kind === 'new_cap'
                    ? 'bg-emerald-800 border-emerald-800 text-white'
                    : 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100'
                }`}
              >
                ➕ افزودن کلید جدید ربات
              </button>
              <button
                type="button"
                onClick={() => setSelectedBotItem({ kind: 'new_link' })}
                className={`py-2 px-3 rounded-xl border font-bold text-[11px] transition-all ${
                  selectedBotItem.kind === 'new_link'
                    ? 'bg-sky-700 border-sky-700 text-white'
                    : 'bg-sky-50 dark:bg-sky-950/30 border-sky-300 dark:border-sky-800 text-sky-800 dark:text-sky-200 hover:bg-sky-100'
                }`}
              >
                ➕ افزودن لینک کانال/استوری
              </button>
            </div>
          </div>

          {/* Adjacent Full Editor Pane */}
          <div className="xl:col-span-7 bg-stone-50/75 dark:bg-stone-950/50 rounded-2xl p-4 sm:p-5 border border-stone-200 dark:border-stone-800 space-y-4">
            {/* Case 1: Editing Bottom Blue Open ("فروشگاه") Button */}
            {selectedBotItem.kind === 'menu_open' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 dark:border-stone-800 pb-3">
                  <div>
                    <h5 className="text-sm font-extrabold text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
                      <span>🔵</span>
                      <span>تنظیمات اختصاصی دکمه آبی «فروشگاه» (دکمه Open کنار کادر پیام)</span>
                    </h5>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                      متن «فروشگاه» روی دکمه آبی تلگرام نمایش داده می‌شود و این لینک فقط برای همین دکمه Open تنظیم می‌گردد.
                    </p>
                  </div>
                </div>

                    <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="font-bold text-stone-800 dark:text-stone-200 flex items-center gap-1">
                      <span>آدرس مقصد دکمه آبی فروشگاه (فقط دکمه Open تمام‌صفحه):</span>
                      <FieldHelpTooltip text="کاربر در چت تلگرام با لمس دکمه آبی فروشگاه (Open) به این آدرس به‌صورت تمام‌صفحه هدایت می‌شود." />
                    </label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {defaultOrigin && (
                        <button
                          type="button"
                          onClick={() => setMenuOpenUrlInput(defaultOrigin)}
                          className="px-2.5 py-1 rounded-lg bg-white dark:bg-stone-900 border border-indigo-300 dark:border-indigo-700 text-indigo-800 dark:text-indigo-200 font-bold text-[10.5px]"
                        >
                          ⚡ آدرس همین سرور
                        </button>
                      )}
                      {configuredGithubUrl && (
                        <button
                          type="button"
                          onClick={() => setMenuOpenUrlInput(configuredGithubUrl)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold text-[10.5px]"
                        >
                          🐙 گیت‌هاب پیجز
                        </button>
                      )}
                    </div>
                  </div>
                  <input
                    type="url"
                    dir="ltr"
                    value={menuOpenUrlInput}
                    onChange={(e) => setMenuOpenUrlInput(e.target.value)}
                    placeholder="https://ali136640.github.io/Rostar/"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-stone-900 border border-indigo-300 dark:border-indigo-700 font-mono text-xs text-left"
                  />
                </div>

                <div className="flex justify-end gap-2">
                  {(menuOpenUrlInput || savedMenuOpenUrl) && (
                    <button
                      type="button"
                      disabled={isSavingMenuOpenUrl}
                      onClick={() => void handleSaveMenuOpenUrlOnly(true)}
                      className="px-3 py-2 rounded-xl bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-200 font-bold text-xs"
                    >
                      🧹 پاک کردن
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isSavingMenuOpenUrl}
                    onClick={() => void handleSaveMenuOpenUrlOnly(false)}
                    className="px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 text-white font-bold text-xs"
                  >
                    {isSavingMenuOpenUrl ? 'در حال ثبت...' : '💾 ثبت تکی لینک دکمه فروشگاه (Open)'}
                  </button>
                </div>
              </div>
            )}

            {/* Case 2: Editing Selected Capability Button */}
            {selectedBotItem.kind === 'cap' && selectedCap && activeCapIdx >= 0 && (() => {
              const isBuiltin = BUILTIN_CAP_IDS.has(selectedCap.id);
              const isOn = selectedCap.enabled !== false;
              const secLinks = getCapabilitySectionLinks(selectedCap);
              return (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 dark:border-stone-800 pb-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xl">{selectedCap.icon || '✨'}</span>
                      <div>
                        <h5 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
                          ویرایش کلید: {selectedCap.title}
                        </h5>
                        <span className="text-[10.5px] font-bold text-stone-500 dark:text-stone-400">
                          {isBuiltin ? 'کلید سیستمی ربات' : 'کلید سفارشی مدیر'} · جایگاه {(activeCapIdx + 1).toLocaleString('fa-IR')} از {capabilitiesDraft.length.toLocaleString('fa-IR')}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={activeCapIdx === 0}
                        onClick={() => handleMoveCap(activeCapIdx, -1)}
                        className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 disabled:opacity-35 font-bold text-[10.5px]"
                        title="انتقال به بالا"
                      >
                        ▲ بالا
                      </button>
                      <button
                        type="button"
                        disabled={activeCapIdx === capabilitiesDraft.length - 1}
                        onClick={() => handleMoveCap(activeCapIdx, 1)}
                        className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 disabled:opacity-35 font-bold text-[10.5px]"
                        title="انتقال به پایین"
                      >
                        ▼ پایین
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setCapabilitiesDraft((prev) =>
                            prev.map((item, i) => (i === activeCapIdx ? { ...item, enabled: !isOn } : item))
                          )
                        }
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border ${
                          isOn
                            ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                            : 'bg-stone-200 dark:bg-stone-800 text-stone-600 dark:text-stone-400 border-stone-300 dark:border-stone-700'
                        }`}
                      >
                        {isOn ? 'فعال در ربات ✓' : 'غیرفعال'}
                      </button>
                      {!isBuiltin && (
                        <button
                          type="button"
                          onClick={() => {
                            const next = capabilitiesDraft.filter((_, i) => i !== activeCapIdx);
                            setCapabilitiesDraft(next);
                            setSelectedBotItem({ kind: 'cap', id: next[0]?.id || 'cap-menu-btn' });
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-[10.5px] font-bold"
                        >
                          🗑️ حذف کلید
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Icon + Title */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-2 space-y-1">
                      <label className="text-[11px] font-bold text-stone-600 dark:text-stone-400">آیکون</label>
                      <input
                        type="text"
                        value={selectedCap.icon || ''}
                        onChange={(e) =>
                          setCapabilitiesDraft((prev) =>
                            prev.map((item, i) => (i === activeCapIdx ? { ...item, icon: e.target.value } : item))
                          )
                        }
                        className="w-full px-2 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-center text-sm"
                        placeholder="✨"
                      />
                    </div>
                    <div className="sm:col-span-10 space-y-1">
                      <label className="text-[11px] font-bold text-stone-600 dark:text-stone-400">
                        عنوان دکمه در ربات تلگرام
                      </label>
                      <input
                        type="text"
                        value={selectedCap.title}
                        onChange={(e) =>
                          setCapabilitiesDraft((prev) =>
                            prev.map((item, i) => (i === activeCapIdx ? { ...item, title: e.target.value } : item))
                          )
                        }
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-bold text-xs"
                        placeholder="عنوان دکمه در ربات"
                      />
                    </div>
                  </div>

                  {/* Admin Description */}
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-stone-600 dark:text-stone-400">
                      توضیح عملکرد دکمه
                    </label>
                    <input
                      type="text"
                      value={selectedCap.description}
                      onChange={(e) =>
                        setCapabilitiesDraft((prev) =>
                          prev.map((item, i) => (i === activeCapIdx ? { ...item, description: e.target.value } : item))
                        )
                      }
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-xs"
                      placeholder="توضیح عملکرد دکمه"
                    />
                  </div>

                  {/* Independent Action / Custom URL settings */}
                  {selectedCap.id === 'cap-menu-btn' && (
                    <div className="p-3 rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="font-bold text-sky-900 dark:text-sky-200 text-[11px]">
                          🌐 آدرس پایه دکمه‌های وب‌اپ داخل پیام‌های ربات (مجزا از دکمه Open):
                        </label>
                        <div className="flex items-center gap-1.5">
                          {defaultOrigin && (
                            <button
                              type="button"
                              onClick={() => setWebAppUrlInput(defaultOrigin)}
                              className="px-2 py-0.5 rounded-md bg-white dark:bg-stone-900 border border-sky-300 dark:border-sky-700 text-[10px] font-bold"
                            >
                              ⚡ سرور فعلی
                            </button>
                          )}
                          {configuredGithubUrl && (
                            <button
                              type="button"
                              onClick={() => setWebAppUrlInput(configuredGithubUrl)}
                              className="px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-bold"
                            >
                              🐙 گیت‌هاب
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isSavingWebAppUrl}
                            onClick={() => void handleSaveWebAppUrlOnly(false)}
                            className="px-2.5 py-0.5 rounded-md bg-sky-700 text-white text-[10px] font-bold"
                          >
                            {isSavingWebAppUrl ? '...' : 'ثبت مجزا'}
                          </button>
                        </div>
                      </div>
                      <input
                        type="url"
                        dir="ltr"
                        value={webAppUrlInput}
                        onChange={(e) => setWebAppUrlInput(e.target.value)}
                        placeholder="https://ali136640.github.io/Rostar"
                        className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-sky-300 dark:border-sky-700 font-mono text-[11px] text-left"
                      />
                    </div>
                  )}

                  {isBuiltin ? (
                    <div className="space-y-1.5 p-3 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="text-[11px] font-bold text-stone-700 dark:text-stone-300 flex items-center gap-1">
                          <span>🔗 لینک اختصاصی همین کلید در ربات (مستقل از بقیه)</span>
                          <FieldHelpTooltip text="در صورت وارد کردن آدرس، لمس همین دکمه در ربات تلگرام دقیقاً این لینک (مینی‌اپ یا لینک کانال/سایت) را باز می‌کند و روی بقیه کلیدها اثری ندارد." />
                        </label>
                        {selectedCap.customUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setCapabilitiesDraft((prev) =>
                                prev.map((item, i) => (i === activeCapIdx ? { ...item, customUrl: '' } : item))
                              )
                            }
                            className="px-2 py-0.5 rounded-md bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 text-[10px] font-bold hover:bg-stone-200"
                          >
                            ↺ پاک کردن لینک سفارشی
                          </button>
                        )}
                      </div>
                      <input
                        type="url"
                        dir="ltr"
                        value={selectedCap.customUrl || ''}
                        onChange={(e) =>
                          setCapabilitiesDraft((prev) =>
                            prev.map((item, i) => (i === activeCapIdx ? { ...item, customUrl: e.target.value } : item))
                          )
                        }
                        className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono text-xs text-left"
                        placeholder={secLinks.defaultWebUrl || 'اختیاری: https://... یا https://t.me/...'}
                      />
                    </div>
                  ) : (
                    <div className="space-y-3 p-3 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-stone-600 dark:text-stone-400">نوع عملکرد کلید</label>
                          <select
                            value={selectedCap.actionType || 'text_reply'}
                            onChange={(e) =>
                              setCapabilitiesDraft((prev) =>
                                prev.map((item, i) =>
                                  i === activeCapIdx
                                    ? { ...item, actionType: e.target.value as BotCapabilityItem['actionType'] }
                                    : item
                                )
                              )
                            }
                            className="w-full px-2.5 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs font-bold"
                          >
                            <option value="webapp_tab">باز کردن بخش در مینی‌اپ</option>
                            <option value="custom_url">باز کردن لینک خارجی HTTPS</option>
                            <option value="text_reply">ارسال پیام متنی خودکار</option>
                          </select>
                        </div>

                        {(selectedCap.actionType || 'text_reply') === 'webapp_tab' ? (
                          <div className="space-y-1">
                            <label className="text-[11px] font-bold text-stone-600 dark:text-stone-400">تب مقصد در مینی‌اپ</label>
                            <select
                              value={selectedCap.targetTab || 'catalog'}
                              onChange={(e) =>
                                setCapabilitiesDraft((prev) =>
                                  prev.map((item, i) =>
                                    i === activeCapIdx
                                      ? { ...item, targetTab: e.target.value as BotCapabilityItem['targetTab'] }
                                      : item
                                  )
                                )
                              }
                              className="w-full px-2.5 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs"
                            >
                              <option value="catalog">فروشگاه و کاتالوگ محصولات</option>
                              <option value="calculator">محاسبه‌گر هوشمند دوز</option>
                              <option value="tips">نکات طلایی کشاورزی</option>
                              <option value="weather">هواشناسی کشاورزی</option>
                              <option value="cart">سبد خرید</option>
                              <option value="orders">پیگیری سفارشات</option>
                              <option value="profile">حساب کاربری و کارگاه</option>
                              <option value="workshop_info">اطلاعات کارگاه و پشتیبانی</option>
                            </select>
                          </div>
                        ) : (
                          <div className="space-y-1">
                            <label className="text-[11px] font-bold text-stone-600 dark:text-stone-400">
                              {selectedCap.actionType === 'custom_url' ? 'لینک مقصد' : 'متن پاسخ خودکار ربات'}
                            </label>
                            <input
                              type="text"
                              dir={selectedCap.actionType === 'custom_url' ? 'ltr' : 'rtl'}
                              value={selectedCap.actionValue || ''}
                              onChange={(e) =>
                                setCapabilitiesDraft((prev) =>
                                  prev.map((item, i) => (i === activeCapIdx ? { ...item, actionValue: e.target.value } : item))
                                )
                              }
                              placeholder={
                                selectedCap.actionType === 'custom_url'
                                  ? 'https://t.me/channel_or_site'
                                  : 'متن پاسخ خودکار ربات...'
                              }
                              className="w-full px-2.5 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs"
                            />
                          </div>
                        )}
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-stone-600 dark:text-stone-400">
                          🔗 لینک اختصاصی مستقیم همین کلید (اختیاری - HTTPS)
                        </label>
                        <input
                          type="url"
                          dir="ltr"
                          value={selectedCap.customUrl || ''}
                          onChange={(e) =>
                            setCapabilitiesDraft((prev) =>
                              prev.map((item, i) => (i === activeCapIdx ? { ...item, customUrl: e.target.value } : item))
                            )
                          }
                          placeholder={secLinks.defaultWebUrl || 'لینک اختصاصی همین کلید (اختیاری - https://...)'}
                          className="w-full px-3 py-1.5 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 font-mono text-[11px] text-left"
                        />
                      </div>
                    </div>
                  )}

                  {/* Editable & Copyable Direct Links (Telegram Channel + Story/Web) for this Section */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
                    <div className="p-2.5 rounded-xl bg-white dark:bg-stone-900 border border-sky-200 dark:border-sky-800/70 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10.5px] font-bold text-sky-800 dark:text-sky-300">
                          ✈️ لینک کانال تلگرام این بخش (قابل ویرایش):
                        </span>
                        <div className="flex items-center gap-1">
                          {selectedCap.tgChannelUrl && secLinks.defaultTgChannelUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                setCapabilitiesDraft((prev) =>
                                  prev.map((item, i) =>
                                    i === activeCapIdx ? { ...item, tgChannelUrl: '' } : item
                                  )
                                )
                              }
                              className="px-1.5 py-0.5 bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 rounded-md text-[9.5px] font-bold"
                              title="بازگشت به لینک خودکار کانال"
                            >
                              ↺ پیش‌فرض
                            </button>
                          )}
                          {secLinks.tgChannelUrl && (
                            <button
                              type="button"
                              onClick={() => handleCopy(`cap_tg_${selectedCap.id}`, secLinks.tgChannelUrl)}
                              className="px-2 py-0.5 bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-200 rounded-md text-[10px] font-bold"
                            >
                              {copiedKey === `cap_tg_${selectedCap.id}` ? 'کپی شد ✓' : 'کپی لینک کانال'}
                            </button>
                          )}
                        </div>
                      </div>
                      <input
                        type="url"
                        dir="ltr"
                        value={selectedCap.tgChannelUrl ?? secLinks.tgChannelUrl}
                        onChange={(e) =>
                          setCapabilitiesDraft((prev) =>
                            prev.map((item, i) =>
                              i === activeCapIdx ? { ...item, tgChannelUrl: e.target.value } : item
                            )
                          )
                        }
                        placeholder="https://t.me/YourBot/shop?startapp=..."
                        className="w-full px-2.5 py-1.5 rounded-lg bg-sky-50/40 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/80 font-mono text-[10.5px] text-sky-800 dark:text-sky-200 text-left"
                      />
                    </div>

                    <div className="p-2.5 rounded-xl bg-white dark:bg-stone-900 border border-emerald-200 dark:border-emerald-800/70 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10.5px] font-bold text-emerald-800 dark:text-emerald-300">
                          🌐 لینک استوری / وب این بخش (قابل ویرایش):
                        </span>
                        <div className="flex items-center gap-1">
                          {selectedCap.customUrl && secLinks.defaultWebUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                setCapabilitiesDraft((prev) =>
                                  prev.map((item, i) =>
                                    i === activeCapIdx ? { ...item, customUrl: '' } : item
                                  )
                                )
                              }
                              className="px-1.5 py-0.5 bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 rounded-md text-[9.5px] font-bold"
                              title="بازگشت به لینک خودکار استوری/وب"
                            >
                              ↺ پیش‌فرض
                            </button>
                          )}
                          {secLinks.webUrl && (
                            <button
                              type="button"
                              onClick={() => handleCopy(`cap_web_${selectedCap.id}`, secLinks.webUrl)}
                              className="px-2 py-0.5 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 rounded-md text-[10px] font-bold"
                            >
                              {copiedKey === `cap_web_${selectedCap.id}` ? 'کپی شد ✓' : 'کپی لینک استوری'}
                            </button>
                          )}
                        </div>
                      </div>
                      <input
                        type="url"
                        dir="ltr"
                        value={selectedCap.customUrl ?? secLinks.webUrl}
                        onChange={(e) =>
                          setCapabilitiesDraft((prev) =>
                            prev.map((item, i) =>
                              i === activeCapIdx ? { ...item, customUrl: e.target.value } : item
                            )
                          )
                        }
                        placeholder="https://...?tab=...&view=mini"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-emerald-50/40 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/80 font-mono text-[10.5px] text-emerald-800 dark:text-emerald-200 text-left"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end pt-1">
                    <button
                      type="button"
                      disabled={isSavingBotContent}
                      onClick={() => void handleSaveBotCapabilitiesAndLinks()}
                      className="px-4 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-xs"
                    >
                      {isSavingBotContent ? 'در حال ذخیره...' : '💾 ذخیره تغییرات این کلید و اعمال در ربات'}
                    </button>
                  </div>
                </div>
              );
            })()}

            {/* Case 3: Editing Selected Channel / Story Deep-Link */}
            {selectedBotItem.kind === 'deeplink' && selectedDeepLink && activeDeepLinkIdx >= 0 && (() => {
              const { webUrl, tgChannelUrl, defaultWebUrl, defaultTgChannelUrl } =
                resolveDeepLinkTargets(selectedDeepLink);
              return (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 dark:border-stone-800 pb-3">
                    <div>
                      <h5 className="text-sm font-extrabold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                        <span>🔗</span>
                        <span>ویرایش لینک مستقیم کانال و استوری: {selectedDeepLink.label}</span>
                      </h5>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                        لینک اختصاصی همین بخش (کاملاً مجزا از دکمه Open و سایر دکمه‌ها)
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setDeepLinksDraft((prev) =>
                            prev.map((item, i) =>
                              i === activeDeepLinkIdx ? { ...item, enabled: item.enabled === false } : item
                            )
                          )
                        }
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border ${
                          selectedDeepLink.enabled !== false
                            ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                            : 'bg-stone-200 dark:bg-stone-800 text-stone-600 dark:text-stone-400 border-stone-300 dark:border-stone-700'
                        }`}
                      >
                        {selectedDeepLink.enabled !== false ? 'فعال ✓' : 'غیرفعال'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = deepLinksDraft.filter((_, i) => i !== activeDeepLinkIdx);
                          setDeepLinksDraft(next);
                          setSelectedBotItem({
                            kind: next[0] ? 'deeplink' : 'cap',
                            id: next[0]?.id || 'cap-menu-btn',
                          });
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-[10.5px] font-bold"
                      >
                        🗑️ حذف
                      </button>
                    </div>
                  </div>

                  {/* Standalone Share Base URL Control */}
                  <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/70 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="font-bold text-emerald-950 dark:text-emerald-200 text-[11px] flex items-center gap-1">
                        <span>📢 آدرس پایه اشتراک‌گذاری کانال و استوری:</span>
                        <FieldHelpTooltip text="دامنه‌ای که لینک‌های کوتاه بخش‌ها برای کانال و استوری بر اساس آن ساخته می‌شوند." />
                      </label>
                      <div className="flex flex-wrap items-center gap-1">
                        {defaultOrigin && (
                          <button
                            type="button"
                            onClick={() => setShareBaseUrlInput(defaultOrigin)}
                            className="px-2 py-0.5 rounded-md bg-white dark:bg-stone-900 border border-emerald-300 dark:border-emerald-700 text-[10px] font-bold"
                          >
                            ⚡ سرور فعلی
                          </button>
                        )}
                        {configuredGithubUrl && (
                          <button
                            type="button"
                            onClick={() => setShareBaseUrlInput(configuredGithubUrl)}
                            className="px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-bold"
                          >
                            🐙 گیت‌هاب
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isSavingShareBaseUrl}
                          onClick={() => void handleSaveShareBaseUrlOnly(false)}
                          className="px-2.5 py-0.5 rounded-md bg-emerald-800 text-white text-[10px] font-bold"
                        >
                          {isSavingShareBaseUrl ? '...' : '💾 ثبت پایه'}
                        </button>
                      </div>
                    </div>
                    <input
                      type="url"
                      dir="ltr"
                      value={shareBaseUrlInput}
                      onChange={(e) => setShareBaseUrlInput(e.target.value)}
                      placeholder="https://ali136640.github.io/Rostar"
                      className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-emerald-300 dark:border-emerald-700 font-mono text-[11px] text-left"
                    />
                  </div>

                  {/* Label + Target Tab */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-stone-600 dark:text-stone-400">عنوان لینک</label>
                      <input
                        type="text"
                        value={selectedDeepLink.label}
                        onChange={(e) =>
                          setDeepLinksDraft((prev) =>
                            prev.map((item, i) => (i === activeDeepLinkIdx ? { ...item, label: e.target.value } : item))
                          )
                        }
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-bold text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-stone-600 dark:text-stone-400">بخش مقصد فروشگاه</label>
                      <select
                        value={selectedDeepLink.tab}
                        onChange={(e) =>
                          setDeepLinksDraft((prev) =>
                            prev.map((item, i) =>
                              i === activeDeepLinkIdx
                                ? { ...item, tab: e.target.value as BotDeepLinkItem['tab'] }
                                : item
                            )
                          )
                        }
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-xs"
                      >
                        <option value="catalog">فروشگاه و کاتالوگ</option>
                        <option value="calculator">محاسبه‌گر دوز</option>
                        <option value="tips">نکات طلایی</option>
                        <option value="weather">هواشناسی کشاورزی</option>
                        <option value="cart">سبد خرید</option>
                        <option value="orders">پیگیری سفارش</option>
                        <option value="profile">حساب کاربری</option>
                        <option value="workshop_info">نشانی کارگاه و مشاوره</option>
                      </select>
                    </div>
                  </div>

                  {/* Story/Web Editable Link + Telegram Channel StartApp Editable Link */}
                  <div className="space-y-3">
                    <div className="p-3 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-stone-700 dark:text-stone-300">
                          🌐 لینک استوری / وب (قابل ویرایش دستی):
                        </span>
                        <div className="flex items-center gap-1.5">
                          {selectedDeepLink.customUrl && defaultWebUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                setDeepLinksDraft((prev) =>
                                  prev.map((item, i) =>
                                    i === activeDeepLinkIdx ? { ...item, customUrl: '' } : item
                                  )
                                )
                              }
                              className="px-2 py-1 bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 rounded-lg text-[10px] font-bold"
                            >
                              ↺ پیش‌فرض
                            </button>
                          )}
                          {webUrl && (
                            <button
                              type="button"
                              onClick={() => handleCopy(`dl_web_${selectedDeepLink.id || activeDeepLinkIdx}`, webUrl)}
                              className="px-2.5 py-1 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 rounded-lg text-[10.5px] font-bold"
                            >
                              {copiedKey === `dl_web_${selectedDeepLink.id || activeDeepLinkIdx}` ? 'کپی شد ✓' : 'کپی لینک استوری'}
                            </button>
                          )}
                        </div>
                      </div>
                      <input
                        type="url"
                        dir="ltr"
                        value={selectedDeepLink.customUrl ?? webUrl}
                        onChange={(e) =>
                          setDeepLinksDraft((prev) =>
                            prev.map((item, i) =>
                              i === activeDeepLinkIdx ? { ...item, customUrl: e.target.value } : item
                            )
                          )
                        }
                        placeholder="https://...?tab=...&view=mini"
                        className="w-full px-3 py-2 rounded-lg bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 font-mono text-[11px] text-left break-all"
                      />
                    </div>

                    <div className="p-3 rounded-xl bg-white dark:bg-stone-900 border border-sky-200/80 dark:border-sky-800/70 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-sky-800 dark:text-sky-300">
                          ✈️ لینک کانال و مینی‌اپ تلگرام (قابل ویرایش دستی):
                        </span>
                        <div className="flex items-center gap-1.5">
                          {selectedDeepLink.tgChannelUrl && defaultTgChannelUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                setDeepLinksDraft((prev) =>
                                  prev.map((item, i) =>
                                    i === activeDeepLinkIdx ? { ...item, tgChannelUrl: '' } : item
                                  )
                                )
                              }
                              className="px-2 py-1 bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 rounded-lg text-[10px] font-bold"
                            >
                              ↺ پیش‌فرض
                            </button>
                          )}
                          {tgChannelUrl && (
                            <button
                              type="button"
                              onClick={() => handleCopy(`dl_tg_${selectedDeepLink.id || activeDeepLinkIdx}`, tgChannelUrl)}
                              className="px-2.5 py-1 bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-300 rounded-lg text-[10.5px] font-bold"
                            >
                              {copiedKey === `dl_tg_${selectedDeepLink.id || activeDeepLinkIdx}` ? 'کپی شد ✓' : 'کپی لینک کانال'}
                            </button>
                          )}
                        </div>
                      </div>
                      <input
                        type="url"
                        dir="ltr"
                        value={selectedDeepLink.tgChannelUrl ?? tgChannelUrl}
                        onChange={(e) =>
                          setDeepLinksDraft((prev) =>
                            prev.map((item, i) =>
                              i === activeDeepLinkIdx ? { ...item, tgChannelUrl: e.target.value } : item
                            )
                          )
                        }
                        placeholder="https://t.me/YourBot/shop?startapp=..."
                        className="w-full px-3 py-2 rounded-lg bg-sky-50/50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 font-mono text-[11px] text-sky-800 dark:text-sky-300 text-left break-all"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={isSavingBotContent}
                      onClick={() => void handleSaveBotCapabilitiesAndLinks()}
                      className="px-4 py-2 rounded-xl bg-sky-700 hover:bg-sky-600 disabled:opacity-60 text-white font-bold text-xs"
                    >
                      {isSavingBotContent ? 'در حال ذخیره...' : '💾 ذخیره لینک در ربات'}
                    </button>
                  </div>
                </div>
              );
            })()}

            {/* Case 4: Add New Capability Form */}
            {selectedBotItem.kind === 'new_cap' && (
              <div className="space-y-3.5">
                <h5 className="text-sm font-extrabold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5 border-b border-stone-200 dark:border-stone-800 pb-2.5">
                  <span>➕</span>
                  <span>افزودن کلید جدید به کیبورد ربات تلگرام</span>
                </h5>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <input
                    type="text"
                    value={newCapIcon}
                    onChange={(e) => setNewCapIcon(e.target.value)}
                    placeholder="✨"
                    className="sm:col-span-2 px-2 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-center"
                  />
                  <input
                    type="text"
                    value={newCapTitle}
                    onChange={(e) => setNewCapTitle(e.target.value)}
                    placeholder="عنوان دکمه (مثلاً: کانال اطلاع‌رسانی / تخفیف عمده)"
                    className="sm:col-span-10 px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-bold"
                  />
                  <select
                    value={newCapActionType}
                    onChange={(e) =>
                      setNewCapActionType(e.target.value as 'webapp_tab' | 'custom_url' | 'text_reply')
                    }
                    className="sm:col-span-5 px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-bold"
                  >
                    <option value="webapp_tab">باز کردن بخش در مینی‌اپ</option>
                    <option value="custom_url">لینک مستقیم کانال/سایت</option>
                    <option value="text_reply">پاسخ متنی آماده ربات</option>
                  </select>
                  {newCapActionType === 'webapp_tab' ? (
                    <select
                      value={newCapTargetTab}
                      onChange={(e) =>
                        setNewCapTargetTab(e.target.value as NonNullable<BotCapabilityItem['targetTab']>)
                      }
                      className="sm:col-span-7 px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700"
                    >
                      <option value="catalog">فروشگاه و کاتالوگ محصولات</option>
                      <option value="calculator">محاسبه‌گر هوشمند دوز</option>
                      <option value="tips">نکات طلایی کشاورزی</option>
                      <option value="weather">هواشناسی کشاورزی</option>
                      <option value="cart">سبد خرید</option>
                      <option value="orders">پیگیری سفارشات</option>
                      <option value="profile">حساب کاربری</option>
                      <option value="workshop_info">اطلاعات کارگاه و پشتیبانی</option>
                    </select>
                  ) : (
                    <input
                      type="text"
                      dir={newCapActionType === 'custom_url' ? 'ltr' : 'rtl'}
                      value={newCapActionValue}
                      onChange={(e) => setNewCapActionValue(e.target.value)}
                      placeholder={
                        newCapActionType === 'custom_url'
                          ? 'https://t.me/your_channel'
                          : 'متن پیام پاسخ ربات پس از لمس این کلید...'
                      }
                      className="sm:col-span-7 px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700"
                    />
                  )}
                </div>
                <input
                  type="text"
                  value={newCapDesc}
                  onChange={(e) => setNewCapDesc(e.target.value)}
                  placeholder="توضیح کوتاه مدیریتی برای این کلید (اختیاری)"
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={isSavingBotContent || !newCapTitle.trim()}
                    onClick={() => void handleAddCapability()}
                    className="px-4 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold"
                  >
                    + افزودن کلید و ثبت زنده در ربات
                  </button>
                </div>
              </div>
            )}

            {/* Case 5: Add New Channel / Story Direct Link Form */}
            {selectedBotItem.kind === 'new_link' && (
              <div className="space-y-3.5">
                <h5 className="text-sm font-extrabold text-sky-900 dark:text-sky-200 flex items-center gap-1.5 border-b border-stone-200 dark:border-stone-800 pb-2.5">
                  <span>➕</span>
                  <span>افزودن لینک مستقیم جدید برای کانال و استوری</span>
                </h5>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={newLinkLabel}
                    onChange={(e) => setNewLinkLabel(e.target.value)}
                    placeholder="عنوان لینک (مثلاً: 🎯 خرید مستقیم فله)"
                    className="px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-bold"
                  />
                  <select
                    value={newLinkTab}
                    onChange={(e) => setNewLinkTab(e.target.value as BotDeepLinkItem['tab'])}
                    className="px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700"
                  >
                    <option value="catalog">فروشگاه و کاتالوگ</option>
                    <option value="calculator">محاسبه‌گر دوز</option>
                    <option value="tips">نکات طلایی</option>
                    <option value="weather">هواشناسی کشاورزی</option>
                    <option value="cart">سبد خرید</option>
                    <option value="orders">پیگیری سفارش</option>
                    <option value="profile">حساب کاربری</option>
                    <option value="workshop_info">نشانی کارگاه و مشاوره</option>
                  </select>
                </div>
                <input
                  type="text"
                  dir="ltr"
                  value={newLinkCustomUrl}
                  onChange={(e) => setNewLinkCustomUrl(e.target.value)}
                  placeholder="آدرس سفارشی اختیاری (https://...)"
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-mono text-left"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={isSavingBotContent || !newLinkLabel.trim()}
                    onClick={() => void handleAddDeepLink()}
                    className="px-4 py-2 rounded-xl bg-sky-700 hover:bg-sky-600 disabled:opacity-50 text-white font-bold"
                  >
                    + افزودن لینک و ذخیره
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Compact Single-Product Direct Link Generator for Posts & Stories */}
        {activeProductsForBuilder.length > 0 && (
          <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="font-extrabold text-stone-900 dark:text-stone-100">
                🛍 ساخت لینک مستقیم تک‌محصول برای پست کانال و استوری:
              </div>
              <select
                value={selectedProd?.id || ''}
                onChange={(e) => setSelectedProdIdForLink(e.target.value)}
                className="px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-bold text-xs max-w-xs"
              >
                {activeProductsForBuilder.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            {selectedProd && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                {[
                  {
                    id: 'prod_detail',
                    title: '📄 صفحه معرفی محصول',
                    webUrl: effectiveShareBaseUrl
                      ? buildProductDrawerWebAppUrl(effectiveShareBaseUrl, selectedProd.id, { view: 'mini' })
                      : '',
                    tgUrl: buildTelegramStartAppUrl(status?.botUsername, `prod_${selectedProd.id}`),
                  },
                  {
                    id: 'prod_quickbuy',
                    title: '⚡ کشوی خرید سریع محصول',
                    webUrl: effectiveShareBaseUrl
                      ? buildProductDrawerWebAppUrl(effectiveShareBaseUrl, selectedProd.id, { quickBuy: true, view: 'mini' })
                      : '',
                    tgUrl: buildTelegramStartAppUrl(status?.botUsername, `buy_${selectedProd.id}`),
                  },
                  {
                    id: 'prod_voice',
                    title: '🎙️ لینک مستقیم صفحه محصول با صوت',
                    webUrl: effectiveShareBaseUrl
                      ? buildProductDrawerWebAppUrl(effectiveShareBaseUrl, selectedProd.id, { autoplayVoice: true, view: 'mini' })
                      : '',
                    tgUrl: buildTelegramStartAppUrl(status?.botUsername, `voice_${selectedProd.id}`),
                  },
                ].map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 space-y-2"
                  >
                    <div className="font-bold text-stone-900 dark:text-stone-100 text-[11px]">
                      {item.title}
                    </div>
                    {item.tgUrl && (
                      <div className="space-y-1">
                        <div className="text-[10px] text-sky-700 dark:text-sky-400 font-mono break-all" dir="ltr">
                          {item.tgUrl}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopy(`p_tg_${item.id}`, item.tgUrl)}
                          className="w-full py-1 rounded-lg bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-200 font-bold text-[10.5px]"
                        >
                          {copiedKey === `p_tg_${item.id}` ? 'لینک کانال کپی شد ✓' : 'کپی لینک کانال (StartApp)'}
                        </button>
                      </div>
                    )}
                    {item.webUrl && (
                      <div className="space-y-1 pt-1 border-t border-stone-100 dark:border-stone-800">
                        <div className="text-[10px] text-emerald-700 dark:text-emerald-400 font-mono break-all" dir="ltr">
                          {item.webUrl}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopy(`p_web_${item.id}`, item.webUrl)}
                          className="w-full py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 font-bold text-[10.5px]"
                        >
                          {copiedKey === `p_web_${item.id}` ? 'لینک استوری کپی شد ✓' : 'کپی لینک استوری / وب'}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 4. Live Verified Telegram Users & Bot Commands Reference */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
        <div className="bg-white dark:bg-stone-900 rounded-2xl p-4 border border-stone-200 dark:border-stone-800 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h5 className="font-extrabold text-stone-800 dark:text-stone-100 flex items-center gap-1.5">
              <span>👥</span>
              <span>شماره و مشخصات کاربران تاییدشده در ربات تلگرام ({verifiedPhones.length} کاربر)</span>
            </h5>
            <button
              type="button"
              onClick={() => void fetchVerifiedPhones()}
              className="px-2.5 py-1 rounded-lg bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 text-[10.5px] font-bold"
            >
              ↻ بروزرسانی
            </button>
          </div>
          {verifiedPhones.length === 0 ? (
            <p className="text-[11px] text-stone-500 dark:text-stone-400 py-3">
              هنوز کاربری شماره موبایل خود را از طریق ربات یا مینی‌اپ ثبت نکرده است.
            </p>
          ) : (
            <div className="max-h-56 overflow-y-auto divide-y divide-stone-100 dark:divide-stone-800">
              {verifiedPhones.map((vp) => (
                <div key={vp.telegramUserId} className="py-2 flex items-center justify-between gap-2 text-[11px]">
                  <div className="min-w-0">
                    <div className="font-bold text-stone-800 dark:text-stone-200 truncate">
                      {vp.fullName || 'کاربر تلگرام'}{' '}
                      {vp.username ? <span className="text-sky-600 font-mono">@{vp.username}</span> : null}
                    </div>
                    <div className="text-[10px] font-mono text-stone-400" dir="ltr">
                      TG ID: {vp.telegramUserId}
                    </div>
                  </div>
                  <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 shrink-0" dir="ltr">
                    {vp.phoneNumber}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-stone-900 rounded-2xl p-4 border border-stone-200 dark:border-stone-800 space-y-2.5">
          <h5 className="font-extrabold text-stone-800 dark:text-stone-100 flex items-center gap-1.5">
            <span>⌨️</span>
            <span>فهرست دستورات فعال‌شده روی منوی ربات (BotFather Commands)</span>
          </h5>
          <p className="text-[11px] text-stone-500 dark:text-stone-400">
            با فعال یا غیرفعال کردن هر کلید در بخش بالا، دستورات و دکمه‌های ربات در تلگرام به‌طور خودکار بروزرسانی می‌شوند:
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-[10.5px]">
            {[
              { cmd: '/start', label: 'منوی اصلی' },
              { cmd: '/shop', label: 'کاتالوگ و محصولات' },
              { cmd: '/cart', label: 'سبد خرید و تسویه' },
              { cmd: '/search', label: 'جستجوی محصول' },
              { cmd: '/calculator', label: 'محاسبه‌گر دوز' },
              { cmd: '/tips', label: 'نکات باغبانی' },
              { cmd: '/weather', label: 'هواشناسی' },
              { cmd: '/consultant', label: 'مشاور هوشمند' },
              { cmd: '/orders', label: 'پیگیری سفارش' },
              { cmd: '/payment', label: 'کارت و ارسال رسید' },
              { cmd: '/contact', label: 'تماس و کارگاه' },
              { cmd: '/myid', label: 'شناسه عددی مدیر' },
            ].map((item) => (
              <div
                key={item.cmd}
                className="px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-stone-800/80 border border-stone-200/70 dark:border-stone-700 flex items-center justify-between gap-1"
              >
                <span className="truncate text-stone-700 dark:text-stone-300">{item.label}</span>
                <code className="font-mono text-sky-700 dark:text-sky-400 font-bold" dir="ltr">
                  {item.cmd}
                </code>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
