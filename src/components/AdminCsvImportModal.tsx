import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileSpreadsheet,
  History,
  Info,
  RefreshCcw,
  Upload,
  X,
} from 'lucide-react';
import type {
  CsvImportCommitResponse,
  CsvImportLogEntry,
  CsvImportMode,
  CsvImportPreviewResponse,
  Product,
} from '../types';
import { MAX_CSV_BYTES, MAX_CSV_ROWS, buildCsvTemplate, buildProductsCsv } from '../lib/product-csv';

interface AdminCsvImportModalProps {
  products: Product[];
  isLoadingProducts?: boolean;
  productsLoadError?: boolean;
  onRetryLoadProducts?: () => void;
  onClose: () => void;
  onImported: (message: string) => void;
}

function downloadTextFile(content: string, filename: string) {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function httpErrorFallback(status: number, actionLabel: string): string {
  if (status === 413) return 'Ukuran file melebihi batas pengiriman server (maks 2 MB).';
  if (status === 429) return 'Terlalu banyak permintaan impor CSV. Tunggu beberapa menit sebelum mencoba lagi.';
  if (status === 401 || status === 403) return 'Sesi admin berakhir. Masuk ulang lalu coba kembali.';
  return `Gagal ${actionLabel} (kode ${status}).`;
}

export default function AdminCsvImportModal({
  products,
  isLoadingProducts = false,
  productsLoadError = false,
  onRetryLoadProducts,
  onClose,
  onImported,
}: AdminCsvImportModalProps) {
  const [mode, setMode] = useState<CsvImportMode>('upsert');
  const [csvText, setCsvText] = useState('');
  const [filename, setFilename] = useState('');
  const [fileSize, setFileSize] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const [isPreviewLoading, setIsPreviewLoading] = useState(false);
  const [preview, setPreview] = useState<CsvImportPreviewResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState('');

  const [isCommitting, setIsCommitting] = useState(false);
  const [commitResult, setCommitResult] = useState<CsvImportCommitResponse | null>(null);

  const [logs, setLogs] = useState<CsvImportLogEntry[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const previewAbortRef = useRef<AbortController | null>(null);
  const isCommittingRef = useRef(isCommitting);
  isCommittingRef.current = isCommitting;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const fetchLogs = useCallback(async (signal?: AbortSignal) => {
    setLoadingLogs(true);
    try {
      const res = await fetch('/api/admin/products/import-logs', { signal });
      if (!res.ok) return;
      const data: unknown = await res.json().catch(() => null);
      if (!signal?.aborted && Array.isArray(data)) {
        setLogs(data as CsvImportLogEntry[]);
      }
    } catch {
      // Non-fatal; history panel stays empty if offline
    } finally {
      if (!signal?.aborted) setLoadingLogs(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void fetchLogs(controller.signal);
    return () => {
      controller.abort();
      previewAbortRef.current?.abort();
    };
  }, [fetchLogs]);

  // Body scroll lock, initial focus move, Tab focus trap, Escape dismiss, and focus restoration
  useEffect(() => {
    returnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isCommittingRef.current) {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab' || !dialogRef.current) return;
      const focusable = [
        ...dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ];
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
      returnFocusRef.current?.focus();
    };
  }, []);

  const runPreview = useCallback(
    async (text: string, name: string, targetMode: CsvImportMode) => {
      previewAbortRef.current?.abort();
      const controller = new AbortController();
      previewAbortRef.current = controller;

      setIsPreviewLoading(true);
      setErrorMessage('');
      setCommitResult(null);

      try {
        const res = await fetch('/api/admin/products/import-csv', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            csvText: text,
            filename: name,
            mode: targetMode,
            dryRun: true,
          }),
          signal: controller.signal,
        });
        const data = await res.json().catch(() => null);
        if (controller.signal.aborted) return;
        if (!res.ok || !data) {
          setPreview(null);
          setErrorMessage(
            (data && typeof data.error === 'string' && data.error)
              || httpErrorFallback(res.status, 'memvalidasi file CSV'),
          );
          return;
        }
        setPreview(data as CsvImportPreviewResponse);
      } catch {
        if (!controller.signal.aborted) {
          setPreview(null);
          setErrorMessage('Gagal terhubung ke server saat memvalidasi CSV.');
        }
      } finally {
        if (!controller.signal.aborted) setIsPreviewLoading(false);
      }
    },
    [],
  );

  const handleModeChange = (nextMode: CsvImportMode) => {
    if (nextMode === mode || isCommitting) return;
    setMode(nextMode);
    if (csvText && filename) {
      void runPreview(csvText, filename, nextMode);
    }
  };

  const handleFileSelect = async (file: File | null | undefined) => {
    if (!file) return;
    setErrorMessage('');
    setCommitResult(null);

    if (file.size === 0) {
      setErrorMessage('File CSV kosong.');
      return;
    }
    if (file.size > MAX_CSV_BYTES) {
      setErrorMessage('Ukuran file CSV melebihi batas maksimal 2 MB.');
      return;
    }

    try {
      const text = await file.text();
      setCsvText(text);
      setFilename(file.name);
      setFileSize(file.size);
      await runPreview(text, file.name, mode);
    } catch {
      setErrorMessage('Tidak dapat membaca isi file CSV.');
    }
  };

  const clearLoadedFile = () => {
    previewAbortRef.current?.abort();
    setCsvText('');
    setFilename('');
    setFileSize(0);
    setPreview(null);
    setErrorMessage('');
    setCommitResult(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleCommitImport = async () => {
    if (!csvText || !preview || preview.summary.validRows === 0 || isCommitting) return;
    setIsCommitting(true);
    setErrorMessage('');

    try {
      const res = await fetch('/api/admin/products/import-csv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          csvText,
          filename: filename || 'import.csv',
          mode,
          dryRun: false,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        setErrorMessage(
          (data && typeof data.error === 'string' && data.error)
            || httpErrorFallback(res.status, 'menjalankan impor CSV'),
        );
        return;
      }

      const result = data as CsvImportCommitResponse;
      setCommitResult(result);
      void fetchLogs();

      const parts: string[] = [];
      if (result.createdCount > 0) parts.push(`${result.createdCount} produk ditambahkan`);
      if (result.updatedCount > 0) parts.push(`${result.updatedCount} produk diperbarui`);
      if (result.failedRows > 0) parts.push(`${result.failedRows} baris gagal`);
      onImported(`Impor CSV selesai: ${parts.join(', ') || '0 perubahan'}.`);
    } catch {
      setErrorMessage('Gagal terhubung ke server saat menjalankan impor CSV.');
    } finally {
      setIsCommitting(false);
    }
  };

  const handleExportCatalog = () => {
    if (isLoadingProducts || productsLoadError || products.length === 0) return;
    const csv = buildProductsCsv(products);
    const stamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(csv, `nakulagarage-katalog-${stamp}.csv`);
  };

  const handleDownloadTemplate = () => {
    downloadTextFile(buildCsvTemplate(), 'nakulagarage-template-produk.csv');
  };

  const exportDisabled = isLoadingProducts || productsLoadError || products.length === 0;

  return (
    <div
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-6 z-50 overflow-hidden"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isCommitting) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="csv-import-modal-title"
        className="bg-white border border-slate-200 rounded-2xl w-full max-w-5xl max-h-[calc(100dvh-1.25rem)] shadow-2xl flex flex-col min-h-0"
      >
        {/* Header */}
        <div className="p-4 sm:p-6 border-b border-slate-200 flex justify-between items-start gap-3 bg-slate-50 rounded-t-2xl">
          <div className="min-w-0">
            <h3
              id="csv-import-modal-title"
              className="text-sm sm:text-base font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2"
            >
              <FileSpreadsheet className="w-5 h-5 text-brand shrink-0" />
              <span>Import / Export Katalog CSV</span>
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Tambah banyak produk, migrasi kode SKU internal, atau perbarui stok &amp; harga sekaligus via file CSV.
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            disabled={isCommitting}
            aria-label="Tutup modal impor CSV"
            onClick={onClose}
            className="min-h-11 min-w-11 grid place-items-center text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg transition cursor-pointer shrink-0 disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain touch-pan-y [-webkit-overflow-scrolling:touch] p-4 sm:p-6 space-y-5">
          {/* 1. Quick Action Bar + Migration Tip */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <p className="text-xs font-bold text-slate-900 uppercase tracking-wider">Template &amp; Export Katalog</p>
                <p className="text-xs text-slate-600 mt-0.5">
                  File mendukung pemisah koma (<code className="font-mono">,</code>) maupun titik koma (<code className="font-mono">;</code>) dari Excel Indonesia &amp; Google Sheets.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="min-h-11 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-800 inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Download className="w-4 h-4 text-slate-600" /> Download Template CSV
                </button>
                <button
                  type="button"
                  disabled={exportDisabled}
                  onClick={handleExportCatalog}
                  className="min-h-11 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  {isLoadingProducts ? (
                    <>
                      <RefreshCcw className="w-4 h-4 animate-spin" /> Memuat katalog admin...
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" /> Export Katalog CSV ({products.length} item)
                    </>
                  )}
                </button>
              </div>
            </div>

            {productsLoadError && (
              <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900">
                <span className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  Data katalog admin (termasuk SKU internal) gagal dimuat. Export dinonaktifkan agar tidak mengekspor data yang tidak lengkap.
                </span>
                {onRetryLoadProducts && (
                  <button
                    type="button"
                    onClick={onRetryLoadProducts}
                    className="min-h-11 px-3 py-1.5 rounded-lg border border-amber-300 bg-white hover:bg-amber-100 font-bold text-amber-900 cursor-pointer shrink-0"
                  >
                    Muat Ulang
                  </button>
                )}
              </div>
            )}

            <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs text-slate-600">
              <Info className="w-4 h-4 text-brand shrink-0 mt-0.5" aria-hidden="true" />
              <p className="leading-relaxed">
                <strong className="text-slate-800">Tips migrasi SKU lama:</strong> Klik <em>Export Katalog CSV</em>, pindahkan kode internal toko dari kolom <code className="font-mono text-slate-800">partNumber</code> ke kolom <code className="font-mono text-slate-800">sku</code> di Excel/Google Sheets, lalu unggah kembali di sini. Produk dicocokkan lewat kolom <code className="font-mono text-slate-800">id</code> dan foto yang sudah diunggah tetap aman. Hapus kolom <code className="font-mono text-slate-800">stock</code> atau <code className="font-mono text-slate-800">price</code> jika tidak ingin menimpa stok/harga terbaru saat merapikan SKU.
              </p>
            </div>
          </div>

          {/* 2. Mode Selector */}
          <div className="space-y-2">
            <p className="text-xs font-bold text-slate-800 uppercase tracking-wider">Pilih Mode Impor</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="group" aria-label="Mode impor CSV">
              <button
                type="button"
                aria-pressed={mode === 'upsert'}
                disabled={isCommitting}
                onClick={() => handleModeChange('upsert')}
                className={`min-h-11 text-left rounded-xl border p-3.5 transition cursor-pointer ${
                  mode === 'upsert'
                    ? 'border-brand bg-red-50/40 ring-1 ring-brand'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900">Tambah &amp; Perbarui Produk</span>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${mode === 'upsert' ? 'bg-brand text-white' : 'bg-slate-100 text-slate-500'}`}>
                    upsert
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                  Menambah produk baru sekaligus memperbarui data produk yang cocok berdasarkan <code className="font-mono">id</code> atau <code className="font-mono">sku</code>.
                </p>
              </button>

              <button
                type="button"
                aria-pressed={mode === 'stock_price'}
                disabled={isCommitting}
                onClick={() => handleModeChange('stock_price')}
                className={`min-h-11 text-left rounded-xl border p-3.5 transition cursor-pointer ${
                  mode === 'stock_price'
                    ? 'border-brand bg-red-50/40 ring-1 ring-brand'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900">Update Stok &amp; Harga Saja</span>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${mode === 'stock_price' ? 'bg-brand text-white' : 'bg-slate-100 text-slate-500'}`}>
                    stock_price
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                  Pembaruan cepat khusus kolom stok, harga, dan diskon untuk SKU/ID yang sudah ada tanpa mengubah nama, deskripsi, atau foto.
                </p>
              </button>
            </div>
          </div>

          {/* 3. File Picker / Dropzone */}
          <div className="space-y-2">
            <label htmlFor="csv-upload-input" className="text-xs font-bold text-slate-800 uppercase tracking-wider block">
              Unggah File CSV (Maks 2 MB / {MAX_CSV_ROWS} baris)
            </label>
            <input
              ref={fileInputRef}
              id="csv-upload-input"
              type="file"
              accept=".csv,text/csv"
              disabled={isCommitting}
              onChange={(e) => {
                const selected = e.target.files?.[0];
                e.target.value = '';
                void handleFileSelect(selected);
              }}
              className="hidden"
            />
            <div
              onDragOver={(e) => {
                e.preventDefault();
                if (!isCommitting) setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                if (!isCommitting) void handleFileSelect(e.dataTransfer.files?.[0]);
              }}
              className={`rounded-xl border-2 border-dashed p-5 transition ${
                isDragging
                  ? 'border-brand bg-red-50/40'
                  : 'border-slate-300 bg-slate-50 hover:border-slate-400'
              }`}
            >
              {!filename ? (
                <div className="flex flex-col items-center text-center gap-2">
                  <div className="w-11 h-11 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-500">
                    <Upload className="w-5 h-5" />
                  </div>
                  <p className="text-xs font-bold text-slate-800">
                    Seret file CSV ke sini atau pilih dari perangkat
                  </p>
                  <p className="text-[11px] font-mono text-slate-500">
                    Format .csv • Maksimal 2 MB dan {MAX_CSV_ROWS} baris produk
                  </p>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-1 min-h-11 px-4 py-2 rounded-lg bg-white border border-slate-300 hover:border-brand hover:text-brand text-xs font-bold text-slate-700 transition cursor-pointer"
                  >
                    Pilih File CSV
                  </button>
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-brand shrink-0">
                      <FileSpreadsheet className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 truncate">{filename}</p>
                      <p className="text-[11px] font-mono text-slate-500">
                        {formatBytes(fileSize)}
                        {isPreviewLoading ? ' • Memvalidasi...' : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isCommitting || isPreviewLoading}
                      onClick={() => fileInputRef.current?.click()}
                      className="min-h-11 px-3.5 py-2 rounded-lg bg-white border border-slate-300 hover:border-brand text-xs font-bold text-slate-700 transition cursor-pointer disabled:opacity-50"
                    >
                      Ganti File
                    </button>
                    <button
                      type="button"
                      disabled={isCommitting}
                      onClick={clearLoadedFile}
                      className="min-h-11 px-3.5 py-2 rounded-lg bg-white border border-slate-200 hover:bg-red-50 hover:text-red-700 text-xs font-bold text-slate-600 transition cursor-pointer disabled:opacity-50"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Error alert */}
          {errorMessage && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Commit Result Banner */}
          {commitResult && (
            <div
              role="status"
              className={`rounded-xl border p-4 space-y-2 text-xs ${
                commitResult.status === 'FAILED'
                  ? 'border-red-200 bg-red-50 text-red-800'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-900'
              }`}
            >
              <div className="flex items-center gap-2 font-bold">
                {commitResult.status === 'FAILED' ? (
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                )}
                <span>
                  {commitResult.status === 'FAILED'
                    ? 'Impor selesai tanpa baris yang berhasil disimpan.'
                    : 'Impor CSV berhasil diproses dan katalog telah disegarkan.'}
                </span>
              </div>
              <p className="font-mono text-[11px] tabular-nums">
                Total: {commitResult.totalRows} baris • Tambah baru: {commitResult.createdCount} • Diperbarui: {commitResult.updatedCount} • Gagal: {commitResult.failedRows}
              </p>
              {commitResult.errors.length > 0 && (
                <ul className="mt-2 space-y-1 border-t border-black/10 pt-2 font-mono text-[11px]">
                  {commitResult.errors.slice(0, 10).map((err, idx) => (
                    <li key={idx}>
                      Baris {err.rowNumber}{err.sku ? ` (${err.sku})` : ''}: {err.message}
                    </li>
                  ))}
                  {commitResult.errors.length > 10 && (
                    <li className="italic">...dan {commitResult.errors.length - 10} error lainnya.</li>
                  )}
                </ul>
              )}
            </div>
          )}

          {/* 4. Preview Summary & Table */}
          {isPreviewLoading && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 flex items-center justify-center gap-2 text-xs font-mono text-slate-600">
              <RefreshCcw className="w-4 h-4 animate-spin text-brand" />
              <span>Memeriksa format CSV dan mencocokkan katalog...</span>
            </div>
          )}

          {preview && !isPreviewLoading && (
            <div className="space-y-3">
              {preview.unknownHeaders && preview.unknownHeaders.length > 0 && (
                <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    <strong>Header tidak dikenali diabaikan:</strong>{' '}
                    <span className="font-mono">{preview.unknownHeaders.join(', ')}</span>. Periksa ejaan kolom jika ada data yang seharusnya ikut terimpor.
                  </p>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p className="text-[10px] font-mono uppercase text-slate-500">Total Baris</p>
                  <p className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-0.5">{preview.summary.totalRows}</p>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                  <p className="text-[10px] font-mono uppercase text-emerald-700">Tambah Baru</p>
                  <p className="text-lg font-bold font-mono tabular-nums text-emerald-800 mt-0.5">{preview.summary.createCount}</p>
                </div>
                <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3">
                  <p className="text-[10px] font-mono uppercase text-blue-700">Perbarui</p>
                  <p className="text-lg font-bold font-mono tabular-nums text-blue-800 mt-0.5">{preview.summary.updateCount}</p>
                </div>
                <div className="rounded-xl border border-red-200 bg-red-50/70 p-3">
                  <p className="text-[10px] font-mono uppercase text-red-700">Error</p>
                  <p className="text-lg font-bold font-mono tabular-nums text-red-800 mt-0.5">{preview.summary.errorCount}</p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <div className="max-h-64 overflow-auto">
                  <table className="w-full min-w-[760px] text-left border-collapse text-xs">
                    <thead className="sticky top-0 bg-slate-100 border-b border-slate-200 text-[10px] font-mono uppercase text-slate-600">
                      <tr>
                        <th className="py-2.5 px-3">Baris</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3">SKU</th>
                        <th className="py-2.5 px-3">Part Number</th>
                        <th className="py-2.5 px-3">Nama</th>
                        <th className="py-2.5 px-3 text-right">Harga</th>
                        <th className="py-2.5 px-3 text-right">Stok</th>
                        <th className="py-2.5 px-3">Keterangan / Error</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {preview.rows.map((row) => {
                        const priceChanged =
                          row.action === 'update' &&
                          typeof row.previousPrice === 'number' &&
                          typeof row.price === 'number' &&
                          row.price !== row.previousPrice;
                        const stockChanged =
                          row.action === 'update' &&
                          typeof row.previousStock === 'number' &&
                          typeof row.stock === 'number' &&
                          row.stock !== row.previousStock;

                        return (
                          <tr
                            key={row.rowNumber}
                            className={row.action === 'error' ? 'bg-red-50/40' : 'hover:bg-slate-50'}
                          >
                            <td className="py-2 px-3 font-mono tabular-nums text-slate-500">{row.rowNumber}</td>
                            <td className="py-2 px-3">
                              <span
                                className={`inline-block px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                                  row.action === 'create'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : row.action === 'update'
                                    ? 'bg-blue-100 text-blue-800'
                                    : 'bg-red-100 text-red-800'
                                }`}
                              >
                                {row.action === 'create' ? 'Tambah' : row.action === 'update' ? 'Perbarui' : 'Error'}
                              </span>
                            </td>
                            <td className="py-2 px-3 font-mono text-slate-800 whitespace-nowrap">{row.sku || '-'}</td>
                            <td className="py-2 px-3 font-mono text-slate-600 whitespace-nowrap">{row.partNumber || '-'}</td>
                            <td className="py-2 px-3 text-slate-900 font-medium max-w-[200px] truncate" title={row.name || ''}>
                              {row.name || '-'}
                            </td>
                            <td className="py-2 px-3 font-mono tabular-nums text-right whitespace-nowrap text-slate-800">
                              {priceChanged ? (
                                <span className="inline-flex items-center gap-1">
                                  <span className="text-slate-400 line-through">Rp {row.previousPrice!.toLocaleString('id-ID')}</span>
                                  <span className="text-blue-700 font-bold">&rarr; Rp {row.price!.toLocaleString('id-ID')}</span>
                                </span>
                              ) : typeof row.price === 'number' ? (
                                `Rp ${row.price.toLocaleString('id-ID')}`
                              ) : (
                                '-'
                              )}
                            </td>
                            <td className="py-2 px-3 font-mono tabular-nums text-right whitespace-nowrap text-slate-800">
                              {stockChanged ? (
                                <span className="inline-flex items-center gap-1">
                                  <span className="text-slate-400">{row.previousStock}</span>
                                  <span className="text-blue-700 font-bold">&rarr; {row.stock}</span>
                                </span>
                              ) : typeof row.stock === 'number' ? (
                                row.stock
                              ) : (
                                '-'
                              )}
                            </td>
                            <td className={`py-2 px-3 text-[11px] max-w-[260px] ${row.action === 'error' ? 'text-red-700 font-medium' : 'text-slate-600'}`}>
                              {row.message}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 5. Riwayat Impor Terakhir */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <History className="w-4 h-4 text-slate-500" /> Riwayat Impor Terakhir
              </h4>
              <button
                type="button"
                disabled={loadingLogs}
                onClick={() => void fetchLogs()}
                className="min-h-11 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-mono text-slate-600 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCcw className={`w-3.5 h-3.5 ${loadingLogs ? 'animate-spin' : ''}`} /> Segarkan
              </button>
            </div>

            {loadingLogs && logs.length === 0 ? (
              <p className="text-xs font-mono text-slate-400 py-3 text-center">Memuat riwayat impor...</p>
            ) : logs.length === 0 ? (
              <p className="text-xs font-mono text-slate-400 italic py-3 text-center">Belum ada riwayat impor CSV.</p>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {logs.map((log) => {
                  const isExpanded = expandedLogId === log.id;
                  return (
                    <div key={log.id} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-mono font-bold text-slate-800 truncate">{log.filename}</p>
                          <p className="text-[10px] font-mono text-slate-400">
                            {new Date(log.createdAt).toLocaleString('id-ID')}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 font-mono tabular-nums text-[11px]">
                          <span className="text-emerald-700 font-bold">{log.successRows} sukses</span>
                          {log.failedRows > 0 && (
                            <span className="text-red-600 font-bold">{log.failedRows} gagal</span>
                          )}
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              log.status === 'COMPLETED'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : log.status === 'FAILED'
                                ? 'bg-red-50 text-red-700 border border-red-200'
                                : 'bg-amber-50 text-amber-700 border border-amber-200'
                            }`}
                          >
                            {log.status}
                          </span>
                          {log.errors.length > 0 && (
                            <button
                              type="button"
                              aria-label={isExpanded ? 'Sembunyikan detail error impor' : 'Lihat detail error impor'}
                              aria-expanded={isExpanded}
                              onClick={() => setExpandedLogId(isExpanded ? null : log.id)}
                              className="min-h-11 min-w-11 grid place-items-center text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
                            >
                              {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                            </button>
                          )}
                        </div>
                      </div>
                      {isExpanded && log.errors.length > 0 && (
                        <ul className="mt-2 pt-2 border-t border-slate-100 space-y-1 font-mono text-[10px] text-red-700">
                          {log.errors.slice(0, 10).map((err, idx) => (
                            <li key={idx}>
                              {err.rowNumber ? `Baris ${err.rowNumber}` : 'Baris'}{err.sku ? ` (${err.sku})` : ''}: {err.message}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 sm:p-5 border-t border-slate-200 bg-slate-50 rounded-b-2xl flex flex-col-reverse sm:flex-row justify-end gap-2.5">
          <button
            type="button"
            disabled={isCommitting}
            onClick={onClose}
            className="min-h-11 px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700 transition cursor-pointer disabled:opacity-50"
          >
            {commitResult ? 'Tutup' : 'Batal'}
          </button>
          <button
            type="button"
            disabled={
              isCommitting ||
              isPreviewLoading ||
              !preview ||
              preview.summary.validRows === 0 ||
              Boolean(commitResult)
            }
            onClick={() => void handleCommitImport()}
            className="min-h-11 px-6 py-2.5 rounded-xl bg-brand hover:bg-brand-hover disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 transition cursor-pointer"
          >
            {isCommitting ? (
              <>
                <RefreshCcw className="w-4 h-4 animate-spin" /> Menjalankan Impor...
              </>
            ) : (
              <>
                <Upload className="w-4 h-4" /> Jalankan Impor ({preview?.summary.validRows ?? 0} baris)
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
