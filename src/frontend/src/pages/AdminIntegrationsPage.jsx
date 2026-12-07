import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { integrationsAPI, featuresAPI } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../components/ui/Toast';

// Кольори статусу інтеграції: зелений (ok), жовтий (degraded), сірий (disabled), червоний (error)
const STATUS_COLORS = {
  ok: '#28a745',
  degraded: '#faad14',
  disabled: '#8c8c8c',
  error: '#cf1322'
};
const statusColor = (status) => STATUS_COLORS[status] || '#8c8c8c';

// Локалізовані назви прапорців функцій
const FLAG_LABEL_KEYS = {
  Stripe: 'flag_stripe',
  NovaPoshta: 'flag_novaposhta',
  University: 'flag_university',
  AnalyticsExport: 'flag_analytics_export'
};

// Перетворення секунд uptime у формат «дн год хв»
const formatUptime = (seconds) => {
  const s = Number(seconds) || 0;
  const days = Math.floor(s / 86400);
  const hours = Math.floor((s % 86400) / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  return `${days}д ${hours}год ${minutes}хв`;
};

function AdminIntegrationsPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { showToast } = useToast();
  // Керувати прапорцями може лише SuperAdmin
  const isSuperAdmin = user?.role === 'SuperAdmin';
  const [status, setStatus] = useState(null);
  const [database, setDatabase] = useState(null);
  const [loading, setLoading] = useState(true);
  // Прапорці функцій (для SuperAdmin)
  const [flags, setFlags] = useState([]);
  const [savingFlag, setSavingFlag] = useState('');
  // Результати тестування за ключем інтеграції (stripe/novaPoshta/smtp/university)
  const [testResults, setTestResults] = useState({});
  const [testing, setTesting] = useState('');

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [statusRes, dbRes, flagsRes] = await Promise.all([
        integrationsAPI.getStatus().catch(() => null),
        integrationsAPI.getDatabase().catch(() => null),
        isSuperAdmin ? featuresAPI.getAdmin().catch(() => null) : Promise.resolve(null)
      ]);
      setStatus(statusRes ? statusRes.data : null);
      setDatabase(dbRes ? dbRes.data : null);
      setFlags(flagsRes ? (flagsRes.data || []) : []);
    } catch (err) {
      showToast(t('admin.integrations.load_error'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast, t, isSuperAdmin]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Перемикання прапорця функції без деплою (лише SuperAdmin)
  const toggleFlag = async (name, enabled) => {
    try {
      setSavingFlag(name);
      await featuresAPI.setFlag(name, enabled);
      setFlags((prev) => prev.map((f) => (f.name === name ? { ...f, enabled } : f)));
      showToast(t('admin.features.saved'), 'success');
    } catch (err) {
      showToast(t('admin.features.save_error'), 'error');
    } finally {
      setSavingFlag('');
    }
  };

  // Запуск реального тесту інтеграції; результат показується на картці
  const runTest = async (key, apiCall) => {
    try {
      setTesting(key);
      const res = await apiCall();
      setTestResults((prev) => ({ ...prev, [key]: res.data }));
    } catch (err) {
      showToast(t('admin.integrations.test_error'), 'error');
    } finally {
      setTesting('');
    }
  };

  // Спільний вміст картки: заголовок, статус, рядки метрик і кнопка тесту
  const renderCard = (key, title, statusKey, rows, testCall) => (
    <div key={key} style={{ ...cardStyle, borderTop: `4px solid ${statusColor(statusKey)}` }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3 style={{ margin: 0 }}>{title}</h3>
        <span style={{ ...badgeStyle, background: statusColor(statusKey) }}>
          {t(`admin.integrations.status_${statusKey}`, { defaultValue: statusKey })}
        </span>
      </div>
      <div style={{ margin: '14px 0', display: 'flex', flexDirection: 'column', gap: 6 }}>
        {rows.map((row, i) => (
          <div key={i} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem' }}>
            <span style={{ color: '#595959' }}>{row.label}</span>
            <span style={{ fontWeight: 600 }}>{row.value}</span>
          </div>
        ))}
      </div>
      {testCall && (
        <button
          onClick={() => runTest(key, testCall)}
          disabled={testing === key}
          style={testBtnStyle(testing === key)}
        >
          {testing === key ? t('admin.integrations.testing') : t('admin.integrations.test')}
        </button>
      )}
      {testResults[key] && (
        <div style={{ marginTop: 10, fontSize: '0.85rem', color: statusColor(testResults[key].status) }}>
          <b>{t(`admin.integrations.status_${testResults[key].status}`, { defaultValue: testResults[key].status })}</b>
          {': '}
          {testResults[key].message}
          {testResults[key].latencyMs > 0 && ` (${testResults[key].latencyMs} ${t('admin.integrations.ms')})`}
        </div>
      )}
    </div>
  );

  if (loading) return <div style={{ padding: 20 }}>{t('common.loading')}</div>;

  return (
    <div style={{ padding: 20, maxWidth: 1200, margin: '0 auto' }}>
      <div style={{ marginBottom: 20 }}>
        <Link to="/admin" className="back-link" style={{ textDecoration: 'none', color: '#666', display: 'block', marginBottom: 10 }}>
          {t('admin.integrations.back_to_dashboard')}
        </Link>
        <h1>{t('admin.integrations.title')}</h1>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 20 }}>
        {status && renderCard('stripe', t('admin.integrations.stripe'), status.stripe.status, [
          { label: t('admin.integrations.enabled'), value: status.stripe.enabled ? t('common.yes') : t('common.no') },
          { label: t('admin.integrations.key_configured'), value: status.stripe.keyConfigured ? t('common.yes') : t('common.no') }
        ], integrationsAPI.testStripe)}

        {status && renderCard('novaPoshta', t('admin.integrations.nova_poshta'), status.novaPoshta.status, [
          { label: t('admin.integrations.enabled'), value: status.novaPoshta.enabled ? t('common.yes') : t('common.no') },
          { label: t('admin.integrations.key_configured'), value: status.novaPoshta.keyConfigured ? t('common.yes') : t('common.no') }
        ], integrationsAPI.testNovaPoshta)}

        {status && renderCard('university', t('admin.integrations.university'), status.university.status, [
          { label: t('admin.integrations.enabled'), value: status.university.enabled ? t('common.yes') : t('common.no') },
          { label: t('admin.integrations.domains_count'), value: status.university.domainsCount }
        ], integrationsAPI.testUniversity)}

        {status && renderCard('smtp', t('admin.integrations.smtp'), status.smtp.status, [
          { label: t('admin.integrations.sent_last_hour'), value: status.smtp.sentLastHour },
          { label: t('admin.integrations.sent_last_day'), value: status.smtp.sentLastDay },
          { label: t('admin.integrations.failed_last_day'), value: status.smtp.failedLastDay }
        ], integrationsAPI.testSmtp)}

        {database && renderCard('database', t('admin.integrations.database'), database.status, [
          { label: t('admin.integrations.uptime'), value: formatUptime(database.uptimeSeconds) },
          { label: t('admin.integrations.queries'), value: database.queries },
          { label: t('admin.integrations.queries_per_sec'), value: database.queriesPerSecond },
          { label: t('admin.integrations.connections'), value: database.connections }
        ], null)}
      </div>

      {/* Керування прапорцями функцій (лише SuperAdmin) */}
      {isSuperAdmin && (
        <div style={{ marginTop: 30 }}>
          <h2>{t('admin.features.title')}</h2>
          <p style={{ color: '#595959', marginTop: 0 }}>{t('admin.features.hint')}</p>
          <div style={{ ...cardStyle, padding: 0 }}>
            {flags.map((f, i) => (
              <div
                key={f.name}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '14px 20px',
                  borderTop: i === 0 ? 'none' : '1px solid #f0f0f0'
                }}
              >
                <div>
                  <div style={{ fontWeight: 600 }}>
                    {t(`admin.features.${FLAG_LABEL_KEYS[f.name] || ''}`, { defaultValue: f.name })}
                  </div>
                  <div style={{ fontSize: '0.85rem', color: '#8c8c8c' }}>{f.name}</div>
                </div>
                <button
                  role="switch"
                  aria-checked={f.enabled}
                  disabled={savingFlag === f.name}
                  onClick={() => toggleFlag(f.name, !f.enabled)}
                  style={switchStyle(f.enabled)}
                >
                  <span style={knobStyle(f.enabled)} />
                </button>
              </div>
            ))}
            {flags.length === 0 && (
              <div style={{ padding: 20, color: '#595959' }}>{t('common.load_error')}</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

const cardStyle = {
  background: '#fff',
  padding: 20,
  borderRadius: 12,
  boxShadow: '0 4px 12px rgba(0,0,0,0.06)'
};
const badgeStyle = {
  color: '#fff',
  padding: '3px 10px',
  borderRadius: 12,
  fontSize: '0.8rem',
  fontWeight: 600
};
const testBtnStyle = (disabled) => ({
  width: '100%',
  padding: '8px 16px',
  borderRadius: 8,
  border: '1px solid #ddd',
  background: disabled ? '#f5f5f5' : '#007bff',
  color: disabled ? '#595959' : '#fff',
  cursor: disabled ? 'default' : 'pointer'
});
// Тумблер увімкнення/вимкнення прапорця
const switchStyle = (on) => ({
  width: 48,
  height: 26,
  borderRadius: 13,
  border: 'none',
  padding: 3,
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  justifyContent: on ? 'flex-end' : 'flex-start',
  background: on ? '#28a745' : '#bfbfbf',
  transition: 'background 0.2s'
});
const knobStyle = () => ({
  width: 20,
  height: 20,
  borderRadius: '50%',
  background: '#fff',
  boxShadow: '0 1px 3px rgba(0,0,0,0.3)'
});

export default AdminIntegrationsPage;
