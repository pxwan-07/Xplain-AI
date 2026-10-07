import React, { useContext, useState } from 'react';
import { AuditContext } from '../context/AuditContext';
import api from '../services/api';

const Report = () => {
  const { auditState, setReport } = useContext(AuditContext);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [reportData, setReportData] = useState(null);

  const hasAnyResults =
    auditState.quality ||
    auditState.fairnessResults ||
    auditState.modelResults ||
    (auditState.shapResults && auditState.shapResults.available) ||
    (auditState.limeResults && auditState.limeResults.available) ||
    auditState.insights;

  const handleGenerateReport = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.post('/report/generate', auditState);
      if (response.data.status === 'success') {
        const generatedReport = response.data.data;
        setReportData(generatedReport);
        if (setReport) {
          setReport({
            reportId: generatedReport.report_id,
            filename: generatedReport.filename,
            generatedAt: new Date().toISOString()
          });
        }
      } else {
        setError(response.data.message || 'Failed to generate report.');
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Server error while generating report.');
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = async () => {
    if (!reportData?.report_id) return;

    try {
      const response = await api.get(`/report/${reportData.report_id}/download`, {
        responseType: 'blob',
      });

      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', reportData.filename || `audit_report_${reportData.report_id}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.parentNode.removeChild(link);
    } catch (err) {
      setError('Failed to download the report.');
    }
  };

  if (!hasAnyResults) {
    return (
      <div className="bg-gray-800 p-8 rounded-lg shadow-lg border border-gray-700 text-center">
        <div className="text-gray-500 mb-4">
          <svg className="w-16 h-16 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
        </div>
        <h2 className="text-2xl font-bold text-white mb-2">No Audit Data Available</h2>
        <p className="text-gray-400 max-w-md mx-auto">
          You need to complete at least one phase of the audit (e.g., Data Health, Fairness) before generating a report.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-gray-800 p-6 rounded shadow border border-gray-700">
        <h1 className="text-2xl font-bold text-white mb-2">Audit Report Generation</h1>
        <p className="text-gray-400">
          Generate a comprehensive PDF report summarizing all available audit evidence, insights, and recommendations.
        </p>
      </div>

      <div className="bg-gray-800 p-6 rounded shadow border border-gray-700">
        <h2 className="text-xl font-bold text-white mb-4">Available Sections</h2>
        <ul className="list-disc pl-5 text-gray-300 space-y-2 mb-6">
          <li>Dataset Overview <span className="text-green-400 text-sm ml-2">✓ Ready</span></li>
          <li>Data Quality <span className={auditState.quality ? "text-green-400 text-sm ml-2" : "text-gray-500 text-sm ml-2"}>{auditState.quality ? "✓ Ready" : "Missing"}</span></li>
          <li>Fairness Analysis <span className={auditState.fairnessResults ? "text-green-400 text-sm ml-2" : "text-gray-500 text-sm ml-2"}>{auditState.fairnessResults ? "✓ Ready" : "Missing"}</span></li>
          <li>Model Performance <span className={auditState.modelResults ? "text-green-400 text-sm ml-2" : "text-gray-500 text-sm ml-2"}>{auditState.modelResults ? "✓ Ready" : "Missing"}</span></li>
          <li>Explainability (SHAP & LIME) <span className={auditState.shapResults || auditState.limeResults ? "text-green-400 text-sm ml-2" : "text-gray-500 text-sm ml-2"}>{auditState.shapResults || auditState.limeResults ? "✓ Ready" : "Missing"}</span></li>
          <li>Insights & Recommendations <span className={auditState.insights ? "text-green-400 text-sm ml-2" : "text-gray-500 text-sm ml-2"}>{auditState.insights ? "✓ Ready" : "Missing"}</span></li>
        </ul>

        {error && (
          <div className="mb-4 p-4 bg-red-900/50 border border-red-500 rounded text-red-200">
            {error}
          </div>
        )}

        {!reportData ? (
          <button
            onClick={handleGenerateReport}
            disabled={loading}
            className={`px-6 py-2 rounded font-bold text-white ${
              loading
                ? 'bg-gray-600 cursor-not-allowed'
                : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            {loading ? 'Generating Report...' : 'Generate PDF Report'}
          </button>
        ) : (
          <div className="p-6 bg-green-900/20 border border-green-800 rounded flex flex-col items-center">
            <svg className="w-16 h-16 text-green-500 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <h3 className="text-xl font-bold text-green-400 mb-2">Report Generated Successfully</h3>
            <p className="text-gray-300 mb-6 text-center">
              Your audit report is ready. Click the button below to download the PDF.
            </p>
            <div className="flex gap-4">
              <button
                onClick={handleDownload}
                className="px-6 py-2 bg-green-600 hover:bg-green-700 text-white font-bold rounded flex items-center gap-2"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
                Download PDF
              </button>
              <button
                onClick={() => setReportData(null)}
                className="px-6 py-2 bg-gray-700 hover:bg-gray-600 text-white font-bold rounded"
              >
                Regenerate
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Report;
