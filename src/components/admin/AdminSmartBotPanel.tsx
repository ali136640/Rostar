import React, { useEffect, useState } from 'react';
import {
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Instagram,
  KeyRound,
  Link2,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Save,
  Send,
  ShieldAlert,
  Trash2,
  Wifi,
  HelpCircle,
  MessageSquarePlus,
  CheckSquare,
} from 'lucide-react';
import type {
  BotReplyLogItem,
  CustomerQuestionItem,
  SmartAutoResponderConfig,
  SmartBotKeywordRule,
  WorkshopStoreSettings,
} from '../../types/storefront';
import { getAdminAuthHeaders } from '../../utils/sessionTokenStore';
import { resolveApiUrl } from '../../utils/apiBase';
import { toFa } from '../../utils/formatFa';
import {
  addManualFaqQuestionAdmin,
  deleteCustomerQuestionAdmin,
  resolveStoreName,
  updateCustomerQuestionAdmin,
} from '../../utils/storeStorage';
import { CONSULTANT_FAQ_CATEGORIES } from '../../data/consultantFaq';
import { FieldHelpTooltip } from '../FieldHelpTooltip';

interface AdminSmartBotPanelProps {
  storeSettings: WorkshopStoreSettings;
  onSaveSettings: (partial: Partial<WorkshopStoreSettings>) => void;
}

interface IgConnectionStatus {
  hasBusinessAccountId: boolean;
  businessAccountIdPreview: string;
  hasAccessToken: boolean;
  accessTokenMasked: string;
  hasAppSecret: boolean;
  hasVerifyToken: boolean;
  verifyTokenMasked: string;
  webhookUrl: string;
  readyForAutoReply: boolean;
  readyForGraphApi: boolean;
}

const DEFAULT_CONFIG: SmartAutoResponderConfig = {
  enabled: true,
  reviewAutoSuggest: true,
  reviewAutoPublish: false,
  instagramCommentAutoReply: true,
  instagramDmAutoReply: true,
  instagramAutoPublishMode: 'queue',
  agronomistPersona:
    'کارشناس تغذیه خاک روستار — متخصص تولید کودهای آلی استاندارد با بیش از ۱۵ سال تجربه عملی در گلبهار خراسان رضوی',
  useLiveProductCatalog: true,
  welcomeDmTemplate:
    'سلام و درود بر شما 🌱 برای دریافت مشاوره دوز دقیق مصرف یا لیست قیمت روز کارگاه روستار، نوع محصول یا کشت خود را بفرمایید.',
  cooldownMinutes: 15,
  maxRepliesPerHour: 25,
  keywordRules: [
    {
      id: 'rule-price',
      keywords: ['قیمت', 'چند', 'کیلو', 'تناژ', 'خرید', 'فروش'],
      replyTemplate:
        'سلام 🌱 لیست قیمت روز خرده و تناژ با تخفیف پلکانی کارگاهی در فروشگاه آنلاین درج شده؛ جزئیات و لینک سفارش را به دایرکت شما ارسال کردیم.',
      sendDm: true,
      dmTemplate:
        'سلام و وقت بخیر 🌿 کارشناس فروش کارگاه روستار در خدمت شماست. بفرمایید چه حجمی و برای چه شهری نیاز دارید تا پیش‌فاکتور و کرایه دقیق برآورد شود؟',
      enabled: true,
    },
    {
      id: 'rule-chalkood',
      keywords: ['چالکود', 'درخت', 'پسته', 'گردو', 'باغ'],
      replyTemplate:
        'درود بر شما 🌳 برای چالکود هر اصله درخت بالغ بسته به سن و بافت خاک ترکیب ورمیکمپوست + کمپوست حرارتی + زئولیت شکری توصیه می‌شود؛ دستورالعمل کامل را دایرکت کردیم.',
      sendDm: true,
      dmTemplate:
        'سلام 🌱 در بخش «محاسبه کود» فروشگاه روستار با وارد کردن نوع درخت و تعداد، مقدار دقیق مصرف چالکود و برآورد هزینه محاسبه می‌شود.',
      enabled: true,
    },
  ],
};

