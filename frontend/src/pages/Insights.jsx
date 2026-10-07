import React, { useContext, useState, useEffect } from 'react';
import { AuditContext } from '../context/AuditContext';
import api from '../services/api';

const Insights = () => {
  const { auditState } = useContext(AuditContext);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [insightsData, setInsightsData] = useState(null);

  // Filters
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [severityFilter, setSeverityFilter] = useState('All');

  useEffect(() => {
    // Check if we have any results at all
    const hasAnyResults =
      auditState.quality ||
      auditState.fairnessResults ||
      auditState.modelResults ||
      (auditState.shapResults && auditState.shapResults.available) ||
      (auditState.limeResults && auditState.limeResults.available);

    if (!hasAnyResults) {
      setInsightsData(null);
      return;
    }

    const fetchInsights = async () => {
      setLoading(true);
      setError(null);
      try {
        // Send the entire audit state (or relevant parts)
        const response = await api.post('/insights/generate', auditState);
        if (response.data.status === 'success') {
          setInsightsData(response.data.data);
        } else {
          setError(response.data.message || 'Failed to generate insights');
        }
      } catch (err) {
        setError(err.response?.data?.message || err.message || 'Server error while generating insights.');
      } finally {
        setLoading(false);
      }
    };

    fetchInsights();
  }, [auditState]);

  if (!insightsData && !loading && !error) {
    return (
      <div className="bg-gray-800 p-8 rounded-lg shadow-lg border border-gray-700 text-center">
        <div className="text-gray-500 mb-4">
          <svg className="w-16 h-16 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
        <h2 className="text-2xl font-bold text-white mb-2">No audit evidence is available yet.</h2>
        <p className="text-gray-400 max-w-md mx-auto">
          Complete dataset analysis, fairness evaluation, model evaluation, or explainability analysis to generate insights.
          The Insights Engine requires evidence from other phases to provide interpretations.
        </p>
      </div>
    );
  }

  const getSeverityColor = (severity) => {
    switch(severity) {
      case 'high': return 'bg-red-900/50 text-red-400 border-red-800';
      case 'review': return 'bg-yellow-900/50 text-yellow-400 border-yellow-800';
      case 'info': return 'bg-blue-900/50 text-blue-400 border-blue-800';
      default: return 'bg-gray-800 text-gray-400 border-gray-700';
    }
  };

  const getSeverityIcon = (severity) => {
    switch(severity) {
      case 'high': return '🔴';
      case 'review': return '⚠️';
      case 'info': return 'ℹ️';
      default: return '•';
    }
  };

  // Filtering
  const allInsights = insightsData?.insights || [];
  const filteredInsights = allInsights.filter(insight => {
    const catMatch = categoryFilter === 'All' || insight.category.includes(categoryFilter);
    const sevMatch = severityFilter === 'All' || insight.severity === severityFilter.toLowerCase();
    return catMatch && sevMatch;
  });

  return (
    <div className="space-y-6">

      {/* Header and Educational Note */}
      <div className="bg-gray-800 p-6 rounded shadow border border-gray-700">
        <h1 className="text-2xl font-bold text-white mb-2">Audit Insights Engine</h1>
        <div className="bg-blue-900/20 border border-blue-800 rounded p-4 text-blue-200 text-sm mt-4">
          <h4 className="font-bold text-blue-300 mb-1">Educational Note</h4>
          <p>
            Insights summarize evidence produced by the audit modules. They are decision-support findings, not proof of causation or a substitute for human review.
            Explain AI does not automatically modify models or data.
          </p>
        </div>
      </div>

      {loading && (
        <div className="text-center p-12 bg-gray-800 rounded border border-gray-700">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-blue-500 mb-4"></div>
          <p className="text-gray-400">Synthesizing audit evidence...</p>
        </div>
      )}

      {error && (
        <div className="p-4 bg-red-900/50 border border-red-500 rounded text-red-200">
          {error}
        </div>
      )}

      {insightsData && !loading && !error && (
        <>
          {/* Summary Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-gray-800 p-4 rounded shadow border border-gray-700 flex flex-col items-center justify-center">
              <span className="text-3xl font-bold text-white">{insightsData.counts.total}</span>
              <span className="text-sm text-gray-400 mt-1">Total Findings</span>
            </div>
            <div className="bg-gray-800 p-4 rounded shadow border border-red-900/50 flex flex-col items-center justify-center">
              <span className="text-3xl font-bold text-red-400">{insightsData.counts.high}</span>
              <span className="text-sm text-gray-400 mt-1">High Priority</span>
            </div>
            <div className="bg-gray-800 p-4 rounded shadow border border-yellow-900/50 flex flex-col items-center justify-center">
              <span className="text-3xl font-bold text-yellow-400">{insightsData.counts.review}</span>
              <span className="text-sm text-gray-400 mt-1">Review Required</span>
            </div>
            <div className="bg-gray-800 p-4 rounded shadow border border-blue-900/50 flex flex-col items-center justify-center">
              <span className="text-3xl font-bold text-blue-400">{insightsData.counts.info}</span>
              <span className="text-sm text-gray-400 mt-1">Informational</span>
            </div>
          </div>

          <div className="bg-gray-800 p-4 rounded shadow border border-gray-700 flex flex-wrap gap-2 text-sm text-gray-400">
            <strong>Evidence Sources Available:</strong>
            {insightsData.sources_available.length === 0 ? "None" : insightsData.sources_available.join(', ')}
          </div>

          {/* Filters */}
          <div className="flex flex-col sm:flex-row gap-4 bg-gray-800 p-4 rounded shadow border border-gray-700">
            <div className="flex-1">
              <label className="block text-gray-400 text-xs uppercase font-bold mb-2">Category Filter</label>
              <select
                className="w-full bg-gray-900 text-white border border-gray-700 rounded p-2 focus:outline-none focus:border-blue-500"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
              >
                <option value="All">All Categories</option>
                <option value="Data Quality">Data Quality</option>
                <option value="Fairness">Fairness</option>
                <option value="Performance">Performance</option>
                <option value="Explainability">Explainability</option>
              </select>
            </div>
            <div className="flex-1">
              <label className="block text-gray-400 text-xs uppercase font-bold mb-2">Severity Filter</label>
              <select
                className="w-full bg-gray-900 text-white border border-gray-700 rounded p-2 focus:outline-none focus:border-blue-500"
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value)}
              >
                <option value="All">All Severities</option>
                <option value="High">High</option>
                <option value="Review">Review</option>
                <option value="Info">Info</option>
              </select>
            </div>
          </div>

          {/* Insights List */}
          <div className="space-y-4">
            {filteredInsights.length === 0 ? (
              <div className="p-8 text-center text-gray-500 bg-gray-800 rounded border border-gray-700">
                No findings match the selected filters.
              </div>
            ) : (
              filteredInsights.map(insight => (
                <div key={insight.id} className="bg-gray-800 rounded-lg shadow border border-gray-700 overflow-hidden">
                  <div className={`px-4 py-2 border-b flex justify-between items-center ${getSeverityColor(insight.severity)}`}>
                    <div className="flex items-center gap-2">
                      <span>{getSeverityIcon(insight.severity)}</span>
                      <span className="font-bold uppercase tracking-wider text-xs">
                        {insight.severity}
                      </span>
                    </div>
                    <span className="text-xs font-semibold px-2 py-1 bg-black/20 rounded">
                      {insight.category}
                    </span>
                  </div>

                  <div className="p-5">
                    <h3 className="text-lg font-bold text-white mb-2">{insight.title}</h3>
                    <p className="text-gray-300 mb-4">{insight.description}</p>

                    <div className="mb-4">
                      <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Why was this flagged? (Evidence)</h4>
                      <ul className="list-disc pl-5 text-sm text-gray-400 space-y-1">
                        {insight.evidence.map((ev, i) => (
                          <li key={i}>
                            <span className="font-mono text-gray-300">{ev.source}:</span> {ev.metric} = {typeof ev.value === 'number' ? ev.value.toFixed(4) : String(ev.value)}
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="bg-gray-900 p-4 rounded border border-gray-700">
                      <h4 className="text-xs font-bold text-blue-400 uppercase tracking-wider mb-1">Recommendation</h4>
                      <p className="text-gray-300 text-sm">{insight.recommendation}</p>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      )}

    </div>
  );
};

export default Insights;
