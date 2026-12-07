import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../contexts/AuthContext';
import { ordersAPI, adminUsersAPI, warehouseAPI, integrationsAPI, categoriesAPI, dashboardAPI } from '../services/api';

// Підрахунок загальної кількості категорій (включаючи підкатегорії)
const countCategories = (nodes) => {
  let count = 0;
  nodes.forEach(node => {
    count++;
    if (node.subCategories && node.subCategories.length > 0) {
      count += countCategories(node.subCategories);
    }
  });
  return count;
};

// Кільцевий KPI-індикатор: заповнення кільця пропорційне value/goal
function KpiRing({ value, goal, color, label }) {
  const size = 120;
  const stroke = 10;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const ratio = goal > 0 ? Math.min(Math.max(value / goal, 0), 1) : 0;
  const dash = circumference * ratio;
  return (
    <div style={statCardStyle}>
      <svg width={size} height={size} role="img" aria-label={`${label}: ${value}`}>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#eef0f3" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circumference - dash}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
        <text x="50%" y="52%" textAnchor="middle" dominantBaseline="middle" fontSize="1.5rem" fontWeight="700" fill="#1a1a1a">
          {value}
        </text>
      </svg>
      <h3 style={{ margin: 0 }}>{label}</h3>
    </div>
  );
}