export const AdminSmartBotPanel: React.FC<AdminSmartBotPanelProps> = ({
  storeSettings,
  onSaveSettings,
}) => {
  const [config, setConfig] = useState<SmartAutoResponderConfig>(() => ({
    ...DEFAULT_CONFIG,
    ...(storeSettings.smartAutoResponder || {}),
    keywordRules:
      storeSettings.smartAutoResponder?.keywordRules &&
      storeSettings.smartAutoResponder.keywordRules.length > 0
        ? storeSettings.smartAutoResponder.keywordRules
        : DEFAULT_CONFIG.keywordRules,
  }));

  const [savedNotice, setSavedNotice] = useState('');
  const [logs, setLogs] = useState<BotReplyLogItem[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  // Direct Instagram Meta Graph API connection state
  const [igStatus, setIgStatus] = useState<IgConnectionStatus | null>(null);
  const [igBusinessIdInput, setIgBusinessIdInput] = useState('');
  const [igAccessTokenInput, setIgAccessTokenInput] = useState('');
  const [igAppSecretInput, setIgAppSecretInput] = useState('');
  const [igVerifyTokenInput, setIgVerifyTokenInput] = useState(
    () => storeSettings.smartAutoResponder?.instagramWebhookVerifyToken || ''
  );
  const [savingIgCreds, setSavingIgCreds] = useState(false);
  const [testingIgConn, setTestingIgConn] = useState(false);
  const [igConnMsg, setIgConnMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [igTestedAccount, setIgTestedAccount] = useState<{
    id: string;
    username: string;
    name: string;
    followersCount?: number;
    mediaCount?: number;
  } | null>(null);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [publishingLogId, setPublishingLogId] = useState<string | null>(null);
  const [publishLogFeedback, setPublishLogFeedback] = useState<{ ok: boolean; text: string } | null>(
    null
  );

  // Simulator state
  const [simChannel, setSimChannel] = useState<'instagram_comment' | 'instagram_dm'>(
    'instagram_comment'
  );
  const [simHandle, setSimHandle] = useState('@garden_khorasan');
  const [simMessage, setSimMessage] = useState(
    'سلام قیمت ورمیکمپوست کیلویی چنده و برای چالکود پسته چطور مصرف میشه؟'
  );
  const [simResult, setSimResult] = useState<{
    generatedReply: string;
    dmText?: string;
    sourceEngine: string;
    status: string;
  } | null>(null);
  const [simLoading, setSimLoading] = useState(false);
  const [simError, setSimError] = useState('');

  const activeStoreName = resolveStoreName(storeSettings);

  // Customer Questions & Official FAQ Answer Management
  const [customerQuestions, setCustomerQuestions] = useState<CustomerQuestionItem[]>(() =>
    Array.isArray(storeSettings.customerQuestions) ? storeSettings.customerQuestions : []
  );
  const [questionFilter, setQuestionFilter] = useState<'all' | 'pending' | 'answered'>('pending');
  const [questionDrafts, setQuestionDrafts] = useState<
    Record<string, { answer: string; answeredBy: string; showInFaq: boolean }>
  >({});
  const [savingQuestionId, setSavingQuestionId] = useState<string | null>(null);
  const [questionNotice, setQuestionNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [showAddFaqBox, setShowAddFaqBox] = useState(false);
  const [newFaqQuestion, setNewFaqQuestion] = useState('');
  const [newFaqAnswer, setNewFaqAnswer] = useState('');
  const [newFaqCategory, setNewFaqCategory] = useState('general');
  const [creatingManualFaq, setCreatingManualFaq] = useState(false);

  useEffect(() => {
    if (Array.isArray(storeSettings.customerQuestions)) {
      setCustomerQuestions((prev) => {
        if (storeSettings.customerQuestions!.length > 0 || prev.length === 0) {
          return storeSettings.customerQuestions!;
        }
        return prev;
      });
    }
  }, [storeSettings.customerQuestions]);

  const fetchAdminQuestions = async () => {
    try {
      const resp = await fetch(resolveApiUrl('/api/admin/questions'), {
        headers: getAdminAuthHeaders(),
      });
      if (resp.ok) {
        const data = await resp.json().catch(() => null);
        if (data?.ok && Array.isArray(data.customerQuestions)) {
          setCustomerQuestions(data.customerQuestions);
        }
      }
    } catch {
      // ignore offline
    }
  };

  const handleSaveQuestionAnswer = async (item: CustomerQuestionItem) => {
    const draft = questionDrafts[item.id] ?? {
      answer: item.answer || '',
      answeredBy: item.answeredBy || activeStoreName,
      showInFaq: item.showInFaq !== false,
    };
    if (!draft.answer.trim()) {
      setQuestionNotice({ ok: false, text: 'لطفاً متن پاسخ مدیریت را قبل از ثبت وارد کنید.' });
      return;
    }
    setSavingQuestionId(item.id);
    setQuestionNotice(null);
    const res = await updateCustomerQuestionAdmin(item.id, {
      answer: draft.answer.trim(),
      answeredBy: draft.answeredBy.trim() || activeStoreName,
      showInFaq: draft.showInFaq,
      status: 'answered',
    });
    if (res.ok && Array.isArray(res.customerQuestions)) {
      setCustomerQuestions(res.customerQuestions);
      setQuestionNotice({
        ok: true,
        text: draft.showInFaq
          ? 'پاسخ با موفقیت ثبت و در بخش «سوالات پرتکرار» نکات طلایی مشتریان منتشر شد.'
          : 'پاسخ ذخیره شد (عدم نمایش عمومی).',
      });
    } else {
      setQuestionNotice({ ok: false, text: res.error || 'خطا در ذخیره پاسخ' });
    }
    setSavingQuestionId(null);
  };

  const handleToggleFaqVisibility = async (item: CustomerQuestionItem, nextShow: boolean) => {
    setSavingQuestionId(item.id);
    const res = await updateCustomerQuestionAdmin(item.id, { showInFaq: nextShow });
    if (res.ok && Array.isArray(res.customerQuestions)) {
      setCustomerQuestions(res.customerQuestions);
    }
    setSavingQuestionId(null);
  };

  const handleDeleteCustomerQuestion = async (id: string) => {
    setSavingQuestionId(id);
    setQuestionNotice(null);
    const res = await deleteCustomerQuestionAdmin(id);
    if (res.ok && Array.isArray(res.customerQuestions)) {
      setCustomerQuestions(res.customerQuestions);
      setQuestionNotice({ ok: true, text: 'پرسش انتخاب‌شده حذف شد.' });
    } else {
      setQuestionNotice({ ok: false, text: res.error || 'خطا در حذف پرسش' });
    }
    setSavingQuestionId(null);
  };

  const handleCreateManualFaq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFaqQuestion.trim() || !newFaqAnswer.trim() || creatingManualFaq) return;
    setCreatingManualFaq(true);
    setQuestionNotice(null);
    const catMeta = CONSULTANT_FAQ_CATEGORIES.find((c) => c.id === newFaqCategory);
    const res = await addManualFaqQuestionAdmin({
      customerName: 'پرسش متداول کارشناسی',
      category: newFaqCategory,
      categoryLabel: catMeta?.label || 'پرسش و پاسخ تخصصی',
      question: newFaqQuestion.trim(),
      answer: newFaqAnswer.trim(),
      answeredBy: activeStoreName,
      showInFaq: true,
    });
    if (res.ok && Array.isArray(res.customerQuestions)) {
      setCustomerQuestions(res.customerQuestions);
      setNewFaqQuestion('');
      setNewFaqAnswer('');
      setShowAddFaqBox(false);
      setQuestionFilter('answered');
      setQuestionNotice({
        ok: true,
        text: 'پرسش و پاسخ جدید در بخش سوالات پرتکرار مشتریان اضافه شد.',
      });
    } else {
      setQuestionNotice({ ok: false, text: res.error || 'خطا در ثبت پرسش و پاسخ' });
    }
    setCreatingManualFaq(false);
  };

  const fetchConnectionStatus = async () => {
    try {
      const resp = await fetch(resolveApiUrl('/api/bot/instagram/connection-status'), {
        headers: getAdminAuthHeaders(),
      });
      if (resp.ok) {
        const data = await resp.json().catch(() => null);
        if (data?.ok) {
          setIgStatus(data);
        }
      }
    } catch {
      // ignore offline
    }
  };

  const fetchLogs = async () => {
    setLoadingLogs(true);
    try {
      const resp = await fetch(resolveApiUrl('/api/bot/instagram/reply-logs'), {
        headers: getAdminAuthHeaders(),
      });
      if (resp.ok) {
        const data = await resp.json();
        if (Array.isArray(data.logs)) {
          setLogs(data.logs);
        }
      }
    } catch {
      // ignore offline
    } finally {
      setLoadingLogs(false);
    }
  };

  useEffect(() => {
    void fetchAdminQuestions();
    void fetchLogs();
    void fetchConnectionStatus();
  }, []);

  const handleSave = () => {
    onSaveSettings({ smartAutoResponder: config });
    setSavedNotice('تنظیمات پاسخگوی هوشمند و قوانین کلیدواژه ذخیره شد.');
  };

  const handleSaveInstagramCredentials = async (clearAll = false) => {
    setSavingIgCreds(true);
    setIgConnMsg(null);
    try {
      const updates: Record<string, string> = {};
      if (!clearAll) {
        if (igBusinessIdInput.trim()) updates.IG_BUSINESS_ACCOUNT_ID = igBusinessIdInput.trim();
        if (igAccessTokenInput.trim()) updates.IG_ACCESS_TOKEN = igAccessTokenInput.trim();
        if (igAppSecretInput.trim()) updates.IG_APP_SECRET = igAppSecretInput.trim();
        if (igVerifyTokenInput.trim()) updates.IG_WEBHOOK_VERIFY_TOKEN = igVerifyTokenInput.trim();
      }
      const resp = await fetch(resolveApiUrl('/api/admin/secrets'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAdminAuthHeaders(),
        },
        body: JSON.stringify({
          updates,
          clearKeys: clearAll
            ? [
                'IG_BUSINESS_ACCOUNT_ID',
                'IG_ACCESS_TOKEN',
                'IG_GRAPH_ACCESS_TOKEN',
                'IG_APP_SECRET',
                'IG_WEBHOOK_VERIFY_TOKEN',
              ]
            : [],
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.ok) {
        setIgConnMsg({
          ok: false,
          text:
            data?.error ||
            'برای ذخیره کلیدهای امنیتی اینستاگرام، مطمئن شوید با حساب مدیر کل وارد شده‌اید.',
        });
        return;
      }

      if (clearAll) {
        setIgBusinessIdInput('');
        setIgAccessTokenInput('');
        setIgAppSecretInput('');
        setIgVerifyTokenInput('');
        setIgTestedAccount(null);
        const nextCfg = { ...config, instagramWebhookVerifyToken: '' };
        setConfig(nextCfg);
        onSaveSettings({ smartAutoResponder: nextCfg });
      } else {
        setIgAccessTokenInput('');
        setIgAppSecretInput('');
        if (igVerifyTokenInput.trim()) {
          const nextCfg = {
            ...config,
            instagramWebhookVerifyToken: igVerifyTokenInput.trim(),
          };
          setConfig(nextCfg);
          onSaveSettings({ smartAutoResponder: nextCfg });
        }
      }

      await fetchConnectionStatus();
      setIgConnMsg({
        ok: true,
        text: clearAll
          ? 'تمام کلیدهای اتصال مستقیم اینستاگرام پاک شدند.'
          : 'اطلاعات اتصال مستقیم اینستاگرام با امنیت کامل روی سرور ذخیره شد ✓',
      });
    } catch {
      setIgConnMsg({
        ok: false,
        text: 'خطا در ارتباط با سرور هنگام ذخیره اطلاعات اتصال اینستاگرام.',
      });
    } finally {
      setSavingIgCreds(false);
    }
  };

  const handleTestInstagramConnection = async () => {
    setTestingIgConn(true);
    setIgConnMsg(null);
    setIgTestedAccount(null);
    try {
      const resp = await fetch(resolveApiUrl('/api/bot/instagram/test-connection'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAdminAuthHeaders(),
        },
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.ok || !data?.account) {
        setIgConnMsg({
          ok: false,
          text: data?.error || 'تست اتصال به اینستاگرام ناموفق بود.',
        });
        return;
      }
      setIgTestedAccount(data.account);
      setIgConnMsg({
        ok: true,
        text: `اتصال زنده به پیج @${data.account.username || data.account.id} با موفقیت برقرار شد ✓`,
      });
    } catch {
      setIgConnMsg({
        ok: false,
        text: 'عدم دسترسی به سرور هنگام تست اتصال اینستاگرام.',
      });
    } finally {
      setTestingIgConn(false);
    }
  };

  const handlePublishQueuedReply = async (logItem: BotReplyLogItem) => {
    setPublishingLogId(logItem.id);
    setPublishLogFeedback(null);
    try {
      const resp = await fetch(resolveApiUrl('/api/bot/instagram/publish-queued'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAdminAuthHeaders(),
        },
        body: JSON.stringify({ logId: logItem.id }),
      });
      const data = await resp.json().catch(() => ({}));
      if (data?.log) {
        setLogs((prev) => prev.map((l) => (l.id === logItem.id ? data.log : l)));
      }
      if (!resp.ok || !data?.ok) {
        setPublishLogFeedback({
          ok: false,
          text: data?.error || 'ارسال پاسخ به اینستاگرام ناموفق بود.',
        });
        return;
      }
      setPublishLogFeedback({
        ok: true,
        text: `پاسخ برای ${logItem.senderHandle} در اینستاگرام منتشر شد ✓`,
      });
    } catch {
      setPublishLogFeedback({
        ok: false,
        text: 'خطا در ارتباط با سرور هنگام ارسال پاسخ صف به اینستاگرام.',
      });
    } finally {
      setPublishingLogId(null);
    }
  };

  const handleAddRule = () => {
    const newRule: SmartBotKeywordRule = {
      id: `rule-${Date.now()}`,
      keywords: ['مشاوره'],
      replyTemplate: 'سلام 🌱 همکاران ما جهت مشاوره فنی در خدمت شما هستند.',
      sendDm: false,
      dmTemplate: '',
      enabled: true,
    };
    setConfig((prev) => ({
      ...prev,
      keywordRules: [...prev.keywordRules, newRule],
    }));
  };

  const handleUpdateRule = (id: string, patch: Partial<SmartBotKeywordRule>) => {
    setConfig((prev) => ({
      ...prev,
      keywordRules: prev.keywordRules.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    }));
  };

  const handleDeleteRule = (id: string) => {
    setConfig((prev) => ({
      ...prev,
      keywordRules: prev.keywordRules.filter((r) => r.id !== id),
    }));
  };

  const handleSimulate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!simMessage.trim()) return;
    setSimLoading(true);
    setSimError('');
    try {
      const resp = await fetch(resolveApiUrl('/api/bot/instagram/simulate'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAdminAuthHeaders(),
        },
        body: JSON.stringify({
          channel: simChannel,
          senderHandle: simHandle.trim() || '@farmer_user',
          messageText: simMessage.trim(),
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.ok) {
        setSimError(data.error || 'خطا در اجرای شبیه‌ساز پاسخگو');
      } else {
        setSimResult({
          generatedReply: data.generatedReply,
          dmText: data.dmText,
          sourceEngine: data.sourceEngine,
          status: data.status,
        });
        if (data.log) {
          setLogs((prev) => [data.log, ...prev].slice(0, 50));
        }
      }
    } catch {
      setSimError('عدم دسترسی به سرور Express جهت اجرای شبیه‌ساز');
    } finally {
      setSimLoading(false);
    }
  };

  const webhookUrl =
    igStatus?.webhookUrl ||
    (typeof window !== 'undefined'
      ? `${window.location.origin}/api/bot/instagram/webhook`
      : '/api/bot/instagram/webhook');

  const pendingQuestionsCount = customerQuestions.filter((q) => q.status === 'pending').length;
  const answeredQuestionsCount = customerQuestions.filter((q) => q.status === 'answered').length;
  const filteredAdminQuestions = customerQuestions.filter((q) => {
    if (questionFilter === 'pending') return q.status === 'pending';
    if (questionFilter === 'answered') return q.status === 'answered';
    return true;
  });

  return (
    <div className="space-y-4 text-xs">
      {/* Customer Questions Management & Official Admin FAQ Replies */}
      <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 dark:border-stone-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center text-emerald-700 dark:text-emerald-400 shrink-0">
              <HelpCircle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-stone-900 dark:text-white">
                سوالات ثبت‌شده مشتریان و ثبت پاسخ مدیر (نمایش در نکات طلایی)
              </h3>
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                پاسخ‌های ثبت‌شده با نام {activeStoreName} مستقیماً در بخش سوالات پرتکرار مشتریان نمایش داده می‌شوند
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => void fetchAdminQuestions()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200 font-bold"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>بروزرسانی</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAddFaqBox((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-bold shadow-xs"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              <span>{showAddFaqBox ? 'بستن فرم افزودن' : 'افزودن پرسش و پاسخ به سوالات پرتکرار'}</span>
            </button>
          </div>
        </div>

        {/* Add Manual FAQ Box */}
        {showAddFaqBox && (
          <form
            onSubmit={handleCreateManualFaq}
            className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800 space-y-3"
          >
            <div className="font-bold text-emerald-950 dark:text-emerald-200">
              افزودن مستقیم پرسش و پاسخ تخصصی جدید به بخش سوالات پرتکرار مشتریان
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[10.5px] font-bold text-stone-600 dark:text-stone-400 mb-1">
                  موضوع:
                </label>
                <select
                  value={newFaqCategory}
                  onChange={(e) => setNewFaqCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700"
                >
                  <option value="general">پرسش عمومی کشاورزی و باغبانی</option>
                  {CONSULTANT_FAQ_CATEGORIES.filter((c) => c.id !== 'all').map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="block text-[10.5px] font-bold text-stone-600 dark:text-stone-400 mb-1">
                  متن سوال *:
                </label>
                <input
                  type="text"
                  required
                  value={newFaqQuestion}
                  onChange={(e) => setNewFaqQuestion(e.target.value)}
                  placeholder="مثلاً: بهترین زمان مصرف ورمیکمپوست برای درختان پسته چه موقع است؟"
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700"
                />
              </div>
            </div>
            <div>
              <label className="block text-[10.5px] font-bold text-stone-600 dark:text-stone-400 mb-1">
                پاسخ رسمی مدیریت ({activeStoreName}) *:
              </label>
              <textarea
                required
                rows={3}
                value={newFaqAnswer}
                onChange={(e) => setNewFaqAnswer(e.target.value)}
                placeholder="پاسخ کامل، دقیق و کاربردی خود را بنویسید..."
                className="w-full p-3 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 leading-relaxed"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={creatingManualFaq}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 disabled:opacity-60 text-white font-extrabold"
              >
                {creatingManualFaq ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>ثبت و انتشار در سوالات پرتکرار</span>
              </button>
            </div>
          </form>
        )}

        {/* Filter Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 bg-stone-100 dark:bg-stone-800 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setQuestionFilter('pending')}
              className={`px-3 py-1.5 rounded-lg font-bold transition-colors tabular-nums ${
                questionFilter === 'pending'
                  ? 'bg-white dark:bg-stone-900 text-amber-800 dark:text-amber-300 shadow-xs'
                  : 'text-stone-600 dark:text-stone-400'
              }`}
            >
              در انتظار پاسخ ({toFa(pendingQuestionsCount)})
            </button>
            <button
              type="button"
              onClick={() => setQuestionFilter('answered')}
              className={`px-3 py-1.5 rounded-lg font-bold transition-colors tabular-nums ${
                questionFilter === 'answered'
                  ? 'bg-white dark:bg-stone-900 text-emerald-800 dark:text-emerald-300 shadow-xs'
                  : 'text-stone-600 dark:text-stone-400'
              }`}
            >
              پاسخ داده‌شده ({toFa(answeredQuestionsCount)})
            </button>
            <button
              type="button"
              onClick={() => setQuestionFilter('all')}
              className={`px-3 py-1.5 rounded-lg font-bold transition-colors tabular-nums ${
                questionFilter === 'all'
                  ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-white shadow-xs'
                  : 'text-stone-600 dark:text-stone-400'
              }`}
            >
              همه سوالات ({toFa(customerQuestions.length)})
            </button>
          </div>
          <span className="text-[11px] text-stone-500 dark:text-stone-400">
            کل پرسش‌ها با همگام‌سازی خودکار روی نکات طلایی فروشگاه قرار می‌گیرند
          </span>
        </div>

        {questionNotice && (
          <div
            className={`p-3 rounded-xl border font-bold ${
              questionNotice.ok
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
            }`}
          >
            {questionNotice.text}
          </div>
        )}

        {filteredAdminQuestions.length === 0 ? (
          <div className="p-6 text-center rounded-xl border border-dashed border-stone-300 dark:border-stone-700 text-stone-500 dark:text-stone-400">
            {questionFilter === 'pending'
              ? 'در حال حاضر سوال بی‌پاسخی از مشتریان وجود ندارد.'
              : 'موردی در این بخش ثبت نشده است.'}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredAdminQuestions.map((item) => {
              const draft = questionDrafts[item.id] ?? {
                answer: item.answer || '',
                answeredBy: item.answeredBy || activeStoreName,
                showInFaq: item.showInFaq !== false,
              };
              const isSaving = savingQuestionId === item.id;
              return (
                <div
                  key={item.id}
                  className="p-3.5 sm:p-4 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-800/40 space-y-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap text-[11px] text-stone-500 dark:text-stone-400">
                        <span className="font-bold text-stone-900 dark:text-stone-100">{item.customerName}</span>
                        <span>·</span>
                        <span>{item.categoryLabel || 'پرسش و پاسخ تخصصی'}</span>
                        <span>·</span>
                        <span className="font-mono tabular-nums">{item.createdAt}</span>
                        <span>·</span>
                        <span
                          className={`font-bold ${
                            item.status === 'answered'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {item.status === 'answered' ? 'پاسخ داده‌شده' : 'در انتظار پاسخ مدیر'}
                        </span>
                      </div>
                      <p className="text-xs sm:text-[13px] font-extrabold text-stone-900 dark:text-stone-100 leading-relaxed">
                        {item.question}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => void handleDeleteCustomerQuestion(item.id)}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                      title="حذف سوال"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="space-y-2">
                    <textarea
                      rows={3}
                      value={draft.answer}
                      onChange={(e) =>
                        setQuestionDrafts((prev) => ({
                          ...prev,
                          [item.id]: { ...draft, answer: e.target.value },
                        }))
                      }
                      placeholder="پاسخ دقیق و تخصصی خود را بنویسید تا پس از تایید در سوالات پرتکرار مشتریان نمایش داده شود..."
                      className="w-full p-2.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 leading-relaxed focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <div className="flex flex-wrap items-center gap-3">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10.5px] text-stone-500 dark:text-stone-400">نام پاسخ‌دهنده:</span>
                          <input
                            type="text"
                            value={draft.answeredBy}
                            onChange={(e) =>
                              setQuestionDrafts((prev) => ({
                                ...prev,
                                [item.id]: { ...draft, answeredBy: e.target.value },
                              }))
                            }
                            className="px-2.5 py-1 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-[11px] w-44"
                          />
                        </div>

                        <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-stone-700 dark:text-stone-300">
                          <input
                            type="checkbox"
                            checked={draft.showInFaq}
                            onChange={(e) => {
                              const nextShow = e.target.checked;
                              setQuestionDrafts((prev) => ({
                                ...prev,
                                [item.id]: { ...draft, showInFaq: nextShow },
                              }));
                              if (item.status === 'answered') {
                                void handleToggleFaqVisibility(item, nextShow);
                              }
                            }}
                            className="w-4 h-4 accent-emerald-600"
                          />
                          <CheckSquare className="w-3.5 h-3.5 text-emerald-600" />
                          <span>انتشار در سوالات پرتکرار مشتریان</span>
                        </label>
                      </div>

                      <button
                        type="button"
                        disabled={isSaving || !draft.answer.trim()}
                        onClick={() => void handleSaveQuestionAnswer(item)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-white font-bold shadow-xs"
                      >
                        {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                        <span>{item.status === 'answered' ? 'بروزرسانی پاسخ' : 'ثبت پاسخ و انتشار'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-2xl p-4 flex items-start gap-2.5 text-amber-950 dark:text-amber-200">
        <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
        <div className="space-y-1 leading-6">
          <div className="font-black">شفافیت عملکرد رایگان و اتصال مستقیم اینستاگرام</div>
          <p className="text-[11px]">
            موتور قوانین کلیدواژه بدون نیاز به هیچ هوش مصنوعی یا سرویس پولی کار می‌کند. در صورت تعریف کلید اختیاری Gemini یا OpenRouter در سرور، پاسخ‌ها هوشمندتر تولید می‌شوند.
            با ثبت شناسه اکانت تجاری و توکن Meta Graph API در کادر زیر، اتصال مستقیم برای پاسخگویی خودکار کامنت‌ها و دایرکت‌های اینستاگرام فعال می‌شود.
          </p>
        </div>
      </div>

      {/* Direct Instagram Meta Graph API Connection & Webhook Management */}
      <div className="bg-white dark:bg-stone-900 border border-rose-200 dark:border-rose-900/50 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 dark:border-stone-800 pb-3">
          <div className="flex items-center gap-2">
            <Instagram className="w-5 h-5 text-rose-600 shrink-0" />
            <div>
              <h3 className="text-sm font-black text-stone-900 dark:text-white flex items-center gap-1.5">
                <span>اتصال مستقیم اینستاگرام (Meta Graph API) و وب‌هوک پاسخگویی خودکار</span>
                <FieldHelpTooltip
                  title="نحوه اتصال رسمی پیج اینستاگرام به پاسخگوی خودکار"
                  text="برای اینکه ربات بتواند کامنت‌ها و دایرکت‌های واقعی پیج تجاری اینستاگرام شما را دریافت و پاسخ دهد، باید پیج بیزینسی اینستاگرام را به یک App در پنل Meta Developers متصل کنید."
                  steps={[
                    'پیج اینستاگرام را به حالت Professional (Business) تبدیل و به یک Facebook Page متصل کنید.',
                    'در سایت developers.facebook.com یک App از نوع Business بسازید و محصول Instagram را اضافه کنید.',
                    'از بخش Graph API Explorer یک توکن با مجوزهای instagram_basic، instagram_manage_comments، instagram_manage_messages و instagram_content_publish بسازید.',
                    'شناسه اکانت، توکن، App Secret و Verify Token را در فرم زیر ذخیره کرده و آدرس Callback URL را در بخش Webhooks متا ثبت کنید.',
                  ]}
                  example="آدرس Callback: https://your-domain.com/api/bot/instagram/webhook"
                />
              </h3>
              <p className="text-[11px] text-stone-500">
                تست زنده اتصال پیج + مدیریت امن توکن‌ها و کلید وب‌هوک در سرور (بدون افشا برای کاربران)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-bold">
            <span
              className={`px-2.5 py-1 rounded-lg border ${
                igStatus?.readyForGraphApi
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                  : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 border-stone-200 dark:border-stone-700'
              }`}
            >
              {igStatus?.readyForGraphApi
                ? `Graph API متصل (${igStatus.businessAccountIdPreview})`
                : 'Graph API ثبت‌نشده'}
            </span>
            <span
              className={`px-2.5 py-1 rounded-lg border ${
                igStatus?.readyForAutoReply
                  ? 'bg-sky-50 dark:bg-sky-950/50 text-sky-800 dark:text-sky-300 border-sky-300 dark:border-sky-800'
                  : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
              }`}
            >
              {igStatus?.readyForAutoReply
                ? 'وب‌هوک خودکار آماده ✓'
                : 'وب‌هوک نیازمند App Secret و Verify Token'}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
              <span>شناسه اکانت تجاری اینستاگرام (IG_BUSINESS_ACCOUNT_ID)</span>
              <FieldHelpTooltip
                title="پیدا کردن Instagram Business Account ID"
                text="عدد ۱۷ رقمی معرف حساب تجاری اینستاگرام شما در سیستم متا."
                steps={[
                  'در Graph API Explorer دستور me/accounts را اجرا کنید تا id پیج فیسبوک را ببینید.',
                  'سپس دستور PAGE_ID?fields=instagram_business_account را بزنید و عدد داخل فیلد id را کپی کنید.',
                ]}
                example="17841405829104821"
              />
            </label>
            <input
              type="text"
              dir="ltr"
              value={igBusinessIdInput}
              onChange={(e) => setIgBusinessIdInput(e.target.value)}
              placeholder={
                igStatus?.hasBusinessAccountId
                  ? `ذخیره‌شده: ${igStatus.businessAccountIdPreview} (برای تغییر بنویسید)`
                  : '17841400000000000'
              }
              className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 font-mono text-left"
            />
          </div>

          <div>
            <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
              <span>توکن دسترسی متا (IG_ACCESS_TOKEN)</span>
              <FieldHelpTooltip
                title="دریافت توکن دائمی Meta Graph API"
                text="توکنی که به سرور اجازه خواندن کامنت/دایرکت و ارسال پاسخ یا پست به نام پیج شما را می‌دهد."
                steps={[
                  'وارد Meta Business Suite > Business Settings > Users > System Users شوید.',
                  'یک System User بسازید و پیج و اپ اینستاگرام را به آن تخصیص دهید.',
                  'دکمه Generate New Token را بزنید و تیک‌های instagram_basic، instagram_manage_comments، instagram_manage_messages و pages_messaging را فعال کنید.',
                ]}
                example="EAAGm0PX4ZCpsBA..."
              />
            </label>
            <input
              type="password"
              dir="ltr"
              value={igAccessTokenInput}
              onChange={(e) => setIgAccessTokenInput(e.target.value)}
              placeholder={
                igStatus?.hasAccessToken
                  ? `توکن امن ذخیره شده (${igStatus.accessTokenMasked}) — برای جایگزینی وارد کنید`
                  : 'EAAG...'
              }
              className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 font-mono text-left"
            />
          </div>

          <div>
            <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
              <span>کلید محرمانه اپلیکیشن متا (IG_APP_SECRET)</span>
              <FieldHelpTooltip
                title="دریافت Meta App Secret برای امنیت وب‌هوک"
                text="برای اینکه فقط پیام‌های امضاشده از سمت سرور رسمی متا پذیرفته شوند و کسی نتواند درخواست جعلی به وب‌هوک بفرستد."
                steps={[
                  'در developers.facebook.com وارد اپلیکیشن خود شوید.',
                  'از منوی سمت چپ گزینه App settings > Basic را باز کنید.',
                  'روی دکمه Show مقابل App secret کلیک کرده و مقدار ۳۲ کاراکتری را کپی کنید.',
                ]}
              />
            </label>
            <input
              type="password"
              dir="ltr"
              value={igAppSecretInput}
              onChange={(e) => setIgAppSecretInput(e.target.value)}
              placeholder={
                igStatus?.hasAppSecret
                  ? 'App Secret با امنیت روی سرور تنظیم شده (برای تغییر وارد کنید)'
                  : 'کلید محرمانه ۳۲ کاراکتری App Secret'
              }
              className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 font-mono text-left"
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300">
                <span>توکن تایید وب‌هوک (IG_WEBHOOK_VERIFY_TOKEN)</span>
                <FieldHelpTooltip
                  title="ساخت و ثبت Verify Token برای وب‌هوک"
                  text="یک رمز دلخواه که بین سرور شما و پنل Meta مشترک است تا هنگام فعال‌سازی Callback URL، متا مطمئن شود سرور متعلق به شماست."
                  steps={[
                    'روی دکمه «ساخت خودکار» بزنید یا یک عبارت انگلیسی امن بنویسید و ذخیره کنید.',
                    'دقیقاً همین عبارت را در کادر Verify token هنگام تنظیم Webhook در پنل Meta وارد کنید.',
                  ]}
                  example="safari_ig_verify_9482"
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  const rand = `safari_ig_${Math.random().toString(36).slice(2, 10)}_${Date.now()
                    .toString(36)
                    .slice(-4)}`;
                  setIgVerifyTokenInput(rand);
                }}
                className="text-[10.5px] font-bold text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
              >
                ⚡ ساخت خودکار
              </button>
            </div>
            <input
              type="text"
              dir="ltr"
              value={igVerifyTokenInput}
              onChange={(e) => setIgVerifyTokenInput(e.target.value)}
              placeholder={
                igStatus?.hasVerifyToken
                  ? `توکن فعلی ثبت شده (${igStatus.verifyTokenMasked})`
                  : 'safari_ig_verify_token'
              }
              className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 font-mono text-left"
            />
          </div>
        </div>

        {/* Callback URL Copy Strip */}
        <div className="p-3 rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="font-bold text-stone-700 dark:text-stone-300 flex items-center gap-1 mb-0.5">
              <Link2 className="w-3.5 h-3.5 text-sky-600" />
              <span>آدرس Callback URL جهت ثبت در بخش Webhooks پنل Meta (فیلدهای comments و messages):</span>
            </div>
            <code dir="ltr" className="text-[11px] font-mono text-sky-800 dark:text-sky-300 break-all">
              {webhookUrl}
            </code>
          </div>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(webhookUrl);
              setCopiedWebhook(true);
              setTimeout(() => setCopiedWebhook(false), 2000);
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-bold text-[11px] shrink-0 cursor-pointer"
          >
            {copiedWebhook ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedWebhook ? 'کپی شد ✓' : 'کپی لینک وب‌هوک'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={savingIgCreds}
              onClick={() => void handleSaveInstagramCredentials(false)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white font-extrabold cursor-pointer"
            >
              {savingIgCreds ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <KeyRound className="w-3.5 h-3.5" />}
              <span>ذخیره کلیدهای اتصال اینستاگرام</span>
            </button>

            <button
              type="button"
              disabled={testingIgConn || savingIgCreds}
              onClick={() => void handleTestInstagramConnection()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 disabled:opacity-60 text-white font-extrabold cursor-pointer"
            >
              {testingIgConn ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wifi className="w-3.5 h-3.5" />}
              <span>تست زنده اتصال اینستاگرام</span>
            </button>
          </div>

          {(igStatus?.hasBusinessAccountId || igStatus?.hasAccessToken || igStatus?.hasAppSecret) && (
            <button
              type="button"
              disabled={savingIgCreds}
              onClick={() => void handleSaveInstagramCredentials(true)}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 font-bold cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>حذف کلیدهای IG</span>
            </button>
          )}
        </div>

        {igConnMsg && (
          <div
            className={`p-3 rounded-xl border font-bold text-[11px] flex items-center gap-2 ${
              igConnMsg.ok
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{igConnMsg.text}</span>
          </div>
        )}

        {igTestedAccount && (
          <div className="p-3 rounded-xl bg-gradient-to-l from-rose-50 via-white to-amber-50 dark:from-rose-950/30 dark:via-stone-900 dark:to-amber-950/20 border border-rose-200 dark:border-rose-800 grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px]">
            <div>
              <span className="text-stone-500 block">نام پیج متصل:</span>
              <strong className="text-stone-900 dark:text-white">{igTestedAccount.name || '—'}</strong>
            </div>
            <div>
              <span className="text-stone-500 block">نام کاربری:</span>
              <strong dir="ltr" className="font-mono text-rose-700 dark:text-rose-300">
                @{igTestedAccount.username || igTestedAccount.id}
              </strong>
            </div>
            <div>
              <span className="text-stone-500 block">تعداد دنبال‌کننده:</span>
              <strong className="font-mono text-emerald-800 dark:text-emerald-300">
                {typeof igTestedAccount.followersCount === 'number'
                  ? toFa(igTestedAccount.followersCount.toLocaleString())
                  : '—'}
              </strong>
            </div>
            <div>
              <span className="text-stone-500 block">تعداد پست‌ها:</span>
              <strong className="font-mono text-stone-800 dark:text-stone-200">
                {typeof igTestedAccount.mediaCount === 'number'
                  ? toFa(igTestedAccount.mediaCount.toLocaleString())
                  : '—'}
              </strong>
            </div>
          </div>
        )}
      </div>

      {/* Main Smart Responder Behavior & Keyword Rules */}
      <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 dark:border-stone-800 pb-3">
          <div className="flex items-center gap-2">
            <Bot className="w-5 h-5 text-emerald-600" />
            <div>
              <h3 className="text-sm font-black text-stone-900 dark:text-white">
                تنظیمات پاسخگوی هوشمند نظرات، کامنت‌ها و دایرکت
              </h3>
              <p className="text-[11px] text-stone-500">
                هویت پاسخگو ({activeStoreName}) + قوانین خودکار کلیدواژه + لاگ و صف انتشار پاسخ‌ها
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>ذخیره تنظیمات پاسخگو</span>
          </button>
        </div>

        {savedNotice && (
          <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-3 py-2 text-emerald-800 dark:text-emerald-200 font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{savedNotice}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="flex items-center justify-between gap-2 p-3 rounded-xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-700 cursor-pointer font-bold">
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={config.enabled}
                onChange={(e) => setConfig((p) => ({ ...p, enabled: e.target.checked }))}
                className="w-4 h-4 accent-emerald-600"
              />
              <span>فعال‌سازی کلی موتور پاسخگو</span>
            </div>
            <FieldHelpTooltip text="کلید اصلی روشن/خاموش کردن پاسخگویی هوشمند در کل برنامه (وب‌هوک اینستاگرام و پیشنهاد پاسخ نظرات)." />
          </label>

          <label className="flex items-center justify-between gap-2 p-3 rounded-xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-700 cursor-pointer font-bold">
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={config.reviewAutoSuggest}
                onChange={(e) => setConfig((p) => ({ ...p, reviewAutoSuggest: e.target.checked }))}
                className="w-4 h-4 accent-emerald-600"
              />
              <span>پیشنهاد پاسخ برای نظرات فروشگاه</span>
            </div>
            <FieldHelpTooltip text="در بخش مدیریت نظرات مشتریان، دکمه تولید پاسخ هوشمند بر اساس متن دیدگاه مشتری را فعال می‌کند." />
          </label>

          <label className="flex items-center justify-between gap-2 p-3 rounded-xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-700 cursor-pointer font-bold">
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={config.instagramCommentAutoReply}
                onChange={(e) =>
                  setConfig((p) => ({ ...p, instagramCommentAutoReply: e.target.checked }))
                }
                className="w-4 h-4 accent-emerald-600"
              />
              <span>پاسخ خودکار کامنت اینستاگرام</span>
            </div>
            <FieldHelpTooltip text="هنگام دریافت کامنت زیر پست‌ها یا ریلزهای پیج، به‌طور خودکار پاسخ متناسب را تولید (و در صف یا مستقیم منتشر) می‌کند." />
          </label>

          <label className="flex items-center justify-between gap-2 p-3 rounded-xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-700 cursor-pointer font-bold">
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={config.instagramDmAutoReply}
                onChange={(e) => setConfig((p) => ({ ...p, instagramDmAutoReply: e.target.checked }))}
                className="w-4 h-4 accent-emerald-600"
              />
              <span>پاسخ خودکار دایرکت (DM)</span>
            </div>
            <FieldHelpTooltip text="به پیام‌های مستقیم دایرکت پیج اینستاگرام از طریق وب‌هوک یا دایرکت مکمل زیر کامنت‌ها پاسخ می‌دهد." />
          </label>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div>
            <label className="flex items-center gap-1 font-bold mb-1 text-stone-700 dark:text-stone-300">
              <span>شخصیت و لحن پاسخگویی کارشناس</span>
              <FieldHelpTooltip text="راهنمای لحن و معرفی برند برای تولید پاسخ‌های علمی و محترمانه زمانی که هوش مصنوعی فعال است." />
            </label>
            <textarea
              rows={2}
              value={config.agronomistPersona}
              onChange={(e) => setConfig((p) => ({ ...p, agronomistPersona: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
            />
          </div>

          <div>
            <label className="flex items-center gap-1 font-bold mb-1 text-stone-700 dark:text-stone-300">
              <span>پیام خوش‌آمد دایرکت پیش‌فرض</span>
              <FieldHelpTooltip text="پیام آماده‌ای که در صورت تطبیق نداشتن پیام با قوانین اختصاصی، به عنوان پیام دایرکت پیشنهاد یا ارسال می‌شود." />
            </label>
            <textarea
              rows={2}
              value={config.welcomeDmTemplate}
              onChange={(e) => setConfig((p) => ({ ...p, welcomeDmTemplate: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="flex items-center gap-1 font-bold mb-1 text-stone-700 dark:text-stone-300">
              <span>حالت انتشار پاسخ اینستاگرام</span>
              <FieldHelpTooltip
                title="تفاوت حالت صف بررسی و انتشار خودکار"
                text="در حالت صف بررسی، پاسخ تولیدشده در پنل ذخیره می‌شود تا مدیر با یک کلیک آن را تایید و ارسال کند. در حالت انتشار خودکار، بلافاصله پس از دریافت وب‌هوک روی اینستاگرام ارسال می‌شود."
              />
            </label>
            <select
              value={config.instagramAutoPublishMode}
              onChange={(e) =>
                setConfig((p) => ({
                  ...p,
                  instagramAutoPublishMode: e.target.value as 'queue' | 'auto_publish',
                }))
              }
              className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
            >
              <option value="queue">ذخیره در صف بررسی مدیر (پیشنهادی)</option>
              <option value="auto_publish">انتشار خودکار (در صورت اتصال توکن Meta)</option>
            </select>
          </div>
          <div>
            <label className="flex items-center gap-1 font-bold mb-1 text-stone-700 dark:text-stone-300">
              <span>فاصله زمانی بین پاسخ به هر کاربر (دقیقه)</span>
              <FieldHelpTooltip text="برای جلوگیری از اسپم یا محدودیت اینستاگرام، اگر یک کاربر پشت سر هم پیام بفرستد تا پایان این زمان پاسخ تکراری خودکار ارسال نمی‌شود." />
            </label>
            <input
              type="number"
              min={1}
              max={1440}
              value={config.cooldownMinutes}
              onChange={(e) =>
                setConfig((p) => ({ ...p, cooldownMinutes: Number(e.target.value) || 15 }))
              }
              className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
            />
          </div>
          <div>
            <label className="flex items-center gap-1 font-bold mb-1 text-stone-700 dark:text-stone-300">
              <span>سقف پاسخ خودکار در ساعت</span>
              <FieldHelpTooltip text="حداکثر تعداد پاسخ‌های ارسالی خودکار به اینستاگرام در هر ۱ ساعت جهت رعایت محدودیت‌های امنیتی پیج." />
            </label>
            <input
              type="number"
              min={1}
              max={200}
              value={config.maxRepliesPerHour}
              onChange={(e) =>
                setConfig((p) => ({ ...p, maxRepliesPerHour: Number(e.target.value) || 25 }))
              }
              className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
            />
          </div>
        </div>

        <div className="pt-2 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="font-black text-stone-900 dark:text-white flex items-center gap-1.5">
              <span>قوانین کلیدواژه آفلاین/رایگان ({toFa(config.keywordRules.length)})</span>
              <FieldHelpTooltip text="اگر پیام مشتری شامل هر یک از کلمات کلیدی تعریف‌شده باشد، بدون نیاز به اینترنت یا هوش مصنوعی بلافاصله پاسخ دقیق همان قانون آماده می‌شود." />
            </h4>
            <button
              type="button"
              onClick={handleAddRule}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-stone-800 hover:bg-emerald-50 text-emerald-700 dark:text-emerald-300 font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>قانون جدید</span>
            </button>
          </div>

          <div className="space-y-2.5">
            {config.keywordRules.map((rule) => (
              <div
                key={rule.id}
                className="p-3 rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-2 font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rule.enabled}
                      onChange={(e) => handleUpdateRule(rule.id, { enabled: e.target.checked })}
                      className="accent-emerald-600"
                    />
                    <span>قانون فعال</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => handleDeleteRule(rule.id)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-bold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>حذف</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold mb-1">
                      کلمات کلیدی (با کاما یا ویرگول جدا کنید)
                    </label>
                    <input
                      type="text"
                      value={rule.keywords.join('، ')}
                      onChange={(e) =>
                        handleUpdateRule(rule.id, {
                          keywords: e.target.value
                            .split(/[,،]+/)
                            .map((x) => x.trim())
                            .filter(Boolean),
                        })
                      }
                      className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold mb-1">متن پاسخ عمومی</label>
                    <input
                      type="text"
                      value={rule.replyTemplate}
                      onChange={(e) => handleUpdateRule(rule.id, { replyTemplate: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-1.5 font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rule.sendDm}
                      onChange={(e) => handleUpdateRule(rule.id, { sendDm: e.target.checked })}
                      className="accent-emerald-600"
                    />
                    <span>ارسال پیام دایرکت مکمل:</span>
                  </label>
                  {rule.sendDm && (
                    <input
                      type="text"
                      value={rule.dmTemplate || ''}
                      onChange={(e) => handleUpdateRule(rule.id, { dmTemplate: e.target.value })}
                      placeholder="متن دایرکت ارسالی..."
                      className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                    />
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Instagram Simulator + Queued & Recent Reply Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <form
          onSubmit={handleSimulate}
          className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 space-y-3"
        >
          <h4 className="font-black text-stone-900 dark:text-white flex items-center gap-2 text-sm">
            <Instagram className="w-4 h-4 text-rose-500" />
            <span>شبیه‌ساز زنده پاسخ به کامنت / دایرکت اینستاگرام</span>
            <FieldHelpTooltip text="قبل از اتصال یا پس از تغییر قوانین، پیام فرضی کاربر را تست کنید تا ببینید موتور پاسخگو دقیقاً چه جوابی تولید می‌کند." />
          </h4>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={simChannel}
              onChange={(e) =>
                setSimChannel(e.target.value as 'instagram_comment' | 'instagram_dm')
              }
              className="px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
            >
              <option value="instagram_comment">کامنت زیر پست</option>
              <option value="instagram_dm">پیام دایرکت (DM)</option>
            </select>
            <input
              type="text"
              dir="ltr"
              value={simHandle}
              onChange={(e) => setSimHandle(e.target.value)}
              className="px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-left"
            />
          </div>
          <textarea
            rows={3}
            value={simMessage}
            onChange={(e) => setSimMessage(e.target.value)}
            placeholder="پیام فرضی کاربر در اینستاگرام..."
            className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
          />
          {simError && <p className="text-rose-600 font-bold">{simError}</p>}
          <button
            type="submit"
            disabled={simLoading}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold cursor-pointer disabled:opacity-60"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{simLoading ? 'در حال تحلیل...' : 'اجرای تست و مشاهده پاسخ تولیدی'}</span>
          </button>

          {simResult && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-1.5">
              <div className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                پاسخ تولیدشده ({simResult.sourceEngine === 'ai' ? 'هوش مصنوعی' : 'قانون کلیدواژه رایگان'}):
              </div>
              <p className="leading-6 text-stone-800 dark:text-stone-100">
                {simResult.generatedReply}
              </p>
              {simResult.dmText && (
                <div className="pt-1 border-t border-emerald-200 dark:border-emerald-800 text-[11px] text-stone-700 dark:text-stone-300">
                  <strong>دایرکت پیشنهادی:</strong> {simResult.dmText}
                </div>
              )}
            </div>
          )}
        </form>

        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="font-black text-stone-900 dark:text-white flex items-center gap-1.5 text-sm">
              <span>تاریخچه و صف ارسال پاسخ‌های اخیر ({toFa(logs.length)})</span>
              <FieldHelpTooltip text="کامنت‌ها و دایرکت‌های دریافتی از وب‌هوک یا شبیه‌ساز در اینجا ثبت می‌شوند. موارد در انتظار صف را می‌توانید با یک کلیک مستقیم در اینستاگرام منتشر کنید." />
            </h4>
            <button
              type="button"
              onClick={() => void fetchLogs()}
              disabled={loadingLogs}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-stone-100 dark:bg-stone-800 font-bold cursor-pointer"
            >
              <RefreshCw className={`w-3 h-3 ${loadingLogs ? 'animate-spin' : ''}`} />
              <span>بروزرسانی</span>
            </button>
          </div>

          {publishLogFeedback && (
            <div
              className={`p-2.5 rounded-xl border font-bold text-[11px] ${
                publishLogFeedback.ok
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 text-emerald-800 dark:text-emerald-200'
                  : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 text-rose-700 dark:text-rose-300'
              }`}
            >
              {publishLogFeedback.text}
            </div>
          )}

          <div className="max-h-72 overflow-y-auto space-y-2">
            {logs.length === 0 ? (
              <div className="text-[11px] text-stone-400 py-6 text-center">
                هنوز لاگی ثبت نشده است.
              </div>
            ) : (
              logs.slice(0, 20).map((log) => {
                const canPublishQueued =
                  (log.platform === 'instagram_comment' || log.platform === 'instagram_dm') &&
                  (log.status === 'queued' || log.status === 'failed') &&
                  Boolean(log.commentId || log.recipientId);
                return (
                  <div
                    key={log.id}
                    className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200/70 dark:border-stone-700/60 text-[11px] space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px] text-stone-500 flex-wrap">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-emerald-700 dark:text-emerald-400">
                          {log.senderHandle} ({log.platform === 'instagram_dm' ? 'دایرکت' : log.platform === 'instagram_comment' ? 'کامنت IG' : 'نظر سایت'})
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded font-bold ${
                            log.status === 'published'
                              ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
                              : log.status === 'queued'
                                ? 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300'
                                : log.status === 'failed'
                                  ? 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300'
                                  : 'bg-stone-200 dark:bg-stone-700 text-stone-700 dark:text-stone-300'
                          }`}
                        >
                          {log.status === 'published'
                            ? 'منتشرشده ✓'
                            : log.status === 'queued'
                              ? 'در صف تایید'
                              : log.status === 'failed'
                                ? 'خطای ارسال'
                                : 'تست شبیه‌ساز'}
                        </span>
                      </div>
                      <span>{log.createdAt}</span>
                    </div>
                    <div className="text-stone-600 dark:text-stone-400 line-clamp-1">
                      پرسش: {log.incomingText}
                    </div>
                    <div className="text-stone-900 dark:text-stone-100 font-semibold line-clamp-2">
                      پاسخ: {log.generatedReply}
                    </div>
                    {log.errorMessage && (
                      <div className="text-[10px] text-rose-600 font-bold">
                        خطا: {log.errorMessage}
                      </div>
                    )}
                    {canPublishQueued && (
                      <div className="pt-1 flex justify-end">
                        <button
                          type="button"
                          disabled={publishingLogId === log.id}
                          onClick={() => void handlePublishQueuedReply(log)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-bold text-[10.5px] cursor-pointer"
                        >
                          {publishingLogId === log.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Send className="w-3 h-3" />
                          )}
                          <span>ارسال پاسخ به اینستاگرام</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

