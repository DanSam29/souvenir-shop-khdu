import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { adminUsersAPI } from '../services/api';
import { useToast } from '../components/ui/Toast';
import Modal from '../components/ui/Modal';

const EMPTY_FILTERS = { search: '', role: '', status: '' };
const ROLE_OPTIONS = ['Customer', 'Manager', 'Administrator', 'SuperAdmin'];
const PAGE_SIZE = 10;

function AdminUsersPage() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [users, setUsers] = useState([]);
  const [pagination, setPagination] = useState({ pageNumber: 1, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  // Модалка підтвердження (блокування / розблокування / зміна ролі)
  const [confirmModal, setConfirmModal] = useState(null);
  // Модалка зі згенерованим тимчасовим паролем
  const [passwordModal, setPasswordModal] = useState(null);
  // Модалка з історією замовлень користувача
  const [ordersModal, setOrdersModal] = useState(null);

  useEffect(() => {
    loadUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, filters]);

  const buildParams = () => {
    const params = { pageNumber: page, pageSize: PAGE_SIZE };
    if (filters.search) params.search = filters.search;
    if (filters.role) params.role = filters.role;
    if (filters.status) params.status = filters.status;
    return params;
  };

  const loadUsers = async () => {
    try {
      setLoading(true);
      const res = await adminUsersAPI.getAll(buildParams());
      // Повернення об'єкту з Items та метаданими
      if (res.data && res.data.items) {
        setUsers(res.data.items);
        setPagination({
          pageNumber: res.data.pageNumber,
          totalPages: res.data.totalPages
        });
      } else {
        setUsers(res.data || []);
      }
    } catch (err) {
      console.error(err);
      showToast(t('common.load_error'), 'error');
      setUsers([]);
    } finally {
      setLoading(false);
    }
  };

  const updateFilter = (key, value) => {
    setPage(1);
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const resetFilters = () => {
    setPage(1);
    setFilters(EMPTY_FILTERS);
  };

  const reload = () => loadUsers();

  // Зміна ролі після підтвердження у модалці
  const applyRoleChange = async (user, newRole) => {
    try {
      setUpdating(true);
      await adminUsersAPI.updateRole(user.userId, { role: newRole });
      showToast(t('admin.users.role_updated'), 'success');
      reload();
    } catch (err) {
      showToast(err.response?.data?.error || t('admin.users.role_update_error'), 'error');
    } finally {
      setUpdating(false);
      setConfirmModal(null);
    }
  };

  const applyBlockToggle = async (user) => {
    try {
      setUpdating(true);
      if (user.isDeleted) {
        await adminUsersAPI.unblock(user.userId);
        showToast(t('admin.users.user_unblocked'), 'success');
      } else {
        await adminUsersAPI.block(user.userId);
        showToast(t('admin.users.user_blocked'), 'success');
      }
      reload();
    } catch (err) {
      showToast(err.response?.data?.error || t('admin.users.block_error'), 'error');
    } finally {
      setUpdating(false);
      setConfirmModal(null);
    }
  };

  // Скидання паролю: бекенд повертає тимчасовий пароль
  const applyResetPassword = async (user) => {
    try {
      setUpdating(true);
      const res = await adminUsersAPI.resetPassword(user.userId, {});
      const temporaryPassword = res.data?.temporaryPassword;
      setConfirmModal(null);
      setPasswordModal({ user, temporaryPassword });
    } catch (err) {
      showToast(err.response?.data?.error || t('admin.users.reset_password_error'), 'error');
    } finally {
      setUpdating(false);
    }
  };

  const openOrders = async (user) => {
    setOrdersModal({ user, orders: [], loading: true });
    try {
      const res = await adminUsersAPI.getOrders(user.userId, { pageNumber: 1, pageSize: 20 });
      const items = res.data?.items || res.data || [];
      setOrdersModal({ user, orders: items, loading: false });
    } catch (err) {
      console.error(err);
      showToast(t('common.load_error'), 'error');
      setOrdersModal({ user, orders: [], loading: false });
    }
  };

  const userRoleName = (u) => `${u.firstName} ${u.lastName}`;

  return (
    <div className="admin-users" style={{ padding: 20, maxWidth: 1400, margin: '0 auto' }}>
      <div style={{ marginBottom: 20 }}>
        <Link to="/admin" className="back-link">
          {t('admin.common.back_to_dashboard')}
        </Link>
        <h1>{t('admin.users.title')}</h1>
      </div>

      {/* Фільтри */}
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 20 }}>
        <input
          type="text"
          value={filters.search}
          onChange={(e) => updateFilter('search', e.target.value)}
          placeholder={t('admin.users.search_placeholder')}
          style={{ padding: '10px 12px', borderRadius: 8, border: '1px solid #ddd', minWidth: 240 }}
        />
        <select
          value={filters.role}
          onChange={(e) => updateFilter('role', e.target.value)}
          style={{ padding: '10px 12px', borderRadius: 8, border: '1px solid #ddd' }}
        >
          <option value="">{t('admin.users.all_roles')}</option>
          {ROLE_OPTIONS.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
        <select
          value={filters.status}
          onChange={(e) => updateFilter('status', e.target.value)}
          style={{ padding: '10px 12px', borderRadius: 8, border: '1px solid #ddd' }}
        >
          <option value="">{t('admin.users.all_statuses')}</option>
          <option value="active">{t('admin.users.status_active')}</option>
          <option value="blocked">{t('admin.users.status_blocked')}</option>
        </select>
        <button
          onClick={resetFilters}
          style={{ padding: '10px 16px', borderRadius: 8, border: '1px solid #ddd', background: '#fff', cursor: 'pointer' }}
        >
          {t('common.reset')}
        </button>
      </div>

      <div style={{ background: '#fff', borderRadius: 12, boxShadow: '0 4px 12px rgba(0,0,0,0.05)', overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead style={{ background: '#f8f9fa' }}>
            <tr>
              <th style={thLeft}>{t('admin.users.col_id')}</th>
              <th style={thLeft}>{t('admin.users.col_first_name')}</th>
              <th style={thLeft}>{t('admin.users.col_last_name')}</th>
              <th style={thLeft}>{t('admin.users.col_email')}</th>
              <th style={thLeft}>{t('admin.users.col_role')}</th>
              <th style={thLeft}>{t('admin.users.col_student_status')}</th>
              <th style={thLeft}>{t('admin.users.col_status')}</th>
              <th style={thLeft}>{t('admin.users.col_created')}</th>
              <th style={thLeft}>{t('admin.common.actions')}</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.userId} style={{ borderBottom: '1px solid #f0f0f0' }}>
                <td style={td}>{u.userId}</td>
                <td style={td}>{u.firstName}</td>
                <td style={td}>{u.lastName}</td>
                <td style={td}>{u.email}</td>
                <td style={td}>
                  <select
                    value={u.role}
                    disabled={updating}
                    onChange={(e) => {
                      const newRole = e.target.value;
                      if (newRole === u.role) return;
                      setConfirmModal({
                        title: t('admin.users.col_role'),
                        message: `${userRoleName(u)}: ${u.role} → ${newRole}?`,
                        confirmLabel: t('common.save'),
                        onConfirm: () => applyRoleChange(u, newRole)
                      });
                    }}
                    style={{ padding: '6px 10px', borderRadius: 6, border: '1px solid #ddd' }}
                  >
                    {ROLE_OPTIONS.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                </td>
                <td style={td}>{u.studentStatus}</td>
                <td style={td}>
                  <span style={{
                    padding: '4px 12px',
                    borderRadius: 20,
                    fontSize: '0.85rem',
                    background: u.isDeleted ? '#f8d7da' : '#d4edda',
                    color: u.isDeleted ? '#721c24' : '#155724'
                  }}>
                    {u.isDeleted ? t('admin.users.status_blocked') : t('admin.users.status_active')}
                  </span>
                </td>
                <td style={td}>{u.createdAt ? new Date(u.createdAt).toLocaleDateString() : '—'}</td>
                <td style={td}>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button style={actionBtn} onClick={() => openOrders(u)}>{t('admin.users.orders')}</button>
                    <button
                      style={actionBtn}
                      onClick={() => setConfirmModal({
                        title: u.isDeleted ? t('admin.users.unblock') : t('admin.users.block'),
                        message: u.isDeleted ? t('admin.users.confirm_unblock') : t('admin.users.confirm_block'),
                        confirmLabel: u.isDeleted ? t('admin.users.unblock') : t('admin.users.block'),
                        danger: !u.isDeleted,
                        onConfirm: () => applyBlockToggle(u)
                      })}
                    >
                      {u.isDeleted ? t('admin.users.unblock') : t('admin.users.block')}
                    </button>
                    <button
                      style={actionBtn}
                      onClick={() => setConfirmModal({
                        title: t('admin.users.reset_password'),
                        message: `${userRoleName(u)}?`,
                        confirmLabel: t('admin.users.reset_password'),
                        onConfirm: () => applyResetPassword(u)
                      })}
                    >
                      {t('admin.users.reset_password')}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {users.length === 0 && !loading && (
          <div style={{ padding: 40, textAlign: 'center', color: '#666' }}>
            {t('admin.users.empty')}
          </div>
        )}
        {loading && (
          <div style={{ padding: 20, textAlign: 'center', color: '#666' }}>
            {t('common.loading')}
          </div>
        )}
      </div>

      {pagination.totalPages > 1 && (
        <div style={{ marginTop: 20, display: 'flex', justifyContent: 'center', gap: 10 }}>
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={pagination.pageNumber === 1 || loading}
            style={{ padding: '8px 16px', borderRadius: 6, border: '1px solid #ddd', background: '#fff', cursor: pagination.pageNumber === 1 ? 'not-allowed' : 'pointer' }}
          >
            ← {t('common.prev')}
          </button>
          <span style={{ alignSelf: 'center' }}>
            {t('admin.common.page_of', { current: pagination.pageNumber, total: pagination.totalPages })}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
            disabled={pagination.pageNumber === pagination.totalPages || loading}
            style={{ padding: '8px 16px', borderRadius: 6, border: '1px solid #ddd', background: '#fff', cursor: pagination.pageNumber === pagination.totalPages ? 'not-allowed' : 'pointer' }}
          >
            {t('common.next')} →
          </button>
        </div>
      )}

      {/* Модалка підтвердження дії */}
      <Modal
        open={!!confirmModal}
        onClose={() => setConfirmModal(null)}
        title={confirmModal?.title}
        footer={(
          <>
            <button style={footerGhostBtn} onClick={() => setConfirmModal(null)}>{t('common.cancel')}</button>
            <button
              style={confirmModal?.danger ? footerDangerBtn : footerPrimaryBtn}
              disabled={updating}
              onClick={() => confirmModal?.onConfirm?.()}
            >
              {confirmModal?.confirmLabel || t('common.save')}
            </button>
          </>
        )}
      >
        <p style={{ margin: 0 }}>{confirmModal?.message}</p>
      </Modal>

      {/* Модалка з тимчасовим паролем */}
      <Modal
        open={!!passwordModal}
        onClose={() => setPasswordModal(null)}
        title={t('admin.users.temp_password_title')}
        footer={<button style={footerPrimaryBtn} onClick={() => setPasswordModal(null)}>{t('admin.users.close')}</button>}
      >
        <p style={{ marginTop: 0 }}>
          {passwordModal?.user ? `${passwordModal.user.firstName} ${passwordModal.user.lastName}` : ''}
        </p>
        <div style={{ background: '#f5f5f5', borderRadius: 8, padding: '12px 16px', fontFamily: 'monospace', fontSize: '1.05rem', letterSpacing: 1 }}>
          {passwordModal?.temporaryPassword || '—'}
        </div>
        <p style={{ color: '#8c8c8c', fontSize: '0.9rem', marginBottom: 0 }}>{t('admin.users.temp_password_hint')}</p>
      </Modal>

      {/* Модалка історії замовлень */}
      <Modal
        open={!!ordersModal}
        onClose={() => setOrdersModal(null)}
        title={ordersModal?.user ? `${t('admin.users.orders_title')}: ${userRoleName(ordersModal.user)}` : t('admin.users.orders_title')}
        size="lg"
        footer={<button style={footerPrimaryBtn} onClick={() => setOrdersModal(null)}>{t('admin.users.close')}</button>}
      >
        {ordersModal?.loading ? (
          <div>{t('common.loading')}</div>
        ) : ordersModal?.orders?.length ? (
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: '#f8f9fa' }}>
                <th style={thLeft}>{t('admin.users.order_number')}</th>
                <th style={thLeft}>{t('profile.status')}</th>
                <th style={thLeft}>{t('admin.users.order_amount')}</th>
                <th style={thLeft}>{t('admin.users.order_date')}</th>
              </tr>
            </thead>
            <tbody>
              {ordersModal.orders.map((o) => (
                <tr key={o.orderId} style={{ borderBottom: '1px solid #f0f0f0' }}>
                  <td style={td}>{o.orderNumber}</td>
                  <td style={td}>{o.status}</td>
                  <td style={td}>{Number(o.totalAmount).toFixed(2)} {t('common.currency')}</td>
                  <td style={td}>{o.createdAt ? new Date(o.createdAt).toLocaleDateString() : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div style={{ color: '#666' }}>{t('admin.users.orders_empty')}</div>
        )}
      </Modal>
    </div>
  );
}

const thLeft = { padding: '16px', textAlign: 'left', borderBottom: '1px solid #eee' };
const td = { padding: '16px' };
const actionBtn = { padding: '6px 10px', borderRadius: 6, border: '1px solid #ddd', background: '#fff', cursor: 'pointer', fontSize: '0.85rem' };
const footerGhostBtn = { padding: '8px 16px', borderRadius: 8, border: '1px solid #ddd', background: '#fff', cursor: 'pointer' };
const footerPrimaryBtn = { padding: '8px 16px', borderRadius: 8, border: 'none', background: '#007bff', color: '#fff', cursor: 'pointer' };
const footerDangerBtn = { padding: '8px 16px', borderRadius: 8, border: 'none', background: '#cf1322', color: '#fff', cursor: 'pointer' };

export default AdminUsersPage;
