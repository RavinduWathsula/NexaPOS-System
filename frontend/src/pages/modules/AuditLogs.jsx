import React, { useState, useEffect, useCallback } from 'react'
import {
  ShieldAlert,
  Search,
  RefreshCw,
  Activity,
  FileText,
  Copy,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  Calendar,
  Lock,
} from 'lucide-react'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Badge } from '@/components/ui/Badge'
import { Modal } from '@/components/ui/Modal'
import { Table, TableHeader, TableBody, TableHead, TableRow, TableCell } from '@/components/ui/Table'
import { Skeleton } from '@/components/ui/Skeleton'
import { EmptyState } from '@/components/ui/EmptyState'
import { auditAPI } from '@/services/api'
import { cn } from '@/utils/cn'

const DEFAULT_ACTIONS = [
  'LOGIN_SUCCESS',
  'LOGIN_FAILED',
  'CREATE_SALE',
  'CREATE_RETURN',
  'APPROVE_RETURN',
  'REJECT_RETURN',
  'CREATE_REPAIR_TICKET',
  'UPDATE_REPAIR_STATUS',
  'COMPLETE_REPAIR',
  'RECORD_EXPENSE',
  'OPEN_CASH_SESSION',
  'CLOSE_CASH_SESSION',
  'STOCK_ADJUSTMENT',
  'PRODUCT_UPDATE',
]

const ENTITY_OPTIONS = [
  { value: 'User', label: 'User / Auth' },
  { value: 'Sale', label: 'Sale / Invoice' },
  { value: 'Return', label: 'Return / RMA' },
  { value: 'RepairJob', label: 'Repair Job' },
  { value: 'Expense', label: 'Expense' },
  { value: 'CashSession', label: 'Cash Session' },
  { value: 'Inventory', label: 'Inventory / Stock' },
  { value: 'Product', label: 'Product' },
  { value: 'Device', label: 'Device / IMEI' },
  { value: 'Warranty', label: 'Warranty' },
]

function getActionDotClass(action = '') {
  const upper = action.toUpperCase()
  if (
    upper.includes('FAILED') ||
    upper.includes('REJECT') ||
    upper.includes('DELETE') ||
    upper.includes('VOID') ||
    upper.includes('ERROR')
  ) {
    return 'bg-rose-500'
  }
  if (
    upper.includes('SUCCESS') ||
    upper.includes('APPROVE') ||
    upper.includes('COMPLETE')
  ) {
    return 'bg-emerald-600'
  }
  return 'bg-slate-400 dark:bg-slate-500'
}

function parseDetails(rawDetails) {
  if (!rawDetails) return null
  if (typeof rawDetails === 'object') return rawDetails
  try {
    return JSON.parse(rawDetails)
  } catch {
    return String(rawDetails)
  }
}

