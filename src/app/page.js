'use client'

import { useState, useRef, useMemo } from 'react'

// ─── CSV export helper ────────────────────────────────────────────────────────
function csvEscape(val) {
  if (val === null || val === undefined) return ''
  const str = String(val)
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

function exportToCSV(leads) {
  const header = 'Company Name,Director Name(s),Phone Number,Registered Address,Date Incorporated,Date Added,Notes'
  const today = new Date().toLocaleDateString('en-GB')
  const rows = leads
    .filter(l => l.include !== false)
    .map(l => [
      l.company_name,
      l.directors,
      l.phone_number || '',
      l.registered_address,
      l.date_incorporated,
      today,
      l.flag || '',
    ].map(csvEscape).join(','))
  const csv = [header, ...rows].join('\n')
  const blob = new Blob([csv], { type: 'text/csv' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `solar-lead-generator_${new Date().toISOString().slice(0,10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

// ─── Status badge ─────────────────────────────────────────────────────────────
function Badge({ status }) {
  const map = {
    searching: { label: 'SEARCHING', color: '#f59e0b', bg: 'rgba(245,158,11,0.1)' },
    found:     { label: 'FOUND',     color: '#22c55e', bg: 'rgba(34,197,94,0.1)'  },
    not_found: { label: 'FLAGGED',   color: '#ef4444', bg: 'rgba(239,68,68,0.1)'  },
    pending:   { label: 'PENDING',   color: '#64748b', bg: 'rgba(100,116,139,0.1)'},
    excluded:  { label: 'EXCLUDED',  color: '#475569', bg: 'rgba(71,85,105,0.1)'  },
  }
  const s = map[status] || map.pending
  return (
    <span style={{
      fontSize: 10, fontFamily: "'Barlow Condensed', sans-serif",
      fontWeight: 700, letterSpacing: '0.1em',
      color: s.color, background: s.bg,
      border: `1px solid ${s.color}33`,
      padding: '2px 8px', borderRadius: 2,
    }}>{s.label}</span>
  )
}

// ─── Lead card ────────────────────────────────────────────────────────────────
function LeadCard({ lead, index }) {
  const status = lead.phoneStatus || (lead.include === false ? 'excluded' : 'pending')
  return (
    <div style={{
      background: 'var(--bg2)',
      border: '1px solid var(--border)',
      borderLeft: `3px solid ${
        status === 'found' ? 'var(--green)' :
        status === 'not_found' ? 'var(--red)' :
        status === 'searching' ? 'var(--accent)' :
        status === 'excluded' ? '#334155' : 'var(--border-bright)'
      }`,
      padding: '16px 20px',
      opacity: lead.include === false ? 0.45 : 1,
      transition: 'all 0.2s',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
            <span style={{
              fontFamily: "'Barlow Condensed', sans-serif",
              fontSize: 11, fontWeight: 700, color: 'var(--text-muted)',
              letterSpacing: '0.05em', minWidth: 24,
            }}>{String(index + 1).padStart(2, '0')}</span>
            <span style={{
              fontFamily: "'Barlow Condensed', sans-serif",
              fontSize: 17, fontWeight: 700, color: 'var(--text)',
              letterSpacing: '0.02em', whiteSpace: 'nowrap',
              overflow: 'hidden', textOverflow: 'ellipsis',
            }}>{lead.company_name}</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 24px', fontSize: 13 }}>
            <Field label="DIRECTORS" value={lead.directors} />
            <Field label="INCORPORATED" value={lead.date_incorporated} />
            <Field label="ADDRESS" value={lead.registered_address} span />
            {lead.phone_number && (
              <Field label="PHONE" value={lead.phone_number} accent
                sub={lead.phone_source ? `via ${lead.phone_source}` : null} />
            )}
          </div>
          {lead.flag && (
            <div style={{
              marginTop: 10, fontSize: 11, color: 'var(--accent)',
              fontFamily: "'Barlow Condensed', sans-serif",
              letterSpacing: '0.05em', display: 'flex', alignItems: 'center', gap: 6,
            }}>
              <span>⚠</span> {lead.flag}
            </div>
          )}
        </div>
        <div style={{ flexShrink: 0 }}>
          <Badge status={status} />
        </div>
      </div>
    </div>
  )
}

function Field({ label, value, accent, span, sub }) {
  return (
    <div style={{ gridColumn: span ? '1 / -1' : undefined }}>
      <div style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: "'Barlow Condensed', sans-serif",
        fontWeight: 600, letterSpacing: '0.1em', marginBottom: 2 }}>{label}</div>
      <div style={{ color: accent ? 'var(--accent2)' : 'var(--text-dim)', fontWeight: accent ? 500 : 300 }}>
        {value || '—'}
      </div>
      {sub && <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 1 }}>{sub}</div>}
    </div>
  )
}

// ─── Main page ────────────────────────────────────────────────────────────────
export default function Home() {
  const [rawData, setRawData] = useState('')
  const [leads, setLeads] = useState([])
  const [stage, setStage] = useState('idle') // idle | processing | phones | done
  const [statusMsg, setStatusMsg] = useState('')
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  const [error, setError] = useState(null)
  const abortRef = useRef(false)
  const [yearFilter, setYearFilter] = useState('all')

  const included = leads.filter(l => l.include !== false)
  const excluded = leads.filter(l => l.include === false)
  const withPhone = leads.filter(l => l.phone_number)
  const withoutPhone = included.filter(l => !l.phone_number && l.phoneStatus === 'not_found')

  // Derive available years from date_incorporated (DD/MM/YYYY)
  const availableYears = useMemo(() => {
    const years = new Set()
    included.forEach(l => {
      if (l.date_incorporated) {
        const parts = l.date_incorporated.split('/')
        if (parts.length === 3 && parts[2]) years.add(parts[2].trim())
      }
    })
    return Array.from(years).sort((a, b) => b - a)
  }, [included])

  const filteredIncluded = useMemo(() => {
    if (yearFilter === 'all') return included
    return included.filter(l => {
      if (!l.date_incorporated) return false
      const parts = l.date_incorporated.split('/')
      return parts.length === 3 && parts[2]?.trim() === yearFilter
    })
  }, [included, yearFilter])

  async function handleRun() {
    if (!rawData.trim() || rawData.trim().length < 20) {
      setError('Please paste some Companies House data first.')
      return
    }
    setError(null)
    setLeads([])
    abortRef.current = false
    setStage('processing')
    setStatusMsg('Analysing Companies House data…')

    // Step 1 — classify companies
    let classifiedLeads
    try {
      const res = await fetch('/api/process', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rawData }),
      })
      const data = await res.json()
      if (!res.ok || data.error) throw new Error(data.error || 'Classification failed')
      classifiedLeads = data.leads
    } catch (err) {
      setError(err.message)
      setStage('idle')
      return
    }

    setLeads(classifiedLeads)

    const toSearch = classifiedLeads.filter(l => l.include !== false)
    if (toSearch.length === 0) {
      setStage('done')
      setStatusMsg('No leads to process.')
      return
    }

    // Step 2 — find phone numbers (3 at a time)
    setStage('phones')
    setProgress({ done: 0, total: toSearch.length })
    setStatusMsg(`Finding phone numbers for ${toSearch.length} companies…`)

    const CONCURRENCY = 3
    let completedCount = 0

    async function processOne(lead) {
      if (abortRef.current) return

      // Mark as searching
      setLeads(prev => prev.map(l =>
        l.company_name === lead.company_name ? { ...l, phoneStatus: 'searching' } : l
      ))

      try {
        const res = await fetch('/api/find-phone', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            company_name: lead.company_name,
            registered_address: lead.registered_address,
          }),
        })
        const data = await res.json()

        setLeads(prev => prev.map(l =>
          l.company_name === lead.company_name
            ? {
                ...l,
                phone_number: data.phone_number || '',
                phone_source: data.source || '',
                phoneStatus: data.found ? 'found' : 'not_found',
                flag: !data.found
                  ? (l.flag ? `${l.flag}; No phone number found` : 'No phone number found — manual lookup needed')
                  : l.flag,
              }
            : l
        ))
      } catch {
        setLeads(prev => prev.map(l =>
          l.company_name === lead.company_name
            ? { ...l, phoneStatus: 'not_found', flag: l.flag ? `${l.flag}; Phone search error` : 'Phone search error' }
            : l
        ))
      }

      completedCount++
      setProgress({ done: completedCount, total: toSearch.length })
    }

    // Chunked concurrency
    for (let i = 0; i < toSearch.length; i += CONCURRENCY) {
      if (abortRef.current) break
      const chunk = toSearch.slice(i, i + CONCURRENCY)
      await Promise.all(chunk.map(processOne))
    }

    setStage('done')
    setStatusMsg('Complete')
  }

  function handleExport() {
    exportToCSV(leads.map(l => ({
      ...l,
      phone_number: l.phone_number || '',
    })))
  }

  function handleReset() {
    abortRef.current = true
    setLeads([])
    setStage('idle')
    setStatusMsg('')
    setError(null)
    setProgress({ done: 0, total: 0 })
  }

  const isRunning = stage === 'processing' || stage === 'phones'

  return (
    <main style={{ position: 'relative', zIndex: 1, maxWidth: 900, margin: '0 auto', padding: '40px 24px 80px' }}>

      {/* Header */}
      <div style={{ marginBottom: 48 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 12 }}>
          <div style={{
            width: 36, height: 36, background: 'var(--accent)',
            clipPath: 'polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%)',
            flexShrink: 0,
          }} />
          <div>
            <h1 style={{
              fontFamily: "'Barlow Condensed', sans-serif",
              fontSize: 28, fontWeight: 800, letterSpacing: '0.04em',
              color: 'var(--text)', lineHeight: 1,
            }}>SOLAR LEAD GENERATOR</h1>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', letterSpacing: '0.15em',
              fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 600, marginTop: 3 }}>
              SOLAR LEAD GENERATOR
            </div>
          </div>
        </div>
        <p style={{ fontSize: 14, color: 'var(--text-muted)', lineHeight: 1.6, maxWidth: 520 }}>
          Paste raw Companies House data below. Claude will classify leads, filter established companies, and automatically find phone numbers from Google, Checkatrade, and the MCS register.
        </p>
      </div>

      {/* Input area */}
      {stage === 'idle' && (
        <div style={{ marginBottom: 32 }}>
          <label style={{
            display: 'block', marginBottom: 8, fontSize: 11, fontWeight: 700,
            fontFamily: "'Barlow Condensed', sans-serif", letterSpacing: '0.12em',
            color: 'var(--text-muted)',
          }}>COMPANIES HOUSE DATA</label>
          <textarea
            value={rawData}
            onChange={e => setRawData(e.target.value)}
            placeholder="Paste your Companies House search results here…"
            rows={12}
            style={{
              width: '100%', background: 'var(--bg2)',
              border: '1px solid var(--border)',
              borderRadius: 4, padding: '16px',
              color: 'var(--text)', fontFamily: "'Barlow', sans-serif",
              fontSize: 13, lineHeight: 1.6, resize: 'vertical',
              outline: 'none', transition: 'border-color 0.2s',
            }}
            onFocus={e => e.target.style.borderColor = 'var(--accent)'}
            onBlur={e => e.target.style.borderColor = 'var(--border)'}
          />
          {error && (
            <div style={{ marginTop: 8, color: 'var(--red)', fontSize: 13 }}>⚠ {error}</div>
          )}
          <button
            onClick={handleRun}
            disabled={!rawData.trim()}
            style={{
              marginTop: 16, padding: '12px 32px',
              background: rawData.trim() ? 'var(--accent)' : 'var(--bg3)',
              color: rawData.trim() ? '#0a0c0f' : 'var(--text-muted)',
              border: 'none', borderRadius: 3, cursor: rawData.trim() ? 'pointer' : 'not-allowed',
              fontFamily: "'Barlow Condensed', sans-serif",
              fontSize: 15, fontWeight: 700, letterSpacing: '0.08em',
              transition: 'all 0.15s',
            }}
          >
            RUN ANALYSIS →
          </button>
        </div>
      )}

      {/* Progress bar */}
      {isRunning && (
        <div style={{ marginBottom: 32 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
            <span style={{ fontSize: 12, color: 'var(--text-muted)',
              fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 600, letterSpacing: '0.08em' }}>
              {stage === 'processing' ? '● ANALYSING' : `● PHONE SEARCH — ${progress.done}/${progress.total}`}
            </span>
            {stage === 'phones' && (
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {Math.round((progress.done / progress.total) * 100)}%
              </span>
            )}
          </div>
          <div style={{ height: 3, background: 'var(--border)', borderRadius: 2, overflow: 'hidden' }}>
            <div style={{
              height: '100%', background: 'var(--accent)',
              width: stage === 'processing' ? '30%' :
                progress.total > 0 ? `${(progress.done / progress.total) * 100}%` : '0%',
              transition: 'width 0.4s ease',
              boxShadow: '0 0 8px var(--accent)',
            }} />
          </div>
          <div style={{ marginTop: 8, fontSize: 12, color: 'var(--text-muted)' }}>{statusMsg}</div>
        </div>
      )}

      {/* Stats bar */}
      {leads.length > 0 && (
        <div style={{
          display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)',
          gap: 1, background: 'var(--border)',
          border: '1px solid var(--border)', marginBottom: 32,
        }}>
          {[
            { label: 'TOTAL FOUND', value: leads.length, color: 'var(--text)' },
            { label: 'INCLUDED', value: included.length, color: 'var(--accent)' },
            { label: 'WITH PHONE', value: withPhone.length, color: 'var(--green)' },
            { label: 'NEED LOOKUP', value: withoutPhone.length, color: withoutPhone.length > 0 ? 'var(--red)' : 'var(--text-muted)' },
          ].map(s => (
            <div key={s.label} style={{ background: 'var(--bg2)', padding: '16px 20px', textAlign: 'center' }}>
              <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 28,
                fontWeight: 800, color: s.color, lineHeight: 1 }}>{s.value}</div>
              <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 4,
                fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 600, letterSpacing: '0.1em' }}>
                {s.label}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Leads list */}
      {included.length > 0 && (
        <div style={{ marginBottom: 32 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
            <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 12, fontWeight: 700,
              letterSpacing: '0.12em', color: 'var(--text-muted)' }}>
              LEADS — {filteredIncluded.length}{yearFilter !== 'all' ? ` OF ${included.length}` : ''} COMPANIES
            </div>
            {availableYears.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <label style={{ fontSize: 10, fontFamily: "'Barlow Condensed', sans-serif",
                  fontWeight: 700, letterSpacing: '0.1em', color: 'var(--text-muted)' }}>
                  FILTER BY YEAR
                </label>
                <select
                  value={yearFilter}
                  onChange={e => setYearFilter(e.target.value)}
                  style={{
                    background: 'var(--bg3)', border: '1px solid var(--border-bright)',
                    color: yearFilter !== 'all' ? 'var(--accent)' : 'var(--text-dim)',
                    fontFamily: "'Barlow Condensed', sans-serif",
                    fontSize: 13, fontWeight: 600, letterSpacing: '0.05em',
                    padding: '6px 28px 6px 12px', borderRadius: 3, cursor: 'pointer',
                    outline: 'none', appearance: 'none',
                    backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'%3E%3Cpath d='M1 1l5 5 5-5' stroke='%2364748b' stroke-width='1.5' fill='none' stroke-linecap='round'/%3E%3C/svg%3E")`,
                    backgroundRepeat: 'no-repeat',
                    backgroundPosition: 'right 10px center',
                  }}
                >
                  <option value="all">ALL YEARS</option>
                  {availableYears.map(y => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
                {yearFilter !== 'all' && (
                  <button
                    onClick={() => setYearFilter('all')}
                    style={{
                      background: 'none', border: 'none', color: 'var(--text-muted)',
                      cursor: 'pointer', fontSize: 13, padding: '4px 6px',
                      fontFamily: "'Barlow Condensed', sans-serif', fontWeight: 600",
                      letterSpacing: '0.05em',
                    }}
                    title="Clear filter"
                  >✕</button>
                )}
              </div>
            )}
          </div>
          {filteredIncluded.length === 0 ? (
            <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)',
              border: '1px dashed var(--border)', borderRadius: 4,
              fontFamily: "'Barlow Condensed', sans-serif", fontSize: 14, letterSpacing: '0.05em' }}>
              NO COMPANIES INCORPORATED IN {yearFilter}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {filteredIncluded.map((lead, i) => (
                <LeadCard key={lead.company_name} lead={lead} index={i} />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Excluded */}
      {excluded.length > 0 && (
        <div style={{ marginBottom: 32 }}>
          <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 12, fontWeight: 700,
            letterSpacing: '0.12em', color: 'var(--text-muted)', marginBottom: 12 }}>
            EXCLUDED — {excluded.length} COMPANIES
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {excluded.map((lead, i) => (
              <LeadCard key={lead.company_name} lead={lead} index={i} />
            ))}
          </div>
        </div>
      )}

      {/* Action buttons */}
      {(stage === 'done' || (stage === 'phones' && leads.length > 0)) && (
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          {stage === 'done' && included.length > 0 && (
            <button onClick={handleExport} style={{
              padding: '12px 28px', background: 'var(--green)', color: '#0a0c0f',
              border: 'none', borderRadius: 3, cursor: 'pointer',
              fontFamily: "'Barlow Condensed', sans-serif",
              fontSize: 15, fontWeight: 700, letterSpacing: '0.08em',
            }}>
              ↓ EXPORT CSV
            </button>
          )}
          <button onClick={handleReset} style={{
            padding: '12px 28px', background: 'transparent', color: 'var(--text-muted)',
            border: '1px solid var(--border)', borderRadius: 3, cursor: 'pointer',
            fontFamily: "'Barlow Condensed', sans-serif",
            fontSize: 15, fontWeight: 700, letterSpacing: '0.08em',
          }}>
            ← NEW SEARCH
          </button>
        </div>
      )}
    </main>
  )
}
