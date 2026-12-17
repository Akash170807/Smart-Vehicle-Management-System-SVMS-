import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Eye,
  FileCheck2,
  Plus,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import type {
  DocumentType,
  Driver,
  FleetDocument,
  UserRole,
  Vehicle,
} from '../types/svms';
import { daysUntil, formatShortDate, getExpiryStatus } from '../utils/fleetMetrics';
import { getExpiryTone, SemanticStatus } from './StatusText';

interface DocumentsViewProps {
  role: UserRole;
  vehicles: Vehicle[];
  drivers: Driver[];
  documents: FleetDocument[];
  initialOpenCreate?: boolean;
  onConsumeQuickAction?: () => void;
  onCreateDocument: (payload: Partial<FleetDocument>) => Promise<void>;
  onDeleteDocument: (id: string) => Promise<void>;
}

const DOC_TYPES: DocumentType[] = [
  'RC',
  'Insurance',
  'PUC',
  'Driving Licence',
  'Fitness Certificate',
];

export function DocumentsView({
  role,
  vehicles,
  drivers,
  documents,
  initialOpenCreate,
  onConsumeQuickAction,
  onCreateDocument,
  onDeleteDocument,
}: DocumentsViewProps) {
  const [typeFilter, setTypeFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [uploadOpen, setUploadOpen] = useState<boolean>(Boolean(initialOpenCreate));
  const [inspectDoc, setInspectDoc] = useState<FleetDocument | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [title, setTitle] = useState('');
  const [docType, setDocType] = useState<DocumentType>('Insurance');
  const [relatedType, setRelatedType] = useState<'vehicle' | 'driver'>('vehicle');
  const [relatedId, setRelatedId] = useState(vehicles[0]?.id || '');
  const [documentNumber, setDocumentNumber] = useState('');
  const [issueDate, setIssueDate] = useState('2026-12-01');
  const [expiryDate, setExpiryDate] = useState('2027-12-01');
  const [fileName, setFileName] = useState('compliance_document.pdf');
  const [fileSizeKb, setFileSizeKb] = useState(340);
  const [notes, setNotes] = useState('');

  const alertDocs = useMemo(
    () => documents.filter((d) => getExpiryStatus(d.expiryDate) !== 'Valid'),
    [documents]
  );

  const filtered = useMemo(() => {
    return documents.filter((d) => {
      const st = getExpiryStatus(d.expiryDate);
      const matchType = typeFilter === 'All' || d.docType === typeFilter;
      const matchStatus = statusFilter === 'All' || st === statusFilter;
      return matchType && matchStatus;
    });
  }, [documents, typeFilter, statusFilter]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setFileName(file.name);
      setFileSizeKb(Math.max(12, Math.round(file.size / 1024)));
      if (!title) {
        setTitle(file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' '));
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onCreateDocument({
        title,
        docType,
        relatedType,
        relatedId,
        documentNumber,
        issueDate,
        expiryDate,
        fileName,
        fileSizeKb,
        notes,
      });
      setUploadOpen(false);
      setTitle('');
      setDocumentNumber('');
      setNotes('');
      onConsumeQuickAction?.();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Compliance &amp; Document Vault
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Centralized tracking for RC, Insurance, PUC, Driving Licences, and Fitness Certificates.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (!relatedId && vehicles[0]) setRelatedId(vehicles[0].id);
            setUploadOpen(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B162C] dark:bg-cyan-600 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-cyan-500 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4 text-cyan-400 dark:text-white" />
          Upload Document
        </button>
      </div>

      {/* Expiry Alert System */}
      {alertDocs.length > 0 && (
        <div className="rounded-2xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 p-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-red-700 dark:text-red-400 shrink-0 mt-0.5" />
            <div className="flex-1">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Expiry Alert System ({alertDocs.length} Documents Require Attention)
              </h2>
              <div className="mt-2 grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                {alertDocs.map((doc) => {
                  const st = getExpiryStatus(doc.expiryDate);
                  const diff = daysUntil(doc.expiryDate);
                  return (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between rounded-xl bg-white dark:bg-[#0D182D] px-3 py-2 border border-red-200/80 dark:border-red-900/60"
                    >
                      <span className="truncate pr-2 text-slate-800 dark:text-slate-200">
                        <strong className="text-slate-900 dark:text-white">{doc.docType}:</strong> {doc.relatedLabel}
                      </span>
                      <SemanticStatus
                        label={diff < 0 ? `Expired (${Math.abs(diff)}d ago)` : `${st} (${diff}d)`}
                        tone={getExpiryTone(st)}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900">
          {['All', ...DOC_TYPES].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTypeFilter(t)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                typeFilter === t
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900">
          {['All', 'Valid', 'Expiring Soon', 'Expired'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Documents Table */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <th className="py-3 px-4">Document &amp; Number</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Assigned Entity</th>
                <th className="py-3 px-4">Expiry Date</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {filtered.map((doc) => {
                const st = getExpiryStatus(doc.expiryDate);
                return (
                  <tr key={doc.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900 dark:text-white">{doc.title}</div>
                      <div className="font-mono text-xs text-slate-500 dark:text-slate-400">
                        {doc.documentNumber} · {doc.fileName}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs font-medium text-slate-700 dark:text-slate-300">
                      {doc.docType}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-700 dark:text-slate-300">{doc.relatedLabel}</td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-800 dark:text-slate-200 tabular-nums">
                      {formatShortDate(doc.expiryDate)}
                    </td>
                    <td className="py-3.5 px-4">
                      <SemanticStatus label={st} tone={getExpiryTone(st)} />
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setInspectDoc(doc)}
                          className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-cyan-700 dark:hover:text-cyan-300 hover:bg-cyan-50 dark:hover:bg-cyan-950/60"
                          aria-label={`View ${doc.title}`}
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        {(role === 'admin' || role === 'owner') && (
                          <button
                            type="button"
                            onClick={() => onDeleteDocument(doc.id)}
                            className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                            aria-label={`Delete ${doc.title}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Upload Document Modal */}
      {uploadOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Upload Compliance Document
              </h2>
              <button
                type="button"
                onClick={() => {
                  setUploadOpen(false);
                  onConsumeQuickAction?.();
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <label className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-5 cursor-pointer hover:border-cyan-500 transition-colors">
                <UploadCloud className="h-7 w-7 text-cyan-700 dark:text-cyan-400" />
                <span className="mt-2 text-xs font-semibold text-slate-900 dark:text-white">
                  Select PDF or Image Document ({fileName})
                </span>
                <span className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Attaches file metadata ({fileSizeKb} KB) to vault entry
                </span>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Document Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Annual Commercial Insurance"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Document Category
                  </label>
                  <select
                    value={docType}
                    onChange={(e) => {
                      const val = e.target.value as DocumentType;
                      setDocType(val);
                      if (val === 'Driving Licence') {
                        setRelatedType('driver');
                        if (drivers[0]) setRelatedId(drivers[0].id);
                      } else {
                        setRelatedType('vehicle');
                        if (vehicles[0]) setRelatedId(vehicles[0].id);
                      }
                    }}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  >
                    {DOC_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Linked {relatedType === 'driver' ? 'Driver' : 'Vehicle'}
                  </label>
                  <select
                    value={relatedId}
                    onChange={(e) => setRelatedId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  >
                    {relatedType === 'vehicle'
                      ? vehicles.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.registrationNumber} · {v.name}
                          </option>
                        ))
                      : drivers.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.driverCode} · {d.name}
                          </option>
                        ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Document / Policy Number *
                  </label>
                  <input
                    type="text"
                    required
                    value={documentNumber}
                    onChange={(e) => setDocumentNumber(e.target.value)}
                    placeholder="POL-2026-4410"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono uppercase text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Issue Date
                  </label>
                  <input
                    type="date"
                    required
                    value={issueDate}
                    onChange={(e) => setIssueDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Expiry Date
                  </label>
                  <input
                    type="date"
                    required
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Compliance Notes
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional inspection or policy remarks"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setUploadOpen(false);
                    onConsumeQuickAction?.();
                  }}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-lg bg-[#0B162C] dark:bg-cyan-600 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-cyan-500 disabled:opacity-60"
                >
                  {submitting ? 'Uploading...' : 'Save to Vault'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inspect Document Modal */}
      {inspectDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 bg-[#0B162C] text-white">
              <div className="flex items-center gap-2.5">
                <FileCheck2 className="h-5 w-5 text-cyan-400" />
                <div>
                  <span className="text-[11px] text-cyan-300">{inspectDoc.docType}</span>
                  <h2 className="font-display text-base font-bold">{inspectDoc.title}</h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectDoc(null)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Document Number</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white">
                  {inspectDoc.documentNumber}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Assigned Entity</span>
                <span className="font-medium text-slate-900 dark:text-white">{inspectDoc.relatedLabel}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Issue Date</span>
                <span className="font-mono text-slate-900 dark:text-slate-200">
                  {formatShortDate(inspectDoc.issueDate)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Expiry Date</span>
                <span className="font-mono text-slate-900 dark:text-slate-200">
                  {formatShortDate(inspectDoc.expiryDate)}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500 dark:text-slate-400">Compliance Status</span>
                <SemanticStatus
                  label={getExpiryStatus(inspectDoc.expiryDate)}
                  tone={getExpiryTone(getExpiryStatus(inspectDoc.expiryDate))}
                />
              </div>
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
                <p className="font-mono text-slate-800 dark:text-slate-200">
                  File: {inspectDoc.fileName} ({inspectDoc.fileSizeKb} KB)
                </p>
                {inspectDoc.notes && <p className="mt-1.5">{inspectDoc.notes}</p>}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
