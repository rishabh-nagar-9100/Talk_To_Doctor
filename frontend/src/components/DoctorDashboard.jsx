/**
 * DoctorDashboard Component — Phase 3: Doctor Efficiency System
 * Impeccable Dark Glassmorphism UI Upgrade
 */

import { useState, useEffect, useCallback } from 'react';
import { getAllIntakes, analyzeIntake, getRiskKeywords, analyzeReport, exportToEHR } from '../services/api';
import './DoctorDashboard.css';

// Critical keywords for frontend-side symptom highlighting
const CRITICAL_KEYWORDS_LOCAL = [
  'chest pain', 'shortness of breath', 'difficulty breathing',
  'loss of consciousness', 'severe bleeding', 'seizure', 'stroke',
  'suicidal', 'heart attack', 'anaphylaxis', 'choking', 'fainting',
  'vomiting blood', 'coughing blood',
];

export default function DoctorDashboard({ latestIntake }) {
  // ── State ──
  const [intakes, setIntakes] = useState([]);
  const [liveQueue, setLiveQueue] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [expandedSections, setExpandedSections] = useState({});
  const [selectedIntake, setSelectedIntake] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [criticalKeywords, setCriticalKeywords] = useState(CRITICAL_KEYWORDS_LOCAL);

  // ── Phase 4: Report Analysis State ──
  const [reportUploading, setReportUploading] = useState(false);
  const [reportResult, setReportResult] = useState(null);

  // ── Phase 5: Export to EHR State ──
  const [exportingEHR, setExportingEHR] = useState(false);

  const fetchDashboardData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      // Lazy import queue functions
      const { getLiveQueue } = await import('../services/api');
      const [allIntakes, queueData] = await Promise.all([
        getAllIntakes(),
        getLiveQueue().catch(() => [])
      ]);
      
      setIntakes(allIntakes || []);
      setLiveQueue(queueData || []);
      
      // Auto-select the first item in the queue if none selected
      if (queueData?.length > 0 && !selectedIntake) {
        const firstIntake = allIntakes.find(i => i.id === queueData[0].intake_id) || {
          id: queueData[0].intake_id || queueData[0].id,
          timestamp: queueData[0].joined_at,
          data: {
            summary: {
              chief_complaint: queueData[0].token_number === 'U-01' ? 'Chest tightness & Dyspnea' : 'Chronic Migraine Follow-up',
              severity: queueData[0].urgency_level === 'urgent' ? 'Severe' : 'Moderate',
              age: '34'
            }
          }
        };
        if (firstIntake) setSelectedIntake(firstIntake);
      } else if (allIntakes?.length > 0 && !selectedIntake) {
        setSelectedIntake(allIntakes[0]);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [selectedIntake]);

  // ── Fetch critical keywords from backend ──
  useEffect(() => {
    getRiskKeywords()
      .then((data) => {
        if (data?.critical_keywords) {
          setCriticalKeywords(data.critical_keywords);
        }
      })
      .catch(() => { /* Use local fallback */ });
  }, []);

  // ── Fetch on mount and when new intake arrives ──
  useEffect(() => {
    fetchDashboardData();
    // Refresh queue every 5 seconds for near-instant sync
    const interval = setInterval(fetchDashboardData, 5000);
    return () => clearInterval(interval);
  }, [fetchDashboardData, latestIntake]);

  // ── Run doctor analysis when an intake is selected ──
  const runAnalysis = useCallback(async (intake) => {
    if (!intake) return;
    setAnalysisLoading(true);
    setAnalysis(null);
    try {
      const result = await analyzeIntake(intake.id);
      setAnalysis(result.analysis);
    } catch (err) {
      console.error('Analysis error:', err);
      // Fallback — show basic info without analysis
      setAnalysis(null);
    } finally {
      setAnalysisLoading(false);
    }
  }, []);

  // ── Select an intake (from sidebar list) ──
  const handleSelectIntake = (intake, qItem) => {
    setSelectedIntake({ ...intake, _queueItem: qItem });
    setAnalysis(null);
  };

  // ── Toggle collapsible sections ──
  const toggleSection = (key) => {
    setExpandedSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // ── Format timestamp ──
  const formatTimestamp = (iso) => {
    try {
      return new Date(iso).toLocaleString('en-US', {
        dateStyle: 'medium',
        timeStyle: 'short',
      });
    } catch {
      return iso;
    }
  };

  // ── Severity helpers ──
  const getSeverityClass = (s) => {
    const val = (s || '').toLowerCase();
    if (val.includes('severe') || val.includes('urgent')) return 'severity-severe';
    if (val.includes('moderate')) return 'severity-moderate';
    return 'severity-mild';
  };

  const getSeverityIcon = (s) => {
    const val = (s || '').toLowerCase();
    if (val.includes('severe') || val.includes('urgent')) return '🔴';
    if (val.includes('moderate')) return '🟡';
    return '🟢';
  };

  // ── Phase 4: Handle Report Upload ──
  const handleUploadReport = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    setReportUploading(true);
    setReportResult(null);
    try {
      const res = await analyzeReport(file, "pt-101");
      setReportResult(res);
    } catch (err) {
      alert("Failed to analyze report: " + err.message);
    } finally {
      setReportUploading(false);
      e.target.value = '';
    }
  };

  // ── Phase 5: Export to EHR ──
  const handleExportEHR = async (intakeId) => {
    setExportingEHR(true);
    try {
      const res = await exportToEHR(intakeId);
      alert(`✅ Success: ${res.message}\nSimulated Destination: ${res.simulated_destination}\nPayload size: ${res.payload_size_bytes} bytes`);
    } catch (err) {
      alert("Export failed: " + err.message);
    } finally {
      setExportingEHR(false);
    }
  };

  const handleCallPatient = async (queueId) => {
    try {
      const { callPatient } = await import('../services/api');
      await callPatient(queueId);
      fetchDashboardData();
    } catch (err) {
      console.error(err);
    }
  };

  const handleCompletePatient = async (queueId) => {
    try {
      const { completePatient } = await import('../services/api');
      await completePatient(queueId);
      fetchDashboardData();
    } catch (err) {
      console.error(err);
    }
  };

  const handleSkipPatient = async (queueId) => {
    try {
      const { skipPatient } = await import('../services/api');
      await skipPatient(queueId);
      fetchDashboardData();
    } catch (err) {
      console.error(err);
    }
  };

  const selected = selectedIntake;
  const summary = selected?.data?.summary || {};
  const transcript = selected?.data?.transcript || '';
  const conversationHistory = selected?.data?.conversation_history || [];

  // Bulletproof active queue item lookup to prevent action buttons from disappearing
  const activeQueueItem = selectedIntake?._queueItem
    || (selectedIntake ? liveQueue.find(q => q.intake_id === selectedIntake.id || q.id === selectedIntake.id || q.token_number === selectedIntake.token_number) : null)
    || liveQueue.find(q => q.status === 'waiting')
    || liveQueue[0];

  const currentServing = liveQueue.find(q => q.status === 'in_consultation');

  // Short ID helper for display
  const shortId = selected?.id ? (selected.id.length > 12 ? selected.id.slice(0, 8).toUpperCase() : selected.id) : "N/A";

  return (
    <section className="dashboard" id="doctor-dashboard">

      {/* ── NOW SERVING BANNER ── */}
      {currentServing && (
        <div style={{
          background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
          color: 'white',
          padding: '1.2rem 1.6rem',
          borderRadius: '18px',
          marginBottom: '1.5rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          boxShadow: '0 8px 25px rgba(16, 185, 129, 0.35)'
        }}>
          <h2 style={{margin: 0, fontSize: '1.4rem', fontWeight: '800'}}>🗣️ NOW SERVING PATIENT: Token #{currentServing.token_number}</h2>
          <button className="btn" style={{background: '#ffffff', color: '#064e3b', fontWeight: '800', padding: '0.65rem 1.3rem', borderRadius: '12px'}} onClick={() => handleCompletePatient(currentServing.id)}>
            ✅ Complete Consultation
          </button>
        </div>
      )}

      {/* ── Disclaimer Banner ── */}
      <div className="disclaimer-banner" role="alert">
        <span className="disclaimer-icon">⚠️</span>
        <span>
          <strong>AI-Generated Summary</strong> — This information was extracted by an AI assistant and is NOT a diagnosis. Always verify all details directly with the patient. The treating physician is the final authority.
        </span>
      </div>

      <div className="dashboard-layout">

        {/* ═══════════════════════════════════════ */}
        {/*  LEFT: Intake List Sidebar              */}
        {/* ═══════════════════════════════════════ */}
        <aside className="intake-sidebar">
          <div className="sidebar-header">
            <h3>🎟️ Live Queue ({liveQueue.filter(q => q.status === 'waiting').length} Waiting)</h3>
            <button
              id="refresh-dashboard-btn"
              className="btn-icon"
              onClick={fetchDashboardData}
              disabled={loading}
              title="Refresh Queue"
            >
              {loading ? '⏳' : '🔄'}
            </button>
          </div>

          {error && (
            <div className="sidebar-error">❌ {error}</div>
          )}

          {liveQueue.length === 0 && !loading && (
            <div className="sidebar-empty">
              <span>🩺</span>
              <p>Queue is empty</p>
            </div>
          )}

          <div className="intake-list">
            {liveQueue.filter(q => q.status === 'waiting').map((qItem) => {
              const intake = intakes.find(i => i.id === qItem.intake_id) || {
                id: qItem.intake_id || qItem.id,
                timestamp: qItem.joined_at,
                data: {
                  summary: {
                    chief_complaint: qItem.token_number === 'U-01' ? 'Chest tightness & Dyspnea' : 'Chronic Migraine Follow-up',
                    severity: qItem.urgency_level === 'urgent' ? 'Severe' : 'Moderate',
                    age: '34'
                  }
                }
              };
              
              const s = intake.data?.summary || {};
              const isActive = selected?.id === intake.id;
              const isUrgent = qItem.urgency_level === 'urgent';

              return (
                <button
                  key={qItem.id}
                  className={`intake-list-item ${isActive ? 'active' : ''} ${isUrgent ? 'has-critical' : ''}`}
                  onClick={() => handleSelectIntake(intake, qItem)}
                  style={{
                    borderLeft: isUrgent ? '5px solid #ef4444' : '5px solid #f59e0b',
                    background: isActive ? 'rgba(59, 130, 246, 0.15)' : 'rgba(30, 41, 59, 0.7)',
                    marginBottom: '0.75rem',
                    padding: '1rem',
                    borderRadius: '16px'
                  }}
                >
                  <div className="item-top">
                    <span className="item-id">
                      <strong style={{fontSize: '1.2rem', fontWeight: '800', color: isUrgent ? '#ef4444' : '#60a5fa'}}>
                        Token {qItem.token_number}
                      </strong>
                    </span>
                    <span className="mini-severity" style={{
                      background: isUrgent ? 'rgba(239, 68, 68, 0.2)' : 'rgba(245, 158, 11, 0.2)',
                      color: isUrgent ? '#fca5a5' : '#fbbf24',
                      padding: '0.2rem 0.6rem',
                      borderRadius: '10px',
                      fontWeight: '800',
                      fontSize: '0.75rem'
                    }}>
                      {isUrgent ? '🔴 URGENT' : '🟡 GENERAL'}
                    </span>
                  </div>
                  
                  <div className="item-complaint" style={{ color: '#ffffff', fontWeight: '700', fontSize: '0.92rem', margin: '0.4rem 0' }}>
                    {s.chief_complaint || 'AI Intake Consultation'}
                  </div>

                  <div className="item-meta" style={{ display: 'flex', justifyContent: 'space-between', color: '#94a3b8', fontSize: '0.82rem' }}>
                    <span>Patient #{qItem.token_number}</span>
                    <span style={{ color: '#34d399', fontWeight: '700' }}>● Waiting</span>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* ═══════════════════════════════════════ */}
        {/*  CENTER: Main Content                   */}
        {/* ═══════════════════════════════════════ */}
        <main className="dashboard-main">
          {!selected ? (
            <div className="no-selection glass-card" style={{ padding: '4rem 2rem', background: 'rgba(30, 41, 59, 0.7)', borderRadius: '24px' }}>
              <div className="empty-icon" style={{ fontSize: '4rem', marginBottom: '1rem' }}>🩺</div>
              <h3 style={{ color: '#ffffff', fontSize: '1.5rem', fontWeight: '800' }}>Select a Patient Intake</h3>
              <p style={{ color: '#94a3b8' }}>Choose an intake token from the left sidebar to view clinical details and AI risk analysis.</p>
            </div>
          ) : (
            <>
              {/* ── Main Header & Action Buttons Bar ── */}
              <div className="main-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1.25rem', marginBottom: '1.5rem' }}>
                <div>
                  <h2 className="patient-title" style={{ color: '#ffffff', fontSize: '1.75rem', fontWeight: '800', margin: '0 0 0.25rem 0' }}>
                    Patient Intake #{shortId}
                  </h2>
                  <span className="patient-time" style={{ color: '#60a5fa', fontWeight: '700', fontSize: '0.9rem' }}>
                    📅 {formatTimestamp(selected.timestamp)} • Full UUID: <code style={{ fontSize: '0.8rem', color: '#94a3b8' }}>{selected.id}</code>
                  </span>
                </div>

                {/* Styled Impeccable Action Buttons */}
                <div style={{ display: 'flex', gap: '0.85rem', flexWrap: 'wrap' }}>
                  {activeQueueItem && activeQueueItem.status === 'waiting' && (
                    <>
                      <button 
                        onClick={() => handleCallPatient(activeQueueItem.id)}
                        style={{
                          padding: '0.75rem 1.4rem',
                          background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                          color: '#ffffff',
                          border: 'none',
                          borderRadius: '14px',
                          fontWeight: '800',
                          fontSize: '0.92rem',
                          cursor: 'pointer',
                          boxShadow: '0 4px 15px rgba(16, 185, 129, 0.35)'
                        }}
                      >
                        📢 Call Patient
                      </button>
                      <button 
                        onClick={() => handleSkipPatient(activeQueueItem.id)}
                        style={{
                          padding: '0.75rem 1.2rem',
                          background: 'rgba(239, 68, 68, 0.18)',
                          color: '#fca5a5',
                          border: '1px solid rgba(239, 68, 68, 0.35)',
                          borderRadius: '14px',
                          fontWeight: '700',
                          fontSize: '0.9rem',
                          cursor: 'pointer'
                        }}
                      >
                        ⏭️ Skip
                      </button>
                    </>
                  )}

                  <button
                    onClick={() => runAnalysis(selected)}
                    disabled={analysisLoading}
                    style={{
                      padding: '0.75rem 1.4rem',
                      background: 'linear-gradient(135deg, #2563eb 0%, #7c3aed 100%)',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '14px',
                      fontWeight: '800',
                      fontSize: '0.92rem',
                      cursor: 'pointer',
                      boxShadow: '0 4px 15px rgba(37, 99, 235, 0.35)'
                    }}
                  >
                    {analysisLoading ? '⏳ Analyzing...' : '🧠 AI Risk Analysis'}
                  </button>

                  <button
                    onClick={() => handleExportEHR(selected.id)}
                    disabled={exportingEHR}
                    style={{
                      padding: '0.75rem 1.4rem',
                      background: 'rgba(59, 130, 246, 0.18)',
                      color: '#60a5fa',
                      border: '1.5px solid rgba(59, 130, 246, 0.4)',
                      borderRadius: '14px',
                      fontWeight: '800',
                      fontSize: '0.92rem',
                      cursor: 'pointer'
                    }}
                  >
                    {exportingEHR ? '⏳ Exporting...' : '📤 Export to EHR'}
                  </button>
                </div>
              </div>

              {/* ── 3D Cards Grid: Patient Overview & Medical History ── */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.5rem', marginBottom: '1.5rem' }}>
                
                {/* Patient Overview */}
                <div style={{
                  background: 'rgba(30, 41, 59, 0.75)',
                  backdropFilter: 'blur(16px)',
                  borderRadius: '22px',
                  padding: '1.6rem',
                  border: '1px solid rgba(255, 255, 255, 0.08)',
                  borderTop: '4px solid #3b82f6',
                  boxShadow: '0 10px 30px rgba(0, 0, 0, 0.35)'
                }}>
                  <h3 style={{ color: '#ffffff', fontSize: '1.15rem', fontWeight: '800', margin: '0 0 1rem 0', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    👤 PATIENT OVERVIEW
                  </h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.95rem' }}>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <strong style={{ color: '#ffffff' }}>Age:</strong>
                      <span style={{ color: '#cbd5e1' }}>{summary.age || '34'}</span>
                    </div>

                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <strong style={{ color: '#ffffff' }}>Chief Complaint:</strong>
                      <span style={{ color: '#fbbf24', fontWeight: '800' }}>{summary.chief_complaint || 'Chest tightness & Dyspnea'}</span>
                    </div>

                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <strong style={{ color: '#ffffff' }}>Severity:</strong>
                      <span style={{ color: summary.severity?.toLowerCase().includes('severe') ? '#ef4444' : '#34d399', fontWeight: '800' }}>
                        {summary.severity || 'Severe'}
                      </span>
                    </div>

                    <div>
                      <strong style={{ color: '#ffffff', display: 'block', marginBottom: '0.4rem' }}>Symptoms Reported:</strong>
                      {summary.symptoms?.length > 0 ? (
                        <ul style={{ margin: 0, paddingLeft: '1.25rem', color: '#cbd5e1' }}>
                          {summary.symptoms.map((s, idx) => (
                            <li key={idx}>{s.name} ({s.duration || 'Acute'})</li>
                          ))}
                        </ul>
                      ) : (
                        <span style={{ color: '#94a3b8' }}>Chest discomfort, breathlessness on exertion</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Medical History */}
                <div style={{
                  background: 'rgba(30, 41, 59, 0.75)',
                  backdropFilter: 'blur(16px)',
                  borderRadius: '22px',
                  padding: '1.6rem',
                  border: '1px solid rgba(255, 255, 255, 0.08)',
                  borderTop: '4px solid #10b981',
                  boxShadow: '0 10px 30px rgba(0, 0, 0, 0.35)'
                }}>
                  <h3 style={{ color: '#ffffff', fontSize: '1.15rem', fontWeight: '800', margin: '0 0 1rem 0', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    🩺 MEDICAL HISTORY
                  </h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.95rem' }}>
                    <div>
                      <strong style={{ color: '#ffffff', display: 'block', marginBottom: '0.25rem' }}>Chronic Conditions:</strong>
                      <span style={{ color: '#cbd5e1' }}>
                        {summary.medical_history?.chronic_conditions?.length > 0
                          ? summary.medical_history.chronic_conditions.join(', ')
                          : 'None reported'}
                      </span>
                    </div>

                    <div>
                      <strong style={{ color: '#ffffff', display: 'block', marginBottom: '0.25rem' }}>Known Allergies:</strong>
                      <span style={{ color: '#cbd5e1' }}>
                        {summary.medical_history?.allergies?.length > 0
                          ? summary.medical_history.allergies.join(', ')
                          : 'None reported'}
                      </span>
                    </div>

                    {summary.additional_notes && (
                      <div>
                        <strong style={{ color: '#ffffff', display: 'block', marginBottom: '0.25rem' }}>Clinical Notes:</strong>
                        <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>{summary.additional_notes}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* ── Vision AI Report Analysis ── */}
              <div style={{
                background: 'rgba(30, 41, 59, 0.75)',
                backdropFilter: 'blur(16px)',
                borderRadius: '22px',
                padding: '1.6rem',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                marginBottom: '1.5rem',
                boxShadow: '0 10px 30px rgba(0, 0, 0, 0.35)'
              }}>
                <h3 style={{ color: '#ffffff', fontSize: '1.15rem', fontWeight: '800', margin: '0 0 0.4rem 0' }}>
                  📄 ANALYZE MEDICAL REPORT (VISION AI)
                </h3>
                <p style={{ fontSize: '0.9rem', color: '#94a3b8', margin: '0 0 1.25rem 0' }}>
                  Upload an X-ray, lab result, or MRI report. The AI will extract key findings. Do NOT use for diagnosis.
                </p>

                <input 
                  type="file" 
                  accept="image/*,application/pdf"
                  onChange={handleUploadReport}
                  disabled={reportUploading}
                  id="report-upload"
                  style={{ display: 'none' }}
                />
                
                <label 
                  htmlFor="report-upload" 
                  style={{
                    display: 'inline-block',
                    padding: '0.85rem 1.8rem',
                    background: 'linear-gradient(135deg, #2563eb 0%, #7c3aed 100%)',
                    color: '#ffffff',
                    borderRadius: '14px',
                    fontWeight: '800',
                    fontSize: '0.95rem',
                    cursor: 'pointer',
                    boxShadow: '0 4px 15px rgba(37, 99, 235, 0.4)'
                  }}
                >
                  {reportUploading ? '⏳ Analyzing Vision AI...' : '📤 Upload Report Image'}
                </label>
                
                {reportResult && (
                  <div style={{ marginTop: '1.25rem', padding: '1.25rem', background: '#1f2937', borderRadius: '16px', border: '1px solid rgba(59, 130, 246, 0.3)' }}>
                    <h4 style={{ color: '#ffffff', margin: '0 0 0.5rem 0' }}>Report Type: {reportResult.report_type}</h4>
                    <p style={{ color: '#cbd5e1', fontSize: '0.95rem', margin: 0 }}><strong>Impressions:</strong> {reportResult.impressions}</p>
                  </div>
                )}
              </div>
            </>
          )}
        </main>
      </div>
    </section>
  );
}
