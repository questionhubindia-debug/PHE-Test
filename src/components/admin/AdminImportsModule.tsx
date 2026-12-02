import { useCallback, useEffect, useState, type ChangeEvent } from 'react';
import { adminApi } from '../../lib/adminApi.ts';
import type { AdminSubject, AdminTopic, ImportJob, ImportJobRow } from '../../types/admin.ts';

interface AdminImportsModuleProps {
  onCatalogChanged: () => void;
  onNotify: (msg: string) => void;
}

const MAPPING_FIELDS: Array<{ key: string; label: string; required?: boolean }> = [
  { key: 'question_text', label: 'Question text', required: true },
  { key: 'option_a', label: 'Option A', required: true },
  { key: 'option_b', label: 'Option B', required: true },
  { key: 'option_c', label: 'Option C', required: true },
  { key: 'option_d', label: 'Option D', required: true },
  { key: 'correct_option', label: 'Correct option (A–D)', required: true },
  { key: 'subject', label: 'Subject' },
  { key: 'topic', label: 'Topic' },
  { key: 'difficulty', label: 'Difficulty' },
  { key: 'marks', label: 'Marks' },
  { key: 'negative_marks', label: 'Negative marks' },
  { key: 'explanation', label: 'Explanation' },
];

export function AdminImportsModule({ onCatalogChanged, onNotify }: AdminImportsModuleProps) {
  const [subTab, setSubTab] = useState<'csv' | 'pdf' | 'history'>('csv');
  const [subjects, setSubjects] = useState<AdminSubject[]>([]);
  const [topics, setTopics] = useState<AdminTopic[]>([]);
  const [jobs, setJobs] = useState<ImportJob[]>([]);
  const [activeReviewJob, setActiveReviewJob] = useState<ImportJob | null>(null);

  // CSV/XLSX state
  const [csvFileName, setCsvFileName] = useState('');
  const [csvBase64, setCsvBase64] = useState<string | undefined>(undefined);
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [csvPreviewRows, setCsvPreviewRows] = useState<Array<Record<string, string>>>([]);
  const [csvTotalRows, setCsvTotalRows] = useState(0);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [targetStatus, setTargetStatus] = useState<'draft' | 'pending_review'>('draft');
  const [defaultSubject, setDefaultSubject] = useState('Anatomy & Physiology');
  const [defaultTopic, setDefaultTopic] = useState('Anatomy');
  const [busy, setBusy] = useState(false);

  // PDF state
  const [pdfFileName, setPdfFileName] = useState('');
  const [pdfBase64, setPdfBase64] = useState('');

  // Editable state for row review
  const [rowDrafts, setRowDrafts] = useState<Record<string, Partial<ImportJobRow>>>({});

  const loadMeta = useCallback(async () => {
    try {
      const [tax, jobRes] = await Promise.all([
        adminApi.getSubjectsAndTopics(),
        adminApi.listImportJobs(),
      ]);
      setSubjects(tax.subjects);
      setTopics(tax.topics);
      setJobs(jobRes.jobs);
      if (tax.subjects[0]) setDefaultSubject(tax.subjects[0].name);
      if (tax.topics[0]) setDefaultTopic(tax.topics[0].name);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load import history.');
    }
  }, [onNotify]);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  async function handleDownloadSample() {
    try {
      const csv = await adminApi.downloadSampleCsv();
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'pe-cbt-sample-questions.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      onNotify('Sample CSV template downloaded');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Download failed.');
    }
  }

  function handleDownloadErrorReport(job: ImportJob) {
    const problemRows = job.rows.filter((r) => r.review_status === 'error' || r.review_status === 'duplicate');
    if (problemRows.length === 0) {
      onNotify('No error or duplicate rows in this job.');
      return;
    }
    const header = 'row_number,status,question_text,errors,warnings';
    const lines = problemRows.map((r) =>
      [
        r.row_number,
        r.review_status,
        `"${r.question_text.replace(/"/g, '""')}"`,
        `"${r.validation_errors.join('; ').replace(/"/g, '""')}"`,
        `"${r.warnings.join('; ').replace(/"/g, '""')}"`,
      ].join(',')
    );
    const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `import-errors-${job.job_id.slice(0, 8)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify('Error report downloaded');
  }

  async function handleSpreadsheetFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      onNotify('Spreadsheet exceeds 5 MB limit.');
      return;
    }
    setBusy(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ''));
        reader.onerror = () => reject(new Error('Failed to read file.'));
        reader.readAsDataURL(file);
      });
      const preview = await adminApi.previewCsvImport({
        file_name: file.name,
        base64_content: base64,
      });
      setCsvFileName(file.name);
      setCsvBase64(base64);
      setCsvHeaders(preview.headers);
      setCsvPreviewRows(preview.preview_rows);
      setCsvTotalRows(preview.total_rows);
      setMapping(preview.suggested_mapping);
      onNotify(`Parsed ${preview.total_rows} rows from ${file.name}`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to parse spreadsheet.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCommitCsvImport() {
    if (!csvFileName || !csvBase64) return;
    setBusy(true);
    try {
      const res = await adminApi.commitCsvImport({
        file_name: csvFileName,
        base64_content: csvBase64,
        mapping,
        target_status: targetStatus,
        default_subject: defaultSubject,
        default_topic: defaultTopic,
        commit_valid: true,
      });
      setActiveReviewJob(res.job);
      onNotify(res.job.summary);
      await loadMeta();
      onCatalogChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Bulk import failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handlePdfFileSelect(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      onNotify('Please select a valid .pdf file.');
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      onNotify('PDF exceeds 12 MB limit.');
      return;
    }
    const base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ''));
      reader.onerror = () => reject(new Error('Failed to read PDF file.'));
      reader.readAsDataURL(file);
    });
    setPdfFileName(file.name);
    setPdfBase64(base64);
  }

  async function handleExtractPdf() {
    if (!pdfFileName || !pdfBase64) return;
    setBusy(true);
    try {
      const res = await adminApi.importPdf({
        file_name: pdfFileName,
        base64_pdf: pdfBase64,
        default_subject: defaultSubject,
        default_topic: defaultTopic,
      });
      setActiveReviewJob(res.job);
      onNotify(res.job.summary);
      await loadMeta();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'PDF extraction failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRowAction(
    jobId: string,
    row: ImportJobRow,
    action: 'accept_draft' | 'approve' | 'reject'
  ) {
    const draft = rowDrafts[row.row_id] ?? {};
    try {
      const res = await adminApi.updateImportRow(jobId, row.row_id, {
        action,
        question_text: draft.question_text ?? row.question_text,
        options: draft.options ?? row.options,
        correct_index: draft.correct_index !== undefined ? draft.correct_index : row.correct_index,
        topic: draft.topic ?? row.topic,
        difficulty: draft.difficulty ?? row.difficulty,
        explanation: draft.explanation ?? row.explanation,
      });
      setActiveReviewJob(res.job);
      await loadMeta();
      if (action !== 'reject') onCatalogChanged();
      onNotify(
        action === 'approve'
          ? 'Row approved and added to Question Bank'
          : action === 'accept_draft'
            ? 'Row saved as Draft in Question Bank'
            : 'Row rejected'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update row.');
    }
  }

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {/* Sub-navigation */}
      <div className="filter-row" style={{ marginBottom: 0 }}>
        <button
          type="button"
          className={`filter${subTab === 'csv' ? ' active' : ''}`}
          onClick={() => setSubTab('csv')}
        >
          CSV / Excel Bulk Import
        </button>
        <button
          type="button"
          className={`filter${subTab === 'pdf' ? ' active' : ''}`}
          onClick={() => setSubTab('pdf')}
        >
          PDF Question Importer (Gemini OCR)
        </button>
        <button
          type="button"
          className={`filter${subTab === 'history' ? ' active' : ''}`}
          onClick={() => setSubTab('history')}
        >
          Import History ({jobs.length})
        </button>
      </div>

      {/* 1. CSV / Excel Bulk Import */}
      {subTab === 'csv' && (
        <div className="panel" style={{ marginBottom: 0 }}>
          <div className="panel-head">
            <div>
              <h2>CSV / Excel Bulk Import</h2>
              <p className="muted" style={{ margin: '4px 0 0', fontSize: 12 }}>
                Upload .csv or .xlsx → Map columns → Validate &amp; detect duplicates → Import as Draft or Pending Review.
              </p>
            </div>
            <button type="button" className="outline-btn" onClick={() => void handleDownloadSample()}>
              ↓ Sample CSV template
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, marginBottom: 16 }}>
            <label className="block text-xs font-semibold text-slate-700">
              Upload CSV / XLSX (max 5 MB)
              <input
                type="file"
                accept=".csv,.xlsx"
                onChange={(e) => void handleSpreadsheetFile(e)}
                className="mt-1 block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-blue-700"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Default subject
              <select
                value={defaultSubject}
                onChange={(e) => setDefaultSubject(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
              >
                {subjects.map((s) => (
                  <option key={s.subject_id} value={s.name}>{s.name}</option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Default topic
              <select
                value={defaultTopic}
                onChange={(e) => setDefaultTopic(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
              >
                {topics.map((t) => (
                  <option key={t.topic_id} value={t.name}>{t.name}</option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Import target status
              <select
                value={targetStatus}
                onChange={(e) => setTargetStatus(e.target.value as 'draft' | 'pending_review')}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
              >
                <option value="draft">Draft (requires approval)</option>
                <option value="pending_review">Pending Review</option>
              </select>
            </label>
          </div>

          {csvHeaders.length > 0 && (
            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <strong style={{ fontSize: 13 }}>
                  Column Mapping — {csvFileName} ({csvTotalRows} rows detected)
                </strong>
                <button
                  type="button"
                  className="primary"
                  disabled={busy}
                  onClick={() => void handleCommitCsvImport()}
                >
                  {busy ? 'Validating & Importing…' : 'Validate & Import Rows →'}
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: 10, marginBottom: 16 }}>
                {MAPPING_FIELDS.map((field) => (
                  <label key={field.key} className="block text-xs font-medium text-slate-600">
                    {field.label} {field.required ? '*' : ''}
                    <select
                      value={mapping[field.key] ?? ''}
                      onChange={(e) => setMapping((prev) => ({ ...prev, [field.key]: e.target.value }))}
                      className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs bg-white"
                    >
                      <option value="">— Skip / Default —</option>
                      {csvHeaders.map((h) => (
                        <option key={h} value={h}>{h}</option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>

              {csvPreviewRows.length > 0 && (
                <div className="table-wrap">
                  <table className="pe-table">
                    <thead>
                      <tr>
                        {csvHeaders.slice(0, 6).map((h) => (
                          <th key={h}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {csvPreviewRows.slice(0, 4).map((row, idx) => (
                        <tr key={idx}>
                          {csvHeaders.slice(0, 6).map((h) => (
                            <td key={h} style={{ maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {row[h] || '—'}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 2. PDF Question Importer */}
      {subTab === 'pdf' && (
        <div className="panel" style={{ marginBottom: 0 }}>
          <div className="panel-head">
            <div>
              <h2>PDF Question Importer</h2>
              <p className="muted" style={{ margin: '4px 0 0', fontSize: 12 }}>
                Supports text PDFs, scanned/image PDFs (multimodal OCR via Google Gemini), and mixed papers. Never invents missing answer keys or auto-publishes.
              </p>
            </div>
            <span className="tag blue-tag">Google Gemini OCR</span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, marginBottom: 16 }}>
            <label className="block text-xs font-semibold text-slate-700">
              Select PDF paper (max 12 MB)
              <input
                type="file"
                accept=".pdf,application/pdf"
                onChange={(e) => void handlePdfFileSelect(e)}
                className="mt-1 block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-blue-700"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Default subject
              <select
                value={defaultSubject}
                onChange={(e) => setDefaultSubject(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
              >
                {subjects.map((s) => (
                  <option key={s.subject_id} value={s.name}>{s.name}</option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Default topic
              <select
                value={defaultTopic}
                onChange={(e) => setDefaultTopic(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
              >
                {topics.map((t) => (
                  <option key={t.topic_id} value={t.name}>{t.name}</option>
                ))}
              </select>
            </label>
          </div>

          <button
            type="button"
            className="primary"
            disabled={!pdfBase64 || busy}
            onClick={() => void handleExtractPdf()}
          >
            {busy ? 'Extracting & Structuring with Gemini…' : 'Extract & Structure PDF Questions →'}
          </button>
        </div>
      )}

      {/* 3. Import History */}
      {subTab === 'history' && (
        <div className="panel recent-panel" style={{ marginBottom: 0 }}>
          <div className="panel-head">
            <h2>Import History</h2>
          </div>
          <div className="table-wrap">
            <table className="pe-table">
              <thead>
                <tr>
                  <th>FILE</th>
                  <th>TYPE</th>
                  <th>COUNTS</th>
                  <th>STATUS</th>
                  <th>DATE</th>
                  <th>ACTION</th>
                </tr>
              </thead>
              <tbody>
                {jobs.length === 0 ? (
                  <tr><td colSpan={6} style={{ textAlign: 'center', padding: 24 }}>No import jobs yet.</td></tr>
                ) : (
                  jobs.map((job) => (
                    <tr key={job.job_id}>
                      <td>
                        <strong>{job.file_name}</strong>
                        <small>{job.summary.slice(0, 80)}</small>
                      </td>
                      <td style={{ textTransform: 'uppercase', fontWeight: 700, fontSize: 11 }}>{job.job_type}</td>
                      <td>
                        {job.imported_rows}/{job.total_rows} imported
                        <small>{job.duplicate_rows} dup · {job.error_rows} err · {job.rejected_rows} rej</small>
                      </td>
                      <td>
                        <span className={`status ${job.status === 'completed' ? 'complete' : 'draft'}`}>
                          {job.status}
                        </span>
                      </td>
                      <td>{new Date(job.created_at).toLocaleString()}</td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className="small-outline"
                            onClick={() => setActiveReviewJob(job)}
                          >
                            Review rows
                          </button>
                          {(job.error_rows > 0 || job.duplicate_rows > 0) && (
                            <button
                              type="button"
                              className="small-outline"
                              onClick={() => handleDownloadErrorReport(job)}
                            >
                              Errors CSV
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Active Job Review Panel (for both CSV/XLSX error review and PDF human review) */}
      {activeReviewJob && (
        <div className="panel" style={{ marginBottom: 0 }}>
          <div className="panel-head">
            <div>
              <h2>Import Review: {activeReviewJob.file_name}</h2>
              <p className="muted" style={{ margin: '4px 0 0', fontSize: 12 }}>
                {activeReviewJob.summary}
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              {(activeReviewJob.error_rows > 0 || activeReviewJob.duplicate_rows > 0) && (
                <button
                  type="button"
                  className="outline-btn"
                  onClick={() => handleDownloadErrorReport(activeReviewJob)}
                >
                  ↓ Download error report
                </button>
              )}
              <button type="button" className="outline-btn" onClick={() => setActiveReviewJob(null)}>
                Close review
              </button>
            </div>
          </div>

          <div style={{ display: 'grid', gap: 14 }}>
            {activeReviewJob.rows.map((row) => {
              const draft = rowDrafts[row.row_id] ?? {};
              const qVal = draft.question_text ?? row.question_text;
              const optsVal = draft.options ?? row.options;
              const corrVal = draft.correct_index !== undefined ? draft.correct_index : row.correct_index;
              const expVal = draft.explanation ?? row.explanation;

              return (
                <div
                  key={row.row_id}
                  style={{
                    border: '1px solid var(--border)',
                    borderRadius: 10,
                    padding: 16,
                    background: row.review_status === 'accepted' ? '#f7fdf9' : '#fcfdff',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <strong>Item #{row.row_number}</strong>
                      {row.source_page && <span className="tag blue-tag">{row.source_page}</span>}
                      {row.confidence !== null && (
                        <span className={`tag ${row.confidence >= 0.75 ? 'green-tag' : 'orange-tag'}`}>
                          Confidence {Math.round(row.confidence * 100)}%
                        </span>
                      )}
                      <span className={`status ${row.review_status === 'accepted' ? 'complete' : 'draft'}`}>
                        {row.review_status}
                      </span>
                    </div>

                    {row.review_status !== 'accepted' && row.review_status !== 'rejected' && (
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          className="small-outline"
                          onClick={() => void handleRowAction(activeReviewJob.job_id, row, 'accept_draft')}
                        >
                          Save Draft
                        </button>
                        <button
                          type="button"
                          className="small-outline"
                          style={{ color: '#15803d', borderColor: '#bbf7d0' }}
                          onClick={() => void handleRowAction(activeReviewJob.job_id, row, 'approve')}
                        >
                          Approve to Bank
                        </button>
                        <button
                          type="button"
                          className="small-outline"
                          style={{ color: '#b91c1c' }}
                          onClick={() => void handleRowAction(activeReviewJob.job_id, row, 'reject')}
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>

                  {row.source_excerpt && (
                    <div style={{ fontSize: 11, color: '#667085', background: '#f8fafc', border: '1px solid var(--border)', borderRadius: 6, padding: '6px 10px', marginBottom: 10 }}>
                      <strong>Source excerpt:</strong> {row.source_excerpt}
                    </div>
                  )}

                  {(row.validation_errors.length > 0 || row.warnings.length > 0) && (
                    <div style={{ marginBottom: 10, display: 'grid', gap: 4, fontSize: 11 }}>
                      {row.validation_errors.map((err, i) => (
                        <div key={`e-${i}`} className="red-text">✕ {err}</div>
                      ))}
                      {row.warnings.map((w, i) => (
                        <div key={`w-${i}`} style={{ color: '#c2410c' }}>⚠ {w}</div>
                      ))}
                    </div>
                  )}

                  {row.review_status !== 'accepted' && row.review_status !== 'rejected' ? (
                    <div style={{ display: 'grid', gap: 8 }}>
                      <textarea
                        rows={2}
                        value={qVal}
                        onChange={(e) =>
                          setRowDrafts((prev) => ({
                            ...prev,
                            [row.row_id]: { ...prev[row.row_id], question_text: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                      />
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        {(['A', 'B', 'C', 'D'] as const).map((letter, idx) => (
                          <input
                            key={letter}
                            type="text"
                            placeholder={`Option ${letter}`}
                            value={optsVal[idx] ?? ''}
                            onChange={(e) => {
                              const next = [...optsVal] as [string, string, string, string];
                              next[idx] = e.target.value;
                              setRowDrafts((prev) => ({
                                ...prev,
                                [row.row_id]: { ...prev[row.row_id], options: next },
                              }));
                            }}
                            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                          />
                        ))}
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '180px 1fr', gap: 8 }}>
                        <select
                          value={corrVal === null ? '' : String(corrVal)}
                          onChange={(e) =>
                            setRowDrafts((prev) => ({
                              ...prev,
                              [row.row_id]: {
                                ...prev[row.row_id],
                                correct_index: e.target.value === '' ? null : Number(e.target.value),
                              },
                            }))
                          }
                          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs bg-white"
                        >
                          <option value="">Select correct answer…</option>
                          <option value="0">Correct: Option A</option>
                          <option value="1">Correct: Option B</option>
                          <option value="2">Correct: Option C</option>
                          <option value="3">Correct: Option D</option>
                        </select>
                        <input
                          type="text"
                          placeholder="Explanation (optional)"
                          value={expVal}
                          onChange={(e) =>
                            setRowDrafts((prev) => ({
                              ...prev,
                              [row.row_id]: { ...prev[row.row_id], explanation: e.target.value },
                            }))
                          }
                          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                        />
                      </div>
                    </div>
                  ) : (
                    <div style={{ fontSize: 12, color: '#344054' }}>
                      <strong>{row.question_text}</strong>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