function AdminDashboard() {
  const { t } = useTranslation();
  const { user } = useAuth();
  // Користувачі та інтеграції доступні лише Administrator/SuperAdmin (матриця доступів Етапу 15)
  const canManageUsers = !!user && ['Administrator', 'SuperAdmin'].includes(user.role);
  const [stats, setStats] = useState({ orders: 0, users: 0, stock: 0, categories: 0 });
  const [kpi, setKpi] = useState({ ordersToday: 0, revenueToday: 0, lowStockAlerts: 0, pendingProcessing: 0 });
  const [integrations, setIntegrations] = useState(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    // Один недоступний запит не має валити весь дашборд — кожен виклик захищено catch
    const safe = (promise) => promise.then((res) => res).catch(() => null);
    const loadStats = async () => {
      const [oRes, uRes, sRes, iRes, cRes, kRes] = await Promise.all([
        safe(ordersAPI.getAll()),
        canManageUsers ? safe(adminUsersAPI.getAll()) : Promise.resolve(null),
        safe(warehouseAPI.getStock()),
        canManageUsers ? safe(integrationsAPI.getStatus()) : Promise.resolve(null),
        safe(categoriesAPI.getAll()),
        safe(dashboardAPI.getKpi())
      ]);
      setStats({
        orders: oRes ? (oRes.data.items ? oRes.data.totalItems : oRes.data.length) : 0,
        users: uRes ? (uRes.data.items ? uRes.data.totalItems : uRes.data.length) : 0,
        stock: sRes ? sRes.data.length : 0,
        categories: cRes ? countCategories(cRes.data) : 0
      });
      setIntegrations(iRes ? iRes.data : null);
      setKpi(kRes && kRes.data ? kRes.data : { ordersToday: 0, revenueToday: 0, lowStockAlerts: 0, pendingProcessing: 0 });
      setLoading(false);
    };
    loadStats();
  }, [canManageUsers]);
  if (loading) return <div>{t('common.loading')}</div>;
  return (
    <div className="admin-dashboard" style={{ padding: 20 }}>
      <h1>{t('admin.dashboard.title')}</h1>
      {/* Кільцеві KPI за поточний день */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 20, marginTop: 30 }}>
        <KpiRing value={kpi.ordersToday} goal={20} color="#007bff" label={t('admin.dashboard.kpi_orders_today')} />
        <KpiRing value={Number(kpi.revenueToday).toFixed(0)} goal={20000} color="#28a745" label={t('admin.dashboard.kpi_revenue_today')} />
        <KpiRing value={kpi.lowStockAlerts} goal={10} color="#faad14" label={t('admin.dashboard.kpi_low_stock')} />
        <KpiRing value={kpi.pendingProcessing} goal={10} color="#cf1322" label={t('admin.dashboard.kpi_pending')} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 20, marginTop: 30 }}>
        <div style={statCardStyle}>
          <h3>{t('admin.dashboard.orders')}</h3>
          <p style={{ fontSize: '2rem', fontWeight: 700 }}>{stats.orders}</p>
          <Link to="/admin/orders">{t('admin.dashboard.manage')}</Link>
        </div>
        <div style={statCardStyle}>
          <h3>{t('admin.dashboard.products')}</h3>
          <p style={{ fontSize: '2rem', fontWeight: 700 }}>{stats.stock}</p>
          <Link to="/admin/products">{t('admin.dashboard.manage')}</Link>
        </div>
        <div style={statCardStyle}>
          <h3>{t('admin.dashboard.categories')}</h3>
          <p style={{ fontSize: '2rem', fontWeight: 700 }}>{stats.categories}</p>
          <Link to="/admin/categories">{t('admin.dashboard.manage')}</Link>
        </div>
        {canManageUsers && (
          <div style={statCardStyle}>
            <h3>{t('admin.dashboard.users')}</h3>
            <p style={{ fontSize: '2rem', fontWeight: 700 }}>{stats.users}</p>
            <Link to="/admin/users">{t('admin.dashboard.manage')}</Link>
          </div>
        )}
        <div style={statCardStyle}>
          <h3>{t('admin.dashboard.stock_items')}</h3>
          <p style={{ fontSize: '2rem', fontWeight: 700 }}>{stats.stock}</p>
          <Link to="/admin/warehouse">{t('admin.dashboard.warehouse_link')}</Link>
        </div>
        <div style={statCardStyle}>
          <h3>{t('admin.dashboard.companies')}</h3>
          <p style={{ fontSize: '2rem', fontWeight: 700 }}>🏢</p>
          <Link to="/admin/companies">{t('admin.dashboard.suppliers_link')}</Link>
        </div>
        <div style={statCardStyle}>
          <h3>{t('admin.dashboard.promotions')}</h3>
          <p style={{ fontSize: '2rem', fontWeight: 700 }}>🎁</p>
          <Link to="/admin/promotions">{t('admin.dashboard.manage')}</Link>
        </div>
        <div style={statCardStyle}>
          <h3>{t('admin.dashboard.analytics')}</h3>
          <p style={{ fontSize: '2rem', fontWeight: 700 }}>📊</p>
          <Link to="/admin/analytics">{t('admin.dashboard.reports_link')}</Link>
        </div>
        {canManageUsers && (
          <div style={statCardStyle}>
            <h3>{t('admin.integrations.title')}</h3>
            <p style={{ fontSize: '2rem', fontWeight: 700 }}>🔌</p>
            <Link to="/admin/integrations">{t('admin.dashboard.integrations_link')}</Link>
          </div>
        )}
      </div>
      {canManageUsers && (
        <>
          <h2 style={{ marginTop: 40 }}>{t('admin.dashboard.integrations_status')}</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 20, marginTop: 20 }}>
            {integrations && (
              <>
                <div style={integrationCardStyle(integrations.stripe.keyConfigured)}>
                  <h4>{t('admin.dashboard.stripe')}</h4>
                  <p>{t('admin.dashboard.status_prefix')} {integrations.stripe.keyConfigured ? t('admin.dashboard.configured') : t('admin.dashboard.not_configured')}</p>
                </div>
                <div style={integrationCardStyle(integrations.novaPoshta.keyConfigured)}>
                  <h4>{t('admin.dashboard.nova_poshta')}</h4>
                  <p>{t('admin.dashboard.status_prefix')} {integrations.novaPoshta.keyConfigured ? t('admin.dashboard.configured') : t('admin.dashboard.not_configured')}</p>
                </div>
                <div style={integrationCardStyle(true)}>
                  <h4>University API</h4>
                  <p>{t('admin.dashboard.active_domains')} {integrations.university.domainsCount}</p>
                </div>
                <div style={integrationCardStyle(integrations.smtp?.configured)}>
                  <h4>Email (SMTP)</h4>
                  <p>{t('admin.dashboard.status_prefix')} {integrations.smtp?.configured ? t('admin.dashboard.configured') : t('admin.dashboard.not_configured')}</p>
                  <p>{t('admin.dashboard.sent_last_hour')} <b>{integrations.smtp?.sentLastHour ?? 0}</b></p>
                  <p>{t('admin.dashboard.sent_last_day')} <b>{integrations.smtp?.sentLastDay ?? 0}</b></p>
                  <p>{t('admin.dashboard.failed_last_day')} <b>{integrations.smtp?.failedLastDay ?? 0}</b></p>
                </div>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
const statCardStyle = {
  background: '#fff',
  padding: 20,
  borderRadius: 12,
  boxShadow: '0 4px 12px rgba(0,0,0,0.05)',
  textAlign: 'center',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 8
};
const integrationCardStyle = (isActive) => ({
  background: '#fff',
  padding: 20,
  borderRadius: 12,
  borderLeft: `6px solid ${isActive ? '#28a745' : '#dc3545'}`,
  boxShadow: '0 4px 12px rgba(0,0,0,0.05)'
});

export default AdminDashboard;