function formatDetailKey(key) {
  return String(key)
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

function formatDetailValue(value) {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

function formatDetailsSummary(parsed) {
  if (!parsed) return 'No additional details'
  if (typeof parsed !== 'object' || Array.isArray(parsed)) {
    return String(parsed)
  }
  const entries = Object.entries(parsed).filter(
    ([, value]) => value !== null && value !== undefined && value !== ''
  )
  if (entries.length === 0) return 'No additional details'
  return entries
    .map(([key, value]) => `${formatDetailKey(key)}: ${formatDetailValue(value)}`)
    .join(' · ')
}

export function AuditLogs() {
  const [logs, setLogs] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [actionFilter, setActionFilter] = useState('ALL')
  const [entityFilter, setEntityFilter] = useState('ALL')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 })
  const [distinctActions, setDistinctActions] = useState([])
  const [distinctEntities, setDistinctEntities] = useState([])

  // Modal inspect state
  const [selectedLog, setSelectedLog] = useState(null)
  const [copied, setCopied] = useState(false)

  // Quick stats
  const [stats, setStats] = useState({
    total: 0,
    authEvents: 0,
    returnsEvents: 0,
    salesEvents: 0,
  })

  const fetchLogs = useCallback(
    async (overrides = {}) => {
      const targetPage = overrides.page ?? page
      const targetSearch = overrides.search !== undefined ? overrides.search : search
      const targetAction = overrides.actionFilter ?? actionFilter
      const targetEntity = overrides.entityFilter ?? entityFilter
      const targetStart = overrides.startDate !== undefined ? overrides.startDate : startDate
      const targetEnd = overrides.endDate !== undefined ? overrides.endDate : endDate

      try {
        setLoading(true)
        const res = await auditAPI.list({
          page: targetPage,
          limit: 20,
          search: targetSearch.trim() || undefined,
          action: targetAction !== 'ALL' ? targetAction : undefined,
          entity: targetEntity !== 'ALL' ? targetEntity : undefined,
          startDate: targetStart || undefined,
          endDate: targetEnd || undefined,
        })

        const data = res.data?.data || {}
        const items = data.items || []
        setLogs(items)
        setPagination(data.pagination || { page: 1, limit: 20, total: 0, totalPages: 1 })
        if (data.distinctActions) {
          setDistinctActions(data.distinctActions)
        }
        if (data.distinctEntities) {
          setDistinctEntities(data.distinctEntities)
        }

        if (data.summary) {
          setStats({
            total: data.summary.total ?? data.pagination?.total ?? items.length,
            authEvents: data.summary.authEvents ?? 0,
            returnsEvents: data.summary.returnsEvents ?? 0,
            salesEvents: data.summary.salesEvents ?? 0,
          })
        } else {
          const authCount = items.filter(
            (l) => l.action === 'LOGIN_SUCCESS' || l.action === 'LOGIN_FAILED'
          ).length
          const returnsCount = items.filter(
            (l) => l.action?.includes('RETURN') || l.entity?.toUpperCase() === 'RETURN'
          ).length
          const salesCount = items.filter(
            (l) => l.action?.includes('SALE') || l.entity?.toUpperCase() === 'SALE'
          ).length

          setStats({
            total: data.pagination?.total || items.length,
            authEvents: authCount,
            returnsEvents: returnsCount,
            salesEvents: salesCount,
          })
        }
      } catch (err) {
        console.error('Failed to load audit logs:', err)
      } finally {
        setLoading(false)
      }
    },
    [page, search, actionFilter, entityFilter, startDate, endDate]
  )

  useEffect(() => {
    fetchLogs()
  }, [page, actionFilter, entityFilter, startDate, endDate])

  const handleSearchSubmit = (e) => {
    e.preventDefault()
    if (page !== 1) {
      setPage(1)
    } else {
      fetchLogs({ page: 1 })
    }
  }

  const handleClearFilters = () => {
    const hadOnlySearch =
      search !== '' &&
      actionFilter === 'ALL' &&
      entityFilter === 'ALL' &&
      startDate === '' &&
      endDate === '' &&
      page === 1

    setSearch('')
    setActionFilter('ALL')
    setEntityFilter('ALL')
    setStartDate('')
    setEndDate('')
    setPage(1)

    if (hadOnlySearch) {
      fetchLogs({
        page: 1,
        search: '',
        actionFilter: 'ALL',
        entityFilter: 'ALL',
        startDate: '',
        endDate: '',
      })
    }
  }

  const handleCopyJson = () => {
    if (!selectedLog) return
    const details = parseDetails(selectedLog.details) ?? {}
    const content = JSON.stringify(
      {
        id: selectedLog.id,
        action: selectedLog.action,
        entity: selectedLog.entity,
        entityId: selectedLog.entityId,
        performedBy: selectedLog.performedBy?.name,
        email: selectedLog.performedBy?.email,
        ipAddress: selectedLog.ipAddress,
        createdAt: selectedLog.createdAt,
        details,
      },
      null,
      2
    )
    navigator.clipboard.writeText(content)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const mergedActions = Array.from(new Set([...DEFAULT_ACTIONS, ...distinctActions]))
  const knownEntityValues = new Set(ENTITY_OPTIONS.map((o) => o.value))
  const extraEntities = distinctEntities.filter((e) => !knownEntityValues.has(e))

  const selectedParsedDetails = selectedLog ? parseDetails(selectedLog.details) : null
  const selectedDetailEntries =
    selectedParsedDetails &&
    typeof selectedParsedDetails === 'object' &&
    !Array.isArray(selectedParsedDetails)
      ? Object.entries(selectedParsedDetails)
      : []

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Audit Logs & Security
            </h1>
            <Badge
              variant="default"
              size="sm"
              className="bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"
            >
              Immutable Trail
            </Badge>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Security auditing, authentication traces, transaction histories, and operational controls.
          </p>
        </div>
        <Button variant="outline" onClick={() => fetchLogs()} isLoading={loading}>
          <RefreshCw className={cn('w-4 h-4 mr-2', loading && 'animate-spin')} />
          Refresh
        </Button>
      </div>

      {/* KPI Stats Cards - clean neutral admin style */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4 bg-white dark:bg-dark-card border-slate-200 dark:border-dark-border">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Logged Events
            </span>
            <Activity className="w-4 h-4 text-slate-400 dark:text-slate-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-2 tabular-nums">
            {stats.total.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Permanent audit records</p>
        </Card>

        <Card className="p-4 bg-white dark:bg-dark-card border-slate-200 dark:border-dark-border">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Authentication Traces
            </span>
            <Lock className="w-4 h-4 text-slate-400 dark:text-slate-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-2 tabular-nums">
            {stats.authEvents.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Logins & access attempts</p>
        </Card>

        <Card className="p-4 bg-white dark:bg-dark-card border-slate-200 dark:border-dark-border">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Returns & RMA Trail
            </span>
            <ShieldAlert className="w-4 h-4 text-slate-400 dark:text-slate-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-2 tabular-nums">
            {stats.returnsEvents.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Returns, approvals, rejects</p>
        </Card>

        <Card className="p-4 bg-white dark:bg-dark-card border-slate-200 dark:border-dark-border">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Sales & Billing
            </span>
            <FileText className="w-4 h-4 text-slate-400 dark:text-slate-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-2 tabular-nums">
            {stats.salesEvents.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Invoices, payments & dispatches</p>
        </Card>
      </div>

      {/* Filter Toolbar */}
      <Card className="p-4 border-slate-200 dark:border-dark-border">
        <form onSubmit={handleSearchSubmit} className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
            {/* Search input */}
            <div className="lg:col-span-2 relative">
              <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
              <Input
                placeholder="Search user, email, action, entity, details..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>

            {/* Action filter */}
            <div>
              <Select
                value={actionFilter}
                onChange={(e) => {
                  setActionFilter(e.target.value)
                  setPage(1)
                }}
              >
                <option value="ALL">All Actions</option>
                {mergedActions.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </Select>
            </div>

            {/* Entity filter */}
            <div>
              <Select
                value={entityFilter}
                onChange={(e) => {
                  setEntityFilter(e.target.value)
                  setPage(1)
                }}
              >
                <option value="ALL">All Entities</option>
                {ENTITY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
                {extraEntities.map((entity) => (
                  <option key={entity} value={entity}>
                    {entity}
                  </option>
                ))}
              </Select>
            </div>

            {/* Submit / Clear */}
            <div className="flex gap-2">
              <Button
                type="submit"
                variant="secondary"
                className="flex-1 bg-slate-900 hover:bg-slate-800 text-white dark:bg-slate-100 dark:hover:bg-slate-200 dark:text-slate-900"
              >
                Filter
              </Button>
              <Button type="button" variant="outline" onClick={handleClearFilters}>
                Clear
              </Button>
            </div>
          </div>

          {/* Date range row */}
          <div className="flex flex-wrap items-center gap-3 pt-2.5 border-t border-slate-100 dark:border-dark-border text-xs text-slate-500 dark:text-slate-400">
            <span className="flex items-center gap-1.5 font-medium">
              <Calendar className="w-3.5 h-3.5" /> Date Range:
            </span>
            <div className="flex items-center gap-2">
              <Input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value)
                  setPage(1)
                }}
                className="h-8 text-xs w-36"
              />
              <span>to</span>
              <Input
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value)
                  setPage(1)
                }}
                className="h-8 text-xs w-36"
              />
            </div>
          </div>
        </form>
      </Card>

      {/* Logs Table */}
      <Card className="border-slate-200 dark:border-dark-border overflow-hidden">
        <Table className="min-w-[820px] lg:min-w-0 lg:table-fixed">
          <TableHeader>
            <TableRow className="hover:bg-transparent dark:hover:bg-transparent">
              <TableHead className="px-3 py-3 lg:w-[112px]">Timestamp</TableHead>
              <TableHead className="px-3 py-3 lg:w-[164px]">Action</TableHead>
              <TableHead className="px-3 py-3 lg:w-[104px]">Entity</TableHead>
              <TableHead className="px-3 py-3 lg:w-[172px]">Performed By</TableHead>
              <TableHead className="px-3 py-3 lg:w-[88px]">IP</TableHead>
              <TableHead className="px-3 py-3">Activity Details</TableHead>
              <TableHead className="px-3 py-3 text-right lg:w-[76px]">Inspect</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              Array.from({ length: 8 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell className="px-3 py-3"><Skeleton className="h-4 w-20" /></TableCell>
                  <TableCell className="px-3 py-3"><Skeleton className="h-5 w-28" /></TableCell>
                  <TableCell className="px-3 py-3"><Skeleton className="h-4 w-16" /></TableCell>
                  <TableCell className="px-3 py-3"><Skeleton className="h-4 w-28" /></TableCell>
                  <TableCell className="px-3 py-3"><Skeleton className="h-4 w-14" /></TableCell>
                  <TableCell className="px-3 py-3"><Skeleton className="h-4 w-full" /></TableCell>
                  <TableCell className="px-3 py-3 text-right"><Skeleton className="h-7 w-7 ml-auto" /></TableCell>
                </TableRow>
              ))
            ) : logs.length === 0 ? (
              <TableRow className="hover:bg-transparent dark:hover:bg-transparent">
                <TableCell colSpan={7} className="h-64 text-center">
                  <EmptyState
                    icon={ShieldAlert}
                    title="No Audit Records Found"
                    description="No security or system events match your search filters."
                  />
                </TableCell>
              </TableRow>
            ) : (
              logs.map((log) => {
                const parsedDetails = parseDetails(log.details)
                const summaryText = formatDetailsSummary(parsedDetails)
                const dotClass = getActionDotClass(log.action)

                return (
                  <TableRow
                    key={log.id}
                    clickable
                    onClick={() => setSelectedLog(log)}
                    className="hover:bg-slate-50/80 dark:hover:bg-dark-hover/40 transition-colors"
                  >
                    {/* Timestamp */}
                    <TableCell className="px-3 py-3 text-xs text-slate-600 dark:text-slate-300 font-mono whitespace-nowrap">
                      <div>{new Date(log.createdAt).toLocaleDateString()}</div>
                      <div className="text-[11px] text-slate-400 dark:text-slate-500">
                        {new Date(log.createdAt).toLocaleTimeString()}
                      </div>
                    </TableCell>

                    {/* Action - restrained neutral pill with small status dot */}
                    <TableCell className="px-3 py-3">
                      <span
                        className="inline-flex items-center gap-1.5 max-w-full px-2 py-0.5 rounded-md text-[11px] font-medium tracking-tight border bg-slate-100/90 text-slate-700 border-slate-200 dark:bg-slate-800/80 dark:text-slate-200 dark:border-slate-700"
                        title={log.action}
                      >
                        <span className={cn('w-1.5 h-1.5 rounded-full shrink-0', dotClass)} />
                        <span className="truncate">{log.action}</span>
                      </span>
                    </TableCell>

                    {/* Entity */}
                    <TableCell className="px-3 py-3 min-w-0">
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {log.entity || '—'}
                      </div>
                      {log.entityId && (
                        <div
                          className="text-[11px] font-mono text-slate-400 dark:text-slate-500 truncate"
                          title={log.entityId}
                        >
                          {log.entityId}
                        </div>
                      )}
                    </TableCell>

                    {/* Performed By */}
                    <TableCell className="px-3 py-3 min-w-0">
                      {log.performedBy ? (
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {log.performedBy.name}
                          </div>
                          <div
                            className="text-[11px] text-slate-500 dark:text-slate-400 truncate"
                            title={log.performedBy.email}
                          >
                            {log.performedBy.email}
                          </div>
                          {log.performedBy.role?.name && (
                            <div className="text-[10px] text-slate-400 dark:text-slate-500 font-mono uppercase tracking-wider truncate">
                              {log.performedBy.role.name}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400 italic">System / Anonymous</span>
                      )}
                    </TableCell>

                    {/* IP Address */}
                    <TableCell
                      className="px-3 py-3 text-xs font-mono text-slate-500 dark:text-slate-400 truncate"
                      title={log.ipAddress || '127.0.0.1'}
                    >
                      {log.ipAddress || '127.0.0.1'}
                    </TableCell>

                    {/* Details Summary */}
                    <TableCell className="px-3 py-3 min-w-0">
                      <div
                        className="text-xs text-slate-600 dark:text-slate-300 truncate bg-slate-50 dark:bg-dark-bg px-2.5 py-1.5 rounded-md border border-slate-200/70 dark:border-dark-border"
                        title={summaryText}
                      >
                        {summaryText}
                      </div>
                    </TableCell>

                    {/* Inspect Button */}
                    <TableCell className="px-3 py-3 text-right">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={(e) => {
                          e.stopPropagation()
                          setSelectedLog(log)
                        }}
                        className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                        title="Inspect Audit Record"
                        aria-label={`Inspect audit record ${log.id}`}
                      >
                        <Eye className="w-4 h-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>

        {/* Pagination Bar */}
        {pagination.totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200 dark:border-dark-border bg-slate-50/50 dark:bg-dark-card/50">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Showing page {pagination.page} of {pagination.totalPages} ({pagination.total} events)
            </span>
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                disabled={pagination.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="w-4 h-4" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Inspect Detail Modal */}
      {selectedLog && (
        <Modal
          isOpen={!!selectedLog}
          onClose={() => setSelectedLog(null)}
          title="Audit Record Details"
          description={`Event ID: ${selectedLog.id}`}
          maxWidth="lg"
        >
          <div className="space-y-4">
            {/* Header info */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 bg-slate-50 dark:bg-dark-bg rounded-xl border border-slate-200 dark:border-dark-border text-xs">
              <div>
                <span className="text-slate-400 dark:text-slate-500 block mb-0.5">Action</span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                  <span className={cn('w-1.5 h-1.5 rounded-full', getActionDotClass(selectedLog.action))} />
                  {selectedLog.action}
                </span>
              </div>
              <div>
                <span className="text-slate-400 dark:text-slate-500 block mb-0.5">Entity</span>
                <span className="font-semibold text-slate-900 dark:text-white break-all">
                  {selectedLog.entity}
                  {selectedLog.entityId ? ` (${selectedLog.entityId})` : ''}
                </span>
              </div>
              <div>
                <span className="text-slate-400 dark:text-slate-500 block mb-0.5">Performed By</span>
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  {selectedLog.performedBy
                    ? `${selectedLog.performedBy.name} · ${selectedLog.performedBy.role?.name || ''}`
                    : 'System / Anonymous'}
                </span>
                {selectedLog.performedBy?.email && (
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                    {selectedLog.performedBy.email}
                  </span>
                )}
              </div>
              <div>
                <span className="text-slate-400 dark:text-slate-500 block mb-0.5">Timestamp</span>
                <span className="font-mono text-slate-800 dark:text-slate-200">
                  {new Date(selectedLog.createdAt).toLocaleString()}
                </span>
              </div>
              <div>
                <span className="text-slate-400 dark:text-slate-500 block mb-0.5">IP Address</span>
                <span className="font-mono text-slate-800 dark:text-slate-200">
                  {selectedLog.ipAddress || '127.0.0.1'}
                </span>
              </div>
            </div>

            {/* Structured Activity Fields */}
            {selectedDetailEntries.length > 0 && (
              <div>
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                  Activity Summary
                </span>
                <div className="divide-y divide-slate-100 dark:divide-dark-border rounded-xl border border-slate-200 dark:border-dark-border bg-white dark:bg-dark-card">
                  {selectedDetailEntries.map(([key, value]) => (
                    <div
                      key={key}
                      className="flex items-start justify-between gap-4 px-3.5 py-2 text-xs"
                    >
                      <span className="text-slate-500 dark:text-slate-400 font-medium shrink-0">
                        {formatDetailKey(key)}
                      </span>
                      <span className="text-slate-900 dark:text-slate-100 font-mono text-right break-all">
                        {formatDetailValue(value)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* JSON Code Viewer */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Raw Event Payload (JSON)
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleCopyJson}
                  className="h-7 text-xs px-2.5"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 mr-1 text-slate-600 dark:text-slate-300" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 mr-1" /> Copy JSON
                    </>
                  )}
                </Button>
              </div>
              <pre className="p-3 bg-slate-900 text-slate-100 rounded-xl text-xs font-mono overflow-x-auto max-h-64 select-text border border-slate-800">
                {selectedParsedDetails
                  ? typeof selectedParsedDetails === 'object'
                    ? JSON.stringify(selectedParsedDetails, null, 2)
                    : String(selectedParsedDetails)
                  : '{}'}
              </pre>
            </div>

            <div className="flex justify-end pt-2">
              <Button variant="secondary" onClick={() => setSelectedLog(null)}>
                Close
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
